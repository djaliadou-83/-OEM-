import { Timestamp } from 'firebase/firestore';

export type UserRole = 'teacher' | 'admin';
export type UserStatus = 'active' | 'disabled';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  role: UserRole;
  status: UserStatus;
  schoolName?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AdminRegistry {
  uid: string;
  email: string;
  grantedBy?: string;
  createdAt: Timestamp;
}

export type SchoolType = 'Lycée' | 'École Fondamentale' | 'Institut' | 'Complexe Scolaire';

export interface School {
  id: string;
  name: string;
  city: string;
  type: SchoolType;
  active: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SchoolClass {
  id: string;
  name: string;
  level: string;
  active: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  active: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface BrandingSettings {
  platformName: string;
  tagline: string;
  logoLight: string;
  logoDark: string;
  favicon: string;
  mobileLogo: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface PlatformSettings {
  allowTeacherRegistration: boolean;
  defaultAutoSaveSeconds: number;
  supportContact: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'short_text'
  | 'long_text'
  | 'photo_upload';

export interface ExamQuestion {
  id: string;
  order: number;
  type: QuestionType;
  prompt: string;
  points: number;
  options: string[];
  imageUrl?: string;
}

export interface AnswerKeyEntry {
  correctOptionIndices?: number[];
  correctBoolean?: boolean;
  acceptedText?: string;
}

export interface ExamAnswerKey {
  examId: string;
  teacherId: string;
  answers: Record<string, AnswerKeyEntry>;
  updatedAt: Timestamp;
}

export type ExamStatus = 'draft' | 'published' | 'closed';

export interface Exam {
  id: string;
  code: string;
  title: string;
  description: string;
  subject: string;
  className: string;
  schoolName: string;
  coefficient: number;
  durationMinutes: number;
  totalPoints: number;
  teacherId: string;
  teacherName: string;
  status: ExamStatus;
  resultsPublished: boolean;
  allowAutoSubmit: boolean;
  startAt: Timestamp;
  endAt: Timestamp;
  questions: ExamQuestion[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type SubmissionStatus = 'in_progress' | 'submitted' | 'graded';

export interface StudentAnswerValue {
  selectedIndices?: number[];
  booleanValue?: boolean;
  textValue?: string;
  photoDataUrl?: string;
}

export interface Submission {
  id: string;
  trackingCode: string;
  examId: string;
  examTitle: string;
  teacherId: string;
  studentFirstName: string;
  studentLastName: string;
  studentClass: string;
  studentSchool: string;
  identityKey: string;
  sessionToken: string;
  status: SubmissionStatus;
  answers: Record<string, StudentAnswerValue>;
  questionScores: Record<string, number>;
  questionComments: Record<string, string>;
  score: number;
  maxScore: number;
  teacherComment: string;
  startedAt: Timestamp;
  submittedAt?: Timestamp;
  updatedAt: Timestamp;
  timeSpentSeconds: number;
}

export interface ExamLock {
  id: string;
  examId: string;
  trackingCodePrefix: string;
  createdAt: Timestamp;
}

export interface ActivityLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  details: string;
  createdAt: Timestamp;
}

export interface ContactMessage {
  id: string;
  name: string;
  school: string;
  contact: string;
  message: string;
  status: 'new' | 'handled';
  createdAt: Timestamp;
}

export type TrafficEventType =
  | 'page_view'
  | 'teacher_register'
  | 'teacher_login'
  | 'exam_start'
  | 'exam_submit'
  | 'copy_lookup'
  | 'contact_submit';

export type TrafficDeviceType = 'mobile' | 'tablet' | 'desktop';

export interface TrafficEvent {
  id: string;
  eventType: TrafficEventType;
  page: string;
  actorRole: 'visitor' | 'student' | 'teacher' | 'admin';
  actorLabel: string;
  deviceType: TrafficDeviceType;
  sessionId: string;
  details: string;
  createdAt: Timestamp;
}

export interface PlatformSummary {
  totalUsers: number;
  totalTeachers: number;
  totalVisits: number;
  totalExamStarts: number;
  totalSubmissions: number;
  updatedAt?: Timestamp;
}
