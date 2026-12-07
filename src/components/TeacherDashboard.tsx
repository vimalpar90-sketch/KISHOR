import React, { useMemo, useRef, useState } from 'react';
import {
  BookPlus,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  Eye,
  FileText,
  FileUp,
  HelpCircle,
  Megaphone,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  createAnnouncement,
  createAssignment,
  createClass,
  createMaterial,
  createQuiz,
  createSubject,
  deleteAnnouncement,
  deleteAssignment,
  deleteClass,
  deleteMaterial,
  deleteQuiz,
  deleteSubject,
  getEmbeddableVideoUrl,
  getVideoSourceLabel,
  gradeSubmission,
  isSafeHttpUrl,
  triggerMaterialPdfDownload,
  updateMaterial,
  uploadPdfFileToServer,
} from '../services/academyService';
import { MaterialViewerModal } from './MaterialViewerModal';
import type {
  AcademyClass,
  Announcement,
  Assignment,
  Quiz,
  QuizQuestion,
  QuizResult,
  StudyMaterial,
  Subject,
  Submission,
  UserProfile,
} from '../types/academy';

interface TeacherDashboardProps {
  profile: UserProfile;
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

type TeacherTab =
  | 'classes_subjects'
  | 'materials'
  | 'assignments'
  | 'quizzes'
  | 'submissions_results'
  | 'announcements';

export function TeacherDashboard({
  profile,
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
}: TeacherDashboardProps) {
  const [tab, setTab] = useState<TeacherTab>('classes_subjects');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Class form
  const [clsForm, setClsForm] = useState({
    name: '',
    section: 'Section A',
    academicYear: '2026-2027',
    description: '',
  });

  // Subject form
  const [subjForm, setSubjForm] = useState({
    name: '',
    code: '',
    classId: '',
    description: '',
  });

  // Study material form & filters
  const [matForm, setMatForm] = useState({
    title: '',
    description: '',
    type: 'pdf' as 'pdf' | 'video',
    url: '',
    fileName: '',
    classId: '',
    subjectId: '',
    status: 'published' as 'published' | 'draft',
  });
  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const [matSearch, setMatSearch] = useState('');
  const [matClassFilter, setMatClassFilter] = useState('all');
  const [matSubjectFilter, setMatSubjectFilter] = useState('all');
  const [matTypeFilter, setMatTypeFilter] = useState<'all' | 'pdf' | 'video'>('all');
  const [previewMaterial, setPreviewMaterial] = useState<StudyMaterial | null>(null);

  // Assignment form
  const [asgForm, setAsgForm] = useState({
    title: '',
    instructions: '',
    classId: '',
    subjectId: '',
    dueDate: '',
    maxMarks: 25,
  });

  // Quiz builder
  const [quizForm, setQuizForm] = useState({
    title: '',
    description: '',
    classId: '',
    subjectId: '',
    durationMinutes: 15,
  });
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([
    { question: '', options: ['', '', '', ''], correctIndex: 0 },
  ]);

  // Announcement form
  const [annForm, setAnnForm] = useState({
    title: '',
    body: '',
    category: 'Academics' as 'General' | 'Academics' | 'Examinations' | 'Events',
    targetRole: 'students' as 'all' | 'students' | 'teachers',
  });

  // Grading state
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [gradeValue, setGradeValue] = useState('20');
  const [feedbackValue, setFeedbackValue] = useState('');

  const liveClasses = hasLiveData ? classes : [];
  const liveSubjects = hasLiveData ? subjects : [];

  const notify = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createClass({
        ...clsForm,
        classTeacherName: profile.fullName,
        createdBy: profile.uid,
      });
      setClsForm({ name: '', section: 'Section A', academicYear: '2026-2027', description: '' });
      notify('success', 'Class created in Firestore.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create class.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCls = liveClasses.find((c) => c.id === subjForm.classId);
    if (!targetCls) {
      notify('error', 'Please create or select a live class first.');
      return;
    }
    setBusy(true);
    try {
      await createSubject({
        name: subjForm.name,
        code: subjForm.code,
        classId: targetCls.id,
        className: targetCls.name,
        teacherId: profile.uid,
        teacherName: profile.fullName,
        description: subjForm.description,
      });
      setSubjForm({ name: '', code: '', classId: '', description: '' });
      notify('success', 'Subject created.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create subject.');
    } finally {
      setBusy(false);
    }
  };

  const resetMaterialForm = () => {
    setMatForm({
      title: '',
      description: '',
      type: 'pdf',
      url: '',
      fileName: '',
      classId: '',
      subjectId: '',
      status: 'published',
    });
    setPdfFile(null);
    setEditingMaterialId(null);
    setUploadStage(null);
    if (pdfInputRef.current) pdfInputRef.current.value = '';
  };

  const handleSelectPdfFile = (file: File | null) => {
    setBanner(null);
    if (!file) {
      setPdfFile(null);
      return;
    }
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      notify('error', 'Only PDF documents (.pdf) are supported for study notes.');
      if (pdfInputRef.current) pdfInputRef.current.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      notify('error', 'PDF file exceeds the 10 MB maximum size limit.');
      if (pdfInputRef.current) pdfInputRef.current.value = '';
      return;
    }
    setPdfFile(file);
  };

  const handleCreateOrUpdateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCls = liveClasses.find((c) => c.id === matForm.classId);
    const targetSubj = liveSubjects.find((s) => s.id === matForm.subjectId);
    if (!targetCls || !targetSubj) {
      notify('error', 'Please select a live class and matching subject.');
      return;
    }

    setBusy(true);
    try {
      let finalUrl = matForm.url.trim();
      let finalFileName = matForm.fileName.trim();

      if (matForm.type === 'pdf' && pdfFile) {
        setUploadStage('Uploading PDF notes...');
        const uploaded = await uploadPdfFileToServer(pdfFile);
        finalUrl = uploaded.url;
        finalFileName = uploaded.fileName;
      }

      if (!finalUrl) {
        notify('error', 'Please upload a PDF file or provide a valid URL.');
        setBusy(false);
        setUploadStage(null);
        return;
      }

      if (!isSafeHttpUrl(finalUrl)) {
        notify('error', 'Please provide a valid http(s) URL or uploaded PDF path.');
        setBusy(false);
        setUploadStage(null);
        return;
      }

      setUploadStage(editingMaterialId ? 'Updating material...' : 'Saving to library...');

      if (editingMaterialId) {
        await updateMaterial(editingMaterialId, {
          title: matForm.title,
          description: matForm.description,
          type: matForm.type,
          url: finalUrl,
          fileName: finalFileName,
          classId: targetCls.id,
          className: targetCls.name,
          subjectId: targetSubj.id,
          subjectName: targetSubj.name,
          status: matForm.status,
        });
        resetMaterialForm();
        notify('success', 'Study material updated successfully.');
      } else {
        await createMaterial({
          title: matForm.title,
          description: matForm.description,
          type: matForm.type,
          url: finalUrl,
          fileName: finalFileName,
          classId: targetCls.id,
          className: targetCls.name,
          subjectId: targetSubj.id,
          subjectName: targetSubj.name,
          uploadedBy: profile.uid,
          uploaderName: profile.fullName,
          status: matForm.status,
        });
        resetMaterialForm();
        notify(
          'success',
          matForm.status === 'draft'
            ? 'Study material saved as Draft.'
            : 'Study material published to students.'
        );
      }

      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save material.');
    } finally {
      setBusy(false);
      setUploadStage(null);
    }
  };

  const startEditMaterial = (m: StudyMaterial) => {
    setEditingMaterialId(m.id);
    setMatForm({
      title: m.title,
      description: m.description || '',
      type: m.type,
      url: m.url,
      fileName: m.fileName || '',
      classId: m.classId,
      subjectId: m.subjectId,
      status: m.status,
    });
    setPdfFile(null);
    if (pdfInputRef.current) pdfInputRef.current.value = '';
    setBanner(null);
  };

  const filteredTeacherMaterials = useMemo(() => {
    const base = hasLiveData ? materials : [];
    const q = matSearch.trim().toLowerCase();
    return base.filter((m) => {
      const matchClass = matClassFilter === 'all' || m.classId === matClassFilter;
      const matchSubj = matSubjectFilter === 'all' || m.subjectId === matSubjectFilter;
      const matchType = matTypeFilter === 'all' || m.type === matTypeFilter;
      const matchQ =
        !q ||
        m.title.toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q) ||
        (m.subjectName || '').toLowerCase().includes(q);
      return matchClass && matchSubj && matchType && matchQ;
    });
  }, [hasLiveData, materials, matSearch, matClassFilter, matSubjectFilter, matTypeFilter]);

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCls = liveClasses.find((c) => c.id === asgForm.classId);
    const targetSubj = liveSubjects.find((s) => s.id === asgForm.subjectId);
    if (!targetCls || !targetSubj) {
      notify('error', 'Please select a live class and subject.');
      return;
    }
    setBusy(true);
    try {
      await createAssignment({
        ...asgForm,
        className: targetCls.name,
        subjectName: targetSubj.name,
        teacherId: profile.uid,
        teacherName: profile.fullName,
      });
      setAsgForm({
        title: '',
        instructions: '',
        classId: '',
        subjectId: '',
        dueDate: '',
        maxMarks: 25,
      });
      notify('success', 'Homework assignment created.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create assignment.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCls = liveClasses.find((c) => c.id === quizForm.classId);
    const targetSubj = liveSubjects.find((s) => s.id === quizForm.subjectId);
    if (!targetCls || !targetSubj) {
      notify('error', 'Please select a live class and subject.');
      return;
    }
    if (quizQuestions.some((q) => !q.question.trim() || q.options.some((o) => !o.trim()))) {
      notify('error', 'Please fill in every question and all 4 answer options.');
      return;
    }

    setBusy(true);
    try {
      await createQuiz({
        ...quizForm,
        className: targetCls.name,
        subjectName: targetSubj.name,
        questions: quizQuestions,
        teacherId: profile.uid,
        teacherName: profile.fullName,
      });
      setQuizForm({ title: '', description: '', classId: '', subjectId: '', durationMinutes: 15 });
      setQuizQuestions([{ question: '', options: ['', '', '', ''], correctIndex: 0 }]);
      notify('success', 'MCQ Quiz published.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create quiz.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createAnnouncement({
        ...annForm,
        authorId: profile.uid,
        authorName: profile.fullName,
      });
      setAnnForm({ title: '', body: '', category: 'Academics', targetRole: 'students' });
      notify('success', 'Announcement posted.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to post announcement.');
    } finally {
      setBusy(false);
    }
  };

  const handleGradeSubmit = async (submissionId: string) => {
    const parsedGrade = Number(gradeValue);
    if (gradeValue.trim() === '' || !Number.isFinite(parsedGrade) || parsedGrade < 0 || parsedGrade > 1000) {
      notify('error', 'Please enter valid numeric marks between 0 and 1000.');
      return;
    }
    setBusy(true);
    try {
      await gradeSubmission({
        submissionId,
        grade: parsedGrade,
        feedback: feedbackValue,
      });
      setGradingId(null);
      setFeedbackValue('');
      notify('success', 'Submission graded.');
      await onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save grade.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-nowrap overflow-x-auto gap-1 p-1 bg-slate-200/70 rounded-lg max-w-full sm:w-fit">
        {(
          [
            { id: 'classes_subjects', label: 'Classes & Subjects' },
            { id: 'materials', label: 'PDFs & Video Links' },
            { id: 'assignments', label: 'Assignments' },
            { id: 'quizzes', label: 'MCQ Quizzes' },
            { id: 'submissions_results', label: 'Submissions & Scores' },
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

      {!hasLiveData && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900">
          Your database does not have live classes yet—create your first Class and Subject below so
          you can attach study materials, homework, and quizzes to it.
        </div>
      )}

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

      {tab === 'classes_subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateClass} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Plus className="w-5 h-5 text-blue-700" />
              Create Class / Grade
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Class Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={clsForm.name}
                  onChange={(e) => setClsForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g., Grade 10"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Section</label>
                <input
                  type="text"
                  maxLength={40}
                  value={clsForm.section}
                  onChange={(e) => setClsForm((p) => ({ ...p, section: e.target.value }))}
                  placeholder="Section A"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Academic Year</label>
              <input
                type="text"
                required
                minLength={4}
                maxLength={40}
                value={clsForm.academicYear}
                onChange={(e) => setClsForm((p) => ({ ...p, academicYear: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                maxLength={500}
                value={clsForm.description}
                onChange={(e) => setClsForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 min-h-[40px] bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              Create Class
            </button>

            <div className="pt-4 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-slate-500">Live Classes ({liveClasses.length})</p>
              {liveClasses.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No live classes created yet.</p>
              ) : (
                liveClasses.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 text-sm py-1.5">
                    <span className="min-w-0 truncate">{c.name} · {c.academicYear}</span>
                    {(profile.role === 'admin' || c.createdBy === profile.uid) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setBanner(null);
                          try {
                            await deleteClass(c.id);
                            notify('success', `Class "${c.name}" deleted.`);
                            await onRefresh();
                          } catch (err) {
                            notify('error', err instanceof Error ? err.message : 'Failed to delete class.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="text-red-600 hover:text-red-800 p-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                        aria-label={`Delete ${c.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </form>

          <form onSubmit={handleCreateSubject} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <BookPlus className="w-5 h-5 text-blue-700" />
              Add Subject to Class
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subject Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={subjForm.name}
                  onChange={(e) => setSubjForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Mathematics"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subject Code</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  value={subjForm.code}
                  onChange={(e) => setSubjForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="MTH-101"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assign to Class</label>
              <select
                required
                value={subjForm.classId}
                onChange={(e) => setSubjForm((p) => ({ ...p, classId: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select Class</option>
                {liveClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Syllabus Overview</label>
              <textarea
                rows={2}
                maxLength={500}
                value={subjForm.description}
                onChange={(e) => setSubjForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={busy || liveClasses.length === 0}
              className="px-4 min-h-[40px] bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              Add Subject
            </button>

            <div className="pt-4 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-slate-500">Live Subjects ({liveSubjects.length})</p>
              {liveSubjects.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No live subjects created yet.</p>
              ) : (
                liveSubjects.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-3 text-sm py-1.5">
                    <span className="min-w-0 truncate">{s.code} · {s.name} ({s.className})</span>
                    {(profile.role === 'admin' || s.teacherId === profile.uid) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setBanner(null);
                          try {
                            await deleteSubject(s.id);
                            notify('success', `Subject "${s.name}" deleted.`);
                            await onRefresh();
                          } catch (err) {
                            notify('error', err instanceof Error ? err.message : 'Failed to delete subject.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="text-red-600 hover:text-red-800 p-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                        aria-label={`Delete ${s.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </form>
        </div>
      )}

      {tab === 'materials' && (
        <div className="space-y-6">
          <MaterialViewerModal
            material={previewMaterial}
            isSignedIn={true}
            onClose={() => setPreviewMaterial(null)}
          />

          {liveSubjects.length === 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-blue-900">
                Create at least one Class and Subject first so your PDF notes and video lessons can be organized cleanly for students.
              </p>
              <button
                type="button"
                onClick={() => setTab('classes_subjects')}
                className="px-4 min-h-[38px] bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 cursor-pointer shrink-0"
              >
                Create Class &amp; Subject →
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleCreateOrUpdateMaterial} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                  <FileUp className="w-5 h-5 text-blue-700" />
                  {editingMaterialId ? 'Edit Study Material' : 'Upload PDF Notes or Video Link'}
                </h2>
                {editingMaterialId && (
                  <button
                    type="button"
                    onClick={resetMaterialForm}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" /> Cancel
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setMatForm((p) => ({ ...p, type: 'pdf' }))}
                  className={`py-2 text-xs font-semibold rounded-md cursor-pointer flex items-center justify-center gap-1.5 ${
                    matForm.type === 'pdf' ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  PDF Study Notes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMatForm((p) => ({ ...p, type: 'video' }));
                    setPdfFile(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md cursor-pointer flex items-center justify-center gap-1.5 ${
                    matForm.type === 'video' ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  Lesson Video Link
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="t-mat-title">
                  Material Title
                </label>
                <input
                  id="t-mat-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  value={matForm.title}
                  onChange={(e) => setMatForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder={
                    matForm.type === 'pdf'
                      ? 'e.g., Chapter 4 Electrostatics Notes'
                      : 'e.g., Quadratic Equations — Guided Walkthrough'
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="t-mat-class">
                    Class
                  </label>
                  <select
                    id="t-mat-class"
                    required
                    value={matForm.classId}
                    onChange={(e) =>
                      setMatForm((p) => ({
                        ...p,
                        classId: e.target.value,
                        subjectId: '',
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Select Class</option>
                    {liveClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="t-mat-subj">
                    Subject
                  </label>
                  <select
                    id="t-mat-subj"
                    required
                    disabled={!matForm.classId}
                    value={matForm.subjectId}
                    onChange={(e) => setMatForm((p) => ({ ...p, subjectId: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
                  >
                    <option value="">
                      {matForm.classId ? 'Select Subject' : 'Choose Class First'}
                    </option>
                    {liveSubjects
                      .filter((s) => s.classId === matForm.classId)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {matForm.type === 'pdf' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Upload PDF File (Max 10 MB)
                    </label>
                    <label className="flex items-center justify-between gap-2 px-4 py-3 border border-dashed border-slate-300 rounded-lg text-xs text-slate-700 hover:bg-slate-50 cursor-pointer">
                      <span className="flex items-center gap-2 min-w-0">
                        <Upload className="w-4 h-4 text-blue-700 shrink-0" />
                        <span className="truncate">
                          {pdfFile
                            ? `${pdfFile.name} (${(pdfFile.size / (1024 * 1024)).toFixed(2)} MB)`
                            : matForm.fileName
                            ? `Current file: ${matForm.fileName}`
                            : 'Choose .pdf file from your device'}
                        </span>
                      </span>
                      <input
                        ref={pdfInputRef}
                        type="file"
                        accept=".pdf,application/pdf"
                        className="hidden"
                        onChange={(e) => handleSelectPdfFile(e.target.files?.[0] || null)}
                      />
                    </label>
                    {pdfFile && (
                      <button
                        type="button"
                        onClick={() => handleSelectPdfFile(null)}
                        className="mt-1.5 text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                      >
                        Remove selected file
                      </button>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="t-mat-pdf-url">
                      Or External PDF Link (Optional if uploading file)
                    </label>
                    <input
                      id="t-mat-pdf-url"
                      type="text"
                      value={matForm.url}
                      onChange={(e) => setMatForm((p) => ({ ...p, url: e.target.value }))}
                      placeholder="https://example.com/notes.pdf"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="t-mat-video-url">
                    Lesson Video URL (YouTube, Vimeo, Google Drive, or MP4)
                  </label>
                  <input
                    id="t-mat-video-url"
                    type="url"
                    required
                    value={matForm.url}
                    onChange={(e) => setMatForm((p) => ({ ...p, url: e.target.value }))}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  {matForm.url.trim() && (
                    <p className="text-xs text-slate-600">
                      {isSafeHttpUrl(matForm.url)
                        ? `${getVideoSourceLabel(matForm.url)} · ${
                            getEmbeddableVideoUrl(matForm.url)
                              ? 'Inline player supported'
                              : 'Opens directly in video viewer'
                          }`
                        : 'Enter a complete https:// or http:// video link.'}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="t-mat-desc">
                  Notes / Lesson Summary
                </label>
                <textarea
                  id="t-mat-desc"
                  rows={2}
                  maxLength={800}
                  value={matForm.description}
                  onChange={(e) => setMatForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Topics covered or instructions for students..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="t-mat-status">
                  Visibility
                </label>
                <select
                  id="t-mat-status"
                  value={matForm.status}
                  onChange={(e) =>
                    setMatForm((p) => ({
                      ...p,
                      status: e.target.value as 'published' | 'draft',
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="published">Published (Visible to permitted students)</option>
                  <option value="draft">Draft (Hidden from students)</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={busy || liveSubjects.length === 0}
                className="w-full px-5 min-h-[42px] bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {busy
                  ? uploadStage || 'Saving...'
                  : editingMaterialId
                  ? 'Save Material Changes'
                  : matForm.status === 'draft'
                  ? 'Save as Draft'
                  : 'Publish Study Material'}
              </button>
            </form>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Uploaded Materials ({filteredTeacherMaterials.length})
                </h2>
                <div className="inline-flex p-1 bg-slate-100 rounded-lg self-start">
                  {(['all', 'pdf', 'video'] as const).map((typeKey) => (
                    <button
                      key={typeKey}
                      type="button"
                      onClick={() => setMatTypeFilter(typeKey)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        matTypeFilter === typeKey
                          ? 'bg-white text-blue-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {typeKey === 'all' ? 'All' : typeKey === 'pdf' ? 'PDFs' : 'Videos'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={matSearch}
                    onChange={(e) => setMatSearch(e.target.value)}
                    placeholder="Search title..."
                    className="w-full pl-9 pr-3 min-h-[38px] text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <select
                  value={matClassFilter}
                  onChange={(e) => {
                    setMatClassFilter(e.target.value);
                    setMatSubjectFilter('all');
                  }}
                  aria-label="Filter uploaded materials by class"
                  className="px-3 min-h-[38px] text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Classes</option>
                  {liveClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={matSubjectFilter}
                  onChange={(e) => setMatSubjectFilter(e.target.value)}
                  aria-label="Filter uploaded materials by subject"
                  className="px-3 min-h-[38px] text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Subjects</option>
                  {liveSubjects
                    .filter((s) => matClassFilter === 'all' || s.classId === matClassFilter)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredTeacherMaterials.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    No matching study materials uploaded yet.
                  </p>
                ) : (
                  filteredTeacherMaterials.map((m) => {
                    const canManage = profile.role === 'admin' || m.uploadedBy === profile.uid;
                    return (
                      <div key={m.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs text-slate-500">
                            {m.type === 'pdf' ? 'PDF Notes' : 'Lesson Video'} · {m.className} ·{' '}
                            {m.subjectName} ·{' '}
                            <span
                              className={
                                m.status === 'published'
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-amber-700 font-semibold'
                              }
                            >
                              {m.status === 'published' ? 'Published' : 'Draft'}
                            </span>
                          </p>
                          <p className="text-sm font-semibold text-slate-900 truncate">{m.title}</p>
                          {m.description && (
                            <p className="text-xs text-slate-600 line-clamp-2">{m.description}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewMaterial(m)}
                            className="inline-flex items-center gap-1 px-3 min-h-[34px] bg-blue-50 text-blue-800 text-xs font-semibold rounded-lg hover:bg-blue-100 cursor-pointer"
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
                                  notify('error', err instanceof Error ? err.message : 'Unable to download PDF.');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-3 min-h-[34px] bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-200 cursor-pointer"
                              aria-label={`Download ${m.title}`}
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canManage && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  setBanner(null);
                                  try {
                                    const nextStatus = m.status === 'published' ? 'draft' : 'published';
                                    await updateMaterial(m.id, { status: nextStatus });
                                    notify('success', `Material set to ${nextStatus === 'published' ? 'Published' : 'Draft'}.`);
                                    await onRefresh();
                                  } catch (err) {
                                    notify('error', err instanceof Error ? err.message : 'Failed to update material visibility.');
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                className="px-2.5 min-h-[34px] bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                              >
                                {m.status === 'published' ? 'Set Draft' : 'Publish'}
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditMaterial(m)}
                                className="text-blue-700 hover:text-blue-900 p-1.5 cursor-pointer"
                                aria-label={`Edit ${m.title}`}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  setBanner(null);
                                  try {
                                    await deleteMaterial(m.id);
                                    if (editingMaterialId === m.id) resetMaterialForm();
                                    notify('success', 'Study material deleted.');
                                    await onRefresh();
                                  } catch (err) {
                                    notify('error', err instanceof Error ? err.message : 'Failed to delete material.');
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                className="text-red-600 hover:text-red-800 p-1.5 cursor-pointer disabled:opacity-50"
                                aria-label={`Delete ${m.title}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'assignments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateAssignment} className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-blue-700" />
              Create Homework / Assignment
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assignment Title</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={140}
                value={asgForm.title}
                onChange={(e) => setAsgForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Class</label>
                <select
                  required
                  value={asgForm.classId}
                  onChange={(e) =>
                    setAsgForm((p) => ({
                      ...p,
                      classId: e.target.value,
                      subjectId: '',
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Select Class</option>
                  {liveClasses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
                <select
                  required
                  disabled={!asgForm.classId}
                  value={asgForm.subjectId}
                  onChange={(e) => setAsgForm((p) => ({ ...p, subjectId: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
                >
                  <option value="">{asgForm.classId ? 'Select Subject' : 'Choose Class First'}</option>
                  {liveSubjects
                    .filter((s) => s.classId === asgForm.classId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date</label>
                <input
                  type="date"
                  required
                  value={asgForm.dueDate}
                  onChange={(e) => setAsgForm((p) => ({ ...p, dueDate: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Max Marks</label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  required
                  value={asgForm.maxMarks}
                  onChange={(e) => setAsgForm((p) => ({ ...p, maxMarks: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Instructions</label>
              <textarea
                rows={3}
                required
                minLength={4}
                maxLength={2000}
                value={asgForm.instructions}
                onChange={(e) => setAsgForm((p) => ({ ...p, instructions: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={busy || liveSubjects.length === 0}
              className="px-5 min-h-[42px] bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              Publish Assignment
            </button>
          </form>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">Assignments List</h2>
            {!hasLiveAssignments && assignments.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No assignments posted yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {assignments.map((a) => (
                  <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{a.title}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {a.className} · {a.subjectName} · Due {a.dueDate}
                      </p>
                    </div>
                    {hasLiveAssignments && (profile.role === 'admin' || a.teacherId === profile.uid) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setBanner(null);
                          try {
                            await deleteAssignment(a.id);
                            notify('success', `Assignment "${a.title}" deleted.`);
                            await onRefresh();
                          } catch (err) {
                            notify('error', err instanceof Error ? err.message : 'Failed to delete assignment.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="text-red-600 hover:text-red-800 p-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                        aria-label={`Delete ${a.title}`}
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

      {tab === 'quizzes' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateQuiz} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-blue-700" />
              Create Online MCQ Quiz
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quiz Title</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  value={quizForm.title}
                  onChange={(e) => setQuizForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g., Unit 2 Algebra Check"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Class</label>
                <select
                  required
                  value={quizForm.classId}
                  onChange={(e) =>
                    setQuizForm((p) => ({
                      ...p,
                      classId: e.target.value,
                      subjectId: '',
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Select Class</option>
                  {liveClasses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
                <select
                  required
                  disabled={!quizForm.classId}
                  value={quizForm.subjectId}
                  onChange={(e) => setQuizForm((p) => ({ ...p, subjectId: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-50"
                >
                  <option value="">{quizForm.classId ? 'Select Subject' : 'Choose Class'}</option>
                  {liveSubjects
                    .filter((s) => s.classId === quizForm.classId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Duration (mins)</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={180}
                  value={quizForm.durationMinutes}
                  onChange={(e) => setQuizForm((p) => ({ ...p, durationMinutes: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quiz Description (Optional)</label>
              <input
                type="text"
                maxLength={500}
                value={quizForm.description}
                onChange={(e) => setQuizForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Topics covered or instructions for students..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-4">
              {quizQuestions.map((q, qIdx) => (
                <div key={qIdx} className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-800">Question {qIdx + 1}</span>
                    {quizQuestions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setQuizQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                        }
                        className="text-xs text-red-600 font-semibold cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={q.question}
                    onChange={(e) => {
                      const val = e.target.value;
                      setQuizQuestions((prev) =>
                        prev.map((item, idx) => (idx === qIdx ? { ...item, question: val } : item))
                      );
                    }}
                    placeholder="Enter multiple-choice question..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`correct-${qIdx}`}
                          checked={q.correctIndex === optIdx}
                          onChange={() =>
                            setQuizQuestions((prev) =>
                              prev.map((item, idx) =>
                                idx === qIdx ? { ...item, correctIndex: optIdx } : item
                              )
                            )
                          }
                          title="Mark as correct answer"
                        />
                        <input
                          type="text"
                          required
                          value={opt}
                          onChange={(e) => {
                            const val = e.target.value;
                            setQuizQuestions((prev) =>
                              prev.map((item, idx) => {
                                if (idx !== qIdx) return item;
                                const opts = [...item.options] as [string, string, string, string];
                                opts[optIdx] = val;
                                return { ...item, options: opts };
                              })
                            );
                          }}
                          placeholder={`Option ${optIdx + 1}${q.correctIndex === optIdx ? ' (Correct)' : ''}`}
                          className="flex-1 min-w-0 px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {quizQuestions.length < 30 && (
                <button
                  type="button"
                  onClick={() =>
                    setQuizQuestions((prev) => [
                      ...prev,
                      { question: '', options: ['', '', '', ''], correctIndex: 0 },
                    ])
                  }
                  className="px-4 min-h-[40px] bg-slate-100 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  + Add Question
                </button>
              )}
              <button
                type="submit"
                disabled={busy || liveSubjects.length === 0}
                className="px-5 min-h-[40px] bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                Publish Quiz
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900">Published Quizzes</h3>
            {!hasLiveQuizzes && quizzes.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No quizzes published yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {quizzes.map((qz) => (
                  <div key={qz.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{qz.title}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {qz.className} · {qz.subjectName} · {qz.questions.length} Questions · {qz.durationMinutes} mins
                      </p>
                    </div>
                    {hasLiveQuizzes && (profile.role === 'admin' || qz.teacherId === profile.uid) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setBanner(null);
                          try {
                            await deleteQuiz(qz.id);
                            notify('success', `Quiz "${qz.title}" deleted.`);
                            await onRefresh();
                          } catch (err) {
                            notify('error', err instanceof Error ? err.message : 'Failed to delete quiz.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="text-red-600 hover:text-red-800 p-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                        aria-label={`Delete ${qz.title}`}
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

      {tab === 'submissions_results' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Student Homework Submissions</h2>
            {submissions.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No student submissions yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {submissions.map((sub) => (
                  <div key={sub.id} className="py-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {sub.studentName} · {sub.assignmentTitle}
                      </p>
                      <span className="text-xs font-semibold text-blue-800 shrink-0">
                        {sub.status === 'graded' ? `Grade: ${sub.grade}` : 'Pending Grade'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg whitespace-pre-line">{sub.answerText}</p>
                    {sub.attachmentUrl && isSafeHttpUrl(sub.attachmentUrl) && (
                      <p className="text-xs">
                        <a
                          href={sub.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-blue-700 hover:underline break-all"
                        >
                          Open Student Attachment Link →
                        </a>
                      </p>
                    )}
                    {sub.status === 'graded' && sub.feedback && gradingId !== sub.id && (
                      <p className="text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">Feedback:</span> {sub.feedback}
                      </p>
                    )}
                    {gradingId === sub.id ? (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          value={gradeValue}
                          onChange={(e) => setGradeValue(e.target.value)}
                          placeholder="Marks"
                          aria-label="Marks"
                          className="w-24 px-2.5 min-h-[36px] text-xs border border-slate-300 rounded-lg"
                        />
                        <input
                          type="text"
                          maxLength={1000}
                          value={feedbackValue}
                          onChange={(e) => setFeedbackValue(e.target.value)}
                          placeholder="Teacher feedback..."
                          aria-label="Teacher feedback"
                          className="flex-1 min-w-[140px] px-2.5 min-h-[36px] text-xs border border-slate-300 rounded-lg"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleGradeSubmit(sub.id)}
                          className="px-3 min-h-[36px] bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 cursor-pointer disabled:opacity-50"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setGradingId(null);
                            setFeedbackValue('');
                          }}
                          className="px-3 min-h-[36px] bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setGradingId(sub.id);
                          setGradeValue(String(sub.grade ?? 20));
                          setFeedbackValue(sub.feedback || '');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {sub.status === 'graded' ? 'Update Grade' : 'Grade Submission'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Student Quiz Scores</h2>
            {quizResults.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No student quiz attempts recorded yet.</p>
            ) : (
              <>
                <div className="sm:hidden divide-y divide-slate-100">
                  {quizResults.map((r) => (
                    <div key={r.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{r.studentName}</p>
                        <p className="text-xs text-slate-500 truncate">{r.quizTitle}</p>
                      </div>
                      <span className="font-mono tabular-nums text-sm font-bold text-blue-800 shrink-0">
                        {r.score}/{r.totalQuestions} ({r.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-3 font-semibold">Student</th>
                        <th className="py-2 pr-3 font-semibold">Quiz</th>
                        <th className="py-2 text-right font-semibold">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {quizResults.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 pr-3 font-medium text-slate-900">{r.studentName}</td>
                          <td className="py-2.5 pr-3 text-slate-600">{r.quizTitle}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-blue-800">
                            {r.score}/{r.totalQuestions} ({r.percentage}%)
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateAnnouncement} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-blue-700" />
              Post Announcement
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={140}
                value={annForm.title}
                onChange={(e) => setAnnForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={annForm.category}
                  onChange={(e) =>
                    setAnnForm((p) => ({
                      ...p,
                      category: e.target.value as 'General' | 'Academics' | 'Examinations' | 'Events',
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="General">General</option>
                  <option value="Academics">Academics</option>
                  <option value="Examinations">Examinations</option>
                  <option value="Events">Events</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Audience</label>
                <select
                  value={annForm.targetRole}
                  onChange={(e) =>
                    setAnnForm((p) => ({
                      ...p,
                      targetRole: e.target.value as 'all' | 'students' | 'teachers',
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">Everyone</option>
                  <option value="students">Students</option>
                  <option value="teachers">Teachers</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Message</label>
              <textarea
                rows={4}
                required
                minLength={4}
                maxLength={2000}
                value={annForm.body}
                onChange={(e) => setAnnForm((p) => ({ ...p, body: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-5 min-h-[42px] bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              Publish Notice
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">School Announcements</h2>
            {announcements.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No announcements posted yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {announcements.map((a) => (
                  <div key={a.id} className="py-3 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">
                        {a.category} · Audience: {a.targetRole}
                      </p>
                      <p className="text-sm font-semibold text-slate-900 mt-0.5">{a.title}</p>
                      <p className="text-xs text-slate-600 mt-1 whitespace-pre-line">{a.body}</p>
                    </div>
                    {hasLiveData && (profile.role === 'admin' || a.authorId === profile.uid) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setBanner(null);
                          try {
                            await deleteAnnouncement(a.id);
                            notify('success', `Announcement "${a.title}" deleted.`);
                            await onRefresh();
                          } catch (err) {
                            notify('error', err instanceof Error ? err.message : 'Failed to delete announcement.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="text-red-600 hover:text-red-800 p-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                        aria-label={`Delete ${a.title}`}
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
    </div>
  );
}
