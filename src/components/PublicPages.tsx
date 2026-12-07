import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  GraduationCap,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  Play,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { triggerMaterialPdfDownload } from '../services/academyService';
import type {
  AcademyClass,
  Announcement,
  PublicPage,
  StudyMaterial,
  Subject,
} from '../types/academy';
import { MaterialViewerModal } from './MaterialViewerModal';
import { SchoolLogo } from './SchoolLogo';

interface PublicPagesProps {
  page: Exclude<PublicPage, 'login' | 'dashboard' | 'student-portal' | 'teacher-portal' | 'admin-portal'>;
  onNavigate: (page: PublicPage) => void;
  classes: AcademyClass[];
  subjects: Subject[];
  materials: StudyMaterial[];
  announcements: Announcement[];
  loading: boolean;
  hasLiveData: boolean;
  isSignedIn: boolean;
}

export function PublicPages({
  page,
  onNavigate,
  classes,
  subjects,
  materials,
  announcements,
  loading,
  hasLiveData,
  isSignedIn,
}: PublicPagesProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClassFilter, setSelectedClassFilter] = useState('all');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('all');
  const [materialTypeFilter, setMaterialTypeFilter] = useState<'all' | 'pdf' | 'video'>('all');
  const [announcementCatFilter, setAnnouncementCatFilter] = useState('all');
  const [activeMediaModal, setActiveMediaModal] = useState<StudyMaterial | null>(null);

  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
  });
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactStatus, setContactStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classes.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q) ||
        (c.classTeacherName || '').toLowerCase().includes(q)
    );
  }, [classes, searchQuery]);

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjects.filter((s) => {
      const matchesClass = selectedClassFilter === 'all' || s.classId === selectedClassFilter;
      const matchesQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        (s.teacherName || '').toLowerCase().includes(q);
      return matchesClass && matchesQuery;
    });
  }, [subjects, selectedClassFilter, searchQuery]);

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return materials.filter((m) => {
      const matchesType = materialTypeFilter === 'all' || m.type === materialTypeFilter;
      const matchesClass = selectedClassFilter === 'all' || m.classId === selectedClassFilter;
      const matchesSubject = selectedSubjectFilter === 'all' || m.subjectId === selectedSubjectFilter;
      const matchesQuery =
        !q ||
        m.title.toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q) ||
        (m.subjectName || '').toLowerCase().includes(q);
      return matchesType && matchesClass && matchesSubject && matchesQuery;
    });
  }, [materials, materialTypeFilter, selectedClassFilter, selectedSubjectFilter, searchQuery]);

  const filteredAnnouncements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return announcements.filter((a) => {
      const matchesCat = announcementCatFilter === 'all' || a.category === announcementCatFilter;
      const matchesQuery =
        !q || a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [announcements, announcementCatFilter, searchQuery]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactStatus(null);
    setContactSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contactForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setContactStatus({ type: 'error', text: data.error || 'Could not send message.' });
      } else {
        setContactStatus({ type: 'success', text: data.message });
        setContactForm({ name: '', email: '', phone: '', subject: '', message: '' });
      }
    } catch {
      setContactStatus({ type: 'error', text: 'Network error while sending inquiry. Please try again.' });
    } finally {
      setContactSubmitting(false);
    }
  };

  const handleDownloadMaterial = async (item: StudyMaterial) => {
    if (item.url.startsWith('/api/materials/file/') && !isSignedIn) {
      setActiveMediaModal(item);
      return;
    }
    try {
      await triggerMaterialPdfDownload(item);
    } catch {
      setActiveMediaModal(item);
    }
  };

  if (page === 'home') {
    return (
      <div>
        {/* Welcoming Blue & White Hero Section */}
        <section className="bg-gradient-to-b from-blue-50/70 via-white to-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                {/* School Logo Emblem & Title Lockup */}
                <div className="flex items-center gap-4">
                  <div className="p-2.5 bg-white border border-blue-200 rounded-xl shadow-xs">
                    <SchoolLogo size="lg" variant="blue" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-blue-700">
                      Official School Education Portal
                    </p>
                    <p className="font-display text-lg font-extrabold text-blue-950 tracking-tight">
                      KB VIJAIN ACADEMY
                    </p>
                    <p className="text-xs text-slate-500">
                      Academic Session 2026–2027 · Crest Placeholder
                    </p>
                  </div>
                </div>

                <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.12] text-balance">
                  Welcoming Digital Learning for Every Student, Teacher &amp; Parent
                </h1>

                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Explore structured classes, download teacher-verified PDF notes, watch lesson
                  videos, complete homework assignments, and check MCQ quiz scores on any phone,
                  tablet, or computer.
                </p>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate(isSignedIn ? 'dashboard' : 'login')}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isSignedIn ? 'Open My Dashboard' : 'Enter School Portal'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('classes')}
                    className="px-5 py-3.5 text-center text-sm font-semibold text-blue-800 bg-white border border-blue-200 rounded-lg hover:bg-blue-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Explore Classes &amp; Subjects
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-72 sm:h-96 lg:h-full min-h-[360px] rounded-2xl overflow-hidden border border-slate-200 bg-blue-50 shadow-sm">
                  <img
                    src="/src/assets/images/hero_academy_campus_1796655602329.jpg"
                    alt="KB VIJAIN ACADEMY modern campus building and courtyard"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-6">
                    <p className="text-sm font-semibold text-white">
                      KB VIJAIN ACADEMY Campus &amp; Digital Classroom
                    </p>
                    <p className="text-xs text-blue-100 mt-0.5">
                      Grades 6–10 · Guided Curriculum · Safe Student &amp; Faculty Access
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Royal Blue Full-Width Academic Overview Strip */}
        <section className="bg-blue-900 text-white border-b border-blue-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">
                {classes.length}
              </p>
              <p className="text-sm font-semibold text-blue-100 mt-1">Active Grade Cohorts</p>
              <p className="text-xs text-blue-200/80 mt-0.5">Structured classroom sections</p>
            </div>
            <div>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">
                {subjects.length}
              </p>
              <p className="text-sm font-semibold text-blue-100 mt-1">Core Subjects</p>
              <p className="text-xs text-blue-200/80 mt-0.5">Guided by subject teachers</p>
            </div>
            <div>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">
                {materials.length}
              </p>
              <p className="text-sm font-semibold text-blue-100 mt-1">Study Notes &amp; Videos</p>
              <p className="text-xs text-blue-200/80 mt-0.5">PDF handouts &amp; lesson videos</p>
            </div>
            <div>
              <p className="font-mono text-2xl sm:text-3xl font-bold text-white tabular-nums">3</p>
              <p className="text-sm font-semibold text-blue-100 mt-1">Dedicated Role Portals</p>
              <p className="text-xs text-blue-200/80 mt-0.5">Student · Teacher · Admin</p>
            </div>
          </div>
        </section>

        {/* Three Dedicated School Portals */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-blue-700">Role-Based School Portals</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1 text-balance">
                Designed for Every Member of KB VIJAIN ACADEMY
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(isSignedIn ? 'dashboard' : 'login')}
              className="text-sm font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
            >
              {isSignedIn ? 'Go to My Dashboard' : 'Sign In to Portal'} <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-blue-700">01 · Student Portal</p>
                  <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                    Study, Practice &amp; Track Progress
                  </h3>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  View enrolled classes and subjects, download PDF notes, watch lesson videos,
                  submit homework, and take online MCQ quizzes with instant results.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('student-portal')}
                className="text-sm font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1.5 cursor-pointer self-start"
              >
                Access Student Portal <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-blue-700">02 · Teacher Portal</p>
                  <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                    Teach, Upload &amp; Grade Easily
                  </h3>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Create classes and subjects, upload PDF study sheets, attach lesson videos, post
                  homework with due dates, build MCQ quizzes, and review scores.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('teacher-portal')}
                className="text-sm font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1.5 cursor-pointer self-start"
              >
                Teacher Login <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-blue-700">03 · Administrator Portal</p>
                  <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                    Manage Accounts &amp; Academics
                  </h3>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Manage student and teacher accounts, control role permissions, configure academic
                  years, review uploaded materials, and monitor school reports.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('admin-portal')}
                className="text-sm font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1.5 cursor-pointer self-start"
              >
                Admin Login <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* Campus Facilities & Quick Curriculum Links */}
        <section className="bg-white border-y border-slate-200 py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 grid grid-cols-2 gap-4">
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]">
                  <img
                    src="/src/assets/images/about_library_learning_1796655603357.jpg"
                    alt="KB VIJAIN ACADEMY modern sunlit library"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]">
                  <img
                    src="/src/assets/images/classroom_science_lab_1796655602835.jpg"
                    alt="KB VIJAIN ACADEMY science and computing laboratory"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              <div className="lg:col-span-6 space-y-5">
                <p className="text-sm font-semibold text-blue-700">Inside KB VIJAIN ACADEMY</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
                  Clear Academic Structure Meets Modern Digital Guidance
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  From foundational middle-school classes to Grade 10 board preparation, students
                  learn through clear teacher notes, laboratory practicals, and regular quizzes.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('materials')}
                    className="flex items-center justify-between p-4 bg-blue-50/70 border border-blue-200 rounded-xl text-left hover:bg-blue-100/70 transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-bold text-blue-950">Study Materials</p>
                      <p className="text-xs text-blue-800 mt-0.5">PDFs &amp; Video Lessons</p>
                    </div>
                    <FileText className="w-5 h-5 text-blue-700 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('subjects')}
                    className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-xl text-left hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">Subjects Directory</p>
                      <p className="text-xs text-slate-600 mt-0.5">Syllabus &amp; Faculty</p>
                    </div>
                    <BookOpen className="w-5 h-5 text-blue-700 shrink-0" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Latest Announcements + Admissions Contact Strip */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 flex items-center gap-2">
                  <Megaphone className="w-5 h-5 text-blue-700" />
                  School Notice Board
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  {hasLiveData
                    ? 'Latest updates from KB VIJAIN ACADEMY faculty and administration.'
                    : 'Sample academy announcements for preview.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('announcements')}
                className="text-sm font-semibold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
              >
                View All Announcements <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
              {announcements.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No announcements have been posted yet.
                </div>
              ) : (
                announcements.slice(0, 3).map((item) => (
                  <div key={item.id} className="p-6">
                    <p className="text-xs text-slate-500 mb-1.5">
                      {item.category} · Audience:{' '}
                      {item.targetRole === 'all' ? 'Everyone' : item.targetRole} ·{' '}
                      {item.authorName || 'Administration'}
                    </p>
                    <h3 className="font-display text-base font-bold text-slate-900">{item.title}</h3>
                    <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{item.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-blue-700 rounded-2xl p-8 sm:p-10 text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold text-blue-100">Admissions &amp; Parent Support</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white text-balance">
                Questions About Enrollment or Student Accounts?
              </h2>
              <p className="text-sm text-blue-100 leading-relaxed">
                Contact the KB VIJAIN ACADEMY office for admissions inquiries, class schedules, or
                portal support.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="px-5 py-3 bg-white text-blue-900 text-sm font-semibold rounded-lg hover:bg-blue-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                Contact Academy Office
              </button>
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="px-5 py-3 bg-blue-800 text-white border border-blue-500 text-sm font-semibold rounded-lg hover:bg-blue-900 transition-colors cursor-pointer whitespace-nowrap"
              >
                About Us
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (page === 'about') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-4">
            <div className="inline-flex items-center gap-3">
              <SchoolLogo size="md" variant="blue" />
              <p className="text-sm font-semibold text-blue-700">About KB VIJAIN ACADEMY</p>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight text-balance">
              Building Confident Learners Through Clarity, Care, and Discipline
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              KB VIJAIN ACADEMY serves middle and secondary school learners with balanced academic
              rigor across Mathematics, Integrated Sciences, English Literature, Social Studies, and
              Computer Science.
            </p>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Our online portal extends the classroom cleanly—ensuring every student can review
              notes on any phone, tablet, or computer while parents and teachers follow real
              progress.
            </p>
          </div>
          <div className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-slate-200 aspect-[4/3] bg-slate-100">
              <img
                src="/src/assets/images/faculty_mentor_teaching_1796655604346.jpg"
                alt="KB VIJAIN ACADEMY faculty mentor teaching in classroom"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
            <Award className="w-6 h-6 text-blue-700" />
            <h2 className="font-display text-lg font-bold text-slate-900">01. Our Mission</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Provide accessible, structured, and high-trust education where every student builds
              strong conceptual understanding rather than rote memorization.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
            <Users className="w-6 h-6 text-blue-700" />
            <h2 className="font-display text-lg font-bold text-slate-900">02. Our Faculty</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Experienced subject specialists who curate clear PDF study guides, recorded concept
              walkthroughs, and timely assignment feedback.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
            <ShieldCheck className="w-6 h-6 text-blue-700" />
            <h2 className="font-display text-lg font-bold text-slate-900">03. Digital Inclusion</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Designed for intuitive navigation on basic smartphones and desktop computers alike,
              with readable typography and clear workflows.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (page === 'classes' || page === 'subjects') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-700">Academics Directory</p>
            <h1 className="font-display text-3xl font-bold text-slate-900 mt-1">
              {page === 'classes' ? 'Classes & Grade Cohorts' : 'Subjects & Curriculum'}
            </h1>
          </div>

          <div className="inline-flex p-1 bg-slate-200/70 rounded-lg self-start">
            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                page === 'classes' ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Classes ({classes.length})
            </button>
            <button
              type="button"
              onClick={() => onNavigate('subjects')}
              className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                page === 'subjects' ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Subjects ({subjects.length})
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                page === 'classes'
                  ? 'Search classes by grade or teacher...'
                  : 'Search subjects by name, code, or teacher...'
              }
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          {page === 'subjects' && (
            <select
              value={selectedClassFilter}
              onChange={(e) => setSelectedClassFilter(e.target.value)}
              aria-label="Filter subjects by class"
              className="px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">All Classes</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-44 bg-white border border-slate-200 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : page === 'classes' ? (
          filteredClasses.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              No classes matched your search.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {filteredClasses.map((cls) => {
                const subjCount = subjects.filter((s) => s.classId === cls.id).length;
                return (
                  <div key={cls.id} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <p className="text-xs text-slate-500">
                        {cls.academicYear} · {cls.section || 'Main Section'}
                      </p>
                      <h2 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
                        <GraduationCap className="w-5 h-5 text-blue-700 shrink-0" />
                        {cls.name}
                      </h2>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {cls.description || 'Comprehensive curriculum cohort.'}
                      </p>
                    </div>
                    <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                      <span className="tabular-nums">
                        {subjCount} Subjects · {cls.classTeacherName || 'Faculty Mentor'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClassFilter(cls.id);
                          onNavigate('subjects');
                        }}
                        className="font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                      >
                        View Subjects →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : filteredSubjects.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
            No subjects matched your filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredSubjects.map((subj) => (
              <div key={subj.id} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-mono text-slate-500">
                    {subj.code} · {subj.className || 'Class'}
                  </p>
                  <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-blue-700 shrink-0" />
                    {subj.name}
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {subj.description || 'Core syllabus and structured study materials.'}
                  </p>
                </div>
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                  <span>Instructor: {subj.teacherName || 'Faculty'}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubjectFilter(subj.id);
                      onNavigate('materials');
                    }}
                    className="font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                  >
                    Materials →
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (page === 'materials') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <MaterialViewerModal
          material={activeMediaModal}
          isSignedIn={isSignedIn}
          onClose={() => setActiveMediaModal(null)}
          onRequestLogin={() => onNavigate('login')}
        />
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-700">Learning Library</p>
            <h1 className="font-display text-3xl font-bold text-slate-900 mt-1">
              Study Materials &amp; Lesson Videos
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Filter teacher-uploaded PDF notes and lesson videos by class or subject.
            </p>
          </div>

          <div className="inline-flex flex-wrap p-1 bg-slate-200/70 rounded-lg self-start max-w-full">
            {(['all', 'pdf', 'video'] as const).map((typeKey) => (
              <button
                key={typeKey}
                type="button"
                onClick={() => setMaterialTypeFilter(typeKey)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  materialTypeFilter === typeKey
                    ? 'bg-white text-blue-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {typeKey === 'all' ? 'All Materials' : typeKey === 'pdf' ? 'PDF Notes' : 'Video Lessons'}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search study notes or videos..."
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <select
            value={selectedClassFilter}
            onChange={(e) => {
              setSelectedClassFilter(e.target.value);
              setSelectedSubjectFilter('all');
            }}
            aria-label="Filter materials by class"
            className="px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All Classes</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
          <select
            value={selectedSubjectFilter}
            onChange={(e) => setSelectedSubjectFilter(e.target.value)}
            aria-label="Filter materials by subject"
            className="px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All Subjects</option>
            {subjects
              .filter((s) => selectedClassFilter === 'all' || s.classId === selectedClassFilter)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.className || 'Class'})
                </option>
              ))}
          </select>
        </div>

        {filteredMaterials.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">No matching study materials</p>
            <p className="text-xs text-slate-500">
              Try clearing your search or selecting &ldquo;All Classes&rdquo; and &ldquo;All Subjects&rdquo;.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredMaterials.map((item) => (
              <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <p className="text-xs text-slate-500">
                    {item.type === 'pdf' ? 'PDF Notes' : 'Lesson Video'} · {item.className || 'Class'} ·{' '}
                    {item.subjectName || 'Subject'}
                  </p>
                  <h2 className="font-display text-lg font-bold text-slate-900">{item.title}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {item.description || 'Prepared by KB VIJAIN ACADEMY faculty.'}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 truncate">
                    By {item.uploaderName || 'Faculty'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.type === 'pdf' && (
                      <button
                        type="button"
                        onClick={() => handleDownloadMaterial(item)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-100 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveMediaModal(item)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                    >
                      {item.type === 'pdf' ? (
                        <>
                          <FileText className="w-3.5 h-3.5" /> Open PDF
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" /> Watch Lesson
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (page === 'announcements') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-700">Notice Board</p>
            <h1 className="font-display text-3xl font-bold text-slate-900 mt-1">
              School Announcements
            </h1>
          </div>

          <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
            {['all', 'General', 'Academics', 'Examinations', 'Events'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setAnnouncementCatFilter(cat)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  announcementCatFilter === cat
                    ? 'bg-white text-blue-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'all' ? 'All' : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search announcements..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        {filteredAnnouncements.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
            No announcements matched your filter.
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
            {filteredAnnouncements.map((ann) => (
              <article key={ann.id} className="p-6 space-y-2">
                <p className="text-xs text-slate-500">
                  {ann.category} · For {ann.targetRole === 'all' ? 'All Students & Faculty' : ann.targetRole} ·{' '}
                  Posted by {ann.authorName || 'Administration'}
                </p>
                <h2 className="font-display text-lg font-bold text-slate-900">{ann.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">{ann.body}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-6">
          <div>
            <p className="text-sm font-semibold text-blue-700">Contact Us</p>
            <h1 className="font-display text-3xl font-bold text-slate-900 mt-1">
              KB VIJAIN ACADEMY Administration Office
            </h1>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Reach out for admissions guidance, parent inquiries, or portal account support.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-sm text-slate-700">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900">Campus Address</p>
                <p className="text-slate-600">KB VIJAIN ACADEMY Campus, Knowledge Park Road, Sector 14</p>
              </div>
            </div>
            <div className="flex items-start gap-3 pt-3 border-t border-slate-100">
              <Mail className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900">Office Email</p>
                <p className="text-slate-600">admissions@kbvijainacademy.edu</p>
              </div>
            </div>
            <div className="flex items-start gap-3 pt-3 border-t border-slate-100">
              <Phone className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-900">Office Hours</p>
                <p className="text-slate-600">Monday – Saturday, 8:00 AM to 4:00 PM</p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <h2 className="font-display text-xl font-bold text-slate-900 mb-4">Send an Inquiry</h2>

          {contactStatus && (
            <div
              className={`mb-5 p-3.5 rounded-lg border text-sm flex items-start gap-2.5 ${
                contactStatus.type === 'success'
                  ? 'bg-blue-50 border-blue-200 text-blue-900'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{contactStatus.text}</span>
            </div>
          )}

          <form onSubmit={handleContactSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="c-name">
                  Your Name
                </label>
                <input
                  id="c-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={contactForm.name}
                  onChange={(e) => setContactForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Full Name"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="c-email">
                  Email Address
                </label>
                <input
                  id="c-email"
                  type="email"
                  required
                  maxLength={160}
                  value={contactForm.email}
                  onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="c-phone">
                  Phone Number (Optional)
                </label>
                <input
                  id="c-phone"
                  type="tel"
                  maxLength={32}
                  value={contactForm.phone}
                  onChange={(e) => setContactForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+91 ..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="c-subj">
                  Subject
                </label>
                <input
                  id="c-subj"
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  value={contactForm.subject}
                  onChange={(e) => setContactForm((p) => ({ ...p, subject: e.target.value }))}
                  placeholder="Admissions / Portal Help"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5" htmlFor="c-msg">
                Message
              </label>
              <textarea
                id="c-msg"
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={contactForm.message}
                onChange={(e) => setContactForm((p) => ({ ...p, message: e.target.value }))}
                placeholder="How can KB VIJAIN ACADEMY assist you?"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={contactSubmitting}
              className="px-6 py-3 bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {contactSubmitting ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
