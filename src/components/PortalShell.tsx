import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Lock, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fetchStudentOrTeacherPortalData } from '../services/academyService';
import type {
  AcademicYear,
  AcademyClass,
  Announcement,
  Assignment,
  PublicPage,
  Quiz,
  QuizResult,
  StudyMaterial,
  Subject,
  Submission,
  UserRole,
} from '../types/academy';
import { AdminDashboard } from './AdminDashboard';
import { SchoolLogo } from './SchoolLogo';
import { StudentDashboard } from './StudentDashboard';
import { TeacherDashboard } from './TeacherDashboard';

interface PortalShellProps {
  requestedPage: PublicPage;
  classes: AcademyClass[];
  subjects: Subject[];
  materials: StudyMaterial[];
  announcements: Announcement[];
  hasLiveData: boolean;
  onRefreshPublic: () => Promise<void>;
  onNavigate: (page: PublicPage) => void;
}

export function PortalShell({
  requestedPage,
  classes,
  subjects,
  materials,
  announcements,
  hasLiveData,
  onRefreshPublic,
  onNavigate,
}: PortalShellProps) {
  const { profile, loadingProfile, logout, refreshProfile } = useAuth();
  const [adminViewRole, setAdminViewRole] = useState<UserRole>('admin');
  const [loadingPortal, setLoadingPortal] = useState(true);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [quizResults, setQuizResults] = useState<QuizResult[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [hasLiveAssignments, setHasLiveAssignments] = useState(false);
  const [hasLiveQuizzes, setHasLiveQuizzes] = useState(false);

  const loadPortal = useCallback(async () => {
    if (!profile || profile.status !== 'active') return;
    setLoadingPortal(true);
    setPortalError(null);
    try {
      const data = await fetchStudentOrTeacherPortalData(profile.role, profile.uid);
      setAssignments(data.assignments);
      setSubmissions(data.submissions);
      setQuizzes(data.quizzes);
      setQuizResults(data.quizResults);
      setAcademicYears(data.academicYears);
      setHasLiveAssignments(data.hasLiveAssignments);
      setHasLiveQuizzes(data.hasLiveQuizzes);
    } catch (err) {
      console.error('Portal load error:', err);
      setPortalError('Unable to load your dashboard records right now. Please check your connection or permissions and try again.');
    } finally {
      setLoadingPortal(false);
    }
  }, [profile]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const handleFullRefresh = async () => {
    await refreshProfile();
    await Promise.all([onRefreshPublic(), loadPortal()]);
  };

  if (loadingProfile || !profile) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-800">Loading your KB VIJAIN ACADEMY Portal...</p>
          <p className="text-xs text-slate-500">Verifying role permissions and syncing records.</p>
        </div>
      </div>
    );
  }

  if (profile.status === 'inactive') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-red-200 rounded-xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-slate-900">Account Deactivated</h1>
          <p className="text-sm text-slate-600">
            Your KB VIJAIN ACADEMY account ({profile.email}) is currently inactive. Please contact
            the school administrator to restore access.
          </p>
          <button
            type="button"
            onClick={async () => {
              await logout();
              onNavigate('home');
            }}
            className="px-5 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const isAdminRouteDenied = requestedPage === 'admin-portal' && profile.role !== 'admin';
  const isTeacherRouteDenied = requestedPage === 'teacher-portal' && profile.role === 'student';
  const routeDenied = isAdminRouteDenied || isTeacherRouteDenied;

  const effectiveRole: UserRole =
    profile.role === 'admin'
      ? requestedPage === 'teacher-portal'
        ? 'teacher'
        : requestedPage === 'student-portal'
        ? 'student'
        : requestedPage === 'admin-portal'
        ? 'admin'
        : adminViewRole
      : profile.role;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Portal Header */}
      <div className="bg-gradient-to-r from-blue-900 via-blue-800 to-blue-700 text-white rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
          <SchoolLogo size="md" variant="white" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-blue-200 tracking-wide">
              KB VIJAIN ACADEMY · {profile.role === 'admin' ? 'Administrator' : profile.role === 'teacher' ? 'Teacher' : 'Student'} Portal
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5 truncate">
              Welcome, {profile.fullName}
            </h1>
            <p className="text-xs text-blue-100 mt-1 truncate">
              {profile.email} {profile.rollNumber ? `· Roll No: ${profile.rollNumber}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
          {profile.role === 'admin' && (
            <div className="inline-flex items-center gap-1 p-1 bg-blue-950/50 border border-blue-700/60 rounded-lg overflow-x-auto max-w-full">
              {(['admin', 'teacher', 'student'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setAdminViewRole(r);
                    if (requestedPage !== 'dashboard') {
                      onNavigate('dashboard');
                    }
                  }}
                  className={`px-3 min-h-[36px] text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    effectiveRole === r
                      ? 'bg-white text-blue-900 shadow-xs'
                      : 'text-blue-100 hover:text-white'
                  }`}
                >
                  {r} View
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleFullRefresh}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] bg-blue-800/80 border border-blue-600/60 text-white text-xs font-semibold rounded-lg hover:bg-blue-700 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>

            <button
              type="button"
              onClick={async () => {
                await logout();
                onNavigate('home');
              }}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] bg-white text-blue-900 text-xs font-semibold rounded-lg hover:bg-blue-50 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>

      {/* Teacher Application Approval Status Banner */}
      {profile.role === 'student' && profile.teacherRequestStatus === 'pending' && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-blue-950">
                Teacher Account Pending Administrator Approval
              </p>
              <p className="text-xs text-blue-900 mt-0.5 leading-relaxed">
                Only an Administrator can approve Teacher accounts. Until your request is approved,
                Teacher and Admin pages remain locked and your account only has Student view access.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleFullRefresh}
            className="px-4 min-h-[40px] bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 cursor-pointer shrink-0"
          >
            Check Approval Status
          </button>
        </div>
      )}

      {profile.role === 'student' && profile.teacherRequestStatus === 'rejected' && (
        <div className="bg-slate-100 border border-slate-300 rounded-xl p-4 text-xs text-slate-700">
          Your recent Teacher account request was declined by the Academy Administrator. Your account
          remains active with Student permissions.
        </div>
      )}

      {/* Strict Role-Based Access Guard */}
      {routeDenied ? (
        <div className="bg-white border border-red-200 rounded-2xl p-8 sm:p-10 text-center max-w-2xl mx-auto space-y-4">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-red-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Access Restricted ({isAdminRouteDenied ? 'Administrator Only' : 'Teacher Only'})
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isAdminRouteDenied
              ? `Your signed-in role is "${profile.role}". Students and Teachers are not permitted to access Administrator pages.`
              : profile.teacherRequestStatus === 'pending'
              ? 'Your Teacher application is currently pending Administrator approval. Students cannot access Teacher pages until approved by an Administrator.'
              : 'Your signed-in role is "student". Students are not permitted to access Teacher pages. Only an Administrator can create or approve Teacher accounts.'}
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="px-5 min-h-[42px] bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              Go to My {profile.role === 'teacher' ? 'Teacher' : 'Student'} Dashboard
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-5 min-h-[42px] bg-slate-100 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-200 cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </div>
      ) : loadingPortal ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Loading dashboard data...
        </div>
      ) : portalError ? (
        <div className="bg-white border border-red-200 rounded-xl p-8 text-center space-y-4">
          <p className="text-sm font-semibold text-red-800">{portalError}</p>
          <button
            type="button"
            onClick={handleFullRefresh}
            className="px-4 min-h-[40px] bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 cursor-pointer"
          >
            Try Again
          </button>
        </div>
      ) : effectiveRole === 'admin' ? (
        <AdminDashboard
          profile={profile}
          academicYears={academicYears}
          classes={classes}
          subjects={subjects}
          materials={materials}
          assignments={assignments}
          submissions={submissions}
          quizzes={quizzes}
          quizResults={quizResults}
          announcements={announcements}
          hasLiveData={hasLiveData}
          hasLiveAssignments={hasLiveAssignments}
          hasLiveQuizzes={hasLiveQuizzes}
          onRefresh={handleFullRefresh}
        />
      ) : effectiveRole === 'teacher' ? (
        <TeacherDashboard
          profile={profile}
          classes={classes}
          subjects={subjects}
          materials={materials}
          assignments={assignments}
          submissions={submissions}
          quizzes={quizzes}
          quizResults={quizResults}
          announcements={announcements}
          hasLiveData={hasLiveData}
          hasLiveAssignments={hasLiveAssignments}
          hasLiveQuizzes={hasLiveQuizzes}
          onRefresh={handleFullRefresh}
        />
      ) : (
        <StudentDashboard
          profile={profile}
          classes={classes}
          subjects={subjects}
          materials={materials}
          assignments={assignments}
          submissions={submissions}
          quizzes={quizzes}
          quizResults={quizResults}
          announcements={announcements}
          hasLiveAssignments={hasLiveAssignments}
          hasLiveQuizzes={hasLiveQuizzes}
          onRefresh={handleFullRefresh}
        />
      )}
    </div>
  );
}
