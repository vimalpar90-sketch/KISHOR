import React, { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  Play,
  Search,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  submitAssignment,
  submitQuizResult,
  triggerMaterialPdfDownload,
} from '../services/academyService';
import { MaterialViewerModal } from './MaterialViewerModal';
import type {
  AcademyClass,
  Announcement,
  Assignment,
  Quiz,
  QuizResult,
  StudyMaterial,
  Subject,
  Submission,
  UserProfile,
} from '../types/academy';

interface StudentDashboardProps {
  profile: UserProfile;
  classes: AcademyClass[];
  subjects: Subject[];
  materials: StudyMaterial[];
  assignments: Assignment[];
  submissions: Submission[];
  quizzes: Quiz[];
  quizResults: QuizResult[];
  announcements: Announcement[];
  hasLiveAssignments: boolean;
  hasLiveQuizzes: boolean;
  onRefresh: () => Promise<void>;
}

type StudentTab = 'overview' | 'materials' | 'assignments' | 'quizzes' | 'announcements';

export function StudentDashboard({
  profile,
  classes,
  subjects,
  materials,
  assignments,
  submissions,
  quizzes,
  quizResults,
  announcements,
  hasLiveAssignments,
  hasLiveQuizzes,
  onRefresh,
}: StudentDashboardProps) {
  const { updateOwnProfile } = useAuth();
  const [tab, setTab] = useState<StudentTab>('overview');
  const [materialSearch, setMaterialSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [materialTypeFilter, setMaterialTypeFilter] = useState<'all' | 'pdf' | 'video'>('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [activeMedia, setActiveMedia] = useState<StudyMaterial | null>(null);

  // Assignment submission state
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [submittingWork, setSubmittingWork] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Quiz runner state
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<number[]>([]);
  const [quizSubmitting, setQuizSubmitting] = useState(false);
  const [lastQuizOutcome, setLastQuizOutcome] = useState<{
    quizTitle: string;
    score: number;
    total: number;
    percentage: number;
    isDemo: boolean;
  } | null>(null);

  // Class enrollment selector
  const [updatingClass, setUpdatingClass] = useState(false);

  const enrolledClass = useMemo(
    () => (profile.classId ? classes.find((c) => c.id === profile.classId) || null : null),
    [classes, profile.classId]
  );

  const effectiveClassScope = enrolledClass ? enrolledClass.id : classFilter;

  const mySubjects = useMemo(() => {
    if (effectiveClassScope && effectiveClassScope !== 'all') {
      return subjects.filter((s) => s.classId === effectiveClassScope);
    }
    return subjects;
  }, [subjects, effectiveClassScope]);

  const myAssignments = useMemo(() => {
    if (enrolledClass) {
      return assignments.filter((a) => a.classId === enrolledClass.id);
    }
    return assignments;
  }, [assignments, enrolledClass]);

  const myQuizzes = useMemo(() => {
    if (enrolledClass) {
      return quizzes.filter((q) => q.classId === enrolledClass.id);
    }
    return quizzes;
  }, [quizzes, enrolledClass]);

  const submittedVisibleCount = useMemo(() => {
    return myAssignments.filter((a) => submissions.some((s) => s.assignmentId === a.id)).length;
  }, [myAssignments, submissions]);

  const permittedMaterials = useMemo(() => {
    return materials.filter((m) => {
      if (m.status !== 'published') return false;
      if (enrolledClass) {
        return m.classId === enrolledClass.id;
      }
      return true;
    });
  }, [materials, enrolledClass]);

  const filteredMaterials = useMemo(() => {
    const q = materialSearch.trim().toLowerCase();
    return permittedMaterials.filter((m) => {
      const matchClass = enrolledClass
        ? m.classId === enrolledClass.id
        : classFilter === 'all' || m.classId === classFilter;
      const matchSubj = subjectFilter === 'all' || m.subjectId === subjectFilter;
      const matchType = materialTypeFilter === 'all' || m.type === materialTypeFilter;
      const matchQ =
        !q ||
        m.title.toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q) ||
        (m.subjectName || '').toLowerCase().includes(q) ||
        (m.uploaderName || '').toLowerCase().includes(q);
      return matchClass && matchSubj && matchType && matchQ;
    });
  }, [permittedMaterials, enrolledClass, classFilter, subjectFilter, materialTypeFilter, materialSearch]);

  const studentAnnouncements = useMemo(
    () => announcements.filter((a) => a.targetRole === 'all' || a.targetRole === 'students'),
    [announcements]
  );

  const avgQuizPercentage = useMemo(() => {
    if (quizResults.length === 0) return null;
    const sum = quizResults.reduce((acc, r) => acc + r.percentage, 0);
    return Math.round(sum / quizResults.length);
  }, [quizResults]);

  const handleEnrollmentChange = async (newClassId: string) => {
    setUpdatingClass(true);
    setSubjectFilter('all');
    setClassFilter('all');
    try {
      await updateOwnProfile({ classId: newClassId });
      setStatusMessage({
        type: 'success',
        text: newClassId
          ? 'Your enrolled class and permitted study materials have been updated.'
          : 'Enrolled class cleared. Showing all published materials.',
      });
    } catch {
      setStatusMessage({ type: 'error', text: 'Could not update your class enrollment.' });
    } finally {
      setUpdatingClass(false);
    }
  };

  const handleDownloadMaterial = async (material: StudyMaterial) => {
    setStatusMessage(null);
    setDownloadingId(material.id);
    try {
      await triggerMaterialPdfDownload(material);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not download PDF file.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleAssignmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssignment) return;
    setStatusMessage(null);
    if (!hasLiveAssignments) {
      setStatusMessage({
        type: 'error',
        text: 'This is a demonstration assignment. Ask your Administrator to load school data or wait for your teacher to post a live assignment.',
      });
      return;
    }
    setSubmittingWork(true);
    try {
      await submitAssignment({
        assignmentId: selectedAssignment.id,
        assignmentTitle: selectedAssignment.title,
        classId: selectedAssignment.classId,
        studentId: profile.uid,
        studentName: profile.fullName,
        answerText,
        attachmentUrl,
      });
      setSelectedAssignment(null);
      setAnswerText('');
      setAttachmentUrl('');
      setStatusMessage({ type: 'success', text: 'Homework submitted successfully!' });
      await onRefresh();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit assignment.',
      });
    } finally {
      setSubmittingWork(false);
    }
  };

  const startQuiz = (quiz: Quiz) => {
    setLastQuizOutcome(null);
    setActiveQuiz(quiz);
    setQuizAnswers(new Array(quiz.questions.length).fill(-1));
  };

  const handleQuizSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuiz) return;

    const total = activeQuiz.questions.length;
    let score = 0;
    activeQuiz.questions.forEach((q, idx) => {
      if (quizAnswers[idx] === q.correctIndex) score += 1;
    });
    const percentage = Math.round((score / Math.max(1, total)) * 100);

    if (!hasLiveQuizzes) {
      setLastQuizOutcome({
        quizTitle: activeQuiz.title,
        score,
        total,
        percentage,
        isDemo: true,
      });
      setActiveQuiz(null);
      return;
    }

    setQuizSubmitting(true);
    try {
      await submitQuizResult({
        quiz: activeQuiz,
        studentId: profile.uid,
        studentName: profile.fullName,
        answers: quizAnswers,
      });
      setLastQuizOutcome({
        quizTitle: activeQuiz.title,
        score,
        total,
        percentage,
        isDemo: false,
      });
      setActiveQuiz(null);
      await onRefresh();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save quiz result.',
      });
    } finally {
      setQuizSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <MaterialViewerModal
        material={activeMedia}
        isSignedIn={true}
        onClose={() => setActiveMedia(null)}
      />

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex flex-nowrap overflow-x-auto gap-1 p-1 bg-slate-200/70 rounded-lg w-full sm:w-auto">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'materials', label: 'Study Notes & Videos' },
              { id: 'assignments', label: 'Homework' },
              { id: 'quizzes', label: 'Online Quizzes' },
              { id: 'announcements', label: 'Announcements' },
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

        <div className="flex items-center justify-between sm:justify-start gap-2 text-xs text-slate-600">
          <span className="shrink-0 font-medium">Enrolled Class:</span>
          <select
            value={profile.classId || ''}
            disabled={updatingClass}
            onChange={(e) => handleEnrollmentChange(e.target.value)}
            aria-label="Select your enrolled class"
            className="w-full sm:w-auto px-3 min-h-[40px] text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">All Grades</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-3.5 rounded-lg border text-sm flex items-center justify-between gap-3 ${
            statusMessage.type === 'success'
              ? 'bg-blue-50 border-blue-200 text-blue-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{statusMessage.text}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="text-xs font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Enrolled Subjects</p>
              <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {mySubjects.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {enrolledClass ? enrolledClass.name : 'All Classes'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Study Materials</p>
              <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {permittedMaterials.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {enrolledClass ? `Permitted for ${enrolledClass.name}` : 'PDFs & Lesson Videos'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Assignments Submitted</p>
              <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {submittedVisibleCount} / {myAssignments.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {enrolledClass ? enrolledClass.name : 'Active homework'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Quiz Average</p>
              <p className="font-mono text-2xl font-bold text-blue-700 mt-1 tabular-nums">
                {avgQuizPercentage !== null ? `${avgQuizPercentage}%` : '—'}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {quizResults.length} completed quizzes
              </p>
            </div>
          </div>

          {/* Subjects & Quick Actions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-blue-700" />
                  My Enrolled Subjects
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('materials')}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                >
                  Open Library →
                </button>
              </div>
              {mySubjects.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No subjects have been added for {enrolledClass ? enrolledClass.name : 'your selection'} yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {mySubjects.map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{s.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {s.code} · {s.className || 'Class'} · {s.teacherName || 'Faculty'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSubjectFilter(s.id);
                          setTab('materials');
                        }}
                        className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer shrink-0"
                      >
                        View Notes
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Bell className="w-5 h-5 text-blue-700" />
                  Latest Notices
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('announcements')}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                >
                  View All →
                </button>
              </div>
              {studentAnnouncements.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No student notices posted right now.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {studentAnnouncements.slice(0, 3).map((a) => (
                    <div key={a.id} className="py-3">
                      <p className="text-xs text-slate-500">{a.category}</p>
                      <p className="text-sm font-semibold text-slate-900 mt-0.5">{a.title}</p>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2">{a.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'materials' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  {enrolledClass
                    ? `Permitted Study Materials — ${enrolledClass.name}`
                    : 'Study Materials & Video Lessons'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {enrolledClass
                    ? `Showing published notes and videos permitted for your enrolled class (${filteredMaterials.length} matching).`
                    : 'Filter published PDF notes and lesson videos by class and subject.'}
                </p>
              </div>
              <div className="inline-flex p-1 bg-slate-100 rounded-lg self-start">
                {(['all', 'pdf', 'video'] as const).map((typeKey) => (
                  <button
                    key={typeKey}
                    type="button"
                    onClick={() => setMaterialTypeFilter(typeKey)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                      materialTypeFilter === typeKey
                        ? 'bg-white text-blue-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {typeKey === 'all' ? 'All' : typeKey === 'pdf' ? 'PDF Notes' : 'Videos'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={materialSearch}
                  onChange={(e) => setMaterialSearch(e.target.value)}
                  placeholder="Search PDF notes or videos..."
                  className="w-full pl-10 pr-4 min-h-[40px] text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {enrolledClass ? (
                <div className="px-3.5 min-h-[40px] text-sm border border-slate-200 rounded-lg bg-slate-50 flex items-center justify-between text-slate-700">
                  <span>Class: <strong>{enrolledClass.name}</strong></span>
                  <span className="text-xs text-slate-500">Enrolled</span>
                </div>
              ) : (
                <select
                  value={classFilter}
                  onChange={(e) => {
                    setClassFilter(e.target.value);
                    setSubjectFilter('all');
                  }}
                  aria-label="Filter materials by class"
                  className="px-3.5 min-h-[40px] text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Classes</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filter materials by subject"
                className="px-3.5 min-h-[40px] text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">
                  {enrolledClass ? `All ${enrolledClass.name} Subjects` : 'All Subjects'}
                </option>
                {mySubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.className})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredMaterials.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">
                No study materials found for this class and subject filter.
              </p>
              <p className="text-xs text-slate-500">
                Try clearing your search or choosing &ldquo;All Subjects&rdquo;.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredMaterials.map((m) => (
                <div key={m.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      {m.type === 'pdf' ? 'PDF Notes' : 'Lesson Video'} · {m.className} · {m.subjectName}
                    </p>
                    <h3 className="font-display text-base font-bold text-slate-900 mt-1">{m.title}</h3>
                    {m.description && (
                      <p className="text-sm text-slate-600 mt-1">{m.description}</p>
                    )}
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">
                      Uploaded by {m.uploaderName || 'Teacher'}
                    </span>
                    <div className="flex items-center gap-2">
                      {m.type === 'pdf' && (
                        <button
                          type="button"
                          disabled={downloadingId === m.id}
                          onClick={() => handleDownloadMaterial(m)}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[38px] bg-slate-100 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-200 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {downloadingId === m.id ? 'Downloading...' : 'Download'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveMedia(m)}
                        className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap"
                      >
                        {m.type === 'pdf' ? <FileText className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {m.type === 'pdf' ? 'View PDF' : 'Watch Lesson'}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'assignments' && (
        <div className="space-y-6">
          {selectedAssignment && (
            <form onSubmit={handleAssignmentSubmit} className="bg-white border border-blue-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Submit: {selectedAssignment.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedAssignment(null)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <p className="text-sm text-slate-600">{selectedAssignment.instructions}</p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="hw-answer">
                  Your Answer / Work Summary
                </label>
                <textarea
                  id="hw-answer"
                  required
                  rows={4}
                  maxLength={4000}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  placeholder="Write your homework response here..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="hw-link">
                  Optional Document / Link URL
                </label>
                <input
                  id="hw-link"
                  type="url"
                  maxLength={500}
                  value={attachmentUrl}
                  onChange={(e) => setAttachmentUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="submit"
                disabled={submittingWork}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submittingWork ? 'Submitting...' : 'Submit Homework'}
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
            {myAssignments.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800">
                  No homework assignments posted{enrolledClass ? ` for ${enrolledClass.name}` : ''} yet.
                </p>
                <p className="text-xs text-slate-500">
                  {enrolledClass
                    ? 'Switch Enrolled Class above to "All Grades" if you want to preview other grade assignments.'
                    : 'Your teachers will post homework and due dates here.'}
                </p>
              </div>
            ) : (
              myAssignments.map((asg) => {
                const mySub = submissions.find((s) => s.assignmentId === asg.id);
                return (
                  <div key={asg.id} className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <p className="text-xs text-slate-500">
                        {asg.subjectName} · {asg.className} · Due: <span className="font-mono">{asg.dueDate}</span> · Max Marks:{' '}
                        <span className="font-mono">{asg.maxMarks}</span>
                      </p>
                      <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                        <ClipboardList className="w-4 h-4 text-blue-700 shrink-0" />
                        <span>{asg.title}</span>
                      </h3>
                      <p className="text-sm text-slate-600">{asg.instructions}</p>
                      {mySub && (
                        <div className="pt-2 text-xs text-slate-700">
                          {mySub.status === 'graded' ? (
                            <span className="font-semibold text-blue-800">
                              Graded: {mySub.grade} / {asg.maxMarks}
                              {mySub.feedback ? ` · Feedback: ${mySub.feedback}` : ''}
                            </span>
                          ) : (
                            <span className="font-semibold text-slate-700">
                              Submitted · Pending teacher review
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="shrink-0">
                      {!mySub ? (
                        <button
                          type="button"
                          onClick={() => setSelectedAssignment(asg)}
                          className="px-4 min-h-[40px] bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 cursor-pointer whitespace-nowrap"
                        >
                          Submit Homework
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" /> Submitted
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {tab === 'quizzes' && (
        <div className="space-y-6">
          {lastQuizOutcome && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-blue-800">Quiz Completed</p>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  {lastQuizOutcome.quizTitle}
                </h3>
                <p className="text-sm text-slate-700 tabular-nums">
                  Your Score: <strong>{lastQuizOutcome.score} / {lastQuizOutcome.total}</strong> ({lastQuizOutcome.percentage}%)
                  {lastQuizOutcome.isDemo ? ' · Demo preview mode' : ' · Saved to your academic record'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLastQuizOutcome(null)}
                className="px-4 py-2 bg-white border border-blue-200 text-blue-800 text-xs font-semibold rounded-lg cursor-pointer self-start"
              >
                Close Result
              </button>
            </div>
          )}

          {activeQuiz ? (
            <form onSubmit={handleQuizSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {activeQuiz.subjectName} · {activeQuiz.className} · {activeQuiz.durationMinutes} min
                  </p>
                  <h2 className="font-display text-xl font-bold text-slate-900">{activeQuiz.title}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveQuiz(null)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Exit Quiz
                </button>
              </div>

              <div className="space-y-6">
                {activeQuiz.questions.map((q, qIdx) => (
                  <div key={qIdx} className="space-y-3 pb-5 border-b border-slate-100 last:border-0">
                    <p className="text-sm font-semibold text-slate-900">
                      <span className="font-mono text-blue-700 mr-2">Q{qIdx + 1}.</span>
                      {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt, optIdx) => {
                        const selected = quizAnswers[qIdx] === optIdx;
                        return (
                          <label
                            key={optIdx}
                            className={`flex items-center gap-3 p-3.5 min-h-[44px] rounded-lg border text-sm cursor-pointer transition-colors ${
                              selected
                                ? 'border-blue-600 bg-blue-50 text-blue-900 font-medium'
                                : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`quiz-q-${qIdx}`}
                              checked={selected}
                              onChange={() => {
                                setQuizAnswers((prev) => {
                                  const next = [...prev];
                                  next[qIdx] = optIdx;
                                  return next;
                                });
                              }}
                              className="text-blue-700 focus:ring-blue-600"
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="submit"
                  disabled={quizSubmitting || quizAnswers.some((a) => a < 0)}
                  className="w-full sm:w-auto px-6 min-h-[44px] bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  {quizSubmitting ? 'Submitting...' : 'Submit Quiz Answers'}
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900">Available Online Quizzes</h2>
                {myQuizzes.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-800">
                      No quizzes available{enrolledClass ? ` for ${enrolledClass.name}` : ''} yet.
                    </p>
                    <p className="text-xs text-slate-500">
                      {enrolledClass
                        ? 'Switch Enrolled Class above to "All Grades" to view other quizzes.'
                        : 'Teachers will publish MCQ practice quizzes here.'}
                    </p>
                  </div>
                ) : (
                  myQuizzes.map((quiz) => {
                    const prevAttempt = quizResults.find((r) => r.quizId === quiz.id);
                    return (
                      <div key={quiz.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-xs text-slate-500">
                            {quiz.subjectName} · {quiz.className} · {quiz.questions.length} Questions · {quiz.durationMinutes} mins
                          </p>
                          <h3 className="font-display text-base font-bold text-slate-900 mt-1">{quiz.title}</h3>
                          {quiz.description && <p className="text-xs text-slate-600 mt-1">{quiz.description}</p>}
                          {prevAttempt && (
                            <p className="text-xs font-semibold text-emerald-700 mt-1.5 tabular-nums">
                              Completed · Latest Score: {prevAttempt.score}/{prevAttempt.totalQuestions} ({prevAttempt.percentage}%)
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => startQuiz(quiz)}
                          className="w-full sm:w-auto px-4 min-h-[40px] bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 cursor-pointer shrink-0"
                        >
                          {prevAttempt ? 'Retake Quiz' : 'Start Quiz'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="lg:col-span-5 space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Award className="w-5 h-5 text-blue-700" />
                  My Quiz Results
                </h2>
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {quizResults.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Complete a quiz to see your scores and progress here.
                    </div>
                  ) : (
                    quizResults.map((res) => (
                      <div key={res.id} className="p-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">{res.quizTitle}</p>
                          <p className="text-xs text-slate-500 truncate">{res.subjectName}</p>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <p className="text-sm font-bold text-blue-800">{res.percentage}%</p>
                          <p className="text-xs text-slate-500">
                            {res.score}/{res.totalQuestions}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'announcements' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {studentAnnouncements.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No school announcements for students right now.
            </div>
          ) : (
            studentAnnouncements.map((ann) => (
              <div key={ann.id} className="p-6 space-y-1.5">
                <p className="text-xs text-slate-500">
                  {ann.category} · {ann.authorName || 'Administration'}
                </p>
                <h3 className="font-display text-base font-bold text-slate-900">{ann.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">{ann.body}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
