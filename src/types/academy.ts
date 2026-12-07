export type UserRole = 'student' | 'teacher' | 'admin';
export type AccountStatus = 'active' | 'inactive';
export type TeacherRequestStatus = 'none' | 'pending' | 'approved' | 'rejected';

export type PublicPage =
  | 'home'
  | 'about'
  | 'classes'
  | 'subjects'
  | 'materials'
  | 'announcements'
  | 'contact'
  | 'login'
  | 'dashboard'
  | 'student-portal'
  | 'teacher-portal'
  | 'admin-portal';

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: AccountStatus;
  teacherRequestStatus?: TeacherRequestStatus;
  classId?: string;
  rollNumber?: string;
  phone?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeacherApproval {
  id: string;
  email: string;
  fullName: string;
  department?: string;
  role: 'teacher';
  status: 'approved' | 'revoked' | 'claimed';
  approvedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AcademicYear {
  id: string;
  name: string;
  isCurrent: boolean;
  status: 'published' | 'archived';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AcademyClass {
  id: string;
  name: string;
  section?: string;
  academicYear: string;
  classTeacherName?: string;
  description?: string;
  studentCount?: number;
  status: 'published' | 'draft';
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  classId: string;
  className?: string;
  teacherId: string;
  teacherName?: string;
  description?: string;
  status: 'published' | 'draft';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudyMaterial {
  id: string;
  title: string;
  description?: string;
  type: 'pdf' | 'video';
  url: string;
  fileName?: string;
  classId: string;
  className?: string;
  subjectId: string;
  subjectName?: string;
  uploadedBy: string;
  uploaderName?: string;
  status: 'published' | 'draft';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Assignment {
  id: string;
  title: string;
  instructions: string;
  classId: string;
  className?: string;
  subjectId: string;
  subjectName?: string;
  dueDate: string;
  maxMarks: number;
  teacherId: string;
  teacherName?: string;
  status: 'published' | 'closed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Submission {
  id: string;
  assignmentId: string;
  assignmentTitle?: string;
  classId: string;
  studentId: string;
  studentName: string;
  answerText: string;
  attachmentUrl?: string;
  status: 'submitted' | 'graded';
  grade?: number;
  feedback?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuizQuestion {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
}

export interface Quiz {
  id: string;
  title: string;
  description?: string;
  classId: string;
  className?: string;
  subjectId: string;
  subjectName?: string;
  durationMinutes: number;
  questions: QuizQuestion[];
  teacherId: string;
  teacherName?: string;
  status: 'published' | 'draft';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuizResult {
  id: string;
  quizId: string;
  quizTitle: string;
  classId: string;
  subjectName?: string;
  studentId: string;
  studentName: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  answers: number[];
  submittedAt?: unknown;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: 'General' | 'Academics' | 'Examinations' | 'Events';
  targetRole: 'all' | 'students' | 'teachers';
  authorId: string;
  authorName?: string;
  status: 'published' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const FIELD_LIMITS = {
  fullNameMax: 100,
  titleMax: 140,
  descriptionMax: 500,
  materialDescriptionMax: 800,
  instructionsMax: 2000,
  answerTextMax: 4000,
  announcementBodyMax: 2000,
  urlMax: 500,
  codeMax: 24,
  maxQuizQuestions: 30,
};
