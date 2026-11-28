import { Fragment, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import type { Timestamp } from 'firebase/firestore';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  IdCard,
  Image as ImageIcon,
  KeyRound,
  Lock,
  MapPin,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  addAdminEmail,
  compressImageToDataUrl,
  computeDistrictRankings,
  computeSchoolRankings,
  createSchool,
  createStudent,
  deleteAdminEmail,
  deleteExamAndKey,
  deleteExamSession,
  deleteSchool,
  deleteStudent,
  deleteSubmissionAndGrade,
  exportGradeRecapCsv,
  formatAnswerSummary,
  formatDuration,
  formatScheduleLabel,
  generateExamPassword,
  generateMissingStudentPasswords,
  generateParticipantNumber,
  getExamAvailability,
  getPredikat,
  getQuestionType,
  getQuestionTypeLabel,
  isAnswerCorrect,
  isQuestionAnswered,
  mergeEvaluatedRows,
  normalizeDistrictName,
  regenerateStudentPassword,
  saveExamWithKey,
  timestampToMs,
  toEditableQuestion,
  updateAdminEmailStatus,
  updateExamScheduleAndLock,
  updateSchool,
  updateStudent,
  type EditableQuestionInput,
} from '../services/tkaService';
import type {
  AdminEmail,
  Exam,
  ExamKey,
  ExamSession,
  ExamSessionStatus,
  GradeRecord,
  QuestionType,
  School,
  Student,
  SubjectType,
  Submission,
} from '../types';
import { AdminCharts } from './AdminCharts';
import { downloadExamCardPng, ExamCardItem } from './ExamCardPreview';
import { StudentImportModal } from './StudentImportModal';

type AdminTab =
  | 'ringkasan'
  | 'realtime'
  | 'pemeringkatan'
  | 'rekap'
  | 'siswa'
  | 'sekolah'
  | 'paket'
  | 'admin';

interface AdminDashboardProps {
  user: User;
  isSuperAdmin: boolean;
  adminEmails: AdminEmail[];
  schools: School[];
  students: Student[];
  exams: Exam[];
  examKeys: Record<string, ExamKey>;
  submissions: Submission[];
  gradeRecords: Record<string, GradeRecord>;
  examSessions: ExamSession[];
  loading: boolean;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
const SUBJECT_OPTIONS: SubjectType[] = [
  'Matematika',
  'Bahasa Indonesia',
  'IPAS',
  'Simulasi Terpadu',
];
const QUESTION_TYPE_OPTIONS: { value: QuestionType; label: string }[] = [
  { value: 'single', label: 'Pilihan Ganda (1 Jawaban)' },
  { value: 'multiple', label: 'Pilihan Centang (>1 Jawaban)' },
  { value: 'true_false', label: 'Benar / Salah' },
  { value: 'matching', label: 'Memasangkan' },
];

function createBlankQuestion(seedIdx: number, topic = 'Umum'): EditableQuestionInput {
  return {
    id: `q_${Date.now()}_${seedIdx}`,
    type: 'single',
    topic,
    prompt: '',
    imageUrl: '',
    options: ['', '', '', ''],
    optionImages: ['', '', '', ''],
    statements: ['', '', ''],
    matchLeft: ['', '', ''],
    matchRight: ['', '', ''],
    correctIndex: 0,
    correctIndices: [0],
    trueFalseAnswers: [1, 1, 1],
    matchPairs: [0, 1, 2],
  };
}

function formatClockTime(ts: Timestamp | null | undefined): string {
  const ms = timestampToMs(ts);
  if (!ms) return '-';
  return new Date(ms).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function AdminDashboard({
  user,
  isSuperAdmin,
  adminEmails,
  schools,
  students,
  exams,
  examKeys,
  submissions,
  gradeRecords,
  examSessions,
  loading,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('ringkasan');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Filters across Ringkasan, Realtime, Pemeringkatan, Rekap & Siswa
  const [rankingMode, setRankingMode] = useState<'student' | 'school' | 'district'>('student');
  const [filterSchoolId, setFilterSchoolId] = useState('all');
  const [filterDistrictKey, setFilterDistrictKey] = useState('all');
  const [schoolRankingGroupByDistrict, setSchoolRankingGroupByDistrict] = useState(false);
  const [collapsedDistrictKeys, setCollapsedDistrictKeys] = useState<string[]>([]);
  const [filterExamId, setFilterExamId] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [realtimeStatusFilter, setRealtimeStatusFilter] = useState<'all' | ExamSessionStatus>('all');

  // School manual input & edit state
  const [editingSchoolId, setEditingSchoolId] = useState<string | null>(null);
  const [schoolName, setSchoolName] = useState('');
  const [schoolNpsn, setSchoolNpsn] = useState('');
  const [schoolDistrict, setSchoolDistrict] = useState('');
  const [schoolActive, setSchoolActive] = useState(true);
  const [savingSchool, setSavingSchool] = useState(false);

  // Student roster & exam card generator state
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [editingStudentPrevPartNo, setEditingStudentPrevPartNo] = useState('');
  const [stuName, setStuName] = useState('');
  const [stuNisn, setStuNisn] = useState('');
  const [stuGender, setStuGender] = useState<'Laki-Laki' | 'Perempuan'>('Laki-Laki');
  const [stuSchoolId, setStuSchoolId] = useState('');
  const [stuClassName, setStuClassName] = useState('Kelas 6');
  const [stuParticipantNumber, setStuParticipantNumber] = useState('');
  const [stuExamPassword, setStuExamPassword] = useState('');
  const [stuRoomName, setStuRoomName] = useState('Ruang 01');
  const [stuSessionName, setStuSessionName] = useState('Sesi 1');
  const [stuActive, setStuActive] = useState(true);
  const [savingStudent, setSavingStudent] = useState(false);
  const [generatingPasswords, setGeneratingPasswords] = useState(false);
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [cardModalStudents, setCardModalStudents] = useState<Student[] | null>(null);
  const [showStudentImportModal, setShowStudentImportModal] = useState(false);
  const [examYearLabel, setExamYearLabel] = useState('Tahun Pelajaran 2026/2027');

  // Super Admin Email Registry state
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);

  // Submission Detail Modal
  const [inspectSubmissionId, setInspectSubmissionId] = useState<string | null>(null);

  // Quick Schedule & Lock Modal
  const [scheduleModalExam, setScheduleModalExam] = useState<Exam | null>(null);
  const [schedDuration, setSchedDuration] = useState(30);
  const [schedLocked, setSchedLocked] = useState(false);
  const [schedStart, setSchedStart] = useState('');
  const [schedEnd, setSchedEnd] = useState('');
  const [savingSched, setSavingSched] = useState(false);

  // Exam & Question Editor Modal
  const [showExamForm, setShowExamForm] = useState(false);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [examTitle, setExamTitle] = useState('');
  const [examSubject, setExamSubject] = useState<SubjectType>('Matematika');
  const [examDesc, setExamDesc] = useState('');
  const [examDuration, setExamDuration] = useState(30);
  const [examActive, setExamActive] = useState(true);
  const [examLocked, setExamLocked] = useState(false);
  const [examStart, setExamStart] = useState('');
  const [examEnd, setExamEnd] = useState('');
  const [examQuestions, setExamQuestions] = useState<EditableQuestionInput[]>([]);
  const [savingExam, setSavingExam] = useState(false);

  const evaluatedRows = useMemo(
    () => mergeEvaluatedRows(submissions, examKeys, gradeRecords),
    [submissions, examKeys, gradeRecords],
  );

  const schoolRankings = useMemo(
    () => computeSchoolRankings(evaluatedRows, schools),
    [evaluatedRows, schools],
  );

  const sortedSchools = useMemo(
    () => schools.slice().sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [schools],
  );

  const selectedSchool = useMemo(
    () => schools.find((s) => s.id === filterSchoolId) || null,
    [schools, filterSchoolId],
  );

  const schoolFilteredEvaluatedRows = useMemo(() => {
    if (filterSchoolId === 'all') return evaluatedRows;
    return evaluatedRows.filter((row) => row.schoolId === filterSchoolId);
  }, [evaluatedRows, filterSchoolId]);

  const schoolFilteredSchoolRankings = useMemo(() => {
    if (filterSchoolId === 'all') return schoolRankings;
    return schoolRankings.filter((s) => s.schoolId === filterSchoolId);
  }, [schoolRankings, filterSchoolId]);

  const districtOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of schools) {
      const { key, label } = normalizeDistrictName(s.district);
      if (!map.has(key)) map.set(key, label);
    }
    return Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id'));
  }, [schools]);

  const schoolDistrictKeyMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of schools) {
      map.set(s.id, normalizeDistrictName(s.district).key);
    }
    return map;
  }, [schools]);

  const filteredStudentRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluatedRows.filter((row) => {
      if (filterDistrictKey !== 'all') {
        const dKey = schoolDistrictKeyMap.get(row.schoolId) || '__tanpa_kecamatan__';
        if (dKey !== filterDistrictKey) return false;
      }
      if (filterSchoolId !== 'all' && row.schoolId !== filterSchoolId) return false;
      if (filterExamId !== 'all' && row.examId !== filterExamId) return false;
      if (
        q &&
        !row.studentName.toLowerCase().includes(q) &&
        !row.nisn.toLowerCase().includes(q) &&
        !row.schoolName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [evaluatedRows, schoolDistrictKeyMap, filterDistrictKey, filterSchoolId, filterExamId, searchQuery]);

  const filteredSchoolRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base =
      filterExamId === 'all'
        ? schoolRankings
        : computeSchoolRankings(
            evaluatedRows.filter((r) => r.examId === filterExamId),
            schools,
          );
    return base.filter((s) => {
      if (filterDistrictKey !== 'all' && s.districtKey !== filterDistrictKey) return false;
      if (filterSchoolId !== 'all' && s.schoolId !== filterSchoolId) return false;
      if (
        q &&
        !s.schoolName.toLowerCase().includes(q) &&
        !s.district.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [schoolRankings, evaluatedRows, schools, filterDistrictKey, filterSchoolId, filterExamId, searchQuery]);

  const groupedSchoolRowsByDistrict = useMemo(() => {
    const groups = new Map<
      string,
      { districtKey: string; districtLabel: string; schools: typeof filteredSchoolRows }
    >();
    for (const sch of filteredSchoolRows) {
      const label = normalizeDistrictName(sch.district === '-' ? '' : sch.district).label;
      const existing = groups.get(sch.districtKey);
      if (existing) {
        existing.schools.push(sch);
      } else {
        groups.set(sch.districtKey, {
          districtKey: sch.districtKey,
          districtLabel: label,
          schools: [sch],
        });
      }
    }
    return Array.from(groups.values()).sort((a, b) =>
      a.districtLabel.localeCompare(b.districtLabel, 'id'),
    );
  }, [filteredSchoolRows]);

  const filteredDistrictRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const scopedSchools =
      filterSchoolId === 'all' ? schools : schools.filter((s) => s.id === filterSchoolId);
    const scopedRows = evaluatedRows.filter((r) => {
      if (filterSchoolId !== 'all' && r.schoolId !== filterSchoolId) return false;
      if (filterExamId !== 'all' && r.examId !== filterExamId) return false;
      return true;
    });
    let base = computeDistrictRankings(scopedRows, scopedSchools);
    if (filterDistrictKey !== 'all') {
      base = base.filter((d) => d.districtKey === filterDistrictKey);
    }
    if (!q) return base;
    return base
      .filter(
        (d) =>
          d.district.toLowerCase().includes(q) ||
          d.schools.some((sch) => sch.schoolName.toLowerCase().includes(q)),
      )
      .map((d) =>
        d.district.toLowerCase().includes(q)
          ? d
          : {
              ...d,
              schools: d.schools.filter((sch) => sch.schoolName.toLowerCase().includes(q)),
            },
      );
  }, [evaluatedRows, schools, filterSchoolId, filterDistrictKey, filterExamId, searchQuery]);

  const overviewStats = useMemo(() => {
    const totalSub = schoolFilteredEvaluatedRows.length;
    const avgScore =
      totalSub > 0
        ? Math.round(
            (schoolFilteredEvaluatedRows.reduce((acc, r) => acc + r.score, 0) / totalSub) * 10,
          ) / 10
        : 0;
    const passed = schoolFilteredEvaluatedRows.filter((r) => r.score >= 75).length;
    const passRate = totalSub > 0 ? Math.round((passed / totalSub) * 1000) / 10 : 0;
    const activeSchoolCount =
      filterSchoolId === 'all'
        ? schools.filter((s) => s.isActive).length
        : selectedSchool?.isActive
          ? 1
          : 0;
    return { totalSub, avgScore, passRate, activeSchoolCount };
  }, [schoolFilteredEvaluatedRows, schools, filterSchoolId, selectedSchool]);

  const schoolFilteredSessions = useMemo(() => {
    const deduped = new Map<string, ExamSession>();
    const statusPriority: Record<ExamSession['status'], number> = {
      logged_in: 1,
      in_progress: 2,
      submitted: 3,
    };

    for (const sess of examSessions) {
      if (filterSchoolId !== 'all' && sess.schoolId !== filterSchoolId) continue;
      if (filterExamId !== 'all' && sess.examId !== filterExamId) continue;

      const key = `${sess.examId}__${sess.studentUid}`;
      const prev = deduped.get(key);
      if (!prev) {
        deduped.set(key, sess);
        continue;
      }

      const prevPrio = statusPriority[prev.status] ?? 0;
      const nextPrio = statusPriority[sess.status] ?? 0;
      const prevTime = timestampToMs(prev.lastActivityAt) || timestampToMs(prev.loggedInAt);
      const nextTime = timestampToMs(sess.lastActivityAt) || timestampToMs(sess.loggedInAt);

      if (nextPrio > prevPrio || (nextPrio === prevPrio && nextTime >= prevTime)) {
        deduped.set(key, sess);
      }
    }

    return Array.from(deduped.values());
  }, [examSessions, filterSchoolId, filterExamId]);

  const realtimeStats = useMemo(() => {
    let loggedIn = 0;
    let inProgress = 0;
    let submitted = 0;
    for (const s of schoolFilteredSessions) {
      if (s.status === 'logged_in') loggedIn += 1;
      else if (s.status === 'in_progress') inProgress += 1;
      else if (s.status === 'submitted') submitted += 1;
    }
    return {
      total: schoolFilteredSessions.length,
      loggedIn,
      inProgress,
      submitted,
      activeNow: loggedIn + inProgress,
    };
  }, [schoolFilteredSessions]);

  const filteredExamSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schoolFilteredSessions
      .filter((sess) => {
        if (realtimeStatusFilter !== 'all' && sess.status !== realtimeStatusFilter) {
          return false;
        }
        if (
          q &&
          !sess.studentName.toLowerCase().includes(q) &&
          !sess.nisn.toLowerCase().includes(q) &&
          !sess.schoolName.toLowerCase().includes(q) &&
          !sess.examTitle.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ta = timestampToMs(a.lastActivityAt) || timestampToMs(a.loggedInAt);
        const tb = timestampToMs(b.lastActivityAt) || timestampToMs(b.loggedInAt);
        return tb - ta;
      });
  }, [schoolFilteredSessions, realtimeStatusFilter, searchQuery]);

  const inspectedSubmission = useMemo(
    () => submissions.find((s) => s.id === inspectSubmissionId) || null,
    [submissions, inspectSubmissionId],
  );

  const filteredRegisteredStudents = useMemo(() => {
    const q = studentSearchQuery.trim().toLowerCase();
    return students
      .filter((st) => {
        if (filterSchoolId !== 'all' && st.schoolId !== filterSchoolId) {
          return false;
        }
        if (
          q &&
          !st.studentName.toLowerCase().includes(q) &&
          !st.nisn.toLowerCase().includes(q) &&
          !st.participantNumber.toLowerCase().includes(q) &&
          !st.schoolName.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.studentName.localeCompare(b.studentName, 'id'));
  }, [students, studentSearchQuery, filterSchoolId]);

  const missingPasswordStudentsCount = useMemo(
    () =>
      filteredRegisteredStudents.filter(
        (st) => !st.examPassword || st.examPassword.trim().length < 4,
      ).length,
    [filteredRegisteredStudents],
  );

  const resetStudentForm = () => {
    setEditingStudentId(null);
    setEditingStudentPrevPartNo('');
    setStuName('');
    setStuNisn('');
    setStuGender('Laki-Laki');
    setStuClassName('Kelas 6');
    setStuParticipantNumber('');
    setStuExamPassword('');
    setStuRoomName('Ruang 01');
    setStuSessionName('Sesi 1');
    setStuActive(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackMsg('');
    setErrorMsg('');

    const targetSchoolId = stuSchoolId || schools[0]?.id || '';
    const school = schools.find((s) => s.id === targetSchoolId);
    if (!school) {
      setErrorMsg('Tambahkan dan pilih Sekolah terlebih dahulu sebelum mendaftarkan siswa.');
      return;
    }

    setSavingStudent(true);
    try {
      const payload = {
        studentName: stuName,
        nisn: stuNisn,
        gender: stuGender,
        school,
        className: stuClassName,
        participantNumber: stuParticipantNumber,
        examPassword: stuExamPassword,
        roomName: stuRoomName,
        sessionName: stuSessionName,
        isActive: stuActive,
      };
      if (editingStudentId) {
        await updateStudent(
          user.uid,
          editingStudentId,
          payload,
          editingStudentPrevPartNo || undefined,
        );
        setFeedbackMsg(`Data siswa "${stuName.trim()}" berhasil diperbarui.`);
      } else {
        await createStudent(user.uid, payload);
        setFeedbackMsg(`Siswa "${stuName.trim()}" berhasil ditambahkan ke daftar peserta.`);
      }
      resetStudentForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSavingStudent(false);
    }
  };

  const handleEditStudent = (st: Student) => {
    setEditingStudentId(st.id);
    setEditingStudentPrevPartNo(st.participantNumber);
    setStuName(st.studentName);
    setStuNisn(st.nisn);
    setStuGender(st.gender);
    setStuSchoolId(st.schoolId);
    setStuClassName(st.className);
    setStuParticipantNumber(st.participantNumber);
    setStuExamPassword(st.examPassword || '');
    setStuRoomName(st.roomName);
    setStuSessionName(st.sessionName);
    setStuActive(st.isActive);
  };

  const handleRegenerateStudentPassword = async (st: Student) => {
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      const nextPass = await regenerateStudentPassword(user.uid, st);
      setFeedbackMsg(
        `Password login untuk "${st.studentName}" (${st.participantNumber}) berhasil digenerate: ${nextPass}`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menggenerate password siswa.');
    }
  };

  const handleGenerateMissingPasswords = async () => {
    setErrorMsg('');
    setFeedbackMsg('');
    setGeneratingPasswords(true);
    try {
      const updated = await generateMissingStudentPasswords(
        user.uid,
        filteredRegisteredStudents,
      );
      setFeedbackMsg(
        updated > 0
          ? `Berhasil menggenerate password ujian untuk ${updated} siswa.`
          : 'Seluruh siswa pada daftar sudah memiliki password ujian.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menggenerate password massal.');
    } finally {
      setGeneratingPasswords(false);
    }
  };

  const resetSchoolForm = () => {
    setEditingSchoolId(null);
    setSchoolName('');
    setSchoolNpsn('');
    setSchoolDistrict('');
    setSchoolActive(true);
  };

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (schoolName.trim().length < 2) return;
    setSavingSchool(true);
    setFeedbackMsg('');
    setErrorMsg('');
    try {
      if (editingSchoolId) {
        await updateSchool(editingSchoolId, {
          name: schoolName,
          npsn: schoolNpsn,
          district: schoolDistrict,
          isActive: schoolActive,
        });
        setFeedbackMsg(`Sekolah "${schoolName.trim()}" berhasil diperbarui.`);
      } else {
        await createSchool(user.uid, {
          name: schoolName,
          npsn: schoolNpsn,
          district: schoolDistrict,
          isActive: schoolActive,
        });
        setFeedbackMsg(`Sekolah "${schoolName.trim()}" berhasil ditambahkan.`);
      }
      resetSchoolForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data sekolah.');
    } finally {
      setSavingSchool(false);
    }
  };

  const handleEditSchool = (sch: School) => {
    setEditingSchoolId(sch.id);
    setSchoolName(sch.name);
    setSchoolNpsn(sch.npsn);
    setSchoolDistrict(sch.district);
    setSchoolActive(sch.isActive);
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedbackMsg('');
    setSavingAdmin(true);
    try {
      await addAdminEmail(user.uid, {
        email: newAdminEmail,
        name: newAdminName,
        isActive: true,
      });
      setFeedbackMsg(`Email admin "${newAdminEmail.trim().toLowerCase()}" berhasil didaftarkan.`);
      setNewAdminEmail('');
      setNewAdminName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan email admin.');
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleOpenScheduleModal = (exam: Exam) => {
    setScheduleModalExam(exam);
    setSchedDuration(exam.durationMinutes);
    setSchedLocked(exam.isLocked ?? false);
    setSchedStart(exam.scheduledStart ?? '');
    setSchedEnd(exam.scheduledEnd ?? '');
  };

  const handleSaveScheduleModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleModalExam) return;
    setSavingSched(true);
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      await updateExamScheduleAndLock(scheduleModalExam, {
        durationMinutes: schedDuration,
        isLocked: schedLocked,
        scheduledStart: schedStart,
        scheduledEnd: schedEnd,
      });
      setFeedbackMsg(`Jadwal dan status kunci untuk "${scheduleModalExam.title}" diperbarui.`);
      setScheduleModalExam(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui jadwal paket soal.');
    } finally {
      setSavingSched(false);
    }
  };

  const handleOpenNewExam = () => {
    setEditingExamId(null);
    setExamTitle('');
    setExamSubject('Matematika');
    setExamDesc('');
    setExamDuration(30);
    setExamActive(true);
    setExamLocked(false);
    setExamStart('');
    setExamEnd('');
    setExamQuestions([createBlankQuestion(1, 'Bilangan & Operasi Hitung')]);
    setShowExamForm(true);
  };

  const handleEditExam = (exam: Exam) => {
    const key = examKeys[exam.id];
    setEditingExamId(exam.id);
    setExamTitle(exam.title);
    setExamSubject(exam.subject);
    setExamDesc(exam.description);
    setExamDuration(exam.durationMinutes);
    setExamActive(exam.isActive);
    setExamLocked(exam.isLocked ?? false);
    setExamStart(exam.scheduledStart ?? '');
    setExamEnd(exam.scheduledEnd ?? '');
    setExamQuestions(
      exam.questions.map((q, idx) => toEditableQuestion(q, key?.answers[idx])),
    );
    setShowExamForm(true);
  };

  const handleUploadQuestionImage = async (qIdx: number, file: File | null) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.72);
      setExamQuestions((prev) =>
        prev.map((item, i) => (i === qIdx ? { ...item, imageUrl: dataUrl } : item)),
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses gambar soal.');
    }
  };

  const handleUploadOptionImage = async (qIdx: number, optIdx: number, file: File | null) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 420, 0.7);
      setExamQuestions((prev) =>
        prev.map((item, i) => {
          if (i !== qIdx) return item;
          const nextImgs = item.options.map((_, idx) => item.optionImages?.[idx] || '');
          nextImgs[optIdx] = dataUrl;
          return { ...item, optionImages: nextImgs };
        }),
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses gambar pilihan jawaban.');
    }
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedbackMsg('');

    if (examTitle.trim().length < 2 || examQuestions.length === 0) return;

    for (let i = 0; i < examQuestions.length; i++) {
      const q = examQuestions[i];
      const num = i + 1;
      const hasStem = q.prompt.trim().length > 0 || (q.imageUrl || '').trim().length > 0;
      if (!hasStem) {
        setErrorMsg(`Soal #${num} wajib memiliki teks pertanyaan atau gambar soal.`);
        return;
      }

      if (q.type === 'single' || q.type === 'multiple') {
        if (q.options.length < 2 || q.options.length > 6) {
          setErrorMsg(`Soal #${num} harus memiliki 2 hingga 6 pilihan jawaban.`);
          return;
        }
        const allOptionsFilled = q.options.every(
          (opt, oIdx) =>
            opt.trim().length > 0 || (q.optionImages?.[oIdx] || '').trim().length > 0,
        );
        if (!allOptionsFilled) {
          setErrorMsg(
            `Soal #${num}: setiap pilihan jawaban harus diisi teks atau gambar jawaban.`,
          );
          return;
        }
        if (q.type === 'multiple' && q.correctIndices.length === 0) {
          setErrorMsg(`Soal #${num} (Pilihan Centang) harus memiliki minimal 1 kunci jawaban benar.`);
          return;
        }
      } else if (q.type === 'true_false') {
        const stmts = q.statements || [];
        if (stmts.length < 2 || stmts.length > 6 || stmts.some((s) => s.trim().length === 0)) {
          setErrorMsg(
            `Soal #${num} (Benar/Salah) harus memiliki 2 hingga 6 pernyataan yang seluruhnya terisi.`,
          );
          return;
        }
      } else if (q.type === 'matching') {
        const lefts = q.matchLeft || [];
        const rights = q.matchRight || [];
        if (
          lefts.length < 2 ||
          lefts.length > 6 ||
          rights.length < 2 ||
          rights.length > 6 ||
          lefts.some((l) => l.trim().length === 0) ||
          rights.some((r) => r.trim().length === 0)
        ) {
          setErrorMsg(
            `Soal #${num} (Memasangkan) wajib memiliki 2–6 butir kiri dan 2–6 butir kanan yang terisi lengkap.`,
          );
          return;
        }
        const validPairs = lefts.every(
          (_, idx) =>
            typeof q.matchPairs[idx] === 'number' &&
            q.matchPairs[idx] >= 0 &&
            q.matchPairs[idx] < rights.length,
        );
        if (!validPairs) {
          setErrorMsg(`Soal #${num} (Memasangkan): lengkapi kunci pasangan untuk seluruh baris kiri.`);
          return;
        }
      }
    }

    setSavingExam(true);
    try {
      await saveExamWithKey(user.uid, editingExamId, {
        title: examTitle,
        subject: examSubject,
        description: examDesc,
        durationMinutes: examDuration,
        isActive: examActive,
        isLocked: examLocked,
        scheduledStart: examStart,
        scheduledEnd: examEnd,
        questions: examQuestions,
      });
      setShowExamForm(false);
      setFeedbackMsg(`Paket soal "${examTitle.trim()}" dan kunci jawaban berhasil disimpan.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan paket soal.');
    } finally {
      setSavingExam(false);
    }
  };

  const navItems: { id: AdminTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'ringkasan', label: 'Ringkasan & Grafik', icon: BarChart3 },
    { id: 'realtime', label: 'Progress Realtime', icon: Activity },
    { id: 'pemeringkatan', label: 'Pemeringkatan', icon: Award },
    { id: 'rekap', label: 'Rekap Nilai', icon: FileSpreadsheet },
    { id: 'siswa', label: 'Data Siswa & Kartu', icon: IdCard },
    { id: 'sekolah', label: 'Kategori Sekolah', icon: Building2 },
    { id: 'paket', label: 'Paket Soal TKA', icon: BookOpen },
    ...(isSuperAdmin
      ? [{ id: 'admin' as const, label: 'Kelola Admin', icon: ShieldCheck }]
      : []),
  ];

  const showSchoolFilter =
    activeTab === 'ringkasan' ||
    activeTab === 'realtime' ||
    activeTab === 'pemeringkatan' ||
    activeTab === 'rekap' ||
    activeTab === 'siswa';

  return (
    <>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 print:hidden">
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* Sidebar Navigation */}
          <aside className="w-full lg:w-60 shrink-0 bg-white border border-slate-200 rounded-xl p-3 space-y-1">
            <div className="px-3 py-2 mb-1 border-b border-slate-100">
              <p className="text-xs font-medium text-slate-500">
                {isSuperAdmin ? 'Super Admin' : 'Admin Terdaftar'}
              </p>
              <p className="text-sm font-bold text-slate-900 truncate mt-0.5">{user.email}</p>
            </div>

            <div className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-blue-800 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'realtime' && realtimeStats.activeNow > 0 && (
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {realtimeStats.activeNow}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Main Admin Workspace */}
          <main className="flex-1 min-w-0 w-full space-y-6">
            {/* Top Workspace Header */}
            <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">
                  Dashboard Admin
                  {showSchoolFilter && selectedSchool ? ` · ${selectedSchool.name}` : ''}
                </p>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
                  {navItems.find((n) => n.id === activeTab)?.label}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {showSchoolFilter && (
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="admin-school-filter"
                      className="text-xs font-semibold text-slate-600 hidden sm:inline"
                    >
                      Filter Sekolah:
                    </label>
                    <select
                      id="admin-school-filter"
                      value={filterSchoolId}
                      onChange={(e) => setFilterSchoolId(e.target.value)}
                      className="px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800 max-w-[240px]"
                    >
                      <option value="all">Semua Sekolah ({schools.length})</option>
                      {sortedSchools.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    {filterSchoolId !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setFilterSchoolId('all')}
                        className="px-2.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                        title="Tampilkan semua sekolah"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                )}

                {activeTab === 'siswa' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowStudentImportModal(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Import Excel
                    </button>
                    <button
                      type="button"
                      disabled={filteredRegisteredStudents.length === 0}
                      onClick={() => setCardModalStudents(filteredRegisteredStudents)}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <IdCard className="w-3.5 h-3.5" />
                      Generate Kartu Ujian ({filteredRegisteredStudents.length})
                    </button>
                  </>
                )}

                {activeTab === 'rekap' && (
                  <button
                    type="button"
                    disabled={filteredStudentRows.length === 0}
                    onClick={() =>
                      exportGradeRecapCsv(
                        filteredStudentRows,
                        `rekap_nilai_tka_${new Date().toISOString().slice(0, 10)}.csv`,
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh Rekap CSV
                  </button>
                )}
              </div>
            </div>

          {feedbackMsg && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs sm:text-sm text-emerald-800 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {feedbackMsg}
              </span>
              <button
                type="button"
                onClick={() => setFeedbackMsg('')}
                className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
                aria-label="Tutup notifikasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs sm:text-sm text-red-700 flex items-center justify-between gap-3">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg('')}
                className="text-red-700 hover:text-red-900 cursor-pointer"
                aria-label="Tutup pesan kesalahan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
                ))}
              </div>
              <div className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {/* TAB 1: RINGKASAN & GRAFIK */}
              {activeTab === 'ringkasan' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs font-medium text-slate-500">Total Pengerjaan CAT</p>
                      <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
                        {overviewStats.totalSub}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {selectedSchool ? selectedSchool.name : 'Lembar jawaban terkumpul'}
                      </p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs font-medium text-slate-500">Rata-Rata Nilai</p>
                      <p className="font-mono text-2xl font-bold text-blue-800 tabular-nums mt-1">
                        {overviewStats.avgScore}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">Skala penilaian 0 – 100</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs font-medium text-slate-500">Ketuntasan (≥ 75)</p>
                      <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                        {overviewStats.passRate}%
                      </p>
                      <p className="text-xs text-slate-500 mt-1">Persentase memenuhi KKM</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs font-medium text-slate-500">
                        {selectedSchool ? 'Siswa Terdaftar Sekolah' : 'Kategori Sekolah Aktif'}
                      </p>
                      <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
                        {selectedSchool
                          ? filteredRegisteredStudents.length
                          : overviewStats.activeSchoolCount}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {selectedSchool
                          ? `Status: ${selectedSchool.isActive ? 'Aktif' : 'Nonaktif'}`
                          : `Dari ${schools.length} total sekolah`}
                      </p>
                    </div>
                  </div>

                  {/* Ringkasan Pantauan Progress Realtime */}
                  <section className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-xs font-bold text-slate-900">
                          Progress Realtime{selectedSchool ? ` (${selectedSchool.name})` : ''}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <span className="text-blue-800 font-semibold font-mono tabular-nums">
                          Login: {realtimeStats.loggedIn}
                        </span>
                        <span className="text-amber-700 font-semibold font-mono tabular-nums">
                          Mengerjakan: {realtimeStats.inProgress}
                        </span>
                        <span className="text-emerald-700 font-semibold font-mono tabular-nums">
                          Selesai: {realtimeStats.submitted}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('realtime')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      Buka Progress Realtime
                    </button>
                  </section>

                  <AdminCharts
                    studentRows={schoolFilteredEvaluatedRows}
                    schoolRows={schoolFilteredSchoolRankings}
                    totalActiveExams={exams.filter((e) => e.isActive).length}
                    selectedSchoolName={selectedSchool?.name ?? null}
                  />
                </div>
              )}

              {/* TAB: PROGRESS REALTIME */}
              {activeTab === 'realtime' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-medium text-slate-500">Total Sesi Tercatat</p>
                        <Activity className="w-4 h-4 text-slate-400" />
                      </div>
                      <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
                        {realtimeStats.total}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {selectedSchool ? selectedSchool.name : 'Seluruh sekolah'}
                      </p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-medium text-slate-500">Baru Login</p>
                        <UserCheck className="w-4 h-4 text-blue-700" />
                      </div>
                      <p className="font-mono text-2xl font-bold text-blue-800 tabular-nums mt-1">
                        {realtimeStats.loggedIn}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">Masuk ruang ujian</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-medium text-slate-500">Mengerjakan Soal</p>
                        <Clock className="w-4 h-4 text-amber-600" />
                      </div>
                      <p className="font-mono text-2xl font-bold text-amber-700 tabular-nums mt-1">
                        {realtimeStats.inProgress}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">Aktif menjawab soal</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-medium text-slate-500">Selesai</p>
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      </div>
                      <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                        {realtimeStats.submitted}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">Sudah mengirim jawaban</p>
                    </div>
                  </div>

                  <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-lg gap-1">
                        {(
                          [
                            { id: 'all', label: `Semua (${realtimeStats.total})` },
                            { id: 'logged_in', label: `Login (${realtimeStats.loggedIn})` },
                            { id: 'in_progress', label: `Mengerjakan (${realtimeStats.inProgress})` },
                            { id: 'submitted', label: `Selesai (${realtimeStats.submitted})` },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setRealtimeStatusFilter(tab.id)}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                              realtimeStatusFilter === tab.id
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Cari siswa, NISN, paket..."
                            className="pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                          />
                        </div>

                        <select
                          value={filterExamId}
                          onChange={(e) => setFilterExamId(e.target.value)}
                          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                        >
                          <option value="all">Semua Paket TKA</option>
                          {exams.map((ex) => (
                            <option key={ex.id} value={ex.id}>
                              {ex.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {filteredExamSessions.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        Belum ada aktivitas sesi siswa yang sesuai filter saat ini. Aktivitas login, pengerjaan soal, dan selesai akan muncul otomatis secara realtime.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500">
                              <th className="py-2.5 pr-3 font-semibold">Siswa &amp; NISN</th>
                              <th className="py-2.5 px-3 font-semibold">Sekolah &amp; Paket TKA</th>
                              <th className="py-2.5 px-3 font-semibold">Status</th>
                              <th className="py-2.5 px-3 font-semibold">Progress Soal</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Waktu</th>
                              <th className="py-2.5 pl-3 font-semibold text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredExamSessions.map((sess) => {
                              const pct =
                                sess.totalQuestions > 0
                                  ? Math.min(
                                      100,
                                      Math.round(
                                        (sess.answeredCount / sess.totalQuestions) * 100,
                                      ),
                                    )
                                  : 0;

                              return (
                                <tr key={sess.id} className="hover:bg-slate-50">
                                  <td className="py-3 pr-3">
                                    <div className="font-semibold text-slate-900">
                                      {sess.studentName}
                                    </div>
                                    <div className="text-xs font-mono text-slate-500 tabular-nums">
                                      NISN: {sess.nisn}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3">
                                    <div className="text-slate-800 font-medium">
                                      {sess.schoolName}
                                    </div>
                                    <div className="text-xs text-slate-500">
                                      {sess.examTitle} · {sess.subject}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 whitespace-nowrap">
                                    {sess.status === 'logged_in' && (
                                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-md">
                                        <span className="w-1.5 h-1.5 rounded-full bg-blue-700" />
                                        Login
                                      </span>
                                    )}
                                    {sess.status === 'in_progress' && (
                                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md">
                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse" />
                                        Mengerjakan Soal
                                      </span>
                                    )}
                                    {sess.status === 'submitted' && (
                                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Selesai
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 px-3 min-w-[200px]">
                                    <div className="flex items-center justify-between text-xs mb-1">
                                      <span className="font-mono font-semibold text-slate-800 tabular-nums">
                                        {sess.answeredCount}/{sess.totalQuestions} dijawab ({pct}%)
                                      </span>
                                      <span className="text-slate-500">
                                        Soal #{sess.currentQuestion}
                                      </span>
                                    </div>
                                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                      <div
                                        className={`h-full rounded-full transition-all duration-300 ${
                                          sess.status === 'submitted'
                                            ? 'bg-emerald-600'
                                            : sess.status === 'in_progress'
                                              ? 'bg-amber-500'
                                              : 'bg-blue-700'
                                        }`}
                                        style={{ width: `${Math.max(sess.answeredCount > 0 ? 5 : 0, pct)}%` }}
                                      />
                                    </div>
                                    {sess.flaggedCount > 0 && (
                                      <p className="text-[11px] text-amber-700 mt-1">
                                        {sess.flaggedCount} soal ragu-ragu
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-3 px-3 text-right whitespace-nowrap">
                                    <div className="text-xs font-mono text-slate-700 tabular-nums">
                                      Login: {formatClockTime(sess.loggedInAt)}
                                    </div>
                                    <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                      {sess.status === 'submitted'
                                        ? `Durasi: ${formatDuration(sess.durationSeconds ?? 0)}`
                                        : `Sisa: ${formatDuration(sess.remainingSeconds)}`}
                                    </div>
                                    <div className="text-[11px] text-slate-400">
                                      Update: {formatClockTime(sess.lastActivityAt)}
                                    </div>
                                  </td>
                                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void deleteExamSession(sess.id);
                                        setFeedbackMsg(`Log sesi "${sess.studentName}" dihapus.`);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      Hapus
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* TAB 2: PEMERINGKATAN */}
              {activeTab === 'pemeringkatan' && (
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setRankingMode('student')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          rankingMode === 'student'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        Peringkat Siswa
                      </button>
                      <button
                        type="button"
                        onClick={() => setRankingMode('school')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          rankingMode === 'school'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        Peringkat Sekolah
                      </button>
                      <button
                        type="button"
                        onClick={() => setRankingMode('district')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          rankingMode === 'district'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Peringkat Kecamatan
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder={
                            rankingMode === 'student'
                              ? 'Cari siswa / NISN...'
                              : rankingMode === 'school'
                                ? 'Cari sekolah / kecamatan...'
                                : 'Cari kecamatan / sekolah...'
                          }
                          className="pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                        />
                      </div>

                      <select
                        value={filterDistrictKey}
                        onChange={(e) => {
                          const nextDist = e.target.value;
                          setFilterDistrictKey(nextDist);
                          if (
                            nextDist !== 'all' &&
                            filterSchoolId !== 'all' &&
                            schoolDistrictKeyMap.get(filterSchoolId) !== nextDist
                          ) {
                            setFilterSchoolId('all');
                          }
                        }}
                        className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      >
                        <option value="all">Semua Kecamatan</option>
                        {districtOptions.map((d) => (
                          <option key={d.key} value={d.key}>
                            {d.label}
                          </option>
                        ))}
                      </select>

                      {rankingMode === 'student' && (
                        <select
                          value={filterSchoolId}
                          onChange={(e) => setFilterSchoolId(e.target.value)}
                          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                        >
                          <option value="all">Semua Sekolah</option>
                          {schools
                            .filter(
                              (s) =>
                                filterDistrictKey === 'all' ||
                                normalizeDistrictName(s.district).key === filterDistrictKey,
                            )
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                        </select>
                      )}

                      {rankingMode === 'school' && (
                        <button
                          type="button"
                          onClick={() => setSchoolRankingGroupByDistrict((prev) => !prev)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                            schoolRankingGroupByDistrict
                              ? 'bg-blue-50 text-blue-800 border-blue-300'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          {schoolRankingGroupByDistrict
                            ? 'Tampilan Per Kecamatan: Aktif'
                            : 'Kelompokkan per Kecamatan'}
                        </button>
                      )}

                      {rankingMode === 'district' && filteredDistrictRows.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const allKeys = filteredDistrictRows.map((d) => d.districtKey);
                            const allCollapsed =
                              allKeys.length > 0 &&
                              allKeys.every((k) => collapsedDistrictKeys.includes(k));
                            setCollapsedDistrictKeys(allCollapsed ? [] : allKeys);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border bg-white text-slate-700 border-slate-300 hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          {filteredDistrictRows.every((d) =>
                            collapsedDistrictKeys.includes(d.districtKey),
                          )
                            ? 'Tampilkan Semua Sekolah'
                            : 'Tutup Semua Sekolah'}
                        </button>
                      )}

                      <select
                        value={filterExamId}
                        onChange={(e) => setFilterExamId(e.target.value)}
                        className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      >
                        <option value="all">Semua Paket TKA</option>
                        {exams.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {rankingMode === 'student' ? (
                    filteredStudentRows.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        Tidak ada data peringkat siswa yang sesuai filter.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500">
                              <th className="py-2.5 pr-3 font-semibold">Peringkat</th>
                              <th className="py-2.5 px-3 font-semibold">Siswa</th>
                              <th className="py-2.5 px-3 font-semibold">Asal Sekolah</th>
                              <th className="py-2.5 px-3 font-semibold">Paket TKA</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Benar</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Durasi</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Nilai</th>
                              <th className="py-2.5 pl-3 font-semibold text-right">Predikat</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredStudentRows.map((row, idx) => {
                              const pred = getPredikat(row.score);
                              return (
                                <tr key={row.submissionId} className="hover:bg-slate-50">
                                  <td className="py-3 pr-3 font-mono font-bold text-slate-900 tabular-nums">
                                    #{idx + 1}
                                  </td>
                                  <td className="py-3 px-3">
                                    <div className="font-semibold text-slate-900">{row.studentName}</div>
                                    <div className="text-xs font-mono text-slate-500 tabular-nums">
                                      NISN: {row.nisn}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 text-slate-700">{row.schoolName}</td>
                                  <td className="py-3 px-3">
                                    <div className="text-slate-800">{row.examTitle}</div>
                                    <div className="text-xs text-slate-500">{row.subject}</div>
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                                    {row.correctCount}/{row.totalQuestions}
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                                    {formatDuration(row.durationSeconds)}
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                                    {row.score}
                                  </td>
                                  <td
                                    className={`py-3 pl-3 text-right text-xs font-semibold ${
                                      pred.tone === 'emerald'
                                        ? 'text-emerald-700'
                                        : pred.tone === 'blue'
                                          ? 'text-blue-800'
                                          : pred.tone === 'amber'
                                            ? 'text-amber-700'
                                            : 'text-red-700'
                                    }`}
                                  >
                                    {pred.label}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )
                  ) : rankingMode === 'school' ? (
                    filteredSchoolRows.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        Belum ada data sekolah untuk diperingkatkan.
                      </div>
                    ) : schoolRankingGroupByDistrict ? (
                      <div className="space-y-5">
                        {groupedSchoolRowsByDistrict.map((group) => (
                          <div
                            key={group.districtKey}
                            className="border border-slate-200 rounded-xl overflow-hidden"
                          >
                            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <MapPin className="w-4 h-4 text-blue-800" />
                                <span className="text-sm font-bold text-slate-900">
                                  Kecamatan: {group.districtLabel}
                                </span>
                              </div>
                              <span className="text-xs font-medium text-slate-600">
                                {group.schools.length} sekolah terdaftar
                              </span>
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full text-sm text-left border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-200 text-xs text-slate-500 bg-white">
                                    <th className="py-2.5 pl-4 pr-3 font-semibold">Peringkat Kec.</th>
                                    <th className="py-2.5 px-3 font-semibold">Peringkat Umum</th>
                                    <th className="py-2.5 px-3 font-semibold">Nama Sekolah</th>
                                    <th className="py-2.5 px-3 font-semibold text-right">Pengerjaan</th>
                                    <th className="py-2.5 px-3 font-semibold text-right">Siswa Unik</th>
                                    <th className="py-2.5 px-3 font-semibold text-right">Tertinggi</th>
                                    <th className="py-2.5 px-3 font-semibold text-right">Terendah</th>
                                    <th className="py-2.5 px-3 font-semibold text-right">Ketuntasan</th>
                                    <th className="py-2.5 pl-3 pr-4 font-semibold text-right">Rata-Rata</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {group.schools.map((sch) => (
                                    <tr key={sch.schoolId} className="hover:bg-slate-50">
                                      <td className="py-2.5 pl-4 pr-3 font-mono font-bold text-blue-800 tabular-nums">
                                        #{sch.districtRank}
                                      </td>
                                      <td className="py-2.5 px-3 font-mono text-xs font-semibold text-slate-600 tabular-nums">
                                        #{sch.rank}
                                      </td>
                                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                                        {sch.schoolName}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                                        {sch.totalSubmissions}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                                        {sch.uniqueStudents}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                                        {sch.totalSubmissions > 0 ? sch.highestScore : '-'}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                                        {sch.totalSubmissions > 0 ? sch.lowestScore : '-'}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                                        {sch.totalSubmissions > 0 ? `${sch.passRate}%` : '-'}
                                      </td>
                                      <td className="py-2.5 pl-3 pr-4 text-right font-mono font-bold text-blue-800 tabular-nums">
                                        {sch.totalSubmissions > 0 ? sch.avgScore : '-'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500">
                              <th className="py-2.5 pr-3 font-semibold">
                                {filterDistrictKey !== 'all' ? 'Peringkat Kec.' : 'Peringkat'}
                              </th>
                              <th className="py-2.5 px-3 font-semibold">
                                {filterDistrictKey !== 'all' ? 'Peringkat Umum' : 'Peringkat Kec.'}
                              </th>
                              <th className="py-2.5 px-3 font-semibold">Nama Sekolah</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Pengerjaan</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Siswa Unik</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Tertinggi</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Terendah</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Ketuntasan</th>
                              <th className="py-2.5 pl-3 font-semibold text-right">Rata-Rata</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredSchoolRows.map((sch) => (
                              <tr key={sch.schoolId} className="hover:bg-slate-50">
                                <td className="py-3 pr-3 font-mono font-bold text-slate-900 tabular-nums">
                                  #{filterDistrictKey !== 'all' ? sch.districtRank : sch.rank}
                                </td>
                                <td className="py-3 px-3 font-mono text-xs text-slate-700 tabular-nums">
                                  {filterDistrictKey !== 'all' ? (
                                    <span className="font-semibold text-slate-600">#{sch.rank}</span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 font-semibold text-blue-800">
                                      #{sch.districtRank}
                                      <span className="text-[11px] font-sans font-normal text-slate-500">
                                        di {sch.district !== '-' ? sch.district : 'Belum Diisi'}
                                      </span>
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-3">
                                  <div className="font-semibold text-slate-900">{sch.schoolName}</div>
                                  <div className="text-xs text-slate-500">
                                    Kecamatan: {sch.district || '-'}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                                  {sch.totalSubmissions}
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                                  {sch.uniqueStudents}
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700">
                                  {sch.totalSubmissions > 0 ? sch.highestScore : '-'}
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                                  {sch.totalSubmissions > 0 ? sch.lowestScore : '-'}
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                                  {sch.totalSubmissions > 0 ? `${sch.passRate}%` : '-'}
                                </td>
                                <td className="py-3 pl-3 text-right font-mono font-bold text-blue-800 tabular-nums">
                                  {sch.totalSubmissions > 0 ? sch.avgScore : '-'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  ) : filteredDistrictRows.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                      Belum ada data kecamatan untuk diperingkatkan.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500">
                            <th className="py-2.5 pr-3 font-semibold">Peringkat</th>
                            <th className="py-2.5 px-3 font-semibold">Kecamatan</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Sekolah</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Pengerjaan</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Siswa Unik</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Tertinggi</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Terendah</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Ketuntasan</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Rata-Rata</th>
                            <th className="py-2.5 pl-3 font-semibold text-right">Rincian</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredDistrictRows.map((dist) => {
                            const isExpanded = !collapsedDistrictKeys.includes(dist.districtKey);
                            const toggleExpand = () => {
                              setCollapsedDistrictKeys((prev) =>
                                prev.includes(dist.districtKey)
                                  ? prev.filter((k) => k !== dist.districtKey)
                                  : [...prev, dist.districtKey],
                              );
                            };

                            return (
                              <Fragment key={dist.districtKey}>
                                <tr
                                  onClick={toggleExpand}
                                  className="hover:bg-slate-50 cursor-pointer transition-colors"
                                >
                                  <td className="py-3 pr-3 font-mono font-bold text-slate-900 tabular-nums">
                                    #{dist.rank}
                                  </td>
                                  <td className="py-3 px-3">
                                    <div className="font-semibold text-slate-900">{dist.district}</div>
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                                    {dist.schoolCount}
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                                    {dist.totalSubmissions}
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                                    {dist.uniqueStudents}
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700">
                                    {dist.totalSubmissions > 0 ? dist.highestScore : '-'}
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                                    {dist.totalSubmissions > 0 ? dist.lowestScore : '-'}
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                                    {dist.totalSubmissions > 0 ? `${dist.passRate}%` : '-'}
                                  </td>
                                  <td className="py-3 px-3 text-right font-mono font-bold text-blue-800 tabular-nums">
                                    {dist.totalSubmissions > 0 ? dist.avgScore : '-'}
                                  </td>
                                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-blue-800 bg-blue-50 rounded-md">
                                      {isExpanded ? (
                                        <>
                                          <ChevronDown className="w-3.5 h-3.5" />
                                          Sekolah ({dist.schools.length})
                                        </>
                                      ) : (
                                        <>
                                          <ChevronRight className="w-3.5 h-3.5" />
                                          Sekolah ({dist.schools.length})
                                        </>
                                      )}
                                    </span>
                                  </td>
                                </tr>

                                {isExpanded && (
                                  <tr className="bg-slate-50/70">
                                    <td colSpan={10} className="px-4 py-3">
                                      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                                        <div className="px-3.5 py-2 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between">
                                          <span className="text-xs font-bold text-slate-800">
                                            Peringkat Sekolah di Kecamatan {dist.district}
                                          </span>
                                          <span className="text-[11px] text-slate-500">
                                            {dist.schools.length} sekolah
                                          </span>
                                        </div>
                                        {dist.schools.length === 0 ? (
                                          <div className="py-4 px-3.5 text-xs text-slate-500">
                                            Tidak ada sekolah yang sesuai filter di kecamatan ini.
                                          </div>
                                        ) : (
                                          <div className="overflow-x-auto">
                                            <table className="w-full text-xs text-left border-collapse">
                                              <thead>
                                                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                                                  <th className="py-2 pl-3.5 pr-2 font-semibold">
                                                    Peringkat Kec.
                                                  </th>
                                                  <th className="py-2 px-2 font-semibold">
                                                    Peringkat Umum
                                                  </th>
                                                  <th className="py-2 px-2 font-semibold">
                                                    Nama Sekolah
                                                  </th>
                                                  <th className="py-2 px-2 font-semibold text-right">
                                                    Pengerjaan
                                                  </th>
                                                  <th className="py-2 px-2 font-semibold text-right">
                                                    Siswa Unik
                                                  </th>
                                                  <th className="py-2 px-2 font-semibold text-right">
                                                    Tertinggi
                                                  </th>
                                                  <th className="py-2 px-2 font-semibold text-right">
                                                    Terendah
                                                  </th>
                                                  <th className="py-2 px-2 font-semibold text-right">
                                                    Ketuntasan
                                                  </th>
                                                  <th className="py-2 pl-2 pr-3.5 font-semibold text-right">
                                                    Rata-Rata
                                                  </th>
                                                </tr>
                                              </thead>
                                              <tbody className="divide-y divide-slate-100">
                                                {dist.schools.map((sch) => (
                                                  <tr
                                                    key={sch.schoolId}
                                                    className="hover:bg-slate-50"
                                                  >
                                                    <td className="py-2 pl-3.5 pr-2 font-mono font-bold text-blue-800 tabular-nums">
                                                      #{sch.districtRank}
                                                    </td>
                                                    <td className="py-2 px-2 font-mono text-slate-600 tabular-nums">
                                                      #{sch.rank}
                                                    </td>
                                                    <td className="py-2 px-2 font-semibold text-slate-900">
                                                      {sch.schoolName}
                                                    </td>
                                                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                                                      {sch.totalSubmissions}
                                                    </td>
                                                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                                                      {sch.uniqueStudents}
                                                    </td>
                                                    <td className="py-2 px-2 text-right font-mono tabular-nums text-emerald-700">
                                                      {sch.totalSubmissions > 0
                                                        ? sch.highestScore
                                                        : '-'}
                                                    </td>
                                                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-600">
                                                      {sch.totalSubmissions > 0
                                                        ? sch.lowestScore
                                                        : '-'}
                                                    </td>
                                                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                                                      {sch.totalSubmissions > 0
                                                        ? `${sch.passRate}%`
                                                        : '-'}
                                                    </td>
                                                    <td className="py-2 pl-2 pr-3.5 text-right font-mono font-bold text-blue-800 tabular-nums">
                                                      {sch.totalSubmissions > 0 ? sch.avgScore : '-'}
                                                    </td>
                                                  </tr>
                                                ))}
                                              </tbody>
                                            </table>
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {/* TAB 3: REKAP NILAI */}
              {activeTab === 'rekap' && (
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Buku Rekap Nilai Resmi (Akses Terbatas Admin)
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Menampilkan seluruh hasil koreksi otomatis berdasarkan kunci jawaban paket soal.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari nama, NISN, sekolah..."
                          className="pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                        />
                      </div>
                      <select
                        value={filterSchoolId}
                        onChange={(e) => setFilterSchoolId(e.target.value)}
                        className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      >
                        <option value="all">Semua Sekolah</option>
                        {schools.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={filterExamId}
                        onChange={(e) => setFilterExamId(e.target.value)}
                        className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      >
                        <option value="all">Semua Paket TKA</option>
                        {exams.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {filteredStudentRows.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                      Belum ada rekap nilai yang tersedia.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500">
                            <th className="py-2.5 pr-3 font-semibold">Siswa & NISN</th>
                            <th className="py-2.5 px-3 font-semibold">Sekolah</th>
                            <th className="py-2.5 px-3 font-semibold">Paket TKA</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Benar/Total</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Nilai</th>
                            <th className="py-2.5 px-3 font-semibold">Predikat</th>
                            <th className="py-2.5 pl-3 font-semibold text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredStudentRows.map((row) => {
                            const pred = getPredikat(row.score);
                            return (
                              <tr key={row.submissionId} className="hover:bg-slate-50">
                                <td className="py-3 pr-3">
                                  <div className="font-semibold text-slate-900">{row.studentName}</div>
                                  <div className="text-xs font-mono text-slate-500 tabular-nums">
                                    {row.nisn}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-slate-700">{row.schoolName}</td>
                                <td className="py-3 px-3">
                                  <div className="text-slate-800">{row.examTitle}</div>
                                  <div className="text-xs text-slate-500">
                                    {row.subject} · {formatDuration(row.durationSeconds)}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                                  {row.correctCount}/{row.totalQuestions}
                                </td>
                                <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                                  {row.score}
                                </td>
                                <td
                                  className={`py-3 px-3 text-xs font-semibold ${
                                    pred.tone === 'emerald'
                                      ? 'text-emerald-700'
                                      : pred.tone === 'blue'
                                        ? 'text-blue-800'
                                        : pred.tone === 'amber'
                                          ? 'text-amber-700'
                                          : 'text-red-700'
                                  }`}
                                >
                                  {pred.label}
                                </td>
                                <td className="py-3 pl-3 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => setInspectSubmissionId(row.submissionId)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 rounded-md transition-colors cursor-pointer mr-1"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    Rincian
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void deleteSubmissionAndGrade(row.submissionId);
                                      setFeedbackMsg(`Data pengerjaan ${row.studentName} dihapus.`);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Hapus
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {/* TAB: DATA SISWA & KARTU UJIAN BARCODE */}
              {activeTab === 'siswa' && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  <form
                    onSubmit={(e) => void handleSaveStudent(e)}
                    className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                  >
                    <h2 className="font-display text-base font-bold text-slate-900">
                      {editingStudentId ? 'Ubah Data Siswa' : 'Tambah Data Siswa Baru'}
                    </h2>

                    <div>
                      <label htmlFor="stu-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Nama Lengkap Siswa
                      </label>
                      <input
                        id="stu-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={100}
                        value={stuName}
                        onChange={(e) => setStuName(e.target.value)}
                        placeholder="Contoh: Bintang Pratama"
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="stu-nisn" className="block text-xs font-semibold text-slate-700 mb-1.5">
                          NISN
                        </label>
                        <input
                          id="stu-nisn"
                          type="text"
                          required
                          maxLength={30}
                          value={stuNisn}
                          onChange={(e) => setStuNisn(e.target.value.replace(/\s+/g, ''))}
                          placeholder="0134567890"
                          className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                        />
                      </div>

                      <div>
                        <label htmlFor="stu-gender" className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Jenis Kelamin
                        </label>
                        <select
                          id="stu-gender"
                          value={stuGender}
                          onChange={(e) =>
                            setStuGender(e.target.value as 'Laki-Laki' | 'Perempuan')
                          }
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                        >
                          <option value="Laki-Laki">Laki-Laki</option>
                          <option value="Perempuan">Perempuan</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="stu-school" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Asal Sekolah
                      </label>
                      <select
                        id="stu-school"
                        required
                        value={stuSchoolId || schools[0]?.id || ''}
                        onChange={(e) => setStuSchoolId(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      >
                        {schools.length === 0 ? (
                          <option value="">Belum ada sekolah terdaftar</option>
                        ) : (
                          schools
                            .slice()
                            .sort((a, b) => a.name.localeCompare(b.name, 'id'))
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))
                        )}
                      </select>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="stu-part-no" className="block text-xs font-semibold text-slate-700">
                          Nomor Peserta / Username Login
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setStuParticipantNumber(generateParticipantNumber(stuNisn || '0001'))
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 hover:underline cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Buat Otomatis
                        </button>
                      </div>
                      <input
                        id="stu-part-no"
                        type="text"
                        maxLength={40}
                        value={stuParticipantNumber}
                        onChange={(e) =>
                          setStuParticipantNumber(
                            e.target.value.replace(/[\s-]+/g, '').toUpperCase(),
                          )
                        }
                        placeholder="Kosongkan untuk generate otomatis"
                        className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="stu-password" className="block text-xs font-semibold text-slate-700">
                          Password Login Ujian
                        </label>
                        <button
                          type="button"
                          onClick={() => setStuExamPassword(generateExamPassword())}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-800 hover:underline cursor-pointer"
                        >
                          <KeyRound className="w-3 h-3" />
                          Generate Password
                        </button>
                      </div>
                      <input
                        id="stu-password"
                        type="text"
                        maxLength={32}
                        value={stuExamPassword}
                        onChange={(e) => setStuExamPassword(e.target.value.replace(/\s+/g, ''))}
                        placeholder="Kosongkan untuk generate otomatis"
                        className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label htmlFor="stu-class" className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Kelas
                        </label>
                        <input
                          id="stu-class"
                          type="text"
                          maxLength={40}
                          value={stuClassName}
                          onChange={(e) => setStuClassName(e.target.value)}
                          placeholder="Kelas 6"
                          className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label htmlFor="stu-room" className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Ruang
                        </label>
                        <input
                          id="stu-room"
                          type="text"
                          maxLength={60}
                          value={stuRoomName}
                          onChange={(e) => setStuRoomName(e.target.value)}
                          placeholder="Ruang 01"
                          className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label htmlFor="stu-session" className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Sesi
                        </label>
                        <input
                          id="stu-session"
                          type="text"
                          maxLength={40}
                          value={stuSessionName}
                          onChange={(e) => setStuSessionName(e.target.value)}
                          placeholder="Sesi 1"
                          className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={stuActive}
                        onChange={(e) => setStuActive(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300"
                      />
                      Peserta aktif terdaftar
                    </label>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={savingStudent || schools.length === 0}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {savingStudent
                          ? 'Menyimpan...'
                          : editingStudentId
                            ? 'Simpan Perubahan'
                            : 'Tambah Siswa'}
                      </button>
                      {editingStudentId && (
                        <button
                          type="button"
                          onClick={resetStudentForm}
                          className="px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                        >
                          Batal
                        </button>
                      )}
                    </div>
                  </form>

                  <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-display text-base font-bold text-slate-900">
                          Daftar Siswa Terdaftar ({filteredRegisteredStudents.length})
                        </h2>
                        <button
                          type="button"
                          onClick={() => setShowStudentImportModal(true)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          Import Excel
                        </button>
                        {missingPasswordStudentsCount > 0 && (
                          <button
                            type="button"
                            disabled={generatingPasswords}
                            onClick={() => void handleGenerateMissingPasswords()}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            {generatingPasswords
                              ? 'Membuat...'
                              : `Generate Password (${missingPasswordStudentsCount})`}
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={studentSearchQuery}
                            onChange={(e) => setStudentSearchQuery(e.target.value)}
                            placeholder="Cari nama, NISN, nomor..."
                            className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                          />
                        </div>
                        <select
                          value={filterSchoolId}
                          onChange={(e) => setFilterSchoolId(e.target.value)}
                          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                        >
                          <option value="all">Semua Sekolah</option>
                          {sortedSchools.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {filteredRegisteredStudents.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        Belum ada data siswa yang ditambahkan. Gunakan formulir di sebelah kiri untuk menambahkan siswa dan membuat kartu ujian berbarcode.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500">
                              <th className="py-2.5 pr-3 font-semibold">Siswa &amp; NISN</th>
                              <th className="py-2.5 px-3 font-semibold">No. Peserta &amp; Password</th>
                              <th className="py-2.5 px-3 font-semibold">Sekolah &amp; Ruang</th>
                              <th className="py-2.5 pl-3 font-semibold text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredRegisteredStudents.map((st) => (
                              <tr key={st.id} className="hover:bg-slate-50">
                                <td className="py-3 pr-3">
                                  <div className="font-semibold text-slate-900">{st.studentName}</div>
                                  <div className="text-xs font-mono text-slate-500 tabular-nums">
                                    NISN: {st.nisn} · {st.gender}
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <div className="font-mono text-xs font-semibold text-blue-900 tabular-nums">
                                    {st.participantNumber}
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-0.5">
                                    <span className="text-[11px] text-slate-500">Password:</span>
                                    {st.examPassword ? (
                                      <span className="font-mono text-[11px] font-bold text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">
                                        {st.examPassword}
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-amber-700 font-medium">
                                        Belum digenerate
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <div className="text-slate-800">{st.schoolName}</div>
                                  <div className="text-xs text-slate-500">
                                    {[st.className, st.roomName, st.sessionName]
                                      .filter(Boolean)
                                      .join(' · ') || '-'}
                                  </div>
                                </td>
                                <td className="py-3 pl-3 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => void handleRegenerateStudentPassword(st)}
                                    title="Generate password baru untuk siswa ini"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-md transition-colors cursor-pointer mr-1"
                                  >
                                    <KeyRound className="w-3.5 h-3.5" />
                                    {st.examPassword ? 'Reset Sandi' : 'Buat Sandi'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCardModalStudents([st])}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors cursor-pointer mr-1"
                                  >
                                    <IdCard className="w-3.5 h-3.5" />
                                    Kartu Ujian
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleEditStudent(st)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 rounded-md transition-colors cursor-pointer mr-1"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    Ubah
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void deleteStudent(st.id, st.participantNumber);
                                      setFeedbackMsg(`Data siswa "${st.studentName}" dihapus.`);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Hapus
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* TAB 4: KATEGORI NAMA SEKOLAH */}
              {activeTab === 'sekolah' && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  <form
                    onSubmit={(e) => void handleSaveSchool(e)}
                    className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                  >
                    <h2 className="font-display text-base font-bold text-slate-900">
                      {editingSchoolId ? 'Ubah Data Sekolah' : 'Input Kategori Sekolah Baru'}
                    </h2>

                    <div>
                      <label htmlFor="sch-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Nama Sekolah
                      </label>
                      <input
                        id="sch-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={120}
                        value={schoolName}
                        onChange={(e) => setSchoolName(e.target.value)}
                        placeholder="Contoh: SDN 03 Pondok Indah"
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>

                    <div>
                      <label htmlFor="sch-npsn" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        NPSN / Kode Sekolah (Opsional)
                      </label>
                      <input
                        id="sch-npsn"
                        type="text"
                        maxLength={32}
                        value={schoolNpsn}
                        onChange={(e) => setSchoolNpsn(e.target.value)}
                        placeholder="Contoh: 20105501"
                        className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>

                    <div>
                      <label htmlFor="sch-district" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Kecamatan / Wilayah
                      </label>
                      <input
                        id="sch-district"
                        type="text"
                        maxLength={80}
                        value={schoolDistrict}
                        onChange={(e) => setSchoolDistrict(e.target.value)}
                        placeholder="Contoh: Kebayoran Lama"
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>

                    <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={schoolActive}
                        onChange={(e) => setSchoolActive(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-blue-800"
                      />
                      <span>Aktif (dapat dipilih oleh siswa di CAT)</span>
                    </label>

                    <div className="flex items-center gap-2.5 pt-2">
                      <button
                        type="submit"
                        disabled={savingSchool}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {savingSchool
                          ? 'Menyimpan...'
                          : editingSchoolId
                            ? 'Simpan Perubahan'
                            : 'Tambah Sekolah'}
                      </button>
                      {editingSchoolId && (
                        <button
                          type="button"
                          onClick={resetSchoolForm}
                          className="px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          Batal
                        </button>
                      )}
                    </div>
                  </form>

                  <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Daftar Sekolah Terdaftar ({schools.length})
                    </h2>

                    {schools.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        Belum ada sekolah. Tambahkan nama sekolah melalui formulir di samping atau muat data contoh.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500">
                              <th className="py-2.5 pr-3 font-semibold">Nama Sekolah</th>
                              <th className="py-2.5 px-3 font-semibold">NPSN</th>
                              <th className="py-2.5 px-3 font-semibold">Wilayah</th>
                              <th className="py-2.5 px-3 font-semibold">Status</th>
                              <th className="py-2.5 pl-3 font-semibold text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {schools
                              .slice()
                              .sort((a, b) => a.name.localeCompare(b.name, 'id'))
                              .map((sch) => (
                                <tr key={sch.id} className="hover:bg-slate-50">
                                  <td className="py-3 pr-3 font-semibold text-slate-900">
                                    {sch.name}
                                  </td>
                                  <td className="py-3 px-3 font-mono text-xs text-slate-600 tabular-nums">
                                    {sch.npsn || '-'}
                                  </td>
                                  <td className="py-3 px-3 text-slate-600">{sch.district || '-'}</td>
                                  <td className="py-3 px-3 text-xs font-semibold">
                                    {sch.isActive ? (
                                      <span className="text-emerald-700">Aktif</span>
                                    ) : (
                                      <span className="text-slate-500">Nonaktif</span>
                                    )}
                                  </td>
                                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => handleEditSchool(sch)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 rounded-md transition-colors cursor-pointer mr-1"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      Ubah
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void deleteSchool(sch.id);
                                        setFeedbackMsg(`Sekolah "${sch.name}" dihapus.`);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      Hapus
                                    </button>
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* TAB 5: PAKET SOAL TKA (LOCK, JADWAL, DURASI, GAMBAR SOAL & JAWABAN) */}
              {activeTab === 'paket' && (
                <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Bank Soal, Kunci Akses &amp; Jadwal Paket TKA Kelas 6
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Atur kunci paket, waktu buka/tutup, durasi pengerjaan, serta soal dan pilihan jawaban bergambar.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenNewExam}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Buat Paket Soal Baru
                    </button>
                  </div>

                  {exams.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                      Belum ada paket soal TKA. Klik Buat Paket Soal Baru untuk menambahkan.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
                      {exams.map((ex) => {
                        const avail = getExamAvailability(ex);
                        const isLocked = ex.isLocked ?? false;
                        return (
                          <div
                            key={ex.id}
                            className="p-5 flex flex-wrap items-start justify-between gap-4 hover:bg-slate-50/60"
                          >
                            <div className="space-y-1.5 max-w-2xl">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span className="font-semibold text-blue-800">{ex.subject}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{ex.questionCount} Soal</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{ex.durationMinutes} Menit</span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`inline-flex items-center gap-1 font-semibold ${
                                    avail.status === 'open'
                                      ? 'text-emerald-700'
                                      : avail.status === 'upcoming'
                                        ? 'text-amber-700'
                                        : 'text-red-700'
                                  }`}
                                >
                                  {isLocked ? (
                                    <Lock className="w-3 h-3" />
                                  ) : (
                                    <Unlock className="w-3 h-3" />
                                  )}
                                  {avail.label}
                                </span>
                              </div>

                              <h3 className="font-display text-base font-bold text-slate-900">
                                {ex.title}
                              </h3>
                              <p className="text-xs text-slate-600">{ex.description}</p>

                              {(ex.scheduledStart || ex.scheduledEnd) && (
                                <p className="text-xs font-mono text-slate-500 pt-0.5">
                                  Jadwal:{' '}
                                  {ex.scheduledStart ? formatScheduleLabel(ex.scheduledStart) : 'Langsung Buka'}
                                  {' — '}
                                  {ex.scheduledEnd ? formatScheduleLabel(ex.scheduledEnd) : 'Tanpa Batas Tutup'}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  void updateExamScheduleAndLock(ex, { isLocked: !isLocked });
                                  setFeedbackMsg(
                                    !isLocked
                                      ? `Paket "${ex.title}" dikunci.`
                                      : `Kunci paket "${ex.title}" dibuka.`,
                                  );
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                                  isLocked
                                    ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                                }`}
                              >
                                {isLocked ? (
                                  <>
                                    <Unlock className="w-3.5 h-3.5" />
                                    Buka Kunci
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3.5 h-3.5" />
                                    Kunci Soal
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenScheduleModal(ex)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                              >
                                <CalendarClock className="w-3.5 h-3.5" />
                                Atur Waktu
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  void updateExamScheduleAndLock(ex, { isActive: !ex.isActive })
                                }
                                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                              >
                                {ex.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleEditExam(ex)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Edit Soal
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  void deleteExamAndKey(ex.id);
                                  setFeedbackMsg(`Paket "${ex.title}" dihapus.`);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Hapus
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* TAB 6: KELOLA ADMIN (KHUSUS SUPER ADMIN) */}
              {activeTab === 'admin' && isSuperAdmin && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                  <form
                    onSubmit={(e) => void handleAddAdmin(e)}
                    className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                  >
                    <div className="space-y-1">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Daftarkan Admin Baru
                      </h2>
                      <p className="text-xs text-slate-500">
                        Tambahkan email Google koordinator/operator agar dapat masuk ke Dashboard Admin.
                      </p>
                    </div>

                    <div>
                      <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Email Google Admin
                      </label>
                      <input
                        id="admin-email"
                        type="email"
                        required
                        maxLength={120}
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        placeholder="contoh: operator.tka@gmail.com"
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>

                    <div>
                      <label htmlFor="admin-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Nama / Jabatan (Opsional)
                      </label>
                      <input
                        id="admin-name"
                        type="text"
                        maxLength={100}
                        value={newAdminName}
                        onChange={(e) => setNewAdminName(e.target.value)}
                        placeholder="Contoh: Ibu Sari — Koordinator SDN 01"
                        className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingAdmin}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {savingAdmin ? 'Mendaftarkan...' : 'Tambahkan Email Admin'}
                    </button>
                  </form>

                  <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Daftar Akun Administrator ({adminEmails.length + 1})
                    </h2>

                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500">
                            <th className="py-2.5 pr-3 font-semibold">Email</th>
                            <th className="py-2.5 px-3 font-semibold">Nama / Keterangan</th>
                            <th className="py-2.5 px-3 font-semibold">Peran &amp; Status</th>
                            <th className="py-2.5 pl-3 font-semibold text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          <tr className="bg-blue-50/40">
                            <td className="py-3 pr-3 font-mono text-xs font-semibold text-slate-900">
                              {user.email}
                            </td>
                            <td className="py-3 px-3 text-slate-700">Pemilik Portal</td>
                            <td className="py-3 px-3 text-xs font-semibold text-blue-800">
                              Super Admin · Aktif Permanen
                            </td>
                            <td className="py-3 pl-3 text-right text-xs text-slate-400">
                              Utama
                            </td>
                          </tr>
                          {adminEmails.map((adm) => (
                            <tr key={adm.id} className="hover:bg-slate-50">
                              <td className="py-3 pr-3 font-mono text-xs font-medium text-slate-900">
                                {adm.email}
                              </td>
                              <td className="py-3 px-3 text-slate-700">{adm.name || '-'}</td>
                              <td className="py-3 px-3 text-xs font-semibold">
                                {adm.isActive ? (
                                  <span className="text-emerald-700">Admin · Aktif</span>
                                ) : (
                                  <span className="text-slate-500">Admin · Nonaktif</span>
                                )}
                              </td>
                              <td className="py-3 pl-3 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void updateAdminEmailStatus(adm.id, {
                                      name: adm.name,
                                      isActive: !adm.isActive,
                                    });
                                    setFeedbackMsg(
                                      `Status admin ${adm.email} diubah menjadi ${!adm.isActive ? 'Aktif' : 'Nonaktif'}.`,
                                    );
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer mr-1"
                                >
                                  {adm.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void deleteAdminEmail(adm.id);
                                    setFeedbackMsg(`Akses admin ${adm.email} dihapus.`);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Hapus
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Modal: Atur Waktu, Jadwal & Kunci Paket */}
      {scheduleModalExam && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveScheduleModal(e)}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Atur Waktu &amp; Kunci Paket
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{scheduleModalExam.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setScheduleModalExam(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Durasi Pengerjaan (Menit)
                </label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  required
                  value={schedDuration}
                  onChange={(e) => setSchedDuration(Number(e.target.value) || 30)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Waktu Mulai / Buka Otomatis (Opsional)
                </label>
                <input
                  type="datetime-local"
                  value={schedStart}
                  onChange={(e) => setSchedStart(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Waktu Selesai / Tutup Otomatis (Opsional)
                </label>
                <input
                  type="datetime-local"
                  value={schedEnd}
                  onChange={(e) => setSchedEnd(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedLocked}
                  onChange={(e) => setSchedLocked(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300"
                />
                <span>Kunci paket soal (tidak dapat dikerjakan siswa)</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setScheduleModalExam(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingSched}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {savingSched ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Detail Jawaban Siswa */}
      {inspectedSubmission && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Rincian Jawaban · {inspectedSubmission.studentName}
                </h2>
                <p className="text-xs text-slate-500">
                  {inspectedSubmission.schoolName} · {inspectedSubmission.examTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectSubmissionId(null)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Tutup detail"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {(() => {
                const exam = exams.find((e) => e.id === inspectedSubmission.examId);
                const key = examKeys[inspectedSubmission.examId];
                if (!exam) {
                  return (
                    <p className="text-sm text-slate-600">
                      Paket soal asli telah dihapus. Total soal terjawab: {inspectedSubmission.answeredCount}/{inspectedSubmission.totalQuestions}.
                    </p>
                  );
                }

                return exam.questions.map((q, idx) => {
                  const chosen = inspectedSubmission.answers[idx];
                  const correct = key?.answers[idx];
                  const qType = getQuestionType(q);
                  const answered = isQuestionAnswered(q, chosen);
                  const isCorrect = isAnswerCorrect(chosen, correct);
                  const singleChosenIdx =
                    qType === 'single'
                      ? typeof chosen === 'number'
                        ? chosen
                        : chosen && typeof chosen === 'object'
                          ? (chosen.values?.[0] ?? -1)
                          : -1
                      : -1;
                  const singleCorrectIdx =
                    qType === 'single'
                      ? typeof correct === 'number'
                        ? correct
                        : correct && typeof correct === 'object'
                          ? (correct.values?.[0] ?? -1)
                          : -1
                      : -1;

                  return (
                    <div key={q.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-800">
                            Soal {idx + 1} · {q.topic}
                          </span>
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[11px] font-medium">
                            {getQuestionTypeLabel(qType)}
                          </span>
                        </div>
                        {isCorrect ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Benar
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                            <XCircle className="w-3.5 h-3.5" />
                            {answered ? 'Salah' : 'Tidak Dijawab'}
                          </span>
                        )}
                      </div>
                      {q.imageUrl && (
                        <img
                          src={q.imageUrl}
                          alt={`Gambar soal ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="max-h-40 rounded-lg border border-slate-200 object-contain bg-white p-1"
                        />
                      )}
                      <p className="text-sm font-medium text-slate-900 whitespace-pre-line">
                        {q.prompt}
                      </p>
                      <div className="text-xs text-slate-600 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1 bg-slate-50 rounded-lg p-2.5 border border-slate-200">
                          <span className="block text-[11px] text-slate-500">Jawaban Siswa</span>
                          <strong className="block text-slate-900">
                            {formatAnswerSummary(q, chosen)}
                          </strong>
                          {singleChosenIdx >= 0 && q.optionImages?.[singleChosenIdx] && (
                            <img
                              src={q.optionImages[singleChosenIdx]}
                              alt="Gambar jawaban siswa"
                              referrerPolicy="no-referrer"
                              className="max-h-24 rounded border border-slate-200 object-contain bg-white p-1 mt-1"
                            />
                          )}
                        </div>
                        {correct !== undefined && (
                          <div className="space-y-1 bg-emerald-50/50 rounded-lg p-2.5 border border-emerald-200">
                            <span className="block text-[11px] text-emerald-700">Kunci Jawaban</span>
                            <strong className="block text-emerald-800">
                              {formatAnswerSummary(q, correct)}
                            </strong>
                            {singleCorrectIdx >= 0 && q.optionImages?.[singleCorrectIdx] && (
                              <img
                                src={q.optionImages[singleCorrectIdx]}
                                alt="Gambar kunci jawaban"
                                referrerPolicy="no-referrer"
                                className="max-h-24 rounded border border-slate-200 object-contain bg-white p-1 mt-1"
                              />
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Exam & Questions Editor (with Images & Schedule/Lock) */}
      {showExamForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveExam(e)}
            className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingExamId ? 'Edit Paket Soal TKA' : 'Buat Paket Soal TKA Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setShowExamForm(false)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Tutup editor"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Judul Paket Soal
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={140}
                    value={examTitle}
                    onChange={(e) => setExamTitle(e.target.value)}
                    placeholder="Contoh: TKA Matematika Kelas 6 — Tryout 2"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mata Pelajaran
                    </label>
                    <select
                      value={examSubject}
                      onChange={(e) => setExamSubject(e.target.value as SubjectType)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      {SUBJECT_OPTIONS.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Durasi (Menit)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={examDuration}
                      onChange={(e) => setExamDuration(Number(e.target.value) || 30)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jadwal Mulai / Buka (Opsional)
                  </label>
                  <input
                    type="datetime-local"
                    value={examStart}
                    onChange={(e) => setExamStart(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jadwal Selesai / Tutup (Opsional)
                  </label>
                  <input
                    type="datetime-local"
                    value={examEnd}
                    onChange={(e) => setExamEnd(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Deskripsi Singkat
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={examDesc}
                  onChange={(e) => setExamDesc(e.target.value)}
                  placeholder="Kisi-kisi singkat materi yang diujikan"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={examActive}
                    onChange={(e) => setExamActive(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300"
                  />
                  <span>Tampilkan paket di daftar siswa</span>
                </label>

                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={examLocked}
                    onChange={(e) => setExamLocked(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300"
                  />
                  <span>Kunci paket soal (tunda pengerjaan)</span>
                </label>
              </div>

              <div className="space-y-4 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Daftar Butir Soal &amp; Gambar ({examQuestions.length})
                  </h3>
                  <button
                    type="button"
                    disabled={examQuestions.length >= 60}
                    onClick={() =>
                      setExamQuestions((prev) => [
                        ...prev,
                        createBlankQuestion(prev.length + 1),
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Soal
                  </button>
                </div>

                {examQuestions.map((q, qIdx) => (
                  <div key={q.id} className="border border-slate-200 rounded-xl p-4 space-y-4 bg-slate-50/50">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="font-mono text-xs font-bold text-slate-800">
                        Soal #{qIdx + 1}
                      </span>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <select
                          value={q.type}
                          onChange={(e) => {
                            const nextType = e.target.value as QuestionType;
                            setExamQuestions((prev) =>
                              prev.map((item, i) => (i === qIdx ? { ...item, type: nextType } : item)),
                            );
                          }}
                          aria-label={`Model soal ${qIdx + 1}`}
                          className="px-2.5 py-1 text-xs font-semibold text-blue-900 bg-white border border-blue-200 rounded-md cursor-pointer"
                        >
                          {QUESTION_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={q.topic}
                          onChange={(e) => {
                            const val = e.target.value;
                            setExamQuestions((prev) =>
                              prev.map((item, i) => (i === qIdx ? { ...item, topic: val } : item)),
                            );
                          }}
                          placeholder="Topik soal"
                          className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-md"
                        />
                        {examQuestions.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExamQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                            }
                            className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={q.prompt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setExamQuestions((prev) =>
                          prev.map((item, i) => (i === qIdx ? { ...item, prompt: val } : item)),
                        );
                      }}
                      placeholder="Tulis teks pertanyaan TKA Kelas 6 di sini..."
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />

                    {/* Question Image Input */}
                    <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                          <ImageIcon className="w-3.5 h-3.5 text-blue-800" />
                          Gambar Soal (Opsional)
                        </span>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer">
                            <Upload className="w-3 h-3" />
                            Unggah Gambar
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                void handleUploadQuestionImage(
                                  qIdx,
                                  e.target.files?.[0] || null,
                                );
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {q.imageUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setExamQuestions((prev) =>
                                  prev.map((item, i) =>
                                    i === qIdx ? { ...item, imageUrl: '' } : item,
                                  ),
                                )
                              }
                              className="px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                            >
                              Hapus Gambar
                            </button>
                          )}
                        </div>
                      </div>

                      <input
                        type="url"
                        value={q.imageUrl?.startsWith('data:') ? '' : q.imageUrl || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setExamQuestions((prev) =>
                            prev.map((item, i) => (i === qIdx ? { ...item, imageUrl: val } : item)),
                          );
                        }}
                        placeholder={
                          q.imageUrl?.startsWith('data:')
                            ? 'Gambar diunggah dari perangkat (terkompresi)'
                            : 'Atau tempel URL gambar (https://...)'
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
                      />

                      {q.imageUrl && (
                        <img
                          src={q.imageUrl}
                          alt={`Pratinjau gambar soal ${qIdx + 1}`}
                          referrerPolicy="no-referrer"
                          className="max-h-36 rounded-md border border-slate-200 object-contain bg-white p-1"
                        />
                      )}
                    </div>

                    {/* MODEL 1 & 2: PILIHAN GANDA TUNGGAL / PILIHAN CENTANG (>1 JAWABAN) */}
                    {(q.type === 'single' || q.type === 'multiple') && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-700">
                            {q.type === 'multiple'
                              ? 'Daftar Pilihan Centang (centang lebih dari satu kunci jawaban benar)'
                              : 'Daftar Pilihan Ganda (pilih satu tombol radio kunci jawaban benar)'}
                          </span>
                          {q.options.length < 6 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExamQuestions((prev) =>
                                  prev.map((item, i) =>
                                    i === qIdx
                                      ? {
                                          ...item,
                                          options: [...item.options, ''],
                                          optionImages: [...(item.optionImages || []), ''],
                                        }
                                      : item,
                                  ),
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              Tambah Pilihan ({q.options.length}/6)
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {q.options.map((opt, optIdx) => {
                            const optImg = q.optionImages?.[optIdx] || '';
                            const isChecked =
                              q.type === 'single'
                                ? q.correctIndex === optIdx
                                : q.correctIndices.includes(optIdx);

                            return (
                              <div
                                key={optIdx}
                                className="bg-white border border-slate-200 rounded-lg p-3 space-y-2"
                              >
                                <div className="flex items-center gap-2">
                                  {q.type === 'single' ? (
                                    <input
                                      type="radio"
                                      name={`correct_${q.id}`}
                                      checked={isChecked}
                                      onChange={() =>
                                        setExamQuestions((prev) =>
                                          prev.map((item, i) =>
                                            i === qIdx ? { ...item, correctIndex: optIdx } : item,
                                          ),
                                        )
                                      }
                                      aria-label={`Tandai ${OPTION_LETTERS[optIdx]} sebagai kunci jawaban`}
                                      className="w-4 h-4 text-emerald-700 cursor-pointer"
                                    />
                                  ) : (
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() =>
                                        setExamQuestions((prev) =>
                                          prev.map((item, i) => {
                                            if (i !== qIdx) return item;
                                            const exists = item.correctIndices.includes(optIdx);
                                            const next = exists
                                              ? item.correctIndices.filter((v) => v !== optIdx)
                                              : [...item.correctIndices, optIdx].sort((a, b) => a - b);
                                            return { ...item, correctIndices: next };
                                          }),
                                        )
                                      }
                                      aria-label={`Centang ${OPTION_LETTERS[optIdx]} sebagai salah satu kunci jawaban`}
                                      className="w-4 h-4 rounded text-emerald-700 cursor-pointer"
                                    />
                                  )}
                                  <span className="font-mono text-xs font-bold text-slate-700 w-4">
                                    {OPTION_LETTERS[optIdx]}
                                  </span>
                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setExamQuestions((prev) =>
                                        prev.map((item, i) => {
                                          if (i !== qIdx) return item;
                                          const nextOpts = [...item.options];
                                          nextOpts[optIdx] = val;
                                          return { ...item, options: nextOpts };
                                        }),
                                      );
                                    }}
                                    placeholder={`Teks pilihan ${OPTION_LETTERS[optIdx]}`}
                                    className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                                  />
                                  {q.options.length > 2 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExamQuestions((prev) =>
                                          prev.map((item, i) => {
                                            if (i !== qIdx) return item;
                                            const nextOpts = item.options.filter((_, o) => o !== optIdx);
                                            const nextImgs = (item.optionImages || []).filter(
                                              (_, o) => o !== optIdx,
                                            );
                                            const nextSingle =
                                              item.correctIndex === optIdx
                                                ? 0
                                                : item.correctIndex > optIdx
                                                  ? item.correctIndex - 1
                                                  : item.correctIndex;
                                            const nextMulti = item.correctIndices
                                              .filter((v) => v !== optIdx)
                                              .map((v) => (v > optIdx ? v - 1 : v));
                                            return {
                                              ...item,
                                              options: nextOpts,
                                              optionImages: nextImgs,
                                              correctIndex: Math.min(nextSingle, nextOpts.length - 1),
                                              correctIndices: nextMulti.length > 0 ? nextMulti : [0],
                                            };
                                          }),
                                        )
                                      }
                                      className="text-slate-400 hover:text-red-700 cursor-pointer"
                                      aria-label={`Hapus pilihan ${OPTION_LETTERS[optIdx]}`}
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 pl-6">
                                  <label className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer">
                                    <Upload className="w-3 h-3" />
                                    Gambar {OPTION_LETTERS[optIdx]}
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) => {
                                        void handleUploadOptionImage(
                                          qIdx,
                                          optIdx,
                                          e.target.files?.[0] || null,
                                        );
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>
                                  <input
                                    type="url"
                                    value={optImg.startsWith('data:') ? '' : optImg}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setExamQuestions((prev) =>
                                        prev.map((item, i) => {
                                          if (i !== qIdx) return item;
                                          const nextImgs = item.options.map(
                                            (_, idx) => item.optionImages?.[idx] || '',
                                          );
                                          nextImgs[optIdx] = val;
                                          return { ...item, optionImages: nextImgs };
                                        }),
                                      );
                                    }}
                                    placeholder={
                                      optImg.startsWith('data:') ? 'Gambar terpasang' : 'URL gambar (opsional)'
                                    }
                                    className="flex-1 min-w-[120px] px-2 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded"
                                  />
                                  {optImg && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExamQuestions((prev) =>
                                          prev.map((item, i) => {
                                            if (i !== qIdx) return item;
                                            const nextImgs = item.options.map(
                                              (_, idx) => item.optionImages?.[idx] || '',
                                            );
                                            nextImgs[optIdx] = '';
                                            return { ...item, optionImages: nextImgs };
                                          }),
                                        )
                                      }
                                      className="text-[11px] font-semibold text-red-700 hover:underline cursor-pointer"
                                    >
                                      Hapus
                                    </button>
                                  )}
                                </div>

                                {optImg && (
                                  <div className="pl-6">
                                    <img
                                      src={optImg}
                                      alt={`Pratinjau pilihan ${OPTION_LETTERS[optIdx]}`}
                                      referrerPolicy="no-referrer"
                                      className="max-h-24 rounded border border-slate-200 object-contain bg-white p-1"
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* MODEL 3: BENAR / SALAH */}
                    {q.type === 'true_false' && (
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-700">
                            Daftar Pernyataan &amp; Kunci Benar/Salah
                          </span>
                          {(q.statements || []).length < 6 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExamQuestions((prev) =>
                                  prev.map((item, i) =>
                                    i === qIdx
                                      ? {
                                          ...item,
                                          statements: [...(item.statements || []), ''],
                                          trueFalseAnswers: [...item.trueFalseAnswers, 1],
                                        }
                                      : item,
                                  ),
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              Tambah Pernyataan ({(q.statements || []).length}/6)
                            </button>
                          )}
                        </div>

                        <div className="space-y-2.5">
                          {(q.statements || []).map((stmt, sIdx) => {
                            const isTrue = q.trueFalseAnswers[sIdx] === 1;
                            return (
                              <div
                                key={sIdx}
                                className="flex flex-col sm:flex-row sm:items-center gap-2 border border-slate-200 rounded-lg p-2.5 bg-slate-50/50"
                              >
                                <span className="font-mono text-xs font-bold text-slate-600 w-6 shrink-0">
                                  P{sIdx + 1}
                                </span>
                                <input
                                  type="text"
                                  value={stmt}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setExamQuestions((prev) =>
                                      prev.map((item, i) => {
                                        if (i !== qIdx) return item;
                                        const next = [...(item.statements || [])];
                                        next[sIdx] = val;
                                        return { ...item, statements: next };
                                      }),
                                    );
                                  }}
                                  placeholder={`Tulis pernyataan ke-${sIdx + 1}...`}
                                  className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                                />
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExamQuestions((prev) =>
                                        prev.map((item, i) => {
                                          if (i !== qIdx) return item;
                                          const next = [...item.trueFalseAnswers];
                                          next[sIdx] = 1;
                                          return { ...item, trueFalseAnswers: next };
                                        }),
                                      )
                                    }
                                    className={`px-3 py-1 text-xs font-semibold rounded border cursor-pointer ${
                                      isTrue
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                                    }`}
                                  >
                                    Benar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExamQuestions((prev) =>
                                        prev.map((item, i) => {
                                          if (i !== qIdx) return item;
                                          const next = [...item.trueFalseAnswers];
                                          next[sIdx] = 0;
                                          return { ...item, trueFalseAnswers: next };
                                        }),
                                      )
                                    }
                                    className={`px-3 py-1 text-xs font-semibold rounded border cursor-pointer ${
                                      !isTrue
                                        ? 'bg-red-600 border-red-600 text-white'
                                        : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                                    }`}
                                  >
                                    Salah
                                  </button>
                                  {(q.statements || []).length > 2 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExamQuestions((prev) =>
                                          prev.map((item, i) =>
                                            i === qIdx
                                              ? {
                                                  ...item,
                                                  statements: (item.statements || []).filter(
                                                    (_, idx) => idx !== sIdx,
                                                  ),
                                                  trueFalseAnswers: item.trueFalseAnswers.filter(
                                                    (_, idx) => idx !== sIdx,
                                                  ),
                                                }
                                              : item,
                                          ),
                                        )
                                      }
                                      className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                                      aria-label={`Hapus pernyataan ${sIdx + 1}`}
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* MODEL 4: MEMASANGKAN / MENJODOHKAN */}
                    {q.type === 'matching' && (
                      <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
                        <span className="block text-xs font-semibold text-slate-700">
                          Butir Memasangkan (Lajur Kiri dipasangkan ke Jawaban Lajur Kanan)
                        </span>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Left Premises */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-semibold text-slate-600">
                                Lajur Kiri &amp; Kunci Pasangan
                              </span>
                              {(q.matchLeft || []).length < 6 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExamQuestions((prev) =>
                                      prev.map((item, i) =>
                                        i === qIdx
                                          ? {
                                              ...item,
                                              matchLeft: [...(item.matchLeft || []), ''],
                                              matchPairs: [...item.matchPairs, 0],
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  Baris Kiri
                                </button>
                              )}
                            </div>
                            {(q.matchLeft || []).map((leftText, lIdx) => (
                              <div key={lIdx} className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-bold text-slate-600 w-5 shrink-0">
                                  {lIdx + 1}.
                                </span>
                                <input
                                  type="text"
                                  value={leftText}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setExamQuestions((prev) =>
                                      prev.map((item, i) => {
                                        if (i !== qIdx) return item;
                                        const next = [...(item.matchLeft || [])];
                                        next[lIdx] = val;
                                        return { ...item, matchLeft: next };
                                      }),
                                    );
                                  }}
                                  placeholder={`Butir kiri ${lIdx + 1}`}
                                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                                />
                                <select
                                  value={q.matchPairs[lIdx] ?? 0}
                                  onChange={(e) => {
                                    const targetRight = Number(e.target.value);
                                    setExamQuestions((prev) =>
                                      prev.map((item, i) => {
                                        if (i !== qIdx) return item;
                                        const next = [...item.matchPairs];
                                        next[lIdx] = targetRight;
                                        return { ...item, matchPairs: next };
                                      }),
                                    );
                                  }}
                                  aria-label={`Kunci pasangan baris kiri ${lIdx + 1}`}
                                  className="px-2 py-1.5 text-xs font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-md cursor-pointer"
                                >
                                  {(q.matchRight || []).map((_, rIdx) => (
                                    <option key={rIdx} value={rIdx}>
                                      → {OPTION_LETTERS[rIdx]}
                                    </option>
                                  ))}
                                </select>
                                {(q.matchLeft || []).length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExamQuestions((prev) =>
                                        prev.map((item, i) =>
                                          i === qIdx
                                            ? {
                                                ...item,
                                                matchLeft: (item.matchLeft || []).filter(
                                                  (_, idx) => idx !== lIdx,
                                                ),
                                                matchPairs: item.matchPairs.filter(
                                                  (_, idx) => idx !== lIdx,
                                                ),
                                              }
                                            : item,
                                        ),
                                      )
                                    }
                                    className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                                    aria-label={`Hapus baris kiri ${lIdx + 1}`}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>

                          {/* Right Options */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-semibold text-slate-600">
                                Lajur Kanan (Pilihan Pasangan)
                              </span>
                              {(q.matchRight || []).length < 6 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExamQuestions((prev) =>
                                      prev.map((item, i) =>
                                        i === qIdx
                                          ? {
                                              ...item,
                                              matchRight: [...(item.matchRight || []), ''],
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  Pilihan Kanan
                                </button>
                              )}
                            </div>
                            {(q.matchRight || []).map((rightText, rIdx) => (
                              <div key={rIdx} className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-bold text-slate-600 w-5 shrink-0">
                                  {OPTION_LETTERS[rIdx]}.
                                </span>
                                <input
                                  type="text"
                                  value={rightText}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setExamQuestions((prev) =>
                                      prev.map((item, i) => {
                                        if (i !== qIdx) return item;
                                        const next = [...(item.matchRight || [])];
                                        next[rIdx] = val;
                                        return { ...item, matchRight: next };
                                      }),
                                    );
                                  }}
                                  placeholder={`Pilihan kanan ${OPTION_LETTERS[rIdx]}`}
                                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                                />
                                {(q.matchRight || []).length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExamQuestions((prev) =>
                                        prev.map((item, i) => {
                                          if (i !== qIdx) return item;
                                          const nextRight = (item.matchRight || []).filter(
                                            (_, idx) => idx !== rIdx,
                                          );
                                          const nextPairs = item.matchPairs.map((p) => {
                                            if (p === rIdx) return 0;
                                            if (p > rIdx) return p - 1;
                                            return Math.min(p, nextRight.length - 1);
                                          });
                                          return {
                                            ...item,
                                            matchRight: nextRight,
                                            matchPairs: nextPairs,
                                          };
                                        }),
                                      )
                                    }
                                    className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                                    aria-label={`Hapus pilihan kanan ${OPTION_LETTERS[rIdx]}`}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3 bg-slate-50">
              <button
                type="button"
                onClick={() => setShowExamForm(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingExam}
                className="px-5 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {savingExam ? 'Menyimpan...' : 'Simpan Paket & Kunci'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Generator Kartu Ujian + Barcode */}
      {cardModalStudents && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Kartu Peserta Ujian &amp; Barcode ({cardModalStudents.length} Peserta)
                </h2>
                <p className="text-xs text-slate-500">
                  Dilengkapi barcode Code 128 yang dapat dicetak ke PDF/printer atau diunduh sebagai gambar PNG.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  value={examYearLabel}
                  onChange={(e) => setExamYearLabel(e.target.value)}
                  aria-label="Keterangan tahun pelajaran"
                  className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Semua (Print / PDF)
                </button>
                <button
                  type="button"
                  onClick={() => setCardModalStudents(null)}
                  className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                  aria-label="Tutup pratinjau kartu ujian"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto bg-slate-100/70 grid grid-cols-1 lg:grid-cols-2 gap-5">
              {cardModalStudents.map((st) => (
                <ExamCardItem
                  key={st.id}
                  student={st}
                  examYearLabel={examYearLabel}
                  compact={cardModalStudents.length > 1}
                  onDownloadPng={(target) => void downloadExamCardPng(target, examYearLabel)}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Import Siswa dengan Excel */}
      {showStudentImportModal && (
        <StudentImportModal
          uid={user.uid}
          schools={schools}
          existingStudents={students}
          defaultSchoolId={filterSchoolId}
          onClose={() => setShowStudentImportModal(false)}
          onImported={(summaryMsg) => {
            setShowStudentImportModal(false);
            setErrorMsg('');
            setFeedbackMsg(summaryMsg);
          }}
        />
      )}
    </div>

    {/* Dedicated Print-Only Grid for Kartu Ujian */}
    {cardModalStudents && cardModalStudents.length > 0 && (
      <div className="hidden print:grid print:grid-cols-2 print:gap-4 print:p-2 bg-white">
        {cardModalStudents.map((st) => (
          <ExamCardItem
            key={st.id}
            student={st}
            examYearLabel={examYearLabel}
            compact
          />
        ))}
      </div>
    )}
    </>
  );
}
