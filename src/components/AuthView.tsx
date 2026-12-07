import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  LogIn,
  MailCheck,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AcademyClass, PublicPage } from '../types/academy';
import { SchoolLogo } from './SchoolLogo';

interface AuthViewProps {
  classes: AcademyClass[];
  intendedPortal?: PublicPage;
  onNavigate: (page: PublicPage) => void;
}

export function AuthView({ classes, intendedPortal, onNavigate }: AuthViewProps) {
  const {
    firebaseUser,
    profile,
    needsVerification,
    authError,
    clearAuthError,
    loginWithGoogle,
    loginWithEmail,
    registerStudent,
    resendVerification,
    refreshVerificationStatus,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register' | 'teacher_apply'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [classId, setClassId] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  if (firebaseUser && profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <CheckCircle2 className="w-10 h-10 text-blue-700 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Signed in as {profile.fullName}
          </h1>
          <p className="text-sm text-slate-600">
            {profile.email} · Role: <span className="font-semibold capitalize">{profile.role}</span>
          </p>
          <div className="pt-4 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="px-5 py-2.5 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
            >
              Go to My Dashboard
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-5 py-2.5 bg-slate-100 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (firebaseUser && needsVerification) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-5">
          <div className="flex items-center gap-3 text-blue-700">
            <MailCheck className="w-7 h-7 shrink-0" />
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Verify Your Email Address
            </h1>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            We sent a verification link to <strong className="text-slate-900">{firebaseUser.email}</strong>.
            Please open your inbox, click the verification link, and then select{' '}
            <strong>I&apos;ve Verified My Email</strong> below to unlock your Student Portal.
          </p>

          {authError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          {infoNotice && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-900">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{infoNotice}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={refreshVerificationStatus}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              I&apos;ve Verified My Email
            </button>
            <button
              type="button"
              onClick={async () => {
                setInfoNotice(null);
                clearAuthError();
                try {
                  await resendVerification();
                  setInfoNotice('Verification email sent again. Please check your inbox and spam folder.');
                } catch {
                  // Error surfaced via authError
                }
              }}
              className="px-4 py-2.5 bg-slate-100 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Resend Email
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2.5 text-slate-600 text-sm font-medium hover:text-slate-900 cursor-pointer"
            >
              Use Another Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleGoogleSignIn = async () => {
    clearAuthError();
    setInfoNotice(null);
    setSubmitting(true);
    try {
      await loginWithGoogle(mode === 'teacher_apply' ? 'teacher' : 'student');
      onNavigate('dashboard');
    } catch {
      // Error surfaced via authError
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAuthError();
    setInfoNotice(null);

    if (!email.trim() || !password) return;
    if ((mode === 'register' || mode === 'teacher_apply') && fullName.trim().length < 2) return;

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
        onNavigate('dashboard');
      } else if (mode === 'register') {
        await registerStudent({
          fullName,
          email,
          password,
          classId,
          rollNumber,
          phone,
          requestedRole: 'student',
        });
      } else {
        await registerStudent({
          fullName,
          email,
          password,
          phone,
          requestedRole: 'teacher',
        });
      }
    } catch {
      // Error surfaced via authError
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Guidance Column */}
        <div className="lg:col-span-5 space-y-6">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <SchoolLogo size="md" variant="blue" />
              <div>
                <p className="font-display text-sm font-bold text-blue-900 tracking-wide">
                  KB VIJAIN ACADEMY
                </p>
                <p className="text-xs text-slate-500">Official School Portal</p>
              </div>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              Sign in to your Student, Teacher, or Admin Dashboard
            </h1>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              Use your Google account for instant verified sign-in, or register as a student with
              your email address.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">How Portal Roles Work</h2>
            <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
              <div>
                <p className="font-semibold text-slate-900">Students</p>
                <p>New accounts automatically start as Students with access to classes, PDF notes, videos, homework, and MCQ quizzes.</p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <p className="font-semibold text-slate-900">Teachers</p>
                <p>Apply under the Teacher Application tab or sign in with an Administrator pre-approved email. Only an Administrator can approve or create Teacher accounts.</p>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <p className="font-semibold text-slate-900">Administrator</p>
                <p>The primary Academy administrator account unlocks full school management automatically upon verified sign-in.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          {(intendedPortal === 'teacher-portal' || intendedPortal === 'admin-portal') && (
            <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
              {intendedPortal === 'admin-portal'
                ? 'Administrator access requires signing in with an authorized Administrator account.'
                : 'Teacher Portal access requires a Teacher account created or approved by an Administrator.'}
            </div>
          )}

          {/* Segmented Mode Toggle */}
          <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setInfoNotice(null);
                clearAuthError();
              }}
              className={`py-2.5 px-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setInfoNotice(null);
                clearAuthError();
              }}
              className={`py-2.5 px-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Student Sign-Up
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('teacher_apply');
                setInfoNotice(null);
                clearAuthError();
              }}
              className={`py-2.5 px-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'teacher_apply'
                  ? 'bg-white text-blue-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Teacher Apply
            </button>
          </div>

          {mode === 'teacher_apply' && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
              Submit a Teacher account application below. Your request stays in{' '}
              <strong>Pending Approval</strong> until an Administrator approves your Teacher role.
              You will not have access to Teacher or Admin pages prior to approval.
            </div>
          )}

          {authError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          {/* One-Click Google Sign-In */}
          <div>
            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleSignIn}
              className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-blue-700" />
              {mode === 'teacher_apply'
                ? 'Apply for Teacher Account with Google'
                : 'Continue with Google (Instant Verified Sign-In)'}
            </button>
          </div>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink-0 px-3 text-xs text-slate-400">or use email and password</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {(mode === 'register' || mode === 'teacher_apply') && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="reg-name">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={mode === 'teacher_apply' ? 'e.g., Prof. Kavita Verma' : 'e.g., Aarav Patel'}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>

                {mode === 'register' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="reg-class">
                        Class / Grade (Optional)
                      </label>
                      <select
                        id="reg-class"
                        value={classId}
                        onChange={(e) => setClassId(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        <option value="">Select Class</option>
                        {classes.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.name} {cls.section ? `(${cls.section})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="reg-roll">
                        Roll Number (Optional)
                      </label>
                      <input
                        id="reg-roll"
                        type="text"
                        maxLength={32}
                        value={rollNumber}
                        onChange={(e) => setRollNumber(e.target.value)}
                        placeholder="e.g., 10A-04"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="reg-phone">
                    Phone Number (Optional)
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    maxLength={32}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="auth-email">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                maxLength={160}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="auth-password">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign In to Portal'
                : mode === 'teacher_apply'
                ? 'Submit Teacher Application'
                : 'Create Student Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
