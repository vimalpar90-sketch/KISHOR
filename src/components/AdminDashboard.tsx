import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Database,
  Download,
  Eye,
  Mail,
  Play,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { auth, emailToApprovalId } from '../lib/firebase';
import {
  adminApproveTeacherAccount,
  adminRespondToTeacherRequest,
  adminRevokeTeacherApproval,
  adminUpdateUserAccount,
  checkSeedStatus,
  createAcademicYear,
  deleteAcademicYear,
  deleteAnnouncement,
  deleteMaterial,
  fetchAllUsersForAdmin,
  fetchTeacherApprovalsForAdmin,
  seedInitialSchoolData,
  triggerMaterialPdfDownload,
  updateMaterial,
} from '../services/academyService';
import type {
  AcademicYear,
  AcademyClass,
  AccountStatus,
  Announcement,
  Assignment,
  Quiz,
  QuizResult,
  StudyMaterial,
  Subject,
  Submission,
  TeacherApproval,
  UserProfile,
  UserRole,
} from '../types/academy';
import { MaterialViewerModal } from './MaterialViewerModal';
import { TeacherDashboard } from './TeacherDashboard';

interface AdminDashboardProps {
  profile: UserProfile;
  academicYears: AcademicYear[];
  classes: AcademyClass[];
  subjects: Subject[];
  materials: StudyMaterial[];
  assignments: Assignment[];
  submissions: Submission[];
  quizzes: Quiz[];
  quizResults: QuizResult[];
  announcements: Announcement[];
  hasLiveData: boolean;
  hasLiveAssignments?: boolean;
  hasLiveQuizzes?: boolean;
  onRefresh: () => Promise<void>;
}

type AdminTab = 'users' | 'academics' | 'materials_notices' | 'reports' | 'teaching_tools';

interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  createdAt: string;
}

export function AdminDashboard({
  profile,
  academicYears,
  classes,
  subjects,
  materials,
  assignments,
  submissions,
  quizzes,
  quizResults,
  announcements,
  hasLiveData,
  hasLiveAssignments,
  hasLiveQuizzes,
  onRefresh,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [teacherApprovals, setTeacherApprovals] = useState<TeacherApproval[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [isSeeded, setIsSeeded] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [yearName, setYearName] = useState('2027-2028');
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const [previewMaterial, setPreviewMaterial] = useState<StudyMaterial | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Admin Create / Pre-Approve Teacher Account form
  const [teacherForm, setTeacherForm] = useState({
    fullName: '',
    email: '',
    department: '',
    password: '',
  });
  const [provisioningTeacher, setProvisioningTeacher] = useState(false);

  const loadAdminData = async () => {
    setLoadingUsers(true);
    try {
      const [userList, seededState, approvalsList] = await Promise.all([
        fetchAllUsersForAdmin(),
        checkSeedStatus(),
        fetchTeacherApprovalsForAdmin(),
      ]);
      setUsers(userList);
      setIsSeeded(seededState);
      setTeacherApprovals(approvalsList);

      if (auth.currentUser) {
        const token = await auth.currentUser.getIdToken();
        const res = await fetch('/api/contact', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setInquiries(data.inquiries || []);
        }
      }
    } catch (err) {
      console.error('Admin load error:', err);
      setBanner({
        type: 'error',
        text: 'Unable to load user directory or teacher approval records. Please refresh and check permissions.',
      });
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const pendingTeacherRequests = useMemo(
    () => users.filter((u) => u.role === 'student' && u.teacherRequestStatus === 'pending'),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const matchRole = roleFilter === 'all' || u.role === roleFilter;
      const matchQ =
        !q ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q);
      return matchRole && matchQ;
    });
  }, [users, userSearch, roleFilter]);

  const counts = useMemo(() => {
    const students = users.filter((u) => u.role === 'student').length;
    const teachers = users.filter((u) => u.role === 'teacher').length;
    const admins = users.filter((u) => u.role === 'admin').length;
    const avgQuiz =
      quizResults.length > 0
        ? Math.round(quizResults.reduce((s, r) => s + r.percentage, 0) / quizResults.length)
        : 0;
    return { students, teachers, admins, avgQuiz };
  }, [users, quizResults]);

  const handleSeedDemo = async () => {
    setSeeding(true);
    setBanner(null);
    try {
      await seedInitialSchoolData(profile.uid, profile.fullName);
      setIsSeeded(true);
      setBanner({
        type: 'success',
        text: 'Sample KB VIJAIN ACADEMY classes, subjects, material, assignment, quiz, and announcement have been loaded into Firestore.',
      });
      await onRefresh();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to seed sample data.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleRoleChange = async (targetUid: string, role: UserRole) => {
    const targetUser = users.find((u) => u.uid === targetUid);
    try {
      await adminUpdateUserAccount(targetUid, {
        role,
        teacherRequestStatus: role === 'teacher' ? 'approved' : 'none',
      });
      if (role !== 'teacher' && targetUser?.email) {
        const approvalId = emailToApprovalId(targetUser.email);
        const matchingApproval = teacherApprovals.find((a) => a.id === approvalId && a.status === 'approved');
        if (matchingApproval) {
          await adminRevokeTeacherApproval(approvalId);
        }
      }
      setBanner({ type: 'success', text: 'User role updated.' });
      await loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update role.',
      });
    }
  };

  const handleStatusToggle = async (targetUid: string, current: AccountStatus) => {
    const next: AccountStatus = current === 'active' ? 'inactive' : 'active';
    try {
      await adminUpdateUserAccount(targetUid, { status: next });
      setBanner({
        type: 'success',
        text: `Account ${next === 'active' ? 'activated' : 'deactivated'}.`,
      });
      await loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update account status.',
      });
    }
  };

  const handleUserClassChange = async (targetUid: string, classId: string) => {
    try {
      await adminUpdateUserAccount(targetUid, { classId });
      setBanner({ type: 'success', text: 'Assigned class updated.' });
      await loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update assigned class.',
      });
    }
  };

  const handleTeacherRequestAction = async (u: UserProfile, approve: boolean) => {
    setBanner(null);
    try {
      await adminRespondToTeacherRequest({
        targetUid: u.uid,
        email: u.email,
        fullName: u.fullName,
        approve,
        adminUid: profile.uid,
      });
      setBanner({
        type: 'success',
        text: approve
          ? `${u.fullName} has been approved as a Teacher.`
          : `Teacher request for ${u.fullName} was declined.`,
      });
      await loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update teacher request.',
      });
    }
  };

  const handleCreateOrApproveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setProvisioningTeacher(true);
    try {
      const existingMatch = users.find(
        (u) => u.email.trim().toLowerCase() === teacherForm.email.trim().toLowerCase()
      );
      const result = await adminApproveTeacherAccount({
        email: teacherForm.email,
        fullName: teacherForm.fullName,
        department: teacherForm.department,
        password: teacherForm.password.trim() || undefined,
        adminUid: profile.uid,
        existingUserUid: existingMatch?.uid,
      });
      setTeacherForm({
        fullName: '',
        email: '',
        department: '',
        password: '',
      });
      setBanner({ type: 'success', text: result.notice });
      await loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not create or approve teacher account.',
      });
    } finally {
      setProvisioningTeacher(false);
    }
  };

  const handleRevokeApproval = async (approvalId: string) => {
    setBanner(null);
    try {
      await adminRevokeTeacherApproval(approvalId);
      setBanner({ type: 'success', text: 'Teacher pre-approval revoked.' });
      await loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not revoke teacher approval.',
      });
    }
  };

  const handleAddYear = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAcademicYear({ name: yearName, isCurrent: true, createdBy: profile.uid });
      setYearName('');
      setBanner({ type: 'success', text: 'Academic year added.' });
      await onRefresh();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to add academic year.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Registered Students</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {counts.students}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Faculty & Admins</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {counts.teachers + counts.admins}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Classes & Subjects</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {classes.length} · {subjects.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Materials & Notices</p>
          <p className="font-mono text-2xl font-bold text-blue-700 mt-1 tabular-nums">
            {materials.length} · {announcements.length}
          </p>
        </div>
      </div>

      {/* Guarded Demo Seed Action for First Run */}
      {!isSeeded && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-blue-950 flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-700" />
              Initialize KB VIJAIN ACADEMY Starter Data
            </h2>
            <p className="text-xs text-blue-900">
              Load starter classes (Grade 9 & 10), subjects, study material, homework assignment,
              MCQ quiz, and welcome announcement into Firestore in one click.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedDemo}
            className="px-4 py-2.5 bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer shrink-0"
          >
            {seeding ? 'Loading Data...' : 'Load Sample School Data'}
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-nowrap overflow-x-auto gap-1 p-1 bg-slate-200/70 rounded-lg max-w-full sm:w-fit">
        {(
          [
            { id: 'users', label: 'Users & Roles' },
            { id: 'academics', label: 'Academic Years' },
            { id: 'materials_notices', label: 'Review Materials & Notices' },
            { id: 'reports', label: 'Reports & Inquiries' },
            { id: 'teaching_tools', label: 'Manage Classes & Content' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 min-h-[40px] text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'bg-white text-blue-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-lg border text-sm flex items-center justify-between ${
            banner.type === 'success'
              ? 'bg-blue-50 border-blue-200 text-blue-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-xs font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-6">
          {pendingTeacherRequests.length > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-blue-950 flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-blue-700" />
                  Pending Teacher Account Approvals ({pendingTeacherRequests.length})
                </h2>
              </div>
              <div className="divide-y divide-blue-200/70">
                {pendingTeacherRequests.map((reqUser) => (
                  <div
                    key={reqUser.uid}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{reqUser.fullName}</p>
                      <p className="text-xs text-slate-600">{reqUser.email}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTeacherRequestAction(reqUser, true)}
                        className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve Teacher
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTeacherRequestAction(reqUser, false)}
                        className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-700" />
                User Accounts & Permissions
              </h2>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1 sm:flex-none">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search user..."
                    className="w-full sm:w-44 pl-9 pr-3 min-h-[38px] text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
                  className="px-2.5 min-h-[38px] text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Roles</option>
                  <option value="student">Students</option>
                  <option value="teacher">Teachers</option>
                  <option value="admin">Admins</option>
                </select>
              </div>
            </div>

            {loadingUsers ? (
              <div className="py-8 text-center text-xs text-slate-500">Loading registered accounts...</div>
            ) : filteredUsers.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No user accounts matched your filter.
              </div>
            ) : (
              <>
                {/* Mobile Stacked User Cards */}
                <div className="md:hidden divide-y divide-slate-100">
                  {filteredUsers.map((u) => (
                    <div key={u.uid} className="py-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">{u.fullName}</p>
                          <p className="text-xs text-slate-500 truncate">{u.email}</p>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            u.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {u.status === 'active' ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                          value={u.role}
                          disabled={u.uid === profile.uid}
                          onChange={(e) => handleRoleChange(u.uid, e.target.value as UserRole)}
                          aria-label={`Role for ${u.fullName}`}
                          className="flex-1 min-w-[110px] px-3 min-h-[38px] text-xs font-semibold border border-slate-300 rounded-lg bg-white disabled:opacity-60"
                        >
                          <option value="student">Student</option>
                          <option value="teacher">Teacher</option>
                          <option value="admin">Admin</option>
                        </select>
                        {u.role === 'student' && (
                          <select
                            value={u.classId || ''}
                            onChange={(e) => handleUserClassChange(u.uid, e.target.value)}
                            aria-label={`Assigned class for ${u.fullName}`}
                            className="flex-1 min-w-[120px] px-2.5 min-h-[38px] text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="">All Classes</option>
                            {classes.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                        )}
                        {u.uid !== profile.uid ? (
                          <button
                            type="button"
                            onClick={() => handleStatusToggle(u.uid, u.status)}
                            className="px-3.5 min-h-[38px] bg-slate-100 text-blue-800 text-xs font-semibold rounded-lg hover:bg-slate-200 cursor-pointer shrink-0"
                          >
                            {u.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 px-2">Current Admin</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2.5 pr-3 font-semibold">Name & Email</th>
                        <th className="py-2.5 pr-3 font-semibold">Role</th>
                        <th className="py-2.5 pr-3 font-semibold">Class</th>
                        <th className="py-2.5 pr-3 font-semibold">Status</th>
                        <th className="py-2.5 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUsers.map((u) => (
                        <tr key={u.uid}>
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-slate-900">{u.fullName}</p>
                            <p className="text-slate-500">{u.email}</p>
                          </td>
                          <td className="py-3 pr-3">
                            <select
                              value={u.role}
                              disabled={u.uid === profile.uid}
                              onChange={(e) => handleRoleChange(u.uid, e.target.value as UserRole)}
                              aria-label={`Role for ${u.fullName}`}
                              className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white disabled:opacity-60"
                            >
                              <option value="student">Student</option>
                              <option value="teacher">Teacher</option>
                              <option value="admin">Admin</option>
                            </select>
                          </td>
                          <td className="py-3 pr-3">
                            {u.role === 'student' ? (
                              <select
                                value={u.classId || ''}
                                onChange={(e) => handleUserClassChange(u.uid, e.target.value)}
                                aria-label={`Assigned class for ${u.fullName}`}
                                className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white max-w-[130px]"
                              >
                                <option value="">All Classes</option>
                                {classes.map((c) => (
                                  <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 pr-3">
                            <span
                              className={`font-semibold ${
                                u.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {u.status === 'active' ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            {u.uid !== profile.uid ? (
                              <button
                                type="button"
                                onClick={() => handleStatusToggle(u.uid, u.status)}
                                className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                              >
                                {u.status === 'active' ? 'Deactivate' : 'Activate'}
                              </button>
                            ) : (
                              <span className="text-slate-400">Current Admin</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          <div className="lg:col-span-4 space-y-6">
            <form onSubmit={handleCreateOrApproveTeacher} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-blue-700" />
                Create or Pre-Approve Teacher
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Only an Administrator can create or approve Teacher accounts. Enter a teacher&apos;s
                email to pre-approve them for Google/Email login, or add an optional password to
                create their login right away.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="adm-t-name">
                  Full Name
                </label>
                <input
                  id="adm-t-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={teacherForm.fullName}
                  onChange={(e) => setTeacherForm((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="e.g., Prof. Kavita Verma"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="adm-t-email">
                  Teacher Email
                </label>
                <input
                  id="adm-t-email"
                  type="email"
                  required
                  maxLength={160}
                  value={teacherForm.email}
                  onChange={(e) => setTeacherForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="teacher@example.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="adm-t-dept">
                  Department / Subject (Optional)
                </label>
                <input
                  id="adm-t-dept"
                  type="text"
                  maxLength={80}
                  value={teacherForm.department}
                  onChange={(e) => setTeacherForm((p) => ({ ...p, department: e.target.value }))}
                  placeholder="e.g., Mathematics"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="adm-t-pass">
                  Temporary Password (Optional)
                </label>
                <input
                  id="adm-t-pass"
                  type="password"
                  minLength={6}
                  value={teacherForm.password}
                  onChange={(e) => setTeacherForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="Leave blank for Google Sign-In"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={provisioningTeacher}
                className="w-full px-4 min-h-[42px] bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {provisioningTeacher ? 'Saving...' : 'Create / Approve Teacher'}
              </button>
            </form>

            {teacherApprovals.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Pre-Approved Teacher Emails
                </h3>
                <div className="divide-y divide-slate-100">
                  {teacherApprovals.map((appItem) => (
                    <div key={appItem.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{appItem.fullName}</p>
                        <p className="text-slate-500 truncate">{appItem.email}</p>
                        <p className="text-slate-500 capitalize">
                          Status: {appItem.status}{appItem.department ? ` · ${appItem.department}` : ''}
                        </p>
                      </div>
                      {appItem.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleRevokeApproval(appItem.id)}
                          className="text-red-600 font-semibold hover:underline cursor-pointer shrink-0"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {tab === 'academics' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleAddYear} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-blue-700" />
              Manage Academic Years
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Academic Year Label</label>
              <input
                type="text"
                required
                minLength={4}
                maxLength={60}
                value={yearName}
                onChange={(e) => setYearName(e.target.value)}
                placeholder="2026-2027"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              Add Academic Year
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900">Configured Years</h3>
            {academicYears.length === 0 ? (
              <p className="text-xs text-slate-500">No academic years created yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {academicYears.map((y) => (
                  <div key={y.id} className="py-3 flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-slate-900">
                      {y.name} {y.isCurrent ? '· Current' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        setBanner(null);
                        try {
                          await deleteAcademicYear(y.id);
                          setBanner({ type: 'success', text: 'Academic year removed.' });
                          await onRefresh();
                        } catch (err) {
                          setBanner({
                            type: 'error',
                            text: err instanceof Error ? err.message : 'Failed to delete academic year.',
                          });
                        }
                      }}
                      className="text-red-600 hover:text-red-800 p-1.5 cursor-pointer"
                      aria-label={`Delete ${y.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'materials_notices' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <MaterialViewerModal
            material={previewMaterial}
            isSignedIn={true}
            onClose={() => setPreviewMaterial(null)}
          />
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">Review Uploaded Study Materials</h2>
            <div className="divide-y divide-slate-100">
              {materials.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No study materials uploaded yet.</p>
              ) : (
                materials.map((m) => (
                  <div key={m.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{m.title}</p>
                      <p className="text-xs text-slate-500">
                        {m.type.toUpperCase()} · {m.className} · {m.subjectName} · {m.status === 'published' ? 'Published' : 'Draft'} · By {m.uploaderName}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewMaterial(m)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 text-blue-800 text-xs font-semibold rounded-md hover:bg-blue-100 cursor-pointer"
                      >
                        {m.type === 'pdf' ? <Eye className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {m.type === 'pdf' ? 'View' : 'Watch'}
                      </button>
                      {m.type === 'pdf' && (
                        <button
                          type="button"
                          onClick={async () => {
                            setBanner(null);
                            try {
                              await triggerMaterialPdfDownload(m);
                            } catch (err) {
                              setBanner({
                                type: 'error',
                                text: err instanceof Error ? err.message : 'Unable to download PDF.',
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 min-h-[34px] bg-slate-100 text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-200 cursor-pointer"
                          aria-label={`Download ${m.title}`}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {hasLiveData && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              setBanner(null);
                              try {
                                await updateMaterial(m.id, {
                                  status: m.status === 'published' ? 'draft' : 'published',
                                });
                                setBanner({ type: 'success', text: 'Material visibility updated.' });
                                await onRefresh();
                              } catch (err) {
                                setBanner({
                                  type: 'error',
                                  text: err instanceof Error ? err.message : 'Failed to update material visibility.',
                                });
                              }
                            }}
                            className="px-2.5 min-h-[34px] border border-slate-300 text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
                          >
                            {m.status === 'published' ? 'Set Draft' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              setBanner(null);
                              try {
                                await deleteMaterial(m.id);
                                setBanner({ type: 'success', text: 'Material deleted.' });
                                await onRefresh();
                              } catch (err) {
                                setBanner({
                                  type: 'error',
                                  text: err instanceof Error ? err.message : 'Failed to delete material.',
                                });
                              }
                            }}
                            className="text-red-600 hover:text-red-800 p-1.5 cursor-pointer"
                            aria-label={`Remove ${m.title}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">Manage Announcements</h2>
            {announcements.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No announcements posted yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {announcements.map((a) => (
                  <div key={a.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{a.title}</p>
                      <p className="text-xs text-slate-500">
                        {a.category} · Target: {a.targetRole} · By {a.authorName}
                      </p>
                    </div>
                    {hasLiveData && (
                      <button
                        type="button"
                        onClick={async () => {
                          setBanner(null);
                          try {
                            await deleteAnnouncement(a.id);
                            setBanner({ type: 'success', text: 'Announcement deleted.' });
                            await onRefresh();
                          } catch (err) {
                            setBanner({
                              type: 'error',
                              text: err instanceof Error ? err.message : 'Failed to delete announcement.',
                            });
                          }
                        }}
                        className="text-red-600 hover:text-red-800 p-1.5 cursor-pointer shrink-0"
                        aria-label={`Remove ${a.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-blue-700" />
              Academy Summary Report
            </h2>
            <div className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Total Student Accounts</span>
                <span className="font-mono font-bold tabular-nums">{counts.students}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Total Teacher Accounts</span>
                <span className="font-mono font-bold tabular-nums">{counts.teachers}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Total Administrator Accounts</span>
                <span className="font-mono font-bold tabular-nums">{counts.admins}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Homework Submissions</span>
                <span className="font-mono font-bold tabular-nums">{submissions.length}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">Quiz Attempts</span>
                <span className="font-mono font-bold tabular-nums">{quizResults.length}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-slate-600">School-Wide Quiz Average</span>
                <span className="font-mono font-bold text-blue-800 tabular-nums">{counts.avgQuiz}%</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Mail className="w-5 h-5 text-blue-700" />
              Contact Office Inquiries
            </h2>
            {inquiries.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No contact inquiries submitted yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {inquiries.map((inq) => (
                  <div key={inq.id} className="py-3 space-y-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {inq.subject} · {inq.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {inq.email} {inq.phone ? `· ${inq.phone}` : ''}
                    </p>
                    <p className="text-xs text-slate-700 mt-1">{inq.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'teaching_tools' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Shield className="w-4 h-4 text-blue-700" />
            <span>Administrator Content Management (Classes, Subjects, Study Materials, Quizzes & Notices)</span>
          </div>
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
            onRefresh={onRefresh}
          />
        </div>
      )}
    </div>
  );
}
