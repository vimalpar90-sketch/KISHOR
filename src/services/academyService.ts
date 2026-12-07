import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  emailToApprovalId,
  handleFirestoreError,
  provisionAuthAccountAsAdmin,
} from '../lib/firebase';
import {
  DEMO_ANNOUNCEMENTS,
  DEMO_ASSIGNMENTS,
  DEMO_CLASSES,
  DEMO_MATERIALS,
  DEMO_QUIZZES,
  DEMO_SUBJECTS,
} from '../data/demoData';
import type {
  AcademicYear,
  AcademyClass,
  AccountStatus,
  Announcement,
  Assignment,
  Quiz,
  QuizQuestion,
  QuizResult,
  StudyMaterial,
  Subject,
  Submission,
  TeacherApproval,
  TeacherRequestStatus,
  UserProfile,
  UserRole,
} from '../types/academy';

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.startsWith('/api/materials/file/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getEmbeddableVideoUrl(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl.trim());
    if (url.hostname.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_\-]{6,20}$/.test(v)) {
        return `https://www.youtube.com/embed/${v}`;
      }
      const pathParts = url.pathname.split('/').filter(Boolean);
      if ((pathParts[0] === 'shorts' || pathParts[0] === 'embed') && pathParts[1] && /^[a-zA-Z0-9_\-]{6,20}$/.test(pathParts[1])) {
        return `https://www.youtube.com/embed/${pathParts[1]}`;
      }
    }
    if (url.hostname === 'youtu.be') {
      const id = url.pathname.replace('/', '');
      if (id && /^[a-zA-Z0-9_\-]{6,20}$/.test(id)) {
        return `https://www.youtube.com/embed/${id}`;
      }
    }
    if (url.hostname.includes('vimeo.com')) {
      const id = url.pathname.split('/').filter(Boolean)[0];
      if (id && /^\d+$/.test(id)) {
        return `https://player.vimeo.com/video/${id}`;
      }
    }
    if (url.hostname === 'drive.google.com') {
      const match = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_\-]{10,80})/);
      if (match?.[1]) {
        return `https://drive.google.com/file/d/${match[1]}/preview`;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function getVideoSourceLabel(rawUrl: string): string {
  try {
    const url = new URL(rawUrl.trim());
    if (url.hostname.includes('youtube.com') || url.hostname === 'youtu.be') return 'YouTube Video';
    if (url.hostname.includes('vimeo.com')) return 'Vimeo Video';
    if (url.hostname === 'drive.google.com') return 'Google Drive Video';
    return 'External Video Link';
  } catch {
    return 'Video Link';
  }
}

function toEpochMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'object' && value !== null && 'toMillis' in value && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  return 0;
}

function sortDescBy<T>(items: T[], getDate: (item: T) => unknown): T[] {
  return [...items].sort((a, b) => toEpochMs(getDate(b)) - toEpochMs(getDate(a)));
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function fetchPublicCatalog(includeDrafts = false): Promise<{
  classes: AcademyClass[];
  subjects: Subject[];
  materials: StudyMaterial[];
  announcements: Announcement[];
  hasLiveData: boolean;
}> {
  const buildQuery = (colName: string) =>
    includeDrafts
      ? query(collection(db, colName), orderBy('createdAt', 'desc'), limit(100))
      : query(collection(db, colName), where('status', '==', 'published'), limit(100));

  try {
    const [clsSnap, subjSnap, matSnap, annSnap] = await Promise.all([
      getDocs(buildQuery('classes')),
      getDocs(buildQuery('subjects')),
      getDocs(buildQuery('materials')),
      getDocs(buildQuery('announcements')),
    ]);

    const liveClasses = sortDescBy(
      clsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AcademyClass, 'id'>) })),
      (item) => item.createdAt
    );
    const liveSubjects = sortDescBy(
      subjSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) })),
      (item) => item.createdAt
    );
    const liveMaterials = sortDescBy(
      matSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyMaterial, 'id'>) })),
      (item) => item.createdAt
    );
    const liveAnnouncements = sortDescBy(
      annSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) })),
      (item) => item.createdAt
    );

    const hasLiveData =
      liveClasses.length > 0 ||
      liveSubjects.length > 0 ||
      liveMaterials.length > 0 ||
      liveAnnouncements.length > 0;

    return {
      classes: hasLiveData ? liveClasses : DEMO_CLASSES,
      subjects: hasLiveData ? liveSubjects : DEMO_SUBJECTS,
      materials: hasLiveData ? liveMaterials : DEMO_MATERIALS,
      announcements: hasLiveData ? liveAnnouncements : DEMO_ANNOUNCEMENTS,
      hasLiveData,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicCatalog');
  }
}

export async function fetchStudentOrTeacherPortalData(
  role: UserRole,
  uid: string
): Promise<{
  assignments: Assignment[];
  submissions: Submission[];
  quizzes: Quiz[];
  quizResults: QuizResult[];
  academicYears: AcademicYear[];
  hasLiveAssignments: boolean;
  hasLiveQuizzes: boolean;
}> {
  const isStaff = role === 'teacher' || role === 'admin';
  try {
    const assignmentsQ = isStaff
      ? query(collection(db, 'assignments'), limit(100))
      : query(collection(db, 'assignments'), where('status', '==', 'published'), limit(100));

    const quizzesQ = isStaff
      ? query(collection(db, 'quizzes'), limit(100))
      : query(collection(db, 'quizzes'), where('status', '==', 'published'), limit(100));

    const submissionsQ = isStaff
      ? query(collection(db, 'submissions'), limit(100))
      : query(collection(db, 'submissions'), where('studentId', '==', uid), limit(100));

    const resultsQ = isStaff
      ? query(collection(db, 'quizResults'), limit(100))
      : query(collection(db, 'quizResults'), where('studentId', '==', uid), limit(100));

    const yearsQ = isStaff
      ? query(collection(db, 'academicYears'), limit(50))
      : query(collection(db, 'academicYears'), where('status', '==', 'published'), limit(50));

    const [assignSnap, subSnap, quizSnap, resSnap, yearSnap] = await Promise.all([
      getDocs(assignmentsQ),
      getDocs(submissionsQ),
      getDocs(quizzesQ),
      getDocs(resultsQ),
      getDocs(yearsQ),
    ]);

    const liveAssignments = sortDescBy(
      assignSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Assignment, 'id'>) })),
      (item) => item.createdAt
    );
    const liveSubmissions = sortDescBy(
      subSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Submission, 'id'>) })),
      (item) => item.createdAt
    );
    const liveQuizzes = sortDescBy(
      quizSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Quiz, 'id'>) })),
      (item) => item.createdAt
    );
    const liveResults = sortDescBy(
      resSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuizResult, 'id'>) })),
      (item) => item.submittedAt
    );
    const liveYears = sortDescBy(
      yearSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicYear, 'id'>) })),
      (item) => item.createdAt
    );

    return {
      assignments: liveAssignments.length > 0 ? liveAssignments : DEMO_ASSIGNMENTS,
      submissions: liveSubmissions,
      quizzes: liveQuizzes.length > 0 ? liveQuizzes : DEMO_QUIZZES,
      quizResults: liveResults,
      academicYears: liveYears,
      hasLiveAssignments: liveAssignments.length > 0,
      hasLiveQuizzes: liveQuizzes.length > 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'portalData');
  }
}

export async function fetchAllUsersForAdmin(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminUpdateUserAccount(
  targetUid: string,
  updates: {
    fullName?: string;
    role?: UserRole;
    status?: AccountStatus;
    teacherRequestStatus?: TeacherRequestStatus;
    classId?: string;
    rollNumber?: string;
    phone?: string;
  }
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.fullName !== undefined) payload.fullName = updates.fullName.trim().slice(0, 100);
    if (updates.role !== undefined) payload.role = updates.role;
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.teacherRequestStatus !== undefined) {
      payload.teacherRequestStatus = updates.teacherRequestStatus;
    }
    if (updates.classId !== undefined) payload.classId = updates.classId.trim().slice(0, 128);
    if (updates.rollNumber !== undefined) payload.rollNumber = updates.rollNumber.trim().slice(0, 32);
    if (updates.phone !== undefined) payload.phone = updates.phone.trim().slice(0, 32);

    await updateDoc(doc(db, 'users', targetUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminCreateUserRecord(params: {
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  teacherRequestStatus?: TeacherRequestStatus;
  classId?: string;
  rollNumber?: string;
  phone?: string;
}): Promise<void> {
  const cleanUid = params.uid.trim().replace(/[^a-zA-Z0-9_\-]/g, '_');
  const path = `users/${cleanUid}`;
  try {
    const payload: Record<string, unknown> = {
      uid: cleanUid,
      email: params.email.trim().slice(0, 160),
      fullName: params.fullName.trim().slice(0, 100),
      role: params.role,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.teacherRequestStatus) {
      payload.teacherRequestStatus = params.teacherRequestStatus;
    } else if (params.role === 'teacher') {
      payload.teacherRequestStatus = 'approved';
    }
    if (params.classId) payload.classId = params.classId.trim().slice(0, 128);
    if (params.rollNumber) payload.rollNumber = params.rollNumber.trim().slice(0, 32);
    if (params.phone) payload.phone = params.phone.trim().slice(0, 32);

    await setDoc(doc(db, 'users', cleanUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchTeacherApprovalsForAdmin(): Promise<TeacherApproval[]> {
  try {
    const snap = await getDocs(query(collection(db, 'teacherApprovals'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeacherApproval, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'teacherApprovals');
  }
}

export async function adminApproveTeacherAccount(params: {
  email: string;
  fullName: string;
  department?: string;
  password?: string;
  adminUid: string;
  existingUserUid?: string;
}): Promise<{ authCreated: boolean; notice: string }> {
  const cleanEmail = params.email.trim().toLowerCase().slice(0, 160);
  const cleanName = params.fullName.trim().slice(0, 100);
  const approvalId = emailToApprovalId(cleanEmail);
  const approvalPath = `teacherApprovals/${approvalId}`;

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please provide a valid teacher email address.');
  }
  if (cleanName.length < 2) {
    throw new Error('Teacher full name must be at least 2 characters.');
  }

  try {
    const approvalPayload: Record<string, unknown> = {
      email: cleanEmail,
      fullName: cleanName,
      role: 'teacher',
      status: 'approved',
      approvedBy: params.adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.department?.trim()) {
      approvalPayload.department = params.department.trim().slice(0, 80);
    }

    const existingApproval = await getDoc(doc(db, 'teacherApprovals', approvalId));
    if (existingApproval.exists()) {
      const updatePayload: Record<string, unknown> = {
        fullName: cleanName,
        status: 'approved',
        approvedBy: params.adminUid,
        updatedAt: serverTimestamp(),
      };
      if (params.department?.trim()) {
        updatePayload.department = params.department.trim().slice(0, 80);
      }
      await updateDoc(doc(db, 'teacherApprovals', approvalId), updatePayload);
    } else {
      await setDoc(doc(db, 'teacherApprovals', approvalId), approvalPayload);
    }

    if (params.existingUserUid) {
      await adminUpdateUserAccount(params.existingUserUid, {
        role: 'teacher',
        status: 'active',
        teacherRequestStatus: 'approved',
        fullName: cleanName,
      });
      return {
        authCreated: false,
        notice: `${cleanName} (${cleanEmail}) has been approved as a Teacher.`,
      };
    }

    if (params.password && params.password.length >= 6) {
      try {
        const { uid } = await provisionAuthAccountAsAdmin({
          email: cleanEmail,
          password: params.password,
          fullName: cleanName,
        });
        await adminCreateUserRecord({
          uid,
          email: cleanEmail,
          fullName: cleanName,
          role: 'teacher',
          teacherRequestStatus: 'approved',
        });
        return {
          authCreated: true,
          notice: `Teacher account created for ${cleanName} (${cleanEmail}) and verification email sent.`,
        };
      } catch (authErr) {
        const code = (authErr as { code?: string })?.code || '';
        if (code === 'auth/operation-not-allowed') {
          return {
            authCreated: false,
            notice: `${cleanEmail} is pre-approved as Teacher. Enable Email/Password in Firebase Console for password login, or ask them to sign in with Google.`,
          };
        }
        if (code === 'auth/email-already-in-use') {
          return {
            authCreated: false,
            notice: `${cleanEmail} is pre-approved as Teacher. Because an Auth account already exists, they can sign in directly to activate Teacher access.`,
          };
        }
        throw authErr;
      }
    }

    return {
      authCreated: false,
      notice: `${cleanEmail} has been pre-approved as a Teacher. When they sign in with Google or verified email, their Teacher dashboard unlocks automatically.`,
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('{')) throw error;
    handleFirestoreError(error, OperationType.WRITE, approvalPath);
  }
}

export async function adminRespondToTeacherRequest(params: {
  targetUid: string;
  email: string;
  fullName: string;
  approve: boolean;
  adminUid: string;
}): Promise<void> {
  if (params.approve) {
    await adminApproveTeacherAccount({
      email: params.email,
      fullName: params.fullName,
      adminUid: params.adminUid,
      existingUserUid: params.targetUid,
    });
  } else {
    await adminUpdateUserAccount(params.targetUid, {
      role: 'student',
      teacherRequestStatus: 'rejected',
    });
  }
}

export async function adminRevokeTeacherApproval(approvalId: string): Promise<void> {
  const path = `teacherApprovals/${approvalId}`;
  try {
    await updateDoc(doc(db, 'teacherApprovals', approvalId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createAcademicYear(params: {
  name: string;
  isCurrent: boolean;
  createdBy: string;
}): Promise<string> {
  const cleanName = params.name.trim().slice(0, 60);
  if (cleanName.length < 4) {
    throw new Error('Academic year label must be at least 4 characters (e.g., 2026-2027).');
  }
  const id = makeDocId('ay');
  const path = `academicYears/${id}`;
  try {
    await setDoc(doc(db, 'academicYears', id), {
      name: cleanName,
      isCurrent: params.isCurrent,
      status: 'published',
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAcademicYear(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'academicYears', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `academicYears/${id}`);
  }
}

export async function createClass(params: {
  name: string;
  section?: string;
  academicYear: string;
  classTeacherName?: string;
  description?: string;
  createdBy: string;
}): Promise<string> {
  const cleanName = params.name.trim().slice(0, 80);
  const cleanYear = params.academicYear.trim().slice(0, 40);
  if (cleanName.length < 2) {
    throw new Error('Class name must be at least 2 characters.');
  }
  if (cleanYear.length < 4) {
    throw new Error('Academic year must be at least 4 characters (e.g., 2026-2027).');
  }
  const id = makeDocId('cls');
  const path = `classes/${id}`;
  try {
    const payload: Record<string, unknown> = {
      name: cleanName,
      academicYear: cleanYear,
      status: 'published',
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.section?.trim()) payload.section = params.section.trim().slice(0, 40);
    if (params.classTeacherName?.trim()) payload.classTeacherName = params.classTeacherName.trim().slice(0, 100);
    if (params.description?.trim()) payload.description = params.description.trim().slice(0, 500);

    await setDoc(doc(db, 'classes', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteClass(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'classes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `classes/${id}`);
  }
}

export async function createSubject(params: {
  name: string;
  code: string;
  classId: string;
  className: string;
  teacherId: string;
  teacherName: string;
  description?: string;
}): Promise<string> {
  const cleanName = params.name.trim().slice(0, 100);
  const cleanCode = params.code.trim().toUpperCase().slice(0, 24);
  if (cleanName.length < 2) {
    throw new Error('Subject name must be at least 2 characters.');
  }
  if (cleanCode.length < 2) {
    throw new Error('Subject code must be at least 2 characters (e.g., MTH-101).');
  }
  const id = makeDocId('subj');
  const path = `subjects/${id}`;
  try {
    const payload: Record<string, unknown> = {
      name: cleanName,
      code: cleanCode,
      classId: params.classId,
      className: params.className.slice(0, 80),
      teacherId: params.teacherId,
      teacherName: params.teacherName.slice(0, 100),
      status: 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.description?.trim()) payload.description = params.description.trim().slice(0, 500);

    await setDoc(doc(db, 'subjects', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSubject(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'subjects', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `subjects/${id}`);
  }
}

export async function uploadPdfFileToServer(file: File): Promise<{ url: string; fileName: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in to upload PDF files.');
  const token = await user.getIdToken();

  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch('/api/materials/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'PDF upload failed.');
  }

  return { url: data.url, fileName: data.fileName };
}

export async function createMaterial(params: {
  title: string;
  description?: string;
  type: 'pdf' | 'video';
  url: string;
  fileName?: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  uploadedBy: string;
  uploaderName: string;
  status?: 'published' | 'draft';
}): Promise<string> {
  if (!isSafeHttpUrl(params.url)) {
    throw new Error('Please provide a valid http(s) URL or uploaded PDF path.');
  }
  const id = makeDocId('mat');
  const path = `materials/${id}`;
  try {
    const payload: Record<string, unknown> = {
      title: params.title.trim().slice(0, 140),
      type: params.type,
      url: params.url.trim().slice(0, 500),
      classId: params.classId,
      className: params.className.slice(0, 80),
      subjectId: params.subjectId,
      subjectName: params.subjectName.slice(0, 100),
      uploadedBy: params.uploadedBy,
      uploaderName: params.uploaderName.slice(0, 100),
      status: params.status === 'draft' ? 'draft' : 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.description?.trim()) payload.description = params.description.trim().slice(0, 800);
    if (params.fileName?.trim()) payload.fileName = params.fileName.trim().slice(0, 200);

    await setDoc(doc(db, 'materials', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMaterial(
  id: string,
  updates: {
    title?: string;
    description?: string;
    type?: 'pdf' | 'video';
    url?: string;
    fileName?: string;
    classId?: string;
    className?: string;
    subjectId?: string;
    subjectName?: string;
    status?: 'published' | 'draft';
  }
): Promise<void> {
  if (updates.url !== undefined && !isSafeHttpUrl(updates.url)) {
    throw new Error('Please provide a valid http(s) URL or uploaded PDF path.');
  }
  const path = `materials/${id}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 140);
    if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 800);
    if (updates.type !== undefined) payload.type = updates.type;
    if (updates.url !== undefined) payload.url = updates.url.trim().slice(0, 500);
    if (updates.fileName !== undefined) payload.fileName = updates.fileName.trim().slice(0, 200);
    if (updates.classId !== undefined) payload.classId = updates.classId;
    if (updates.className !== undefined) payload.className = updates.className.slice(0, 80);
    if (updates.subjectId !== undefined) payload.subjectId = updates.subjectId;
    if (updates.subjectName !== undefined) payload.subjectName = updates.subjectName.slice(0, 100);
    if (updates.status !== undefined) payload.status = updates.status;

    await updateDoc(doc(db, 'materials', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMaterial(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'materials', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `materials/${id}`);
  }
}

export function getMaterialDownloadFileName(material: StudyMaterial): string {
  const base = (material.fileName || material.title || 'study_notes')
    .replace(/[^a-zA-Z0-9._\- ]/g, '_')
    .trim();
  const clean = base.replace(/\.pdf$/i, '') || 'study_notes';
  return `${clean}.pdf`;
}

export async function fetchProtectedPdfBlobUrl(
  material: StudyMaterial,
  options?: { download?: boolean }
): Promise<{ blobUrl: string; fileName: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to view or download school PDF study notes.');
  }
  const token = await user.getIdToken();
  const fileName = getMaterialDownloadFileName(material);
  const sep = material.url.includes('?') ? '&' : '?';
  const reqUrl = `${material.url}${sep}materialId=${encodeURIComponent(material.id)}&name=${encodeURIComponent(fileName)}${options?.download ? '&download=1' : ''}`;

  const res = await fetch(reqUrl, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    let msg = 'Unable to load this PDF document.';
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData.error) msg = errData.error;
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(msg);
  }

  const blob = await res.blob();
  const pdfBlob = new Blob([blob], { type: 'application/pdf' });
  return {
    blobUrl: URL.createObjectURL(pdfBlob),
    fileName,
  };
}

export async function triggerMaterialPdfDownload(material: StudyMaterial): Promise<void> {
  if (!isSafeHttpUrl(material.url)) {
    throw new Error('Invalid material URL.');
  }
  const fileName = getMaterialDownloadFileName(material);

  if (material.url.startsWith('/api/materials/file/')) {
    const { blobUrl } = await fetchProtectedPdfBlobUrl(material, { download: true });
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    return;
  }

  const link = document.createElement('a');
  link.href = material.url;
  link.download = fileName;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function createAssignment(params: {
  title: string;
  instructions: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  dueDate: string;
  maxMarks: number;
  teacherId: string;
  teacherName: string;
}): Promise<string> {
  const cleanTitle = params.title.trim().slice(0, 140);
  const cleanInstructions = params.instructions.trim().slice(0, 2000);
  if (cleanTitle.length < 2) {
    throw new Error('Assignment title must be at least 2 characters.');
  }
  if (cleanInstructions.length < 4) {
    throw new Error('Assignment instructions must be at least 4 characters.');
  }
  const id = makeDocId('asg');
  const path = `assignments/${id}`;
  try {
    await setDoc(doc(db, 'assignments', id), {
      title: cleanTitle,
      instructions: cleanInstructions,
      classId: params.classId,
      className: params.className.slice(0, 80),
      subjectId: params.subjectId,
      subjectName: params.subjectName.slice(0, 100),
      dueDate: params.dueDate.trim().slice(0, 40),
      maxMarks: Math.max(1, Math.min(1000, Number(params.maxMarks) || 10)),
      teacherId: params.teacherId,
      teacherName: params.teacherName.slice(0, 100),
      status: 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAssignment(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'assignments', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `assignments/${id}`);
  }
}

export async function submitAssignment(params: {
  assignmentId: string;
  assignmentTitle: string;
  classId: string;
  studentId: string;
  studentName: string;
  answerText: string;
  attachmentUrl?: string;
}): Promise<string> {
  const cleanAnswer = params.answerText.trim().slice(0, 4000);
  if (!cleanAnswer) {
    throw new Error('Please enter your homework answer before submitting.');
  }
  if (params.attachmentUrl?.trim() && !isSafeHttpUrl(params.attachmentUrl)) {
    throw new Error('Attachment link must be a valid http(s) URL.');
  }
  const id = makeDocId('sub');
  const path = `submissions/${id}`;
  try {
    const payload: Record<string, unknown> = {
      assignmentId: params.assignmentId,
      assignmentTitle: params.assignmentTitle.slice(0, 140),
      classId: params.classId,
      studentId: params.studentId,
      studentName: params.studentName.slice(0, 100),
      answerText: cleanAnswer,
      status: 'submitted',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.attachmentUrl?.trim()) {
      payload.attachmentUrl = params.attachmentUrl.trim().slice(0, 500);
    }

    await setDoc(doc(db, 'submissions', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function gradeSubmission(params: {
  submissionId: string;
  grade: number;
  feedback: string;
}): Promise<void> {
  if (!Number.isFinite(params.grade) || params.grade < 0 || params.grade > 1000) {
    throw new Error('Grade marks must be between 0 and 1000.');
  }
  const path = `submissions/${params.submissionId}`;
  try {
    await updateDoc(doc(db, 'submissions', params.submissionId), {
      status: 'graded',
      grade: Math.max(0, Math.min(1000, params.grade)),
      feedback: params.feedback.trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createQuiz(params: {
  title: string;
  description?: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  durationMinutes: number;
  questions: QuizQuestion[];
  teacherId: string;
  teacherName: string;
}): Promise<string> {
  const cleanTitle = params.title.trim().slice(0, 140);
  if (cleanTitle.length < 2) {
    throw new Error('Quiz title must be at least 2 characters.');
  }
  if (params.questions.length === 0) {
    throw new Error('Please add at least one multiple-choice question.');
  }
  const id = makeDocId('quiz');
  const path = `quizzes/${id}`;
  try {
    const payload: Record<string, unknown> = {
      title: cleanTitle,
      classId: params.classId,
      className: params.className.slice(0, 80),
      subjectId: params.subjectId,
      subjectName: params.subjectName.slice(0, 100),
      durationMinutes: Math.max(1, Math.min(180, Number(params.durationMinutes) || 10)),
      questions: params.questions.slice(0, 30).map((q) => ({
        question: q.question.trim(),
        options: q.options.map((o) => o.trim()) as [string, string, string, string],
        correctIndex: q.correctIndex,
      })),
      teacherId: params.teacherId,
      teacherName: params.teacherName.slice(0, 100),
      status: 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.description?.trim()) payload.description = params.description.trim().slice(0, 500);

    await setDoc(doc(db, 'quizzes', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteQuiz(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'quizzes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `quizzes/${id}`);
  }
}

export async function submitQuizResult(params: {
  quiz: Quiz;
  studentId: string;
  studentName: string;
  answers: number[];
}): Promise<{ id: string; score: number; totalQuestions: number; percentage: number }> {
  const totalQuestions = params.quiz.questions.length;
  let score = 0;
  params.quiz.questions.forEach((q, idx) => {
    if (params.answers[idx] === q.correctIndex) score += 1;
  });
  const percentage = Math.round((score / Math.max(1, totalQuestions)) * 100);
  const id = makeDocId('qres');
  const path = `quizResults/${id}`;

  try {
    await setDoc(doc(db, 'quizResults', id), {
      quizId: params.quiz.id,
      quizTitle: params.quiz.title.slice(0, 140),
      classId: params.quiz.classId,
      subjectName: (params.quiz.subjectName || 'Subject').slice(0, 100),
      studentId: params.studentId,
      studentName: params.studentName.slice(0, 100),
      score,
      totalQuestions,
      percentage,
      answers: params.answers.map((a) => (typeof a === 'number' ? a : -1)),
      submittedAt: serverTimestamp(),
    });
    return { id, score, totalQuestions, percentage };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createAnnouncement(params: {
  title: string;
  body: string;
  category: 'General' | 'Academics' | 'Examinations' | 'Events';
  targetRole: 'all' | 'students' | 'teachers';
  authorId: string;
  authorName: string;
}): Promise<string> {
  const cleanTitle = params.title.trim().slice(0, 140);
  const cleanBody = params.body.trim().slice(0, 2000);
  if (cleanTitle.length < 2) {
    throw new Error('Announcement title must be at least 2 characters.');
  }
  if (cleanBody.length < 4) {
    throw new Error('Announcement message must be at least 4 characters.');
  }
  const id = makeDocId('ann');
  const path = `announcements/${id}`;
  try {
    await setDoc(doc(db, 'announcements', id), {
      title: cleanTitle,
      body: cleanBody,
      category: params.category,
      targetRole: params.targetRole,
      authorId: params.authorId,
      authorName: params.authorName.slice(0, 100),
      status: 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAnnouncement(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${id}`);
  }
}

export async function checkSeedStatus(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'seedState'));
    return snap.exists() && snap.data()?.seeded === true;
  } catch {
    return false;
  }
}

export async function seedInitialSchoolData(adminUid: string, adminName: string): Promise<void> {
  const alreadySeeded = await checkSeedStatus();
  if (alreadySeeded) return;

  try {
    // Batch 1: Academic Year & Classes
    const batch1 = writeBatch(db);
    batch1.set(doc(db, 'academicYears', 'ay_2026_2027'), {
      name: '2026-2027',
      isCurrent: true,
      status: 'published',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch1.set(doc(db, 'classes', 'cls_grade_9'), {
      name: 'Grade 9',
      section: 'Section A',
      academicYear: '2026-2027',
      classTeacherName: adminName,
      description: 'Secondary school foundation in Mathematics, Science, and Computing.',
      studentCount: 36,
      status: 'published',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch1.set(doc(db, 'classes', 'cls_grade_10'), {
      name: 'Grade 10',
      section: 'Section A',
      academicYear: '2026-2027',
      classTeacherName: adminName,
      description: 'Board preparation cohort with weekly assessments and lab notes.',
      studentCount: 40,
      status: 'published',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch1.commit();

    // Batch 2: Subjects (depend on classes)
    const batch2 = writeBatch(db);
    batch2.set(doc(db, 'subjects', 'subj_math_10'), {
      name: 'Mathematics',
      code: 'MTH-101',
      classId: 'cls_grade_10',
      className: 'Grade 10',
      teacherId: adminUid,
      teacherName: adminName,
      description: 'Trigonometry, quadratic equations, and coordinate geometry.',
      status: 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch2.set(doc(db, 'subjects', 'subj_sci_9'), {
      name: 'Integrated Science',
      code: 'SCI-901',
      classId: 'cls_grade_9',
      className: 'Grade 9',
      teacherId: adminUid,
      teacherName: adminName,
      description: 'Physics motion laws, chemical reactions, and cell biology.',
      status: 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch2.commit();

    // Batch 3: Materials, Assignments, Quizzes, Announcements & Sentinel
    const batch3 = writeBatch(db);
    batch3.set(doc(db, 'materials', 'mat_trig_intro'), {
      title: 'Trigonometry Core Formulas & Worked Examples',
      description: 'Concise study guide covering standard angle ratios and identities.',
      type: 'video',
      url: 'https://www.youtube.com/watch?v=IlNAJl36-10',
      classId: 'cls_grade_10',
      className: 'Grade 10',
      subjectId: 'subj_math_10',
      subjectName: 'Mathematics',
      uploadedBy: adminUid,
      uploaderName: adminName,
      status: 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch3.set(doc(db, 'assignments', 'asg_trig_sheet'), {
      title: 'Trigonometry Chapter 1 Practice Problems',
      instructions: 'Complete problems 1 to 5 and explain each step clearly in your submission.',
      classId: 'cls_grade_10',
      className: 'Grade 10',
      subjectId: 'subj_math_10',
      subjectName: 'Mathematics',
      dueDate: '2026-12-24',
      maxMarks: 25,
      teacherId: adminUid,
      teacherName: adminName,
      status: 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch3.set(doc(db, 'quizzes', 'quiz_math_basics'), {
      title: 'Grade 10 Mathematics Readiness Quiz',
      description: 'Short 3-question multiple-choice check on quadratic equations and trigonometry.',
      classId: 'cls_grade_10',
      className: 'Grade 10',
      subjectId: 'subj_math_10',
      subjectName: 'Mathematics',
      durationMinutes: 10,
      questions: DEMO_QUIZZES[0].questions,
      teacherId: adminUid,
      teacherName: adminName,
      status: 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch3.set(doc(db, 'announcements', 'ann_welcome_2026'), {
      title: 'Welcome to KB VIJAIN ACADEMY Online Portal (2026–2027)',
      body: 'Students and faculty can now access digital PDF notes, lesson videos, homework assignments, and online quizzes from any device.',
      category: 'General',
      targetRole: 'all',
      authorId: adminUid,
      authorName: adminName,
      status: 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch3.set(doc(db, 'meta', 'seedState'), {
      seeded: true,
      seededBy: adminUid,
      seededAt: serverTimestamp(),
    });
    await batch3.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/seedState');
  }
}
