import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  LayoutGrid,
  Lock,
  Maximize2,
  RotateCcw,
  Send,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  formatDuration,
  getExamAvailability,
  getQuestionType,
  isQuestionAnswered,
  normalizeAnswersForExam,
  normalizeFlaggedForExam,
  startExamSession,
  submitCatExam,
  updateExamSessionProgress,
  verifyStudentCredentials,
} from '../services/tkaService';
import type { AnswerValue, Exam, School, StudentLogin } from '../types';

interface StudentCatPortalProps {
  schools: School[];
  exams: Exam[];
  loading: boolean;
}

interface PusmendikStudentSession {
  studentUid: string;
  studentName: string;
  nisn: string;
  gender: 'Laki-Laki' | 'Perempuan';
  schoolId: string;
  schoolName: string;
  schoolDistrict: string;
  schoolNpsn: string;
  loggedInAt: string;
}

interface ReceiptState {
  submissionId: string;
  studentName: string;
  nisn: string;
  schoolName: string;
  examId: string;
  examTitle: string;
  subject: string;
  answeredCount: number;
  totalQuestions: number;
  durationSeconds: number;
  submittedLabel: string;
}

interface LocalExamDraft {
  sessionId: string;
  examId: string;
  schoolId: string;
  studentUid: string;
  answers: AnswerValue[];
  flagged: boolean[];
  currentIndex: number;
  remainingSeconds: number;
  durationSeconds: number;
  savedAtMs: number;
}

const SESSION_STORAGE_KEY = 'tka6_pusmendik_student_session_v1';
const LOGIN_CRED_STORAGE_KEY = 'tka6_verified_login_v1';
const RECEIPTS_STORAGE_KEY = 'tka6_pusmendik_receipts_v1';
const ACTIVE_EXAM_DRAFT_KEY = 'tka6_active_exam_draft_v1';

function readLocalJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key) ?? sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function removeLocalKey(key: string): void {
  try {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  } catch {
    // Ignore
  }
}
const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MATCH_COLORS = [
  '#0d6efd',
  '#0f766e',
  '#d97706',
  '#7c3aed',
  '#dc2626',
  '#0284c7',
] as const;

interface MatchingBoardProps {
  questionKey: string;
  leftItems: string[];
  rightItems: string[];
  pairs: number[];
  fontTextClass: string;
  onChangePairs: (nextPairs: number[]) => void;
}

function MatchingBoard({
  questionKey,
  leftItems,
  rightItems,
  pairs,
  fontTextClass,
  onChangePairs,
}: MatchingBoardProps) {
  const [activeLeftIdx, setActiveLeftIdx] = useState<number | null>(null);
  const [lines, setLines] = useState<
    { leftIdx: number; x1: number; y1: number; x2: number; y2: number; color: string }[]
  >([]);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const leftRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const rightRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    setActiveLeftIdx(null);
  }, [questionKey]);

  const recomputeLines = () => {
    const board = boardRef.current;
    if (!board) return;
    const boardRect = board.getBoundingClientRect();
    const nextLines: {
      leftIdx: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
    }[] = [];

    leftItems.forEach((_, lIdx) => {
      const rIdx = pairs[lIdx];
      if (typeof rIdx !== 'number' || rIdx < 0 || rIdx >= rightItems.length) return;
      const leftEl = leftRefs.current[lIdx];
      const rightEl = rightRefs.current[rIdx];
      if (!leftEl || !rightEl) return;
      const lr = leftEl.getBoundingClientRect();
      const rr = rightEl.getBoundingClientRect();
      nextLines.push({
        leftIdx: lIdx,
        x1: lr.right - boardRect.left,
        y1: lr.top + lr.height / 2 - boardRect.top,
        x2: rr.left - boardRect.left,
        y2: rr.top + rr.height / 2 - boardRect.top,
        color: MATCH_COLORS[lIdx % MATCH_COLORS.length],
      });
    });

    setLines(nextLines);
  };

  useLayoutEffect(() => {
    recomputeLines();
    const board = boardRef.current;
    if (!board) return;

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => recomputeLines())
        : null;
    if (ro) ro.observe(board);
    window.addEventListener('resize', recomputeLines);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', recomputeLines);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairs, leftItems.length, rightItems.length, fontTextClass, questionKey]);

  const handleClickLeft = (lIdx: number) => {
    setActiveLeftIdx((prev) => (prev === lIdx ? null : lIdx));
  };

  const handleClickRight = (rIdx: number) => {
    if (activeLeftIdx === null) {
      // If a user clicks right first and there is an unpaired left item, pick the first unpaired left
      const firstUnpaired = leftItems.findIndex((_, i) => (pairs[i] ?? -1) < 0);
      if (firstUnpaired >= 0) {
        const next = leftItems.map((_, i) => pairs[i] ?? -1);
        next[firstUnpaired] = rIdx;
        onChangePairs(next);
      }
      return;
    }
    const next = leftItems.map((_, i) => pairs[i] ?? -1);
    next[activeLeftIdx] = rIdx;
    onChangePairs(next);
    setActiveLeftIdx(null);
  };

  const handleUnpairLeft = (lIdx: number) => {
    const next = leftItems.map((_, i) => pairs[i] ?? -1);
    next[lIdx] = -1;
    onChangePairs(next);
    if (activeLeftIdx === lIdx) setActiveLeftIdx(null);
  };

  const hasAnyPair = pairs.some((v) => v >= 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <p className="text-xs text-slate-600">
          Klik satu butir di <strong className="text-slate-800">Lajur Kiri</strong>, lalu klik
          pasangannya di <strong className="text-slate-800">Lajur Kanan</strong>.
        </p>
        {hasAnyPair && (
          <button
            type="button"
            onClick={() => {
              onChangePairs(leftItems.map(() => -1));
              setActiveLeftIdx(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset Pasangan
          </button>
        )}
      </div>

      <div ref={boardRef} className="relative">
        {/* SVG Connecting Curves */}
        <svg
          className="hidden sm:block pointer-events-none absolute inset-0 w-full h-full overflow-visible"
          aria-hidden="true"
        >
          {lines.map((line) => {
            const dx = Math.max(24, Math.abs(line.x2 - line.x1) * 0.45);
            const pathD = `M ${line.x1} ${line.y1} C ${line.x1 + dx} ${line.y1}, ${line.x2 - dx} ${line.y2}, ${line.x2} ${line.y2}`;
            return (
              <g key={line.leftIdx}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={line.color}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  opacity={0.85}
                />
                <circle cx={line.x1} cy={line.y1} r={4} fill={line.color} />
                <circle cx={line.x2} cy={line.y2} r={4} fill={line.color} />
              </g>
            );
          })}
        </svg>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-12 relative z-10">
          {/* Left Column */}
          <div className="space-y-3">
            {leftItems.map((text, lIdx) => {
              const pairedRight = pairs[lIdx] ?? -1;
              const isSelected = activeLeftIdx === lIdx;
              const pairColor = MATCH_COLORS[lIdx % MATCH_COLORS.length];

              return (
                <div key={lIdx} className="relative flex items-center gap-1.5">
                  <button
                    ref={(el) => {
                      leftRefs.current[lIdx] = el;
                    }}
                    type="button"
                    onClick={() => handleClickLeft(lIdx)}
                    style={
                      pairedRight >= 0 && !isSelected
                        ? { borderColor: pairColor }
                        : undefined
                    }
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border-2 transition-all flex items-center justify-between gap-2.5 cursor-pointer ${
                      isSelected
                        ? 'border-[#0d6efd] bg-blue-50/70 ring-2 ring-[#0d6efd]/20'
                        : pairedRight >= 0
                          ? 'bg-white shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <span
                        style={pairedRight >= 0 ? { backgroundColor: pairColor } : undefined}
                        className={`w-5 h-5 rounded-full text-[11px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                          pairedRight >= 0
                            ? 'text-white'
                            : isSelected
                              ? 'bg-[#0d6efd] text-white'
                              : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {lIdx + 1}
                      </span>
                      <span className={`${fontTextClass} text-slate-800 leading-snug`}>
                        {text}
                      </span>
                    </div>

                    {pairedRight >= 0 && (
                      <span
                        style={{ color: pairColor, borderColor: pairColor }}
                        className="px-1.5 py-0.5 text-[11px] font-mono font-bold rounded border bg-white shrink-0"
                      >
                        → {OPTION_LETTERS[pairedRight]}
                      </span>
                    )}
                  </button>

                  {pairedRight >= 0 && (
                    <button
                      type="button"
                      onClick={() => handleUnpairLeft(lIdx)}
                      className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer shrink-0"
                      aria-label={`Lepas pasangan baris ${lIdx + 1}`}
                      title="Lepas pasangan"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right Column */}
          <div className="space-y-3">
            {rightItems.map((text, rIdx) => {
              const linkedLeftIndices = leftItems
                .map((_, lIdx) => (pairs[lIdx] === rIdx ? lIdx : -1))
                .filter((lIdx) => lIdx >= 0);
              const firstLinked = linkedLeftIndices[0];
              const borderColor =
                firstLinked !== undefined
                  ? MATCH_COLORS[firstLinked % MATCH_COLORS.length]
                  : undefined;

              return (
                <button
                  key={rIdx}
                  ref={(el) => {
                    rightRefs.current[rIdx] = el;
                  }}
                  type="button"
                  onClick={() => handleClickRight(rIdx)}
                  style={borderColor ? { borderColor } : undefined}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg border-2 transition-all flex items-center justify-between gap-2.5 cursor-pointer ${
                    activeLeftIdx !== null
                      ? 'border-blue-300 bg-blue-50/30 hover:border-[#0d6efd] hover:bg-blue-50/70'
                      : linkedLeftIndices.length > 0
                        ? 'bg-white shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <span className="w-5 h-5 rounded text-[11px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                      {OPTION_LETTERS[rIdx]}
                    </span>
                    <span className={`${fontTextClass} text-slate-800 leading-snug`}>{text}</span>
                  </div>

                  {linkedLeftIndices.length > 0 && (
                    <div className="flex items-center gap-1 shrink-0">
                      {linkedLeftIndices.map((lIdx) => (
                        <span
                          key={lIdx}
                          style={{ backgroundColor: MATCH_COLORS[lIdx % MATCH_COLORS.length] }}
                          className="w-5 h-5 rounded-full text-[11px] font-mono font-bold text-white flex items-center justify-center"
                        >
                          {lIdx + 1}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function buildPusmendikStudentUid(nisn: string): string {
  const cleaned = nisn.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'peserta';
  return `pusmendik_${cleaned}`;
}

function generateExamToken(excludeToken?: string): string {
  let candidate = '';
  for (let attempt = 0; attempt < 5; attempt++) {
    let letters = '';
    let digits = '';
    for (let i = 0; i < 3; i++) {
      letters += TOKEN_ALPHABET.charAt(Math.floor(Math.random() * 24));
    }
    for (let i = 0; i < 3; i++) {
      digits += String(Math.floor(Math.random() * 10));
    }
    candidate = `${letters}${digits}`;
    if (candidate !== excludeToken) break;
  }
  return candidate;
}

export function StudentCatPortal({
  schools,
  exams,
  loading,
}: StudentCatPortalProps) {
  const activeSchools = useMemo(
    () => schools.filter((s) => s.isActive).sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [schools],
  );
  const activeExams = useMemo(
    () => exams.filter((e) => e.isActive && e.questions.length > 0),
    [exams],
  );

  // Live clock to evaluate scheduledStart / scheduledEnd accurately
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  // Step 1 Verified Credential State (Nomor Peserta + Password)
  const [verifiedLogin, setVerifiedLogin] = useState<StudentLogin | null>(() =>
    readLocalJson<StudentLogin>(LOGIN_CRED_STORAGE_KEY),
  );
  const [credParticipantNumber, setCredParticipantNumber] = useState(
    () => verifiedLogin?.participantNumber || '',
  );
  const [credPassword, setCredPassword] = useState('');
  const [showCredPassword, setShowCredPassword] = useState(false);
  const [verifyingCredentials, setVerifyingCredentials] = useState(false);
  const [credError, setCredError] = useState('');

  // Pusmendik Student Session (for prefill & receipt tracking)
  const [studentSession, setStudentSession] = useState<PusmendikStudentSession | null>(() =>
    readLocalJson<PusmendikStudentSession>(SESSION_STORAGE_KEY),
  );
  const [sessionReceipts, setSessionReceipts] = useState<ReceiptState[]>(
    () => readLocalJson<ReceiptState[]>(RECEIPTS_STORAGE_KEY) || [],
  );

  // Pusmendik Login & Confirmation Form Inputs
  const [loginName, setLoginName] = useState(
    () => studentSession?.studentName || verifiedLogin?.studentName || '',
  );
  const [loginNisn, setLoginNisn] = useState(
    () => studentSession?.nisn || verifiedLogin?.nisn || verifiedLogin?.participantNumber || '',
  );
  const [loginGender, setLoginGender] = useState<'Laki-Laki' | 'Perempuan'>(
    () => studentSession?.gender || verifiedLogin?.gender || 'Laki-Laki',
  );
  const [loginSchoolId, setLoginSchoolId] = useState(
    () => studentSession?.schoolId || verifiedLogin?.schoolId || '',
  );
  const [selectedExamId, setSelectedExamId] = useState('');
  const [currentToken, setCurrentToken] = useState(() => generateExamToken());
  const [tokenInput, setTokenInput] = useState('');
  const [loginError, setLoginError] = useState('');

  // CAT Exam Session State
  const [activeSessionExam, setActiveSessionExam] = useState<Exam | null>(null);
  const [activeSessionSchool, setActiveSessionSchool] = useState<School | null>(null);
  const [answers, setAnswers] = useState<AnswerValue[]>([]);
  const [flagged, setFlagged] = useState<boolean[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showDaftarSoalModal, setShowDaftarSoalModal] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [questionFontSize, setQuestionFontSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [submitting, setSubmitting] = useState(false);
  const [startingSession, setStartingSession] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [receipt, setReceipt] = useState<ReceiptState | null>(null);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [restoredSessionNotice, setRestoredSessionNotice] = useState(false);

  const sessionStartMsRef = useRef<number>(0);
  const baseDurationSecondsRef = useRef<number>(0);
  const autoSubmittedRef = useRef<boolean>(false);
  const activeSessionIdRef = useRef<string | null>(null);
  const hasInteractedRef = useRef<boolean>(false);
  const secondsLeftRef = useRef<number>(0);
  const hasAttemptedLocalRestoreRef = useRef<boolean>(false);
  const progressSnapshotRef = useRef<{
    exam: Exam | null;
    school: School | null;
    studentUid: string;
    currentIndex: number;
    answers: AnswerValue[];
    flagged: boolean[];
  }>({
    exam: null,
    school: null,
    studentUid: '',
    currentIndex: 0,
    answers: [],
    flagged: [],
  });

  useEffect(() => {
    if (activeSchools.length === 0) {
      setLoginSchoolId('');
      return;
    }
    if (!loginSchoolId || !activeSchools.some((s) => s.id === loginSchoolId)) {
      const preferredSchool =
        verifiedLogin?.schoolId && activeSchools.some((s) => s.id === verifiedLogin.schoolId)
          ? verifiedLogin.schoolId
          : activeSchools[0].id;
      setLoginSchoolId(preferredSchool);
    }
  }, [activeSchools, loginSchoolId, verifiedLogin]);

  useEffect(() => {
    if (activeExams.length === 0) {
      setSelectedExamId('');
      return;
    }
    if (!selectedExamId || !activeExams.some((e) => e.id === selectedExamId)) {
      const firstOpen = activeExams.find((ex) => getExamAvailability(ex, nowMs).canStart);
      setSelectedExamId((firstOpen || activeExams[0]).id);
    }
  }, [activeExams, selectedExamId, nowMs]);

  // Countdown timer inside active CAT session
  useEffect(() => {
    if (!activeSessionExam) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeSessionExam]);

  // Auto submit when timer reaches 0
  useEffect(() => {
    if (
      activeSessionExam &&
      secondsLeft === 0 &&
      !autoSubmittedRef.current &&
      !submitting
    ) {
      autoSubmittedRef.current = true;
      void handleFinalizeSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, activeSessionExam]);

  const handleRefreshToken = () => {
    setCurrentToken((prev) => generateExamToken(prev));
    setTokenInput('');
    setLoginError('');
  };

  const selectedExam = useMemo(
    () => activeExams.find((ex) => ex.id === selectedExamId) || null,
    [activeExams, selectedExamId],
  );
  const selectedExamAvailability = useMemo(
    () => (selectedExam ? getExamAvailability(selectedExam, nowMs) : null),
    [selectedExam, nowMs],
  );

  // Keep latest progress snapshot in refs for timers/heartbeat/recovery
  useEffect(() => {
    secondsLeftRef.current = secondsLeft;
  }, [secondsLeft]);

  useEffect(() => {
    progressSnapshotRef.current = {
      exam: activeSessionExam,
      school: activeSessionSchool,
      studentUid: studentSession?.studentUid || '',
      currentIndex,
      answers,
      flagged,
    };
  }, [activeSessionExam, activeSessionSchool, studentSession, currentIndex, answers, flagged]);

  const computeElapsedSeconds = (maxDurationSeconds: number) =>
    Math.max(
      0,
      Math.min(
        maxDurationSeconds,
        baseDurationSecondsRef.current + Math.round((Date.now() - sessionStartMsRef.current) / 1000),
      ),
    );

  // Auto-restore unfinished exam session from localStorage after browser close/refresh/interruption
  useEffect(() => {
    if (
      loading ||
      activeSessionExam ||
      receipt ||
      hasAttemptedLocalRestoreRef.current ||
      !verifiedLogin ||
      !studentSession
    ) {
      return;
    }

    hasAttemptedLocalRestoreRef.current = true;
    const draft = readLocalJson<LocalExamDraft>(ACTIVE_EXAM_DRAFT_KEY);
    if (!draft || draft.studentUid !== studentSession.studentUid) return;

    const matchedExam = activeExams.find((ex) => ex.id === draft.examId);
    const matchedSchool = activeSchools.find((sc) => sc.id === draft.schoolId);
    if (!matchedExam || !matchedSchool) return;

    const avail = getExamAvailability(matchedExam, Date.now());
    if (matchedExam.isLocked || !matchedExam.isActive || !avail.canStart) return;

    const restoredAnswers = normalizeAnswersForExam(matchedExam, draft.answers || []);
    const restoredFlagged = normalizeFlaggedForExam(matchedExam, draft.flagged);
    const restoredIndex = Math.max(
      0,
      Math.min(matchedExam.questions.length - 1, Math.floor(draft.currentIndex || 0)),
    );
    const maxDurationSeconds = matchedExam.durationMinutes * 60;
    const restoredRemaining = Math.max(
      5,
      Math.min(maxDurationSeconds, Math.floor(draft.remainingSeconds || maxDurationSeconds)),
    );
    const restoredDuration = Math.max(
      0,
      Math.min(maxDurationSeconds, Math.floor(draft.durationSeconds || 0)),
    );

    activeSessionIdRef.current = draft.sessionId;
    hasInteractedRef.current = true;
    autoSubmittedRef.current = false;
    baseDurationSecondsRef.current = restoredDuration;
    sessionStartMsRef.current = Date.now();
    secondsLeftRef.current = restoredRemaining;

    setAnswers(restoredAnswers);
    setFlagged(restoredFlagged);
    setCurrentIndex(restoredIndex);
    setSecondsLeft(restoredRemaining);
    setActiveSessionSchool(matchedSchool);
    setActiveSessionExam(matchedExam);
    setRestoredSessionNotice(true);
    setSubmitError('');

    const answeredCount = matchedExam.questions.filter((q, idx) =>
      isQuestionAnswered(q, restoredAnswers[idx]),
    ).length;
    const flaggedCount = restoredFlagged.filter(Boolean).length;

    void updateExamSessionProgress(draft.sessionId, {
      status: answeredCount > 0 || flaggedCount > 0 || restoredIndex > 0 ? 'in_progress' : 'logged_in',
      currentQuestion: restoredIndex + 1,
      answeredCount,
      flaggedCount,
      totalQuestions: matchedExam.questions.length,
      remainingSeconds: restoredRemaining,
      durationSeconds: restoredDuration,
      exam: matchedExam,
      answers: restoredAnswers,
      flagged: restoredFlagged,
    }).catch((err) => {
      const code = (err as { code?: unknown })?.code;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (code === 'permission-denied' || msg.includes('permission') || msg.includes('insufficient')) {
        removeLocalKey(ACTIVE_EXAM_DRAFT_KEY);
        activeSessionIdRef.current = null;
        setActiveSessionExam(null);
        setActiveSessionSchool(null);
        setRestoredSessionNotice(false);
        setLoginError('Sesi ujian ini sudah dikumpulkan atau direset oleh Admin.');
      }
    });
  }, [loading, activeExams, activeSchools, activeSessionExam, receipt, verifiedLogin, studentSession]);

  // Auto-hide restoration notice after 10 seconds
  useEffect(() => {
    if (!restoredSessionNotice) return;
    const id = window.setTimeout(() => setRestoredSessionNotice(false), 10_000);
    return () => window.clearTimeout(id);
  }, [restoredSessionNotice]);

  // Immediate localStorage draft persistence on answer/flag/navigation & timer ticks
  useEffect(() => {
    const sessionId = activeSessionIdRef.current;
    if (!activeSessionExam || !activeSessionSchool || !studentSession || !sessionId) return;

    const maxDurationSeconds = activeSessionExam.durationMinutes * 60;
    writeLocalJson(ACTIVE_EXAM_DRAFT_KEY, {
      sessionId,
      examId: activeSessionExam.id,
      schoolId: activeSessionSchool.id,
      studentUid: studentSession.studentUid,
      answers,
      flagged,
      currentIndex,
      remainingSeconds: secondsLeft,
      durationSeconds: computeElapsedSeconds(maxDurationSeconds),
      savedAtMs: Date.now(),
    } satisfies LocalExamDraft);
  }, [activeSessionExam, activeSessionSchool, studentSession, answers, flagged, currentIndex, secondsLeft]);

  // Debounced realtime progress sync (examSessions + examDrafts) whenever student navigates, answers, or toggles Ragu-ragu
  useEffect(() => {
    const sessionId = activeSessionIdRef.current;
    if (!activeSessionExam || !sessionId) return;

    const answeredCount = activeSessionExam.questions.filter((q, idx) =>
      isQuestionAnswered(q, answers[idx]),
    ).length;
    const flaggedCount = flagged.filter(Boolean).length;
    const nextStatus =
      hasInteractedRef.current || answeredCount > 0 || flaggedCount > 0 || currentIndex > 0
        ? 'in_progress'
        : 'logged_in';

    if (nextStatus === 'logged_in') return;

    const timer = window.setTimeout(() => {
      const elapsed = computeElapsedSeconds(activeSessionExam.durationMinutes * 60);
      void updateExamSessionProgress(sessionId, {
        status: 'in_progress',
        currentQuestion: currentIndex + 1,
        answeredCount,
        flaggedCount,
        totalQuestions: activeSessionExam.questions.length,
        remainingSeconds: secondsLeftRef.current,
        durationSeconds: elapsed,
        exam: activeSessionExam,
        answers,
        flagged,
      }).catch((err) => {
        console.warn('Sinkronisasi progres realtime tertunda:', err);
      });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [activeSessionExam, currentIndex, answers, flagged]);

  // Periodic 15-second heartbeat & tab-hide/pagehide flush while student is inside an active CAT exam
  useEffect(() => {
    if (!activeSessionExam) return;

    const flushDraftAndProgress = () => {
      const sessionId = activeSessionIdRef.current;
      const snap = progressSnapshotRef.current;
      if (!sessionId || !snap.exam) return;

      const maxDur = snap.exam.durationMinutes * 60;
      const elapsed = computeElapsedSeconds(maxDur);

      if (snap.school && snap.studentUid) {
        writeLocalJson(ACTIVE_EXAM_DRAFT_KEY, {
          sessionId,
          examId: snap.exam.id,
          schoolId: snap.school.id,
          studentUid: snap.studentUid,
          answers: snap.answers,
          flagged: snap.flagged,
          currentIndex: snap.currentIndex,
          remainingSeconds: secondsLeftRef.current,
          durationSeconds: elapsed,
          savedAtMs: Date.now(),
        } satisfies LocalExamDraft);
      }

      const answeredCount = snap.exam.questions.filter((q, idx) =>
        isQuestionAnswered(q, snap.answers[idx]),
      ).length;
      const flaggedCount = snap.flagged.filter(Boolean).length;
      const nextStatus =
        hasInteractedRef.current || answeredCount > 0 || flaggedCount > 0 || snap.currentIndex > 0
          ? 'in_progress'
          : 'logged_in';

      void updateExamSessionProgress(sessionId, {
        status: nextStatus,
        currentQuestion: snap.currentIndex + 1,
        answeredCount,
        flaggedCount,
        totalQuestions: snap.exam.questions.length,
        remainingSeconds: secondsLeftRef.current,
        durationSeconds: elapsed,
        exam: snap.exam,
        answers: snap.answers,
        flagged: snap.flagged,
      }).catch((err) => {
        console.warn('Heartbeat progres realtime tertunda:', err);
      });
    };

    const handleVisibilityOrExit = () => {
      if (document.visibilityState === 'hidden') {
        flushDraftAndProgress();
      }
    };

    const interval = window.setInterval(flushDraftAndProgress, 15_000);
    window.addEventListener('pagehide', flushDraftAndProgress);
    document.addEventListener('visibilitychange', handleVisibilityOrExit);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', flushDraftAndProgress);
      document.removeEventListener('visibilitychange', handleVisibilityOrExit);
    };
  }, [activeSessionExam]);

  const handlePusmendikSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (startingSession) return;
    setLoginError('');

    const trimmedName = loginName.trim();
    const trimmedNisn = (
      verifiedLogin?.nisn ||
      verifiedLogin?.participantNumber ||
      loginNisn
    ).trim();
    const normalizedTokenInput = tokenInput.trim().toUpperCase();

    if (!/^[a-zA-Z0-9_-]{4,30}$/.test(trimmedNisn)) {
      setLoginError('NISN tidak valid. Hubungi Admin untuk memperbarui data peserta.');
      return;
    }

    if (trimmedName.length < 2) {
      setLoginError('Nama Peserta wajib diisi minimal 2 huruf.');
      return;
    }

    const school =
      (verifiedLogin?.schoolId
        ? activeSchools.find((s) => s.id === verifiedLogin.schoolId)
        : undefined) || activeSchools.find((s) => s.id === loginSchoolId);
    if (!school) {
      setLoginError('Asal sekolah peserta belum terdaftar atau sedang nonaktif. Hubungi Admin.');
      return;
    }

    if (!selectedExam) {
      setLoginError('Belum ada Mata Ujian TKA aktif yang tersedia.');
      return;
    }

    const avail = getExamAvailability(selectedExam, Date.now());
    if (!avail.canStart) {
      setLoginError(avail.reason);
      return;
    }

    if (!normalizedTokenInput) {
      setLoginError('Token wajib diisi sesuai token yang tertera di panel kiri.');
      return;
    }

    if (normalizedTokenInput !== currentToken) {
      setLoginError('Token tidak sesuai. Periksa kembali token atau klik tombol Refresh.');
      return;
    }

    const nextSession: PusmendikStudentSession = {
      studentUid: buildPusmendikStudentUid(trimmedNisn),
      studentName: trimmedName,
      nisn: trimmedNisn,
      gender: loginGender,
      schoolId: school.id,
      schoolName: school.name,
      schoolDistrict: school.district,
      schoolNpsn: school.npsn,
      loggedInAt: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setStartingSession(true);
    try {
      const started = await startExamSession({
        exam: selectedExam,
        studentUid: nextSession.studentUid,
        studentName: nextSession.studentName,
        nisn: nextSession.nisn,
        gender: nextSession.gender,
        school,
      });

      const localDraft = readLocalJson<LocalExamDraft>(ACTIVE_EXAM_DRAFT_KEY);
      let finalAnswers = started.answers;
      let finalFlagged = started.flagged;
      let finalIndex = started.currentIndex;
      let finalRemaining = started.remainingSeconds;
      let finalDuration = started.durationSeconds;
      let didResume = started.resumed;

      if (
        localDraft &&
        localDraft.sessionId === started.sessionId &&
        localDraft.examId === selectedExam.id
      ) {
        const localAns = normalizeAnswersForExam(selectedExam, localDraft.answers || []);
        const localCount = selectedExam.questions.filter((q, idx) =>
          isQuestionAnswered(q, localAns[idx]),
        ).length;
        const serverCount = selectedExam.questions.filter((q, idx) =>
          isQuestionAnswered(q, started.answers[idx]),
        ).length;
        if (localCount > serverCount || (!started.resumed && localCount > 0)) {
          finalAnswers = localAns;
          finalFlagged = normalizeFlaggedForExam(selectedExam, localDraft.flagged);
          finalIndex = Math.max(
            0,
            Math.min(selectedExam.questions.length - 1, Math.floor(localDraft.currentIndex || 0)),
          );
          finalRemaining = Math.max(
            5,
            Math.min(
              selectedExam.durationMinutes * 60,
              Math.floor(localDraft.remainingSeconds || started.remainingSeconds),
            ),
          );
          finalDuration = Math.max(finalDuration, Math.floor(localDraft.durationSeconds || 0));
          didResume = true;
        }
      }

      writeLocalJson(SESSION_STORAGE_KEY, nextSession);
      writeLocalJson(ACTIVE_EXAM_DRAFT_KEY, {
        sessionId: started.sessionId,
        examId: selectedExam.id,
        schoolId: school.id,
        studentUid: nextSession.studentUid,
        answers: finalAnswers,
        flagged: finalFlagged,
        currentIndex: finalIndex,
        remainingSeconds: finalRemaining,
        durationSeconds: finalDuration,
        savedAtMs: Date.now(),
      } satisfies LocalExamDraft);

      activeSessionIdRef.current = started.sessionId;
      hasInteractedRef.current = didResume;
      hasAttemptedLocalRestoreRef.current = true;
      setStudentSession(nextSession);
      autoSubmittedRef.current = false;
      baseDurationSecondsRef.current = finalDuration;
      sessionStartMsRef.current = Date.now();
      secondsLeftRef.current = finalRemaining;
      setAnswers(finalAnswers);
      setFlagged(finalFlagged);
      setCurrentIndex(finalIndex);
      setSecondsLeft(finalRemaining);
      setActiveSessionSchool(school);
      setActiveSessionExam(selectedExam);
      setRestoredSessionNotice(didResume);
      setReceipt(null);
      setSubmitError('');
      setShowConfirmModal(false);
      setShowDaftarSoalModal(false);
      setShowInfoModal(false);
      setZoomImageUrl(null);
      setTokenInput('');
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'Gagal mencatat sesi login ujian. Pastikan paket ujian masih terbuka.',
      );
    } finally {
      setStartingSession(false);
    }
  };

  const handleCredentialLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyingCredentials) return;
    setCredError('');
    setVerifyingCredentials(true);
    try {
      const loginData = await verifyStudentCredentials(credParticipantNumber, credPassword);
      writeLocalJson(LOGIN_CRED_STORAGE_KEY, loginData);
      hasAttemptedLocalRestoreRef.current = false;
      setVerifiedLogin(loginData);
      setLoginName(loginData.studentName);
      setLoginNisn(loginData.nisn || loginData.participantNumber);
      setLoginGender(loginData.gender);
      const matchedSchool = activeSchools.find((s) => s.id === loginData.schoolId);
      if (matchedSchool) {
        setLoginSchoolId(matchedSchool.id);
      } else if (activeSchools.length > 0) {
        setLoginSchoolId(activeSchools[0].id);
      }
      setCredPassword('');
      setLoginError('');
      setCurrentToken((prev) => generateExamToken(prev));
      setTokenInput('');
    } catch (err) {
      setCredError(
        err instanceof Error ? err.message : 'Gagal memverifikasi nomor peserta dan password.',
      );
    } finally {
      setVerifyingCredentials(false);
    }
  };

  const handleStudentLogout = () => {
    removeLocalKey(SESSION_STORAGE_KEY);
    removeLocalKey(LOGIN_CRED_STORAGE_KEY);
    removeLocalKey(ACTIVE_EXAM_DRAFT_KEY);
    activeSessionIdRef.current = null;
    hasInteractedRef.current = false;
    hasAttemptedLocalRestoreRef.current = false;
    baseDurationSecondsRef.current = 0;
    setVerifiedLogin(null);
    setCredParticipantNumber('');
    setCredPassword('');
    setShowCredPassword(false);
    setCredError('');
    setStudentSession(null);
    setLoginName('');
    setLoginNisn('');
    setLoginGender('Laki-Laki');
    setTokenInput('');
    setCurrentToken((prev) => generateExamToken(prev));
    setActiveSessionExam(null);
    setActiveSessionSchool(null);
    setRestoredSessionNotice(false);
    setReceipt(null);
    setLoginError('');
  };

  const handleBackToConfirmation = () => {
    setReceipt(null);
    setTokenInput('');
    setCurrentToken((prev) => generateExamToken(prev));
    setLoginError('');
  };

  const handleSelectSingleOption = (optionIndex: number) => {
    hasInteractedRef.current = true;
    setAnswers((prev) => {
      const next = [...prev];
      next[currentIndex] = optionIndex;
      return next;
    });
  };

  const handleToggleMultipleOption = (optionIndex: number) => {
    hasInteractedRef.current = true;
    setAnswers((prev) => {
      const next = [...prev];
      const existing = next[currentIndex];
      const currentVals =
        existing && typeof existing === 'object' && Array.isArray(existing.values)
          ? existing.values
          : [];
      const hasVal = currentVals.includes(optionIndex);
      const updated = hasVal
        ? currentVals.filter((v) => v !== optionIndex)
        : [...currentVals, optionIndex].sort((a, b) => a - b);
      next[currentIndex] = { kind: 'multiple', values: updated };
      return next;
    });
  };

  const handleSelectTrueFalse = (statementIdx: number, val: 0 | 1, totalStatements: number) => {
    hasInteractedRef.current = true;
    setAnswers((prev) => {
      const next = [...prev];
      const existing = next[currentIndex];
      const base =
        existing && typeof existing === 'object' && Array.isArray(existing.values)
          ? [...existing.values]
          : new Array(totalStatements).fill(-1);
      while (base.length < totalStatements) base.push(-1);
      base[statementIdx] = val;
      next[currentIndex] = { kind: 'true_false', values: base };
      return next;
    });
  };

  const handleChangeMatchingPairs = (nextPairs: number[]) => {
    hasInteractedRef.current = true;
    setAnswers((prev) => {
      const next = [...prev];
      next[currentIndex] = { kind: 'matching', values: nextPairs };
      return next;
    });
  };

  const handleToggleFlag = () => {
    hasInteractedRef.current = true;
    setFlagged((prev) => {
      const next = [...prev];
      next[currentIndex] = !next[currentIndex];
      return next;
    });
  };

  const handleFinalizeSubmit = async () => {
    if (!studentSession || !activeSessionExam || !activeSessionSchool || submitting) return;
    setSubmitting(true);
    setSubmitError('');

    const elapsed = Math.max(
      1,
      computeElapsedSeconds(activeSessionExam.durationMinutes * 60),
    );
    const answeredCount = activeSessionExam.questions.filter((q, idx) =>
      isQuestionAnswered(q, answers[idx]),
    ).length;
    const flaggedCount = flagged.filter(Boolean).length;

    try {
      const submissionId = await submitCatExam({
        exam: activeSessionExam,
        studentUid: studentSession.studentUid,
        studentName: studentSession.studentName,
        nisn: studentSession.nisn,
        school: activeSessionSchool,
        answers,
        flagged,
        durationSeconds: elapsed,
        sessionId: activeSessionIdRef.current,
        currentQuestion: currentIndex + 1,
        flaggedCount,
        remainingSeconds: secondsLeft,
      });

      const nextReceipt: ReceiptState = {
        submissionId,
        studentName: studentSession.studentName,
        nisn: studentSession.nisn,
        schoolName: activeSessionSchool.name,
        examId: activeSessionExam.id,
        examTitle: activeSessionExam.title,
        subject: activeSessionExam.subject,
        answeredCount,
        totalQuestions: activeSessionExam.questions.length,
        durationSeconds: elapsed,
        submittedLabel: new Date().toLocaleString('id-ID', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      };

      setSessionReceipts((prev) => {
        const updated = [nextReceipt, ...prev];
        writeLocalJson(RECEIPTS_STORAGE_KEY, updated);
        return updated;
      });

      removeLocalKey(ACTIVE_EXAM_DRAFT_KEY);
      activeSessionIdRef.current = null;
      hasInteractedRef.current = false;
      baseDurationSecondsRef.current = 0;
      setRestoredSessionNotice(false);
      setReceipt(nextReceipt);
      setActiveSessionExam(null);
      setActiveSessionSchool(null);
      setShowConfirmModal(false);
      setZoomImageUrl(null);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Gagal mengumpulkan jawaban. Silakan coba kembali.',
      );
      autoSubmittedRef.current = false;
    } finally {
      setSubmitting(false);
    }
  };

  const currentStudentReceipts = useMemo(() => {
    if (!studentSession) return [];
    return sessionReceipts.filter(
      (r) => r.nisn === studentSession.nisn && r.schoolName === studentSession.schoolName,
    );
  }, [sessionReceipts, studentSession]);

  // 1. BUKTI PENGUMPULAN TUGAS (TANPA SKOR / NILAI)
  if (receipt) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-emerald-700">Status: Terkumpul</p>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Tugas TKA Berhasil Dikumpulkan
              </h1>
              <p className="text-sm text-slate-600">
                Lembar jawaban Anda telah tersimpan ke sistem. Rekap nilai dan pemeringkatan hanya dapat diakses oleh Admin.
              </p>
            </div>
          </div>

          <div className="border-t border-b border-slate-200 py-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-500">Nama Peserta</p>
              <p className="font-semibold text-slate-900 mt-0.5">{receipt.studentName}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">NISN</p>
              <p className="font-mono font-medium text-slate-900 tabular-nums mt-0.5">{receipt.nisn}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Asal Sekolah</p>
              <p className="font-semibold text-slate-900 mt-0.5">{receipt.schoolName}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Paket TKA</p>
              <p className="font-semibold text-slate-900 mt-0.5">
                {receipt.examTitle} · {receipt.subject}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Soal Terjawab</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                {receipt.answeredCount} / {receipt.totalQuestions} soal
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Durasi Pengerjaan</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                {formatDuration(receipt.durationSeconds)} · {receipt.submittedLabel}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 leading-relaxed">
            <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            <span>
              Sesuai ketentuan evaluasi TKA Kelas 6, skor akhir, rincian kunci jawaban, dan peringkat sekolah dikelola secara tertutup pada Dashboard Admin.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleBackToConfirmation}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors cursor-pointer"
            >
              Pilih Paket Soal Lainnya
            </button>
            <button
              type="button"
              onClick={handleStudentLogout}
              className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Ganti Peserta
            </button>
          </div>
        </div>
      </main>
    );
  }

  // 2. RUANG UJIAN CAT AKTIF (MODEL PORTAL TKA PUSMENDIK)
  if (activeSessionExam && activeSessionSchool && studentSession) {
    const currentQ = activeSessionExam.questions[currentIndex];
    const currentQType = getQuestionType(currentQ);
    const currentAns = answers[currentIndex];
    const answeredCount = activeSessionExam.questions.filter((q, idx) =>
      isQuestionAnswered(q, answers[idx]),
    ).length;
    const flaggedCount = flagged.filter(Boolean).length;
    const unansweredCount = activeSessionExam.questions.length - answeredCount;
    const isCriticalTime = secondsLeft <= 60;
    const isWarningTime = secondsLeft > 60 && secondsLeft <= 300;

    const fontTextClass =
      questionFontSize === 'sm'
        ? 'text-sm'
        : questionFontSize === 'lg'
          ? 'text-lg'
          : 'text-[15.5px]';

    return (
      <main className="min-h-[calc(100vh-140px)] bg-[#f4f6f9] pb-14">
        {/* Top Steel-Blue Pusmendik Banner */}
        <div className="bg-[#2c5d8f] h-20 w-full" aria-hidden="true" />

        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 -mt-14">
          <div className="bg-white rounded-lg shadow-[0_8px_28px_rgba(15,23,42,0.10)] px-5 sm:px-8 py-6">
            {restoredSessionNotice && (
              <div className="mb-4 px-3.5 py-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Sesi pengerjaan sebelumnya berhasil dipulihkan otomatis. Semua jawaban Anda tersimpan aman.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setRestoredSessionNotice(false)}
                  aria-label="Tutup pemberitahuan pemulihan sesi"
                  className="p-0.5 text-emerald-700 hover:text-emerald-950 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {/* Header Row inside Exam Card */}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <h1 className="text-lg font-normal text-slate-800">
                  Soal nomor{' '}
                  <span className="font-medium tabular-nums">{currentIndex + 1}</span>
                </h1>
                <div className="flex items-center gap-2.5 text-xs text-slate-600">
                  <span>Ukuran font soal:</span>
                  <div className="inline-flex items-baseline gap-2.5">
                    <button
                      type="button"
                      onClick={() => setQuestionFontSize('sm')}
                      className={`text-xs leading-none cursor-pointer transition-colors ${
                        questionFontSize === 'sm'
                          ? 'font-bold text-[#0d6efd] underline underline-offset-4'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                      aria-label="Ukuran huruf kecil"
                    >
                      A
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuestionFontSize('md')}
                      className={`text-sm leading-none cursor-pointer transition-colors ${
                        questionFontSize === 'md'
                          ? 'font-bold text-[#0d6efd] underline underline-offset-4'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                      aria-label="Ukuran huruf sedang"
                    >
                      A
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuestionFontSize('lg')}
                      className={`text-lg leading-none cursor-pointer transition-colors ${
                        questionFontSize === 'lg'
                          ? 'font-bold text-[#0d6efd] underline underline-offset-4'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                      aria-label="Ukuran huruf besar"
                    >
                      A
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-end gap-2">
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowInfoModal(true)}
                    className="px-4 py-1.5 text-[11px] font-semibold tracking-wide text-white bg-[#0d6efd] hover:bg-[#0b5ed7] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    INFORMASI SOAL
                  </button>

                  <div
                    className={`px-4 py-1.5 rounded-full border text-xs font-medium font-mono tabular-nums whitespace-nowrap ${
                      isCriticalTime
                        ? 'border-red-400 bg-red-50 text-red-700'
                        : isWarningTime
                          ? 'border-amber-400 bg-amber-50 text-amber-800'
                          : 'border-slate-400 bg-white text-slate-700'
                    }`}
                  >
                    Sisa Waktu : {formatDuration(secondsLeft)}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowDaftarSoalModal(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#0d6efd] hover:bg-[#0b5ed7] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Daftar Soal</span>
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-sm text-slate-700 text-right">
                  {activeSessionExam.subject} - {activeSessionExam.title}
                </p>
              </div>
            </div>

            {/* Middle Split Box: Stimulus / Question (Left) + Dotted Divider + Options (Right) */}
            <div className="mt-4 border border-slate-200 rounded-sm overflow-hidden bg-white">
              <div className="h-3.5 bg-slate-100/90 border-b border-slate-200/70" aria-hidden="true" />

              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[340px]">
                {/* Left Pane: Soal / Stimulus */}
                <div className="lg:col-span-6 p-6 sm:p-8 space-y-4">
                  {currentQ.imageUrl && (
                    <div className="space-y-2">
                      <img
                        src={currentQ.imageUrl}
                        alt={`Ilustrasi soal nomor ${currentIndex + 1}`}
                        referrerPolicy="no-referrer"
                        className="max-h-72 rounded border border-slate-200 object-contain bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setZoomImageUrl(currentQ.imageUrl || null)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0d6efd] hover:underline cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        Perbesar Gambar
                      </button>
                    </div>
                  )}

                  {currentQ.prompt && (
                    <div
                      className={`${fontTextClass} text-slate-800 leading-relaxed whitespace-pre-line`}
                    >
                      {currentQ.prompt}
                    </div>
                  )}
                </div>

                {/* Right Pane: Answer Area (Single / Multiple / True-False / Matching) */}
                <div
                  className="lg:col-span-6 p-6 sm:p-8 border-t lg:border-t-0 lg:border-l border-dotted border-slate-300"
                  aria-label={`Area jawaban soal ${currentIndex + 1}`}
                >
                  {/* 1. PILIHAN GANDA TUNGGAL */}
                  {currentQType === 'single' && (
                    <div className="space-y-5" role="radiogroup" aria-label={`Pilihan soal ${currentIndex + 1}`}>
                      {currentQ.options.map((optText, optIdx) => {
                        const selectedSingle =
                          typeof currentAns === 'number'
                            ? currentAns
                            : currentAns && typeof currentAns === 'object'
                              ? (currentAns.values?.[0] ?? -1)
                              : -1;
                        const isSelected = selectedSingle === optIdx;
                        const optImage = currentQ.optionImages?.[optIdx] || '';

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            onClick={() => handleSelectSingleOption(optIdx)}
                            className="w-full text-left flex items-start gap-3.5 group cursor-pointer focus:outline-none"
                          >
                            <span
                              className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                                isSelected
                                  ? 'border-[#0d6efd] bg-[#0d6efd] ring-4 ring-[#0d6efd]/15'
                                  : 'border-slate-300 bg-white group-hover:border-[#0d6efd]'
                              }`}
                            >
                              {isSelected && <span className="w-2 h-2 rounded-full bg-white" />}
                            </span>

                            <div className="flex-1 space-y-2">
                              {optText ? (
                                <span
                                  className={`block ${fontTextClass} leading-relaxed ${
                                    isSelected
                                      ? 'text-slate-900 font-medium'
                                      : 'text-slate-700 group-hover:text-slate-900'
                                  }`}
                                >
                                  {optText}
                                </span>
                              ) : !optImage ? (
                                <span className={`${fontTextClass} text-slate-500`}>
                                  Pilihan {OPTION_LETTERS[optIdx]}
                                </span>
                              ) : null}

                              {optImage && (
                                <img
                                  src={optImage}
                                  alt={`Gambar pilihan ${OPTION_LETTERS[optIdx]}`}
                                  referrerPolicy="no-referrer"
                                  className="max-h-36 rounded border border-slate-200 object-contain bg-white p-1"
                                />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* 2. PILIHAN CENTANG (>1 JAWABAN) */}
                  {currentQType === 'multiple' && (
                    <div className="space-y-4">
                      <p className="text-xs text-[#0d6efd] font-medium">
                        Pilih lebih dari satu jawaban yang menurut Anda benar.
                      </p>
                      <div className="space-y-4" role="group" aria-label={`Pilihan centang soal ${currentIndex + 1}`}>
                        {currentQ.options.map((optText, optIdx) => {
                          const selectedArr =
                            currentAns && typeof currentAns === 'object' && Array.isArray(currentAns.values)
                              ? currentAns.values
                              : [];
                          const isChecked = selectedArr.includes(optIdx);
                          const optImage = currentQ.optionImages?.[optIdx] || '';

                          return (
                            <button
                              key={optIdx}
                              type="button"
                              role="checkbox"
                              aria-checked={isChecked}
                              onClick={() => handleToggleMultipleOption(optIdx)}
                              className="w-full text-left flex items-start gap-3.5 group cursor-pointer focus:outline-none"
                            >
                              <span
                                className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                                  isChecked
                                    ? 'border-[#0d6efd] bg-[#0d6efd] text-white ring-4 ring-[#0d6efd]/15'
                                    : 'border-slate-300 bg-white group-hover:border-[#0d6efd]'
                                }`}
                              >
                                {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                              </span>

                              <div className="flex-1 space-y-2">
                                {optText ? (
                                  <span
                                    className={`block ${fontTextClass} leading-relaxed ${
                                      isChecked
                                        ? 'text-slate-900 font-medium'
                                        : 'text-slate-700 group-hover:text-slate-900'
                                    }`}
                                  >
                                    {optText}
                                  </span>
                                ) : !optImage ? (
                                  <span className={`${fontTextClass} text-slate-500`}>
                                    Pilihan {OPTION_LETTERS[optIdx]}
                                  </span>
                                ) : null}

                                {optImage && (
                                  <img
                                    src={optImage}
                                    alt={`Gambar pilihan ${OPTION_LETTERS[optIdx]}`}
                                    referrerPolicy="no-referrer"
                                    className="max-h-36 rounded border border-slate-200 object-contain bg-white p-1"
                                  />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 3. PILIHAN BENAR / SALAH */}
                  {currentQType === 'true_false' && (
                    <div className="space-y-3">
                      <p className="text-xs text-[#0d6efd] font-medium">
                        Tentukan pilihan Benar atau Salah untuk setiap pernyataan di bawah ini.
                      </p>
                      <div className="border border-slate-200 rounded-md overflow-hidden">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-700">
                              <th className="py-2.5 px-3.5">Pernyataan</th>
                              <th className="py-2.5 px-3 text-center w-20">Benar</th>
                              <th className="py-2.5 px-3 text-center w-20">Salah</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {(currentQ.statements || []).map((stmt, sIdx) => {
                              const stmtsLen = currentQ.statements?.length || 0;
                              const rowVal =
                                currentAns && typeof currentAns === 'object' && Array.isArray(currentAns.values)
                                  ? currentAns.values[sIdx]
                                  : -1;
                              return (
                                <tr key={sIdx} className="hover:bg-slate-50/70">
                                  <td className={`py-3 px-3.5 ${fontTextClass} text-slate-800 leading-snug`}>
                                    {stmt}
                                  </td>
                                  <td className="py-3 px-3 text-center">
                                    <button
                                      type="button"
                                      role="radio"
                                      aria-checked={rowVal === 1}
                                      aria-label={`Pernyataan ${sIdx + 1}: Benar`}
                                      onClick={() => handleSelectTrueFalse(sIdx, 1, stmtsLen)}
                                      className={`w-5 h-5 mx-auto rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                                        rowVal === 1
                                          ? 'border-[#0d6efd] bg-[#0d6efd] ring-4 ring-[#0d6efd]/15'
                                          : 'border-slate-300 bg-white hover:border-[#0d6efd]'
                                      }`}
                                    >
                                      {rowVal === 1 && <span className="w-2 h-2 rounded-full bg-white" />}
                                    </button>
                                  </td>
                                  <td className="py-3 px-3 text-center">
                                    <button
                                      type="button"
                                      role="radio"
                                      aria-checked={rowVal === 0}
                                      aria-label={`Pernyataan ${sIdx + 1}: Salah`}
                                      onClick={() => handleSelectTrueFalse(sIdx, 0, stmtsLen)}
                                      className={`w-5 h-5 mx-auto rounded-full border flex items-center justify-center cursor-pointer transition-colors ${
                                        rowVal === 0
                                          ? 'border-[#0d6efd] bg-[#0d6efd] ring-4 ring-[#0d6efd]/15'
                                          : 'border-slate-300 bg-white hover:border-[#0d6efd]'
                                      }`}
                                    >
                                      {rowVal === 0 && <span className="w-2 h-2 rounded-full bg-white" />}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* 4. MODEL MEMASANGKAN / MENJODOHKAN */}
                  {currentQType === 'matching' && (
                    <MatchingBoard
                      questionKey={`${activeSessionExam.id}_${currentQ.id}_${currentIndex}`}
                      leftItems={currentQ.matchLeft || []}
                      rightItems={currentQ.matchRight || []}
                      pairs={
                        currentAns && typeof currentAns === 'object' && Array.isArray(currentAns.values)
                          ? currentAns.values
                          : (currentQ.matchLeft || []).map(() => -1)
                      }
                      fontTextClass={fontTextClass}
                      onChangePairs={handleChangeMatchingPairs}
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Pusmendik Navigation Bar */}
            <div className="mt-5 pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 items-center gap-3">
              {/* Left: Soal sebelumnya */}
              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-[#dc3545] hover:bg-[#bb2d3b] disabled:opacity-45 disabled:pointer-events-none rounded-full transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span className="w-4 h-4 rounded-full bg-white text-[#dc3545] flex items-center justify-center shrink-0">
                    <ChevronLeft className="w-3 h-3 stroke-[3]" />
                  </span>
                  <span>Soal sebelumnya</span>
                </button>
              </div>

              {/* Center: Ragu-ragu */}
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleToggleFlag}
                  className="inline-flex items-center gap-2.5 px-7 py-2.5 text-sm font-medium text-white bg-[#ffc107] hover:bg-[#e5ad06] rounded-full transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span className="w-4 h-4 rounded-[3px] bg-white border border-amber-700/20 flex items-center justify-center shrink-0">
                    {flagged[currentIndex] && (
                      <Check className="w-3 h-3 text-amber-700 stroke-[3]" />
                    )}
                  </span>
                  <span>Ragu-ragu</span>
                </button>
              </div>

              {/* Right: Soal berikutnya / Selesai */}
              <div className="flex justify-center">
                {currentIndex < activeSessionExam.questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((i) =>
                        Math.min(activeSessionExam.questions.length - 1, i + 1),
                      )
                    }
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-[#0d6efd] hover:bg-[#0b5ed7] rounded-full transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Soal berikutnya</span>
                    <span className="w-4 h-4 rounded-full bg-white text-[#0d6efd] flex items-center justify-center shrink-0">
                      <ChevronRight className="w-3 h-3 stroke-[3]" />
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowConfirmModal(true)}
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-full transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Selesai &amp; Kumpulkan</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Modal: Daftar Soal */}
        {showDaftarSoalModal && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
            onClick={() => setShowDaftarSoalModal(false)}
          >
            <div
              className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-5 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Daftar Soal</h2>
                  <p className="text-xs text-slate-500">
                    Pilih nomor soal untuk berpindah langsung.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDaftarSoalModal(false)}
                  className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
                  aria-label="Tutup daftar soal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-6 gap-2.5 max-h-[50vh] overflow-y-auto p-0.5">
                {activeSessionExam.questions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = isQuestionAnswered(q, answers[idx]);
                  const isFlagged = flagged[idx];

                  let tileStyle = 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50';
                  if (isFlagged) {
                    tileStyle = 'bg-[#ffc107] border-[#e0a800] text-white';
                  } else if (isAnswered) {
                    tileStyle = 'bg-[#0d6efd] border-[#0d6efd] text-white';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setShowDaftarSoalModal(false);
                      }}
                      className={`h-11 rounded-md border text-xs font-mono font-bold tabular-nums flex items-center justify-center cursor-pointer transition-transform ${tileStyle} ${
                        isCurrent ? 'ring-2 ring-slate-900 ring-offset-1' : ''
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-[#0d6efd] inline-block" />
                    Dijawab ({answeredCount})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-[#ffc107] inline-block" />
                    Ragu-ragu ({flaggedCount})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm border border-slate-300 bg-white inline-block" />
                    Kosong ({unansweredCount})
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowDaftarSoalModal(false);
                    setShowConfirmModal(true);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md cursor-pointer"
                >
                  Selesai &amp; Kumpulkan
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Informasi Soal */}
        {showInfoModal && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
            onClick={() => setShowInfoModal(false)}
          >
            <div
              className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-semibold text-slate-900">Informasi Soal &amp; Peserta</h2>
                <button
                  type="button"
                  onClick={() => setShowInfoModal(false)}
                  className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
                  aria-label="Tutup informasi soal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Nama Peserta</dt>
                  <dd className="font-semibold text-slate-900 text-right">{studentSession.studentName}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">NISN</dt>
                  <dd className="font-mono text-slate-900 tabular-nums">{studentSession.nisn}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Asal Sekolah</dt>
                  <dd className="font-medium text-slate-900 text-right">{activeSessionSchool.name}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Mata Ujian</dt>
                  <dd className="font-medium text-slate-900 text-right">
                    {activeSessionExam.subject} · {activeSessionExam.title}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 pt-2 border-t border-slate-100">
                  <dt className="text-slate-500">Progres Pengerjaan</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {answeredCount}/{activeSessionExam.questions.length} terjawab
                  </dd>
                </div>
              </dl>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInfoModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowInfoModal(false);
                    setShowConfirmModal(true);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0d6efd] hover:bg-[#0b5ed7] rounded-md cursor-pointer"
                >
                  Kumpulkan Ujian
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Lightbox for Question Image Zoom */}
        {zoomImageUrl && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
            onClick={() => setZoomImageUrl(null)}
          >
            <div
              className="relative max-w-4xl max-h-[90vh] bg-white rounded-2xl p-3"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setZoomImageUrl(null)}
                className="absolute top-3 right-3 p-2 bg-slate-900/80 text-white rounded-lg cursor-pointer"
                aria-label="Tutup pratinjau gambar"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={zoomImageUrl}
                alt="Perbesaran gambar soal"
                referrerPolicy="no-referrer"
                className="max-h-[82vh] max-w-full object-contain rounded-xl"
              />
            </div>
          </div>
        )}

        {/* Confirm Submit Modal */}
        {showConfirmModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 sm:p-7 space-y-5">
              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Konfirmasi Pengumpulan Tugas
                </h2>
                <p className="text-sm text-slate-600">
                  Pastikan Anda telah memeriksa seluruh jawaban sebelum mengumpulkan lembar ujian CAT.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Soal Dijawab</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {answeredCount} dari {activeSessionExam.questions.length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Ditandai Ragu-ragu</span>
                  <span className="font-mono font-semibold text-amber-700 tabular-nums">
                    {flaggedCount}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Belum Dijawab</span>
                  <span className="font-mono font-semibold text-red-700 tabular-nums">
                    {unansweredCount}
                  </span>
                </div>
              </div>

              {submitError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {submitError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowConfirmModal(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  Periksa Kembali
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleFinalizeSubmit()}
                  className="px-5 py-2 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  {submitting ? 'Mengumpulkan...' : 'Ya, Kumpulkan Sekarang'}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    );
  }

  // 3. LANGKAH 1: FORM LOGIN PESERTA (NOMOR PESERTA + PASSWORD)
  if (!verifiedLogin) {
    return (
      <main className="min-h-[calc(100vh-140px)] bg-[#f4f6f9] pb-16">
        {/* Top Steel-Blue Pusmendik Banner */}
        <div className="bg-[#2c5d8f] h-40 w-full" aria-hidden="true" />

        <div className="max-w-[430px] mx-auto px-4 -mt-20">
          <section className="bg-white rounded-lg shadow-[0_8px_28px_rgba(15,23,42,0.12)] px-7 sm:px-9 py-9">
            <div className="space-y-2 mb-7">
              <h1 className="text-[22px] font-bold text-slate-900 tracking-tight">
                Selamat Datang
              </h1>
              <p className="text-[13px] leading-relaxed text-slate-600">
                Silakan login dengan menggunakan username dan password yang anda miliki
              </p>
            </div>

            <form onSubmit={(e) => void handleCredentialLogin(e)} className="space-y-6">
              {/* Username = Nomor Peserta */}
              <div className="flex items-center gap-3">
                <UserCircle2 className="w-[18px] h-[18px] text-slate-600 shrink-0" />
                <input
                  id="student-login-username"
                  type="text"
                  required
                  autoComplete="username"
                  maxLength={40}
                  value={credParticipantNumber}
                  onChange={(e) => {
                    setCredParticipantNumber(e.target.value.replace(/\s+/g, '').toUpperCase());
                    if (credError) setCredError('');
                  }}
                  placeholder="Nomor Peserta"
                  className="w-full bg-transparent border-0 border-b border-slate-300 focus:border-[#0d6efd] focus:outline-none py-2 text-[14px] text-slate-800 placeholder:text-slate-400 transition-colors"
                />
              </div>

              {/* Password */}
              <div className="flex items-center gap-3">
                <Lock className="w-[18px] h-[18px] text-slate-600 shrink-0" />
                <div className="relative flex-1">
                  <input
                    id="student-login-password"
                    type={showCredPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    maxLength={40}
                    value={credPassword}
                    onChange={(e) => {
                      setCredPassword(e.target.value);
                      if (credError) setCredError('');
                    }}
                    placeholder="Password"
                    className="w-full bg-transparent border-0 border-b border-slate-300 focus:border-[#0d6efd] focus:outline-none py-2 pr-9 text-[14px] text-slate-800 placeholder:text-slate-400 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCredPassword((prev) => !prev)}
                    aria-label={showCredPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-0 top-1/2 -translate-y-1/2 p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    {showCredPassword ? (
                      <EyeOff className="w-[18px] h-[18px]" />
                    ) : (
                      <Eye className="w-[18px] h-[18px]" />
                    )}
                  </button>
                </div>
              </div>

              {credError && (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{credError}</span>
                </div>
              )}

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={verifyingCredentials}
                  className="w-full py-2.5 px-5 rounded-full bg-[#0d6efd] hover:bg-[#0b5ed7] disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                >
                  {verifyingCredentials ? 'Memverifikasi...' : 'Login'}
                </button>
              </div>
            </form>
          </section>
        </div>
      </main>
    );
  }

  // 4. LANGKAH 2: KONFIRMASI DATA PESERTA MODEL PUSMENDIK
  return (
    <main className="min-h-[calc(100vh-140px)] bg-[#f4f6f9] pb-14">
      {/* Top Steel-Blue Pusmendik Banner */}
      <div className="bg-[#2c5d8f] h-20 w-full" aria-hidden="true" />

      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 -mt-14 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Card: Token & Refresh (Mirip tampilan Pusmendik) */}
          <section className="lg:col-span-8 bg-white rounded-lg shadow-[0_6px_24px_rgba(15,23,42,0.10)] px-6 sm:px-8 py-6 min-h-[124px] flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="text-[15px] text-slate-800 font-normal tracking-normal">
                  Token :{' '}
                  <strong className="font-mono font-semibold tracking-wider text-slate-900 tabular-nums">
                    {currentToken}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={handleRefreshToken}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-[#0d6efd] hover:bg-[#0b5ed7] rounded-[5px] ring-2 ring-[#0d6efd]/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                >
                  Refresh
                </button>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs text-slate-600">
                  No. Peserta:{' '}
                  <strong className="font-mono text-slate-900">
                    {verifiedLogin.participantNumber}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={handleStudentLogout}
                  className="text-xs font-medium text-[#0d6efd] hover:text-[#0b5ed7] underline-offset-2 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Ganti Peserta / Logout
                </button>
              </div>
            </div>

            {selectedExam && selectedExamAvailability && !selectedExamAvailability.canStart && (
              <div className="pt-3 border-t border-slate-100 flex items-start gap-2 text-xs text-amber-800">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>
                  <strong>{selectedExam.title}:</strong> {selectedExamAvailability.reason}
                </span>
              </div>
            )}
          </section>

          {/* Right Card: Konfirmasi data Peserta */}
          <section className="lg:col-span-4 bg-white rounded-lg shadow-[0_10px_28px_rgba(15,23,42,0.12)] p-7 sm:p-8">
            <div className="mb-6 flex items-baseline justify-between gap-2">
              <h1 className="text-[22px] font-normal text-slate-800 tracking-tight">
                Konfirmasi data Peserta
              </h1>
              <span className="text-xs font-mono font-semibold text-[#2c5d8f]">
                {verifiedLogin.participantNumber}
              </span>
            </div>

            {loading ? (
              <div className="py-8 space-y-5">
                <div className="h-9 bg-slate-100 rounded animate-pulse" />
                <div className="h-9 bg-slate-100 rounded animate-pulse" />
                <div className="h-9 bg-slate-100 rounded animate-pulse" />
                <div className="h-9 bg-slate-100 rounded animate-pulse" />
                <div className="h-10 bg-slate-100 rounded animate-pulse" />
              </div>
            ) : (
              <form onSubmit={(e) => void handlePusmendikSubmit(e)} className="space-y-4">
                {/* NISN (Terkunci dari data peserta) */}
                <div>
                  <label
                    htmlFor="pusmendik-nisn"
                    className="block text-[11px] font-semibold text-slate-700"
                  >
                    NISN
                  </label>
                  <div className="relative">
                    <input
                      id="pusmendik-nisn"
                      type="text"
                      readOnly
                      disabled
                      aria-readonly="true"
                      value={verifiedLogin.nisn || verifiedLogin.participantNumber || loginNisn}
                      className="w-full bg-slate-50/70 border-0 border-b border-slate-300 py-1.5 pr-7 text-sm font-mono tabular-nums text-slate-600 cursor-not-allowed select-none"
                    />
                    <Lock
                      className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-1 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* Nama Peserta */}
                <div>
                  <label
                    htmlFor="pusmendik-name"
                    className="block text-[11px] font-semibold text-slate-700"
                  >
                    Nama Peserta
                  </label>
                  <input
                    id="pusmendik-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={loginName}
                    onChange={(e) => setLoginName(e.target.value)}
                    placeholder="Ketikkan Nama Peserta"
                    className="w-full bg-transparent border-0 border-b border-slate-300 focus:border-[#0d6efd] focus:outline-none py-1.5 text-sm text-slate-800 placeholder:text-slate-400 transition-colors"
                  />
                </div>

                {/* Jenis Kelamin */}
                <div>
                  <label
                    htmlFor="pusmendik-gender"
                    className="block text-[11px] font-semibold text-slate-700"
                  >
                    Jenis Kelamin
                  </label>
                  <div className="relative">
                    <select
                      id="pusmendik-gender"
                      value={loginGender}
                      onChange={(e) =>
                        setLoginGender(e.target.value as 'Laki-Laki' | 'Perempuan')
                      }
                      className="w-full appearance-none bg-transparent border-0 border-b border-slate-300 focus:border-[#0d6efd] focus:outline-none py-1.5 pr-7 text-sm text-slate-800 cursor-pointer transition-colors"
                    >
                      <option value="Laki-Laki">Laki-Laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-600 pointer-events-none absolute right-1 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                {/* Asal Sekolah (Terkunci dari data peserta) */}
                <div>
                  <label
                    htmlFor="pusmendik-school"
                    className="block text-[11px] font-semibold text-slate-700"
                  >
                    Asal Sekolah
                  </label>
                  {activeSchools.length === 0 ? (
                    <div className="mt-1 py-2 border-b border-amber-300 text-xs text-amber-700 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Belum ada sekolah diinput Admin</span>
                    </div>
                  ) : (
                    (() => {
                      const lockedSchool =
                        activeSchools.find((s) => s.id === verifiedLogin.schoolId) ||
                        activeSchools.find((s) => s.id === loginSchoolId);
                      const schoolLabel = lockedSchool
                        ? `${lockedSchool.name}${lockedSchool.district ? ` (${lockedSchool.district})` : ''}`
                        : verifiedLogin.schoolName || '-';
                      return (
                        <div className="relative">
                          <input
                            id="pusmendik-school"
                            type="text"
                            readOnly
                            disabled
                            aria-readonly="true"
                            value={schoolLabel}
                            className="w-full bg-slate-50/70 border-0 border-b border-slate-300 py-1.5 pr-7 text-sm text-slate-600 cursor-not-allowed select-none truncate"
                          />
                          <Lock
                            className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-1 top-1/2 -translate-y-1/2"
                            aria-hidden="true"
                          />
                        </div>
                      );
                    })()
                  )}
                </div>

                {/* Mata Ujian (Terkunci sesuai paket ujian aktif) */}
                <div>
                  <label
                    htmlFor="pusmendik-exam"
                    className="block text-[11px] font-semibold text-slate-700"
                  >
                    Mata Ujian
                  </label>
                  {activeExams.length === 0 || !selectedExam ? (
                    <div className="mt-1 py-2 border-b border-amber-300 text-xs text-amber-700 flex items-center gap-1.5">
                      <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                      <span>Belum ada paket soal aktif</span>
                    </div>
                  ) : (
                    <div className="relative">
                      <input
                        id="pusmendik-exam"
                        type="text"
                        readOnly
                        disabled
                        aria-readonly="true"
                        value={`${selectedExam.subject} — ${selectedExam.title} (${selectedExam.durationMinutes} Menit)${
                          selectedExamAvailability && !selectedExamAvailability.canStart
                            ? ` [${selectedExamAvailability.label}]`
                            : ''
                        }`}
                        className="w-full bg-slate-50/70 border-0 border-b border-slate-300 py-1.5 pr-7 text-sm text-slate-600 cursor-not-allowed select-none truncate"
                      />
                      <Lock
                        className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-1 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                    </div>
                  )}
                </div>

                {/* Token */}
                <div>
                  <label
                    htmlFor="pusmendik-token"
                    className="block text-[11px] font-semibold text-[#0d6efd]"
                  >
                    Token
                  </label>
                  <input
                    id="pusmendik-token"
                    type="text"
                    required
                    maxLength={12}
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value.replace(/\s+/g, '').toUpperCase())}
                    placeholder="Ketikkan token di sini"
                    className="w-full bg-transparent border-0 border-b border-slate-300 focus:border-[#0d6efd] focus:outline-none py-1.5 text-sm font-mono uppercase tracking-wider text-slate-800 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 transition-colors"
                  />
                </div>

                {loginError && (
                  <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{loginError}</span>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={
                      startingSession ||
                      activeSchools.length === 0 ||
                      activeExams.length === 0 ||
                      !selectedExamAvailability ||
                      !selectedExamAvailability.canStart
                    }
                    className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0d6efd] hover:bg-[#0b5ed7] disabled:opacity-50 disabled:pointer-events-none rounded-[5px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                  >
                    {startingSession
                      ? 'Memulai Sesi...'
                      : selectedExamAvailability && !selectedExamAvailability.canStart
                        ? selectedExamAvailability.label
                        : 'Submit'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>

        {/* Riwayat Pengumpulan Sesi Ini (Tanpa Skor, tampil hanya jika sudah pernah mengumpulkan) */}
        {currentStudentReceipts.length > 0 && (
          <section className="bg-white rounded-lg shadow-[0_6px_20px_rgba(15,23,42,0.06)] p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Riwayat Pengumpulan Sesi Ini
              </h2>
              <p className="text-xs text-slate-500">
                Catatan pengiriman lembar CAT Anda. Rekap nilai hanya dapat diakses oleh Admin.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-4 font-semibold">Paket TKA</th>
                    <th className="py-2.5 px-4 font-semibold">Sekolah</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Terjawab</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Durasi</th>
                    <th className="py-2.5 pl-4 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {currentStudentReceipts.map((rec) => (
                    <tr key={rec.submissionId} className="hover:bg-slate-50">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900">{rec.examTitle}</div>
                        <div className="text-xs text-slate-500">{rec.subject}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{rec.schoolName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {rec.answeredCount}/{rec.totalQuestions}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatDuration(rec.durationSeconds)}
                      </td>
                      <td className="py-3 pl-4 text-right text-xs font-semibold text-emerald-700">
                        Terkumpul
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
