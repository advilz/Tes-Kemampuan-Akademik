import type { Timestamp } from 'firebase/firestore';

export type SubjectType = 'Matematika' | 'Bahasa Indonesia' | 'IPAS' | 'Simulasi Terpadu';

export type QuestionType = 'single' | 'multiple' | 'true_false' | 'matching';

export interface StructuredAnswer {
  kind: QuestionType;
  values: number[];
}

export type AnswerValue = number | StructuredAnswer;

export interface School {
  id: string;
  name: string;
  npsn: string;
  district: string;
  isActive: boolean;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Student {
  id: string;
  studentName: string;
  nisn: string;
  gender: 'Laki-Laki' | 'Perempuan';
  schoolId: string;
  schoolName: string;
  className: string;
  participantNumber: string;
  roomName: string;
  sessionName: string;
  examPassword?: string;
  isActive: boolean;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StudentLogin {
  participantNumber: string;
  studentId: string;
  passwordHash: string;
  studentName: string;
  nisn: string;
  gender: 'Laki-Laki' | 'Perempuan';
  schoolId: string;
  schoolName: string;
  isActive: boolean;
}

export interface QuestionPublic {
  id: string;
  type?: QuestionType;
  prompt: string;
  options: string[];
  topic: string;
  imageUrl?: string;
  optionImages?: string[];
  statements?: string[];
  matchLeft?: string[];
  matchRight?: string[];
}

export interface Exam {
  id: string;
  title: string;
  subject: SubjectType;
  description: string;
  durationMinutes: number;
  isActive: boolean;
  isLocked?: boolean;
  scheduledStart?: string;
  scheduledEnd?: string;
  questionCount: number;
  questions: QuestionPublic[];
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ExamKey {
  id: string;
  examId: string;
  answers: AnswerValue[];
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export type ExamSessionStatus = 'logged_in' | 'in_progress' | 'submitted';

export interface ExamSession {
  id: string;
  examId: string;
  examTitle: string;
  subject: string;
  studentUid: string;
  studentName: string;
  nisn: string;
  gender: 'Laki-Laki' | 'Perempuan';
  schoolId: string;
  schoolName: string;
  status: ExamSessionStatus;
  currentQuestion: number;
  answeredCount: number;
  flaggedCount: number;
  totalQuestions: number;
  remainingSeconds: number;
  durationSeconds: number;
  submissionId: string;
  loggedInAt: Timestamp | null;
  lastActivityAt: Timestamp | null;
  submittedAt?: Timestamp | null;
}

export interface ExamDraft {
  id: string;
  examId: string;
  studentUid: string;
  answers: AnswerValue[];
  flagged: boolean[];
  currentQuestion: number;
  remainingSeconds: number;
  durationSeconds: number;
  status: 'active' | 'submitted';
  updatedAt: Timestamp | null;
}

export interface Submission {
  id: string;
  examId: string;
  examTitle: string;
  subject: string;
  studentUid: string;
  studentName: string;
  nisn: string;
  schoolId: string;
  schoolName: string;
  answers: AnswerValue[];
  answeredCount: number;
  totalQuestions: number;
  durationSeconds: number;
  status: 'submitted';
  submittedAt: Timestamp | null;
}

export interface GradeRecord {
  id: string;
  submissionId: string;
  examId: string;
  examTitle: string;
  subject: string;
  studentUid: string;
  studentName: string;
  nisn: string;
  schoolId: string;
  schoolName: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  durationSeconds: number;
  gradedBy: string;
  submittedAt: Timestamp | null;
  gradedAt: Timestamp | null;
}

export interface AdminEmail {
  id: string;
  email: string;
  name: string;
  isActive: boolean;
  addedBy: string;
  createdAt: Timestamp | null;
}

export interface StudentRankingRow {
  rank: number;
  submissionId: string;
  studentName: string;
  nisn: string;
  schoolId: string;
  schoolName: string;
  examId: string;
  examTitle: string;
  subject: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  durationSeconds: number;
  submittedAtMs: number;
}

export interface SchoolRankingRow {
  rank: number;
  districtRank: number;
  schoolId: string;
  schoolName: string;
  district: string;
  districtKey: string;
  totalSubmissions: number;
  uniqueStudents: number;
  avgScore: number;
  highestScore: number;
  lowestScore: number;
  passRate: number;
  avgDurationSeconds: number;
}

export interface DistrictRankingRow {
  rank: number;
  district: string;
  districtKey: string;
  schoolCount: number;
  totalSubmissions: number;
  uniqueStudents: number;
  avgScore: number;
  highestScore: number;
  lowestScore: number;
  passRate: number;
  avgDurationSeconds: number;
  schools: SchoolRankingRow[];
}
