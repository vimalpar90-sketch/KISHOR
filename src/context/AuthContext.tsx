import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  emailToApprovalId,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase';
import type { TeacherRequestStatus, UserProfile } from '../types/academy';

interface PendingRegistrationMeta {
  fullName?: string;
  classId?: string;
  rollNumber?: string;
  phone?: string;
  requestedRole?: 'student' | 'teacher';
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  loadingProfile: boolean;
  needsVerification: boolean;
  connectionOffline: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithGoogle: (requestedRole?: 'student' | 'teacher') => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerStudent: (params: {
    fullName: string;
    email: string;
    password: string;
    classId?: string;
    rollNumber?: string;
    phone?: string;
    requestedRole?: 'student' | 'teacher';
  }) => Promise<void>;
  requestTeacherAccess: () => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshVerificationStatus: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateOwnProfile: (updates: {
    fullName?: string;
    classId?: string;
    rollNumber?: string;
    phone?: string;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const message = err instanceof Error ? err.message : String(err);

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in your Firebase Console. Use "Continue with Google" below, or enable Email/Password under Firebase Console → Authentication → Sign-in method.';
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Invalid email address or password. Please double-check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 6 characters).';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing. Please try again.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few moments and try again.';
    default:
      return message || 'Authentication failed. Please try again.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [connectionOffline, setConnectionOffline] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    testConnection().then((res) => {
      if (res.offline) setConnectionOffline(true);
    });
  }, []);

  const inFlightSyncRef = useRef<Map<string, Promise<void>>>(new Map());
  const pendingMetaByUidRef = useRef<Map<string, PendingRegistrationMeta>>(new Map());

  const syncUserProfile = useCallback(async (user: User, pendingMeta?: PendingRegistrationMeta) => {
    const existingSync = inFlightSyncRef.current.get(user.uid);
    if (existingSync) {
      return existingSync;
    }

    const effectiveMeta = pendingMeta || pendingMetaByUidRef.current.get(user.uid);

    const runSync = async () => {
      if (!user.emailVerified) {
        setNeedsVerification(true);
        setProfile(null);
        return;
      }

      setNeedsVerification(false);
      setLoadingProfile(true);
      const userPath = `users/${user.uid}`;
      const userRef = doc(db, 'users', user.uid);

      try {
        const checkTeacherApproval = async (userEmail: string): Promise<boolean> => {
          if (!userEmail) return false;
          try {
            const approvalRef = doc(db, 'teacherApprovals', emailToApprovalId(userEmail));
            const approvalSnap = await getDoc(approvalRef);
            if (approvalSnap.exists()) {
              const approvalData = approvalSnap.data() as {
                email?: string;
                role?: string;
                status?: string;
              };
              return (
                approvalData.status === 'approved' &&
                approvalData.role === 'teacher' &&
                approvalData.email?.toLowerCase() === userEmail.toLowerCase()
              );
            }
          } catch {
            // Ignore if no matching pre-approval exists
          }
          return false;
        };

        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          const userEmail = (user.email || data.email || '').trim();
          const hasPreApprovedTeacherInvite =
            data.role === 'student' && data.status === 'active'
              ? await checkTeacherApproval(userEmail)
              : false;

          if (hasPreApprovedTeacherInvite) {
            await updateDoc(userRef, {
              role: 'teacher',
              teacherRequestStatus: 'approved',
              updatedAt: serverTimestamp(),
            });
            setProfile({ ...data, role: 'teacher', teacherRequestStatus: 'approved' });
          } else if (
            effectiveMeta?.requestedRole === 'teacher' &&
            data.role === 'student' &&
            (!data.teacherRequestStatus || data.teacherRequestStatus === 'none')
          ) {
            await updateDoc(userRef, {
              teacherRequestStatus: 'pending',
              updatedAt: serverTimestamp(),
            });
            setProfile({ ...data, teacherRequestStatus: 'pending' });
          } else {
            setProfile(data);
          }
        } else {
          const userEmail = (user.email || '').trim();
          const isBootstrap = userEmail.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

          const hasPreApprovedTeacherInvite = !isBootstrap
            ? await checkTeacherApproval(userEmail)
            : false;

          const derivedName = (
            effectiveMeta?.fullName ||
            user.displayName ||
            userEmail.split('@')[0] ||
            'Academy Member'
          ).trim().slice(0, 100);

          const initialRole = isBootstrap
            ? 'admin'
            : hasPreApprovedTeacherInvite
            ? 'teacher'
            : 'student';

          const initialTeacherReq: TeacherRequestStatus = hasPreApprovedTeacherInvite
            ? 'approved'
            : effectiveMeta?.requestedRole === 'teacher' && !isBootstrap
            ? 'pending'
            : 'none';

          const newProfile: Record<string, unknown> = {
            uid: user.uid,
            email: userEmail.slice(0, 160),
            fullName: derivedName.length >= 2 ? derivedName : 'Academy Member',
            role: initialRole,
            status: 'active',
            teacherRequestStatus: initialTeacherReq,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };

          const cleanClassId = effectiveMeta?.classId?.trim().slice(0, 128);
          const cleanRollNumber = effectiveMeta?.rollNumber?.trim().slice(0, 32);
          const cleanPhone = effectiveMeta?.phone?.trim().slice(0, 32);
          if (cleanClassId) newProfile.classId = cleanClassId;
          if (cleanRollNumber) newProfile.rollNumber = cleanRollNumber;
          if (cleanPhone) newProfile.phone = cleanPhone;

          await setDoc(userRef, newProfile);
          pendingMetaByUidRef.current.delete(user.uid);
          const createdSnap = await getDoc(userRef);
          if (createdSnap.exists()) {
            setProfile(createdSnap.data() as UserProfile);
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, userPath);
      } finally {
        setLoadingProfile(false);
      }
    };

    const promise = runSync().finally(() => {
      inFlightSyncRef.current.delete(user.uid);
    });
    inFlightSyncRef.current.set(user.uid, promise);
    return promise;
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await syncUserProfile(user);
        } catch (err) {
          console.error('Profile sync error:', err);
          setAuthError('Unable to load your profile permissions. Please check your account status.');
          setLoadingProfile(false);
        }
      } else {
        setProfile(null);
        setNeedsVerification(false);
        setLoadingProfile(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [syncUserProfile]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const loginWithGoogle = useCallback(async (requestedRole: 'student' | 'teacher' = 'student') => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (requestedRole === 'teacher') {
        pendingMetaByUidRef.current.set(cred.user.uid, { requestedRole: 'teacher' });
      }
      await syncUserProfile(cred.user, { requestedRole });
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      throw err;
    }
  }, [syncUserProfile]);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await cred.user.reload();
      await syncUserProfile(cred.user);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      throw err;
    }
  }, [syncUserProfile]);

  const registerStudent = useCallback(async (params: {
    fullName: string;
    email: string;
    password: string;
    classId?: string;
    rollNumber?: string;
    phone?: string;
    requestedRole?: 'student' | 'teacher';
  }) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
      await updateProfile(cred.user, { displayName: params.fullName.trim().slice(0, 100) });
      pendingMetaByUidRef.current.set(cred.user.uid, {
        fullName: params.fullName,
        classId: params.classId,
        rollNumber: params.rollNumber,
        phone: params.phone,
        requestedRole: params.requestedRole || 'student',
      });
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user);
        setNeedsVerification(true);
      } else {
        await syncUserProfile(cred.user, params);
      }
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      throw err;
    }
  }, [syncUserProfile]);

  const requestTeacherAccess = useCallback(async () => {
    if (!auth.currentUser) return;
    const path = `users/${auth.currentUser.uid}`;
    try {
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        teacherRequestStatus: 'pending',
        updatedAt: serverTimestamp(),
      });
      await syncUserProfile(auth.currentUser);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }, [syncUserProfile]);

  const resendVerification = useCallback(async () => {
    setAuthError(null);
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      throw err;
    }
  }, []);

  const refreshVerificationStatus = useCallback(async () => {
    setAuthError(null);
    if (!auth.currentUser) return;
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      if (auth.currentUser.emailVerified) {
        await syncUserProfile(auth.currentUser);
      } else {
        setAuthError('Your email is not verified yet. Please click the verification link in your inbox first.');
      }
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    }
  }, [syncUserProfile]);

  const logout = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
    setProfile(null);
    setNeedsVerification(false);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await syncUserProfile(auth.currentUser);
  }, [syncUserProfile]);

  const updateOwnProfile = useCallback(async (updates: {
    fullName?: string;
    classId?: string;
    rollNumber?: string;
    phone?: string;
  }) => {
    if (!auth.currentUser) return;
    const path = `users/${auth.currentUser.uid}`;
    try {
      const payload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (typeof updates.fullName === 'string' && updates.fullName.trim().length >= 2) {
        payload.fullName = updates.fullName.trim().slice(0, 100);
      }
      if (typeof updates.classId === 'string') {
        payload.classId = updates.classId.trim().slice(0, 128);
      }
      if (typeof updates.rollNumber === 'string') {
        payload.rollNumber = updates.rollNumber.trim().slice(0, 32);
      }
      if (typeof updates.phone === 'string') {
        payload.phone = updates.phone.trim().slice(0, 32);
      }
      await updateDoc(doc(db, 'users', auth.currentUser.uid), payload);
      await refreshProfile();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }, [refreshProfile]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        loadingProfile,
        needsVerification,
        connectionOffline,
        authError,
        clearAuthError,
        loginWithGoogle,
        loginWithEmail,
        registerStudent,
        requestTeacherAccess,
        resendVerification,
        refreshVerificationStatus,
        logout,
        refreshProfile,
        updateOwnProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
