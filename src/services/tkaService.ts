import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  SEED_EXAMS,
  SEED_SCHOOLS,
  SEED_SUBMISSIONS,
} from '../data/seedTkaData';
import type {
  AnswerValue,
  DistrictRankingRow,
  Exam,
  ExamDraft,
  ExamKey,
  ExamSession,
  GradeRecord,
  QuestionPublic,
  QuestionType,
  School,
  SchoolRankingRow,
  Student,
  StudentLogin,
  StudentRankingRow,
  SubjectType,
  Submission,
} from '../types';

export function makeSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'item';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}_${Date.now()}_${rand}`;
}

export async function compressImageToDataUrl(
  file: File,
  maxWidth = 720,
  quality = 0.72,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetWidth = Math.max(1, Math.round(img.width * scale));
        const targetHeight = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Kanvas gambar tidak tersedia.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        const dataUrl = canvas.toDataURL('image/webp', quality);
        resolve(dataUrl.startsWith('data:image/') ? dataUrl : canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export interface ExamAvailability {
  status: 'open' | 'locked' | 'upcoming' | 'expired';
  label: string;
  reason: string;
  canStart: boolean;
}

export function formatScheduleLabel(isoLocal: string | undefined): string {
  if (!isoLocal) return '';
  const ms = Date.parse(isoLocal);
  if (Number.isNaN(ms)) return isoLocal;
  return new Date(ms).toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function getExamAvailability(exam: Exam, nowMs = Date.now()): ExamAvailability {
  if (!exam.isActive) {
    return {
      status: 'locked',
      label: 'Nonaktif',
      reason: 'Paket soal sedang dinonaktifkan oleh Admin.',
      canStart: false,
    };
  }

  if (exam.isLocked) {
    return {
      status: 'locked',
      label: 'Terkunci oleh Admin',
      reason: 'Paket soal dikunci sementara oleh Admin dan belum dapat dikerjakan.',
      canStart: false,
    };
  }

  const startMs = exam.scheduledStart ? Date.parse(exam.scheduledStart) : NaN;
  if (!Number.isNaN(startMs) && nowMs < startMs) {
    return {
      status: 'upcoming',
      label: 'Belum Waktunya',
      reason: `Dibuka pada ${formatScheduleLabel(exam.scheduledStart)}.`,
      canStart: false,
    };
  }

  const endMs = exam.scheduledEnd ? Date.parse(exam.scheduledEnd) : NaN;
  if (!Number.isNaN(endMs) && nowMs > endMs) {
    return {
      status: 'expired',
      label: 'Waktu Berakhir',
      reason: `Batas waktu pengerjaan telah berakhir pada ${formatScheduleLabel(exam.scheduledEnd)}.`,
      canStart: false,
    };
  }

  return {
    status: 'open',
    label: 'Terbuka',
    reason:
      !Number.isNaN(endMs)
        ? `Tersedia hingga ${formatScheduleLabel(exam.scheduledEnd)}.`
        : 'Siap dikerjakan oleh peserta.',
    canStart: true,
  };
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export function getQuestionType(q: Pick<QuestionPublic, 'type'>): QuestionType {
  return q.type || 'single';
}

export function getQuestionTypeLabel(type: QuestionType): string {
  switch (type) {
    case 'multiple':
      return 'Pilihan Centang (>1 Jawaban)';
    case 'true_false':
      return 'Benar / Salah';
    case 'matching':
      return 'Memasangkan';
    default:
      return 'Pilihan Ganda';
  }
}

export function createEmptyStudentAnswer(q: QuestionPublic): AnswerValue {
  const qType = getQuestionType(q);
  if (qType === 'single') return -1;
  if (qType === 'multiple') return { kind: 'multiple', values: [] };
  if (qType === 'true_false') {
    return {
      kind: 'true_false',
      values: new Array(Math.max(1, q.statements?.length || 0)).fill(-1),
    };
  }
  return {
    kind: 'matching',
    values: new Array(Math.max(1, q.matchLeft?.length || 0)).fill(-1),
  };
}

export function isQuestionAnswered(
  q: QuestionPublic,
  ans: AnswerValue | undefined,
): boolean {
  const qType = getQuestionType(q);
  if (qType === 'single') {
    if (typeof ans === 'number') return ans >= 0;
    if (ans && typeof ans === 'object' && Array.isArray(ans.values)) {
      return (ans.values[0] ?? -1) >= 0;
    }
    return false;
  }
  if (!ans || typeof ans === 'number' || !Array.isArray(ans.values)) return false;

  if (qType === 'multiple') {
    return ans.values.some((v) => v >= 0);
  }
  if (qType === 'true_false') {
    const count = q.statements?.length || 0;
    return (
      count > 0 &&
      ans.values.length >= count &&
      ans.values.slice(0, count).every((v) => v === 0 || v === 1)
    );
  }
  const leftCount = q.matchLeft?.length || 0;
  return (
    leftCount > 0 &&
    ans.values.length >= leftCount &&
    ans.values.slice(0, leftCount).every((v) => v >= 0)
  );
}

export function isAnswerCorrect(
  studentAns: AnswerValue | undefined,
  keyAns: AnswerValue | undefined,
): boolean {
  if (keyAns === undefined) return false;

  if (typeof keyAns === 'number') {
    const sVal =
      typeof studentAns === 'number'
        ? studentAns
        : studentAns && Array.isArray(studentAns.values)
          ? (studentAns.values[0] ?? -1)
          : -1;
    return sVal >= 0 && sVal === keyAns;
  }

  if (keyAns.kind === 'single') {
    const target = keyAns.values?.[0] ?? -1;
    const sVal =
      typeof studentAns === 'number'
        ? studentAns
        : studentAns && Array.isArray(studentAns.values)
          ? (studentAns.values[0] ?? -1)
          : -1;
    return target >= 0 && sVal === target;
  }

  const studentVals =
    studentAns && typeof studentAns === 'object' && Array.isArray(studentAns.values)
      ? studentAns.values
      : [];
  const keyVals = Array.isArray(keyAns.values) ? keyAns.values : [];

  if (keyAns.kind === 'multiple') {
    const normStudent = Array.from(new Set(studentVals.filter((v) => v >= 0))).sort(
      (a, b) => a - b,
    );
    const normKey = Array.from(new Set(keyVals.filter((v) => v >= 0))).sort((a, b) => a - b);
    return (
      normKey.length > 0 &&
      normStudent.length === normKey.length &&
      normKey.every((v, idx) => normStudent[idx] === v)
    );
  }

  // true_false or matching: exact per-row/pair alignment
  return (
    keyVals.length > 0 &&
    studentVals.length >= keyVals.length &&
    keyVals.every((v, idx) => studentVals[idx] === v)
  );
}

export function formatAnswerSummary(
  q: QuestionPublic,
  ans: AnswerValue | undefined,
): string {
  const qType = getQuestionType(q);
  if (qType === 'single') {
    const idx =
      typeof ans === 'number'
        ? ans
        : ans && typeof ans === 'object'
          ? (ans.values?.[0] ?? -1)
          : -1;
    if (idx < 0) return 'Tidak Dijawab';
    const letter = OPTION_LETTERS[idx] || String(idx + 1);
    return `${letter}. ${q.options[idx] || '(Gambar)'}`;
  }

  const vals =
    ans && typeof ans === 'object' && Array.isArray(ans.values) ? ans.values : [];

  if (qType === 'multiple') {
    const chosen = Array.from(new Set(vals.filter((v) => v >= 0))).sort((a, b) => a - b);
    if (chosen.length === 0) return 'Tidak Dijawab';
    return chosen
      .map((i) => `${OPTION_LETTERS[i] || i + 1}. ${q.options[i] || '(Gambar)'}`)
      .join(' | ');
  }

  if (qType === 'true_false') {
    const stmts = q.statements || [];
    if (stmts.length === 0) return '-';
    return stmts
      .map((_, i) => {
        const v = vals[i];
        return `P${i + 1}: ${v === 1 ? 'Benar' : v === 0 ? 'Salah' : 'Kosong'}`;
      })
      .join(' · ');
  }

  const lefts = q.matchLeft || [];
  const rights = q.matchRight || [];
  if (lefts.length === 0) return '-';
  return lefts
    .map((_, i) => {
      const rIdx = vals[i] ?? -1;
      return `${i + 1} → ${
        rIdx >= 0 ? `${OPTION_LETTERS[rIdx] || rIdx + 1}. ${rights[rIdx] || ''}` : 'Kosong'
      }`;
    })
    .join(' | ');
}

export async function createSchool(
  uid: string,
  payload: { name: string; npsn: string; district: string; isActive: boolean },
): Promise<string> {
  const id = makeSafeId('sch');
  const path = `schools/${id}`;
  try {
    await setDoc(doc(db, 'schools', id), {
      name: payload.name.trim().slice(0, 120),
      npsn: payload.npsn.trim().slice(0, 32),
      district: payload.district.trim().slice(0, 80),
      isActive: payload.isActive,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSchool(
  schoolId: string,
  payload: { name: string; npsn: string; district: string; isActive: boolean },
): Promise<void> {
  const path = `schools/${schoolId}`;
  try {
    await updateDoc(doc(db, 'schools', schoolId), {
      name: payload.name.trim().slice(0, 120),
      npsn: payload.npsn.trim().slice(0, 32),
      district: payload.district.trim().slice(0, 80),
      isActive: payload.isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSchool(schoolId: string): Promise<void> {
  const path = `schools/${schoolId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function generateParticipantNumber(nisn: string): string {
  const cleanNisn = nisn.replace(/[^a-zA-Z0-9]/g, '').slice(-6) || '0001';
  const randSuffix = String(Math.floor(100 + Math.random() * 900));
  return `TKA${new Date().getFullYear()}${cleanNisn}${randSuffix}`;
}

const PASSWORD_CHARSET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateExamPassword(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += PASSWORD_CHARSET[Math.floor(Math.random() * PASSWORD_CHARSET.length)];
  }
  return out;
}

function sha256FallbackHex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      w[t] = view.getUint32(i + t * 4, false);
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export async function hashStudentPassword(
  participantNumber: string,
  password: string,
): Promise<string> {
  const normalizedInput = `${participantNumber.trim().toUpperCase()}:${password.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(normalizedInput);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return sha256FallbackHex(normalizedInput);
}

export interface StudentPayload {
  studentName: string;
  nisn: string;
  gender: 'Laki-Laki' | 'Perempuan';
  school: School;
  className: string;
  participantNumber: string;
  roomName: string;
  sessionName: string;
  examPassword?: string;
  isActive: boolean;
}

function normalizeStudentFields(payload: StudentPayload) {
  const studentName = payload.studentName.trim().slice(0, 100);
  const nisn = payload.nisn.trim().replace(/\s+/g, '').slice(0, 30);
  if (studentName.length < 2) {
    throw new Error('Nama siswa wajib diisi minimal 2 huruf.');
  }
  if (!/^[a-zA-Z0-9_-]{4,30}$/.test(nisn)) {
    throw new Error('NISN wajib diisi 4–30 karakter angka/huruf tanpa spasi.');
  }

  const rawPart = payload.participantNumber.trim().replace(/[\s-]+/g, '').toUpperCase();
  const participantNumber = (
    rawPart || generateParticipantNumber(nisn)
  ).slice(0, 40);
  if (!/^[a-zA-Z0-9_]{2,40}$/.test(participantNumber)) {
    throw new Error(
      'Nomor peserta hanya boleh berisi huruf, angka, atau garis bawah (_) tanpa tanda hubung (-).',
    );
  }

  const rawPass = (payload.examPassword ?? '').trim();
  const examPassword = (rawPass || generateExamPassword()).slice(0, 32);
  if (examPassword.length < 4) {
    throw new Error('Password ujian siswa wajib diisi minimal 4 karakter.');
  }

  return {
    studentName,
    nisn,
    gender: payload.gender,
    schoolId: payload.school.id,
    schoolName: payload.school.name.trim().slice(0, 120),
    className: payload.className.trim().slice(0, 40),
    participantNumber,
    roomName: payload.roomName.trim().slice(0, 60),
    sessionName: payload.sessionName.trim().slice(0, 40),
    examPassword,
    isActive: payload.isActive,
  };
}

export async function createStudent(
  uid: string,
  payload: StudentPayload,
): Promise<string> {
  const id = makeSafeId('std');
  const path = `students/${id}`;
  const clean = normalizeStudentFields(payload);
  const passwordHash = await hashStudentPassword(clean.participantNumber, clean.examPassword);

  const batch = writeBatch(db);
  batch.set(doc(db, 'students', id), {
    ...clean,
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'studentLogins', clean.participantNumber), {
    studentId: id,
    participantNumber: clean.participantNumber,
    passwordHash,
    studentName: clean.studentName,
    nisn: clean.nisn,
    gender: clean.gender,
    schoolId: clean.schoolId,
    schoolName: clean.schoolName,
    isActive: clean.isActive,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudent(
  uid: string,
  studentId: string,
  payload: StudentPayload,
  previousParticipantNumber?: string,
): Promise<void> {
  const path = `students/${studentId}`;
  const clean = normalizeStudentFields(payload);
  const passwordHash = await hashStudentPassword(clean.participantNumber, clean.examPassword);

  const batch = writeBatch(db);
  batch.update(doc(db, 'students', studentId), {
    ...clean,
    updatedAt: serverTimestamp(),
  });

  if (
    previousParticipantNumber &&
    previousParticipantNumber !== clean.participantNumber &&
    /^[a-zA-Z0-9_-]{2,40}$/.test(previousParticipantNumber)
  ) {
    batch.delete(doc(db, 'studentLogins', previousParticipantNumber));
  }

  batch.set(doc(db, 'studentLogins', clean.participantNumber), {
    studentId,
    participantNumber: clean.participantNumber,
    passwordHash,
    studentName: clean.studentName,
    nisn: clean.nisn,
    gender: clean.gender,
    schoolId: clean.schoolId,
    schoolName: clean.schoolName,
    isActive: clean.isActive,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function regenerateStudentPassword(
  uid: string,
  student: Student,
): Promise<string> {
  const newPassword = generateExamPassword();
  const cleanPart = student.participantNumber.trim().replace(/\s+/g, '').toUpperCase();
  const passwordHash = await hashStudentPassword(cleanPart, newPassword);

  const batch = writeBatch(db);
  batch.update(doc(db, 'students', student.id), {
    examPassword: newPassword,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'studentLogins', cleanPart), {
    studentId: student.id,
    participantNumber: cleanPart,
    passwordHash,
    studentName: student.studentName,
    nisn: student.nisn,
    gender: student.gender,
    schoolId: student.schoolId,
    schoolName: student.schoolName,
    isActive: student.isActive,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return newPassword;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `students/${student.id}`);
  }
}

export async function generateMissingStudentPasswords(
  uid: string,
  targetStudents: Student[],
): Promise<number> {
  const candidates = targetStudents.filter((s) => !s.examPassword || s.examPassword.trim().length < 4);
  if (candidates.length === 0) return 0;

  const CHUNK_SIZE = 180; // 2 writes per student = 360 writes < 500 batch limit
  for (let i = 0; i < candidates.length; i += CHUNK_SIZE) {
    const chunk = candidates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const st of chunk) {
      const newPassword = generateExamPassword();
      const cleanPart = st.participantNumber.trim().replace(/\s+/g, '').toUpperCase();
      const passwordHash = await hashStudentPassword(cleanPart, newPassword);

      batch.update(doc(db, 'students', st.id), {
        examPassword: newPassword,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'studentLogins', cleanPart), {
        studentId: st.id,
        participantNumber: cleanPart,
        passwordHash,
        studentName: st.studentName,
        nisn: st.nisn,
        gender: st.gender,
        schoolId: st.schoolId,
        schoolName: st.schoolName,
        isActive: st.isActive,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'students');
    }
  }

  return candidates.length;
}

export async function deleteStudent(
  studentId: string,
  participantNumber?: string,
): Promise<void> {
  const path = `students/${studentId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'students', studentId));
  if (participantNumber && /^[a-zA-Z0-9_-]{2,40}$/.test(participantNumber)) {
    batch.delete(doc(db, 'studentLogins', participantNumber));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function verifyStudentCredentials(
  participantNumberInput: string,
  passwordInput: string,
): Promise<StudentLogin> {
  const rawTrimmed = participantNumberInput.trim().replace(/\s+/g, '');
  const upperPart = rawTrimmed.toUpperCase();
  const cleanPass = passwordInput.trim();

  if (!/^[a-zA-Z0-9_-]{2,40}$/.test(upperPart)) {
    throw new Error('Format Nomor Peserta tidak valid.');
  }
  if (!cleanPass) {
    throw new Error('Password wajib diisi.');
  }

  try {
    let snap = await getDoc(doc(db, 'studentLogins', upperPart));
    if (!snap.exists() && upperPart.includes('-')) {
      const noHyphenUpper = upperPart.replace(/-/g, '');
      if (noHyphenUpper.length >= 2) {
        snap = await getDoc(doc(db, 'studentLogins', noHyphenUpper));
      }
    }
    if (!snap.exists() && rawTrimmed !== upperPart) {
      snap = await getDoc(doc(db, 'studentLogins', rawTrimmed));
    }

    if (!snap.exists()) {
      throw new Error(
        'Nomor Peserta tidak ditemukan. Pastikan password sudah digenerate oleh Admin.',
      );
    }

    const data = snap.data() as StudentLogin;
    if (!data.isActive) {
      throw new Error('Akun peserta ujian sedang dinonaktifkan oleh Admin.');
    }

    const expectedHash = await hashStudentPassword(data.participantNumber, cleanPass);
    if (expectedHash !== data.passwordHash) {
      throw new Error('Password tidak sesuai. Periksa kembali password pada kartu ujian Anda.');
    }

    return data;
  } catch (err) {
    if (err instanceof Error && err.message.includes('permission-denied')) {
      throw new Error('Akun peserta dinonaktifkan atau belum memiliki akses login aktif.');
    }
    throw err;
  }
}

export interface StudentBatchImportResult {
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
}

export async function importStudentsBatch(
  uid: string,
  rows: StudentPayload[],
  existingStudents: Student[],
  duplicateMode: 'skip' | 'update',
): Promise<StudentBatchImportResult> {
  const existingByNisn = new Map<string, Student>();
  for (const st of existingStudents) {
    existingByNisn.set(st.nisn.trim().toLowerCase(), st);
  }

  const seenBatchNisn = new Set<string>();
  const ops: Array<{
    type: 'create' | 'update';
    id: string;
    previousParticipantNumber?: string;
    data: ReturnType<typeof normalizeStudentFields>;
    passwordHash: string;
  }> = [];

  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const payload of rows) {
    const clean = normalizeStudentFields(payload);
    const nisnKey = clean.nisn.toLowerCase();

    if (seenBatchNisn.has(nisnKey)) {
      skippedCount += 1;
      continue;
    }
    seenBatchNisn.add(nisnKey);

    const passwordHash = await hashStudentPassword(
      clean.participantNumber,
      clean.examPassword,
    );

    const existing = existingByNisn.get(nisnKey);
    if (existing) {
      if (duplicateMode === 'update') {
        ops.push({
          type: 'update',
          id: existing.id,
          previousParticipantNumber: existing.participantNumber,
          data: clean,
          passwordHash,
        });
        updatedCount += 1;
      } else {
        skippedCount += 1;
      }
    } else {
      ops.push({
        type: 'create',
        id: makeSafeId('std'),
        data: clean,
        passwordHash,
      });
      createdCount += 1;
    }
  }

  const CHUNK_SIZE = 150; // up to 3 writes per op = <= 450 writes < 500 batch limit
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      const ref = doc(db, 'students', op.id);
      if (op.type === 'create') {
        batch.set(ref, {
          ...op.data,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(ref, {
          ...op.data,
          updatedAt: serverTimestamp(),
        });
        if (
          op.previousParticipantNumber &&
          op.previousParticipantNumber !== op.data.participantNumber &&
          /^[a-zA-Z0-9_-]{2,40}$/.test(op.previousParticipantNumber)
        ) {
          batch.delete(doc(db, 'studentLogins', op.previousParticipantNumber));
        }
      }

      batch.set(doc(db, 'studentLogins', op.data.participantNumber), {
        studentId: op.id,
        participantNumber: op.data.participantNumber,
        passwordHash: op.passwordHash,
        studentName: op.data.studentName,
        nisn: op.data.nisn,
        gender: op.data.gender,
        schoolId: op.data.schoolId,
        schoolName: op.data.schoolName,
        isActive: op.data.isActive,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'students');
    }
  }

  return { createdCount, updatedCount, skippedCount };
}

export type { Student };

export interface EditableQuestionInput extends QuestionPublic {
  type: QuestionType;
  correctIndex: number;
  correctIndices: number[];
  trueFalseAnswers: number[];
  matchPairs: number[];
}

export function toEditableQuestion(
  q: QuestionPublic,
  keyAns: AnswerValue | undefined,
): EditableQuestionInput {
  const qType = getQuestionType(q);
  const baseOptions =
    q.options && q.options.length > 0 ? [...q.options] : ['', '', '', ''];
  const baseOptionImages = baseOptions.map((_, i) => q.optionImages?.[i] || '');
  const baseStatements =
    q.statements && q.statements.length > 0 ? [...q.statements] : ['', '', ''];
  const baseMatchLeft =
    q.matchLeft && q.matchLeft.length > 0 ? [...q.matchLeft] : ['', '', ''];
  const baseMatchRight =
    q.matchRight && q.matchRight.length > 0 ? [...q.matchRight] : ['', '', ''];

  let correctIndex = 0;
  let correctIndices: number[] = [0];
  let trueFalseAnswers = baseStatements.map(() => 1);
  let matchPairs = baseMatchLeft.map((_, i) => Math.min(i, baseMatchRight.length - 1));

  if (typeof keyAns === 'number') {
    correctIndex = Math.max(0, Math.min(baseOptions.length - 1, keyAns));
  } else if (keyAns && typeof keyAns === 'object' && Array.isArray(keyAns.values)) {
    if (qType === 'single') {
      correctIndex = Math.max(0, keyAns.values[0] ?? 0);
    } else if (qType === 'multiple') {
      correctIndices = keyAns.values.length > 0 ? [...keyAns.values] : [0];
    } else if (qType === 'true_false') {
      trueFalseAnswers = baseStatements.map((_, i) => (keyAns.values[i] === 0 ? 0 : 1));
    } else if (qType === 'matching') {
      matchPairs = baseMatchLeft.map((_, i) =>
        Math.max(0, Math.min(baseMatchRight.length - 1, keyAns.values[i] ?? 0)),
      );
    }
  }

  return {
    id: q.id,
    type: qType,
    topic: q.topic || 'Umum',
    prompt: q.prompt || '',
    imageUrl: q.imageUrl || '',
    options: baseOptions,
    optionImages: baseOptionImages,
    statements: baseStatements,
    matchLeft: baseMatchLeft,
    matchRight: baseMatchRight,
    correctIndex,
    correctIndices,
    trueFalseAnswers,
    matchPairs,
  };
}

export async function saveExamWithKey(
  uid: string,
  examId: string | null,
  payload: {
    title: string;
    subject: SubjectType;
    description: string;
    durationMinutes: number;
    isActive: boolean;
    isLocked: boolean;
    scheduledStart: string;
    scheduledEnd: string;
    questions: EditableQuestionInput[];
  },
): Promise<string> {
  const targetId = examId || makeSafeId('exam');
  const sliced = payload.questions.slice(0, 60);

  const publicQuestions: QuestionPublic[] = sliced.map((q, idx) => {
    const qType = q.type || 'single';
    const cleanOptions = (q.options || []).slice(0, 6).map((opt) => opt.trim().slice(0, 300));
    const cleanOptImages = cleanOptions.map((_, i) => (q.optionImages?.[i] || '').trim());
    const cleanStatements = (q.statements || [])
      .slice(0, 6)
      .map((st) => st.trim().slice(0, 400));
    const cleanMatchLeft = (q.matchLeft || [])
      .slice(0, 6)
      .map((item) => item.trim().slice(0, 300));
    const cleanMatchRight = (q.matchRight || [])
      .slice(0, 6)
      .map((item) => item.trim().slice(0, 300));

    return {
      id: q.id || `q_${idx + 1}`,
      type: qType,
      topic: (q.topic || 'Umum').trim().slice(0, 80),
      prompt: q.prompt.trim().slice(0, 1200),
      imageUrl: (q.imageUrl || '').trim(),
      options: qType === 'single' || qType === 'multiple' ? cleanOptions : [],
      optionImages: qType === 'single' || qType === 'multiple' ? cleanOptImages : [],
      statements: qType === 'true_false' ? cleanStatements : [],
      matchLeft: qType === 'matching' ? cleanMatchLeft : [],
      matchRight: qType === 'matching' ? cleanMatchRight : [],
    };
  });

  const answerKey: AnswerValue[] = sliced.map((q, idx) => {
    const pub = publicQuestions[idx];
    const qType = q.type || 'single';
    if (qType === 'single') {
      const maxOpt = Math.max(0, pub.options.length - 1);
      return Math.max(0, Math.min(maxOpt, Math.floor(q.correctIndex || 0)));
    }
    if (qType === 'multiple') {
      const maxOpt = Math.max(0, pub.options.length - 1);
      const uniqueSorted = Array.from(
        new Set((q.correctIndices || []).filter((v) => v >= 0 && v <= maxOpt)),
      ).sort((a, b) => a - b);
      return {
        kind: 'multiple',
        values: uniqueSorted.length > 0 ? uniqueSorted : [0],
      };
    }
    if (qType === 'true_false') {
      const count = pub.statements?.length || 0;
      const vals = Array.from({ length: count }, (_, i) =>
        q.trueFalseAnswers?.[i] === 0 ? 0 : 1,
      );
      return { kind: 'true_false', values: vals };
    }
    const leftCount = pub.matchLeft?.length || 0;
    const maxRight = Math.max(0, (pub.matchRight?.length || 1) - 1);
    const pairs = Array.from({ length: leftCount }, (_, i) =>
      Math.max(0, Math.min(maxRight, Math.floor(q.matchPairs?.[i] ?? 0))),
    );
    return { kind: 'matching', values: pairs };
  });

  const examDocPayload = {
    title: payload.title.trim().slice(0, 140),
    subject: payload.subject,
    description: payload.description.trim().slice(0, 500),
    durationMinutes: Math.max(5, Math.min(180, Math.floor(payload.durationMinutes))),
    isActive: payload.isActive,
    isLocked: payload.isLocked,
    scheduledStart: payload.scheduledStart.trim().slice(0, 40),
    scheduledEnd: payload.scheduledEnd.trim().slice(0, 40),
    questionCount: publicQuestions.length,
    questions: publicQuestions,
  };

  // Guard Firestore 1MB document ceiling cleanly
  const estimatedBytes = new Blob([JSON.stringify(examDocPayload)]).size;
  if (estimatedBytes > 900_000) {
    throw new Error(
      'Ukuran total gambar soal terlalu besar untuk satu paket (> 900 KB). Gunakan gambar yang lebih ringkas atau URL gambar eksternal.',
    );
  }

  const batch = writeBatch(db);
  const examRef = doc(db, 'exams', targetId);
  const keyRef = doc(db, 'examKeys', targetId);

  try {
    if (examId) {
      batch.update(examRef, {
        ...examDocPayload,
        updatedAt: serverTimestamp(),
      });
      batch.set(keyRef, {
        examId: targetId,
        answers: answerKey,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(examRef, {
        ...examDocPayload,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(keyRef, {
        examId: targetId,
        answers: answerKey,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return targetId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `exams/${targetId}`);
  }
}

export async function updateExamScheduleAndLock(
  exam: Exam,
  updates: {
    isActive?: boolean;
    isLocked?: boolean;
    durationMinutes?: number;
    scheduledStart?: string;
    scheduledEnd?: string;
  },
): Promise<void> {
  const path = `exams/${exam.id}`;
  try {
    await updateDoc(doc(db, 'exams', exam.id), {
      isActive: updates.isActive ?? exam.isActive,
      isLocked: updates.isLocked ?? (exam.isLocked ?? false),
      durationMinutes: Math.max(
        5,
        Math.min(180, Math.floor(updates.durationMinutes ?? exam.durationMinutes)),
      ),
      scheduledStart: (updates.scheduledStart ?? exam.scheduledStart ?? '').trim().slice(0, 40),
      scheduledEnd: (updates.scheduledEnd ?? exam.scheduledEnd ?? '').trim().slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExamAndKey(examId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'exams', examId));
  batch.delete(doc(db, 'examKeys', examId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `exams/${examId}`);
  }
}

export async function addAdminEmail(
  superAdminUid: string,
  payload: { email: string; name: string; isActive: boolean },
): Promise<void> {
  const normalizedEmail = payload.email.trim().toLowerCase().slice(0, 120);
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(normalizedEmail)) {
    throw new Error('Format alamat email tidak valid.');
  }
  const path = `adminEmails/${normalizedEmail}`;
  try {
    await setDoc(doc(db, 'adminEmails', normalizedEmail), {
      email: normalizedEmail,
      name: payload.name.trim().slice(0, 100),
      isActive: payload.isActive,
      addedBy: superAdminUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdminEmailStatus(
  emailId: string,
  payload: { name: string; isActive: boolean },
): Promise<void> {
  const path = `adminEmails/${emailId}`;
  try {
    await updateDoc(doc(db, 'adminEmails', emailId), {
      name: payload.name.trim().slice(0, 100),
      isActive: payload.isActive,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminEmail(emailId: string): Promise<void> {
  const path = `adminEmails/${emailId}`;
  try {
    await deleteDoc(doc(db, 'adminEmails', emailId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function buildExamSessionId(examId: string, studentUid: string): string {
  const safeExam = examId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 50) || 'exam';
  const safeStudent = studentUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'student';
  return `ses_${safeExam}_${safeStudent}`.slice(0, 128);
}

export function normalizeAnswersForExam(exam: Exam, rawAnswers: AnswerValue[]): AnswerValue[] {
  return exam.questions.map((q, idx) => {
    const qType = getQuestionType(q);
    const raw = rawAnswers[idx];
    if (qType === 'single') {
      const val =
        typeof raw === 'number'
          ? raw
          : raw && typeof raw === 'object'
            ? (raw.values?.[0] ?? -1)
            : -1;
      return typeof val === 'number' && val >= 0 && val <= 9 ? Math.floor(val) : -1;
    }

    const rawVals =
      raw && typeof raw === 'object' && Array.isArray(raw.values) ? raw.values : [];

    if (qType === 'multiple') {
      const maxOpt = Math.max(0, q.options.length - 1);
      const uniqueSorted = Array.from(
        new Set(rawVals.filter((v) => typeof v === 'number' && v >= 0 && v <= maxOpt)),
      )
        .map((v) => Math.floor(v))
        .sort((a, b) => a - b);
      return { kind: 'multiple', values: uniqueSorted };
    }

    if (qType === 'true_false') {
      const count = Math.max(1, q.statements?.length || 0);
      const vals = Array.from({ length: count }, (_, i) => {
        const v = rawVals[i];
        return v === 0 || v === 1 ? v : -1;
      });
      return { kind: 'true_false', values: vals };
    }

    const leftCount = Math.max(1, q.matchLeft?.length || 0);
    const maxRight = Math.max(0, (q.matchRight?.length || 1) - 1);
    const vals = Array.from({ length: leftCount }, (_, i) => {
      const v = rawVals[i];
      return typeof v === 'number' && v >= 0 && v <= maxRight ? Math.floor(v) : -1;
    });
    return { kind: 'matching', values: vals };
  });
}

export function normalizeFlaggedForExam(exam: Exam, rawFlagged?: boolean[]): boolean[] {
  const total = Math.max(1, Math.min(60, exam.questions.length));
  return Array.from({ length: total }, (_, idx) => Boolean(rawFlagged?.[idx]));
}

export interface StartedExamSession {
  sessionId: string;
  resumed: boolean;
  answers: AnswerValue[];
  flagged: boolean[];
  currentIndex: number;
  remainingSeconds: number;
  durationSeconds: number;
}

function isPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  const msg = error instanceof Error ? error.message.toLowerCase() : '';
  return code === 'permission-denied' || msg.includes('permission') || msg.includes('insufficient');
}

export async function startExamSession(payload: {
  exam: Exam;
  studentUid: string;
  studentName: string;
  nisn: string;
  gender: 'Laki-Laki' | 'Perempuan';
  school: School;
}): Promise<StartedExamSession> {
  const sessionId = buildExamSessionId(payload.exam.id, payload.studentUid);
  const path = `examSessions/${sessionId}`;
  const totalQuestions = Math.max(1, Math.min(60, payload.exam.questions.length));
  const defaultRemaining = Math.max(
    0,
    Math.min(14400, Math.floor(payload.exam.durationMinutes * 60)),
  );

  // 1. Check if an active draft already exists for this (examId, studentUid)
  let existingDraft: ExamDraft | null = null;
  try {
    const draftSnap = await getDoc(doc(db, 'examDrafts', sessionId));
    if (draftSnap.exists()) {
      existingDraft = draftSnap.data() as ExamDraft;
    }
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      throw new Error(
        'Peserta sudah menyelesaikan dan mengumpulkan paket ujian ini. Hubungi Admin jika sesi perlu direset.',
      );
    }
    throw err;
  }

  if (existingDraft) {
    if (existingDraft.status === 'submitted') {
      throw new Error(
        'Peserta sudah menyelesaikan dan mengumpulkan paket ujian ini. Hubungi Admin jika sesi perlu direset.',
      );
    }

    const restoredAnswers = normalizeAnswersForExam(payload.exam, existingDraft.answers || []);
    const restoredFlagged = normalizeFlaggedForExam(payload.exam, existingDraft.flagged);
    const restoredIndex = Math.max(
      0,
      Math.min(totalQuestions - 1, Math.floor((existingDraft.currentQuestion || 1) - 1)),
    );
    const restoredRemaining = Math.max(
      5,
      Math.min(defaultRemaining, Math.floor(existingDraft.remainingSeconds ?? defaultRemaining)),
    );
    const restoredDuration = Math.max(
      0,
      Math.min(14400, Math.floor(existingDraft.durationSeconds ?? 0)),
    );

    try {
      await updateDoc(doc(db, 'examSessions', sessionId), {
        lastActivityAt: serverTimestamp(),
      });
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        throw new Error(
          'Peserta sudah menyelesaikan dan mengumpulkan paket ujian ini. Hubungi Admin jika sesi perlu direset.',
        );
      }
      // If examSessions doc was deleted by admin while draft lingered, recreate examSessions doc
      const code = (err as { code?: unknown })?.code;
      if (code === 'not-found') {
        const answeredCount = payload.exam.questions.filter((q, idx) =>
          isQuestionAnswered(q, restoredAnswers[idx]),
        ).length;
        const flaggedCount = restoredFlagged.filter(Boolean).length;
        try {
          await setDoc(doc(db, 'examSessions', sessionId), {
            examId: payload.exam.id,
            examTitle: payload.exam.title.trim().slice(0, 140),
            subject: payload.exam.subject.slice(0, 60),
            studentUid: payload.studentUid,
            studentName: payload.studentName.trim().slice(0, 100),
            nisn: payload.nisn.trim().slice(0, 30),
            gender: payload.gender,
            schoolId: payload.school.id,
            schoolName: payload.school.name.trim().slice(0, 120),
            status: 'logged_in',
            currentQuestion: restoredIndex + 1,
            answeredCount,
            flaggedCount,
            totalQuestions,
            remainingSeconds: restoredRemaining,
            durationSeconds: restoredDuration,
            submissionId: '',
            loggedInAt: serverTimestamp(),
            lastActivityAt: serverTimestamp(),
          });
        } catch (createErr) {
          handleFirestoreError(createErr, OperationType.CREATE, path);
        }
      } else {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }

    return {
      sessionId,
      resumed: true,
      answers: restoredAnswers,
      flagged: restoredFlagged,
      currentIndex: restoredIndex,
      remainingSeconds: restoredRemaining,
      durationSeconds: restoredDuration,
    };
  }

  // 2. Fresh session: create examSessions/{sessionId} + examDrafts/{sessionId} atomically
  const emptyAnswers = payload.exam.questions.map(createEmptyStudentAnswer);
  const emptyFlagged = new Array<boolean>(totalQuestions).fill(false);

  const batch = writeBatch(db);
  batch.set(doc(db, 'examSessions', sessionId), {
    examId: payload.exam.id,
    examTitle: payload.exam.title.trim().slice(0, 140),
    subject: payload.exam.subject.slice(0, 60),
    studentUid: payload.studentUid,
    studentName: payload.studentName.trim().slice(0, 100),
    nisn: payload.nisn.trim().slice(0, 30),
    gender: payload.gender,
    schoolId: payload.school.id,
    schoolName: payload.school.name.trim().slice(0, 120),
    status: 'logged_in',
    currentQuestion: 1,
    answeredCount: 0,
    flaggedCount: 0,
    totalQuestions,
    remainingSeconds: defaultRemaining,
    durationSeconds: 0,
    submissionId: '',
    loggedInAt: serverTimestamp(),
    lastActivityAt: serverTimestamp(),
  });
  batch.set(doc(db, 'examDrafts', sessionId), {
    examId: payload.exam.id,
    studentUid: payload.studentUid,
    answers: emptyAnswers,
    flagged: emptyFlagged,
    currentQuestion: 1,
    remainingSeconds: defaultRemaining,
    durationSeconds: 0,
    status: 'active',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      sessionId,
      resumed: false,
      answers: emptyAnswers,
      flagged: emptyFlagged,
      currentIndex: 0,
      remainingSeconds: defaultRemaining,
      durationSeconds: 0,
    };
  } catch (error) {
    // Handle case where examSessions/{sessionId} already existed without an examDrafts doc
    if (isPermissionDeniedError(error)) {
      try {
        await updateDoc(doc(db, 'examSessions', sessionId), {
          lastActivityAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'examDrafts', sessionId), {
          examId: payload.exam.id,
          studentUid: payload.studentUid,
          answers: emptyAnswers,
          flagged: emptyFlagged,
          currentQuestion: 1,
          remainingSeconds: defaultRemaining,
          durationSeconds: 0,
          status: 'active',
          updatedAt: serverTimestamp(),
        });
        return {
          sessionId,
          resumed: false,
          answers: emptyAnswers,
          flagged: emptyFlagged,
          currentIndex: 0,
          remainingSeconds: defaultRemaining,
          durationSeconds: 0,
        };
      } catch (resumeErr) {
        if (isPermissionDeniedError(resumeErr)) {
          throw new Error(
            'Peserta sudah menyelesaikan dan mengumpulkan paket ujian ini. Hubungi Admin jika sesi perlu direset.',
          );
        }
        handleFirestoreError(resumeErr, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExamSessionProgress(
  sessionId: string,
  payload: {
    status: 'logged_in' | 'in_progress';
    currentQuestion: number;
    answeredCount: number;
    flaggedCount: number;
    totalQuestions: number;
    remainingSeconds: number;
    durationSeconds: number;
    exam?: Exam;
    answers?: AnswerValue[];
    flagged?: boolean[];
  },
): Promise<void> {
  const path = `examSessions/${sessionId}`;
  const maxQ = Math.max(1, Math.min(60, Math.floor(payload.totalQuestions)));
  const clampedQuestion = Math.max(1, Math.min(maxQ, Math.floor(payload.currentQuestion)));
  const clampedAnswered = Math.max(0, Math.min(maxQ, Math.floor(payload.answeredCount)));
  const clampedFlagged = Math.max(0, Math.min(maxQ, Math.floor(payload.flaggedCount)));
  const clampedRemaining = Math.max(0, Math.min(14400, Math.floor(payload.remainingSeconds)));
  const clampedDuration = Math.max(0, Math.min(14400, Math.floor(payload.durationSeconds)));

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'examSessions', sessionId), {
      status: payload.status,
      currentQuestion: clampedQuestion,
      answeredCount: clampedAnswered,
      flaggedCount: clampedFlagged,
      remainingSeconds: clampedRemaining,
      durationSeconds: clampedDuration,
      lastActivityAt: serverTimestamp(),
    });

    if (payload.exam && payload.answers && payload.flagged) {
      batch.update(doc(db, 'examDrafts', sessionId), {
        answers: normalizeAnswersForExam(payload.exam, payload.answers),
        flagged: normalizeFlaggedForExam(payload.exam, payload.flagged),
        currentQuestion: clampedQuestion,
        remainingSeconds: clampedRemaining,
        durationSeconds: clampedDuration,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    const code = (error as { code?: unknown })?.code;
    if (code === 'not-found') {
      try {
        await updateDoc(doc(db, 'examSessions', sessionId), {
          status: payload.status,
          currentQuestion: clampedQuestion,
          answeredCount: clampedAnswered,
          flaggedCount: clampedFlagged,
          remainingSeconds: clampedRemaining,
          durationSeconds: clampedDuration,
          lastActivityAt: serverTimestamp(),
        });
        return;
      } catch (innerErr) {
        handleFirestoreError(innerErr, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExamSession(sessionId: string): Promise<void> {
  const path = `examSessions/${sessionId}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'examSessions', sessionId));
  batch.delete(doc(db, 'examDrafts', sessionId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitCatExam(payload: {
  exam: Exam;
  studentUid: string;
  studentName: string;
  nisn: string;
  school: School;
  answers: AnswerValue[];
  flagged?: boolean[];
  durationSeconds: number;
  sessionId?: string | null;
  currentQuestion?: number;
  flaggedCount?: number;
  remainingSeconds?: number;
}): Promise<string> {
  const submissionId = makeSafeId('sub');
  const normalizedAnswers = normalizeAnswersForExam(payload.exam, payload.answers);
  const normalizedFlagged = normalizeFlaggedForExam(payload.exam, payload.flagged);

  const totalQuestions = Math.max(1, Math.min(60, payload.exam.questions.length));
  const answeredCount = payload.exam.questions.filter((q, idx) =>
    isQuestionAnswered(q, normalizedAnswers[idx]),
  ).length;
  const clampedDuration = Math.max(0, Math.min(14400, Math.floor(payload.durationSeconds)));
  const clampedCurrentQ = Math.max(
    1,
    Math.min(totalQuestions, Math.floor(payload.currentQuestion ?? totalQuestions)),
  );
  const clampedRemaining = Math.max(
    0,
    Math.min(14400, Math.floor(payload.remainingSeconds ?? 0)),
  );

  let hasDraftDoc = false;
  if (payload.sessionId) {
    try {
      const ds = await getDoc(doc(db, 'examDrafts', payload.sessionId));
      hasDraftDoc = ds.exists();
    } catch {
      hasDraftDoc = false;
    }
  }

  const path = `submissions/${submissionId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'submissions', submissionId), {
      examId: payload.exam.id,
      examTitle: payload.exam.title.slice(0, 140),
      subject: payload.exam.subject.slice(0, 60),
      studentUid: payload.studentUid,
      studentName: payload.studentName.trim().slice(0, 100),
      nisn: payload.nisn.trim().slice(0, 30),
      schoolId: payload.school.id,
      schoolName: payload.school.name.slice(0, 120),
      answers: normalizedAnswers,
      answeredCount,
      totalQuestions,
      durationSeconds: clampedDuration,
      status: 'submitted',
      submittedAt: serverTimestamp(),
    });

    if (payload.sessionId) {
      batch.update(doc(db, 'examSessions', payload.sessionId), {
        status: 'submitted',
        currentQuestion: clampedCurrentQ,
        answeredCount,
        flaggedCount: Math.max(
          0,
          Math.min(totalQuestions, Math.floor(payload.flaggedCount ?? 0)),
        ),
        remainingSeconds: clampedRemaining,
        durationSeconds: clampedDuration,
        submissionId,
        lastActivityAt: serverTimestamp(),
        submittedAt: serverTimestamp(),
      });

      if (hasDraftDoc) {
        batch.update(doc(db, 'examDrafts', payload.sessionId), {
          answers: normalizedAnswers,
          flagged: normalizedFlagged,
          currentQuestion: clampedCurrentQ,
          remainingSeconds: clampedRemaining,
          durationSeconds: clampedDuration,
          status: 'submitted',
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return submissionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function computeScoreFromAnswers(
  studentAnswers: AnswerValue[],
  correctAnswers: AnswerValue[],
): { correctCount: number; totalQuestions: number; score: number } {
  const total = Math.max(1, correctAnswers.length);
  let correctCount = 0;
  for (let i = 0; i < total; i++) {
    if (isAnswerCorrect(studentAnswers[i], correctAnswers[i])) {
      correctCount += 1;
    }
  }
  const score = Math.round((correctCount / total) * 1000) / 10;
  return { correctCount, totalQuestions: total, score };
}

export async function syncMissingGradeRecords(
  adminUid: string,
  submissions: Submission[],
  examKeys: Record<string, ExamKey>,
  existingGrades: Record<string, GradeRecord>,
): Promise<number> {
  const pending = submissions.filter((sub) => {
    const key = examKeys[sub.examId];
    if (!key) return false;
    const existing = existingGrades[sub.id];
    if (!existing) return true;
    const calc = computeScoreFromAnswers(sub.answers, key.answers);
    return (
      existing.score !== calc.score ||
      existing.correctCount !== calc.correctCount ||
      existing.schoolName !== sub.schoolName ||
      existing.studentName !== sub.studentName
    );
  });

  if (pending.length === 0) return 0;

  const batch = writeBatch(db);
  for (const sub of pending.slice(0, 25)) {
    const key = examKeys[sub.examId];
    if (!key) continue;
    const calc = computeScoreFromAnswers(sub.answers, key.answers);
    const ref = doc(db, 'gradeRecords', sub.id);
    batch.set(ref, {
      submissionId: sub.id,
      examId: sub.examId,
      examTitle: sub.examTitle.slice(0, 140),
      subject: sub.subject.slice(0, 60),
      studentUid: sub.studentUid,
      studentName: sub.studentName.slice(0, 100),
      nisn: sub.nisn.slice(0, 30),
      schoolId: sub.schoolId,
      schoolName: sub.schoolName.slice(0, 120),
      score: calc.score,
      correctCount: calc.correctCount,
      totalQuestions: calc.totalQuestions,
      durationSeconds: sub.durationSeconds,
      gradedBy: adminUid,
      submittedAt: sub.submittedAt || serverTimestamp(),
      gradedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return pending.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'gradeRecords');
  }
}

export async function deleteSubmissionAndGrade(submissionId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'submissions', submissionId));
  batch.delete(doc(db, 'gradeRecords', submissionId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `submissions/${submissionId}`);
  }
}

export async function seedSampleTkaData(adminUid: string): Promise<void> {
  const batch = writeBatch(db);

  for (const school of SEED_SCHOOLS) {
    batch.set(doc(db, 'schools', school.id), {
      name: school.name,
      npsn: school.npsn,
      district: school.district,
      isActive: school.isActive,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const exam of SEED_EXAMS) {
    const publicQuestions: QuestionPublic[] = exam.questions.map((q) => ({
      id: q.id,
      type: q.type || 'single',
      topic: q.topic,
      prompt: q.prompt,
      imageUrl: '',
      options: q.options || [],
      optionImages: (q.options || []).map(() => ''),
      statements: q.statements || [],
      matchLeft: q.matchLeft || [],
      matchRight: q.matchRight || [],
    }));
    const keyAnswers = exam.questions.map((q) => q.correctAnswer);

    batch.set(doc(db, 'exams', exam.id), {
      title: exam.title,
      subject: exam.subject,
      description: exam.description,
      durationMinutes: exam.durationMinutes,
      isActive: exam.isActive,
      isLocked: false,
      scheduledStart: '',
      scheduledEnd: '',
      questionCount: publicQuestions.length,
      questions: publicQuestions,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'examKeys', exam.id), {
      examId: exam.id,
      answers: keyAnswers,
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_master_data');
  }

  const subBatch = writeBatch(db);
  for (const tpl of SEED_SUBMISSIONS) {
    const school = SEED_SCHOOLS.find((s) => s.id === tpl.schoolId);
    const exam = SEED_EXAMS.find((e) => e.id === tpl.examId);
    if (!school || !exam) continue;
    const keyAnswers = exam.questions.map((q) => q.correctAnswer);
    const calc = computeScoreFromAnswers(tpl.answers, keyAnswers);
    const answeredCount = exam.questions.filter((q, idx) =>
      isQuestionAnswered(q, tpl.answers[idx]),
    ).length;

    subBatch.set(doc(db, 'submissions', tpl.id), {
      examId: exam.id,
      examTitle: exam.title,
      subject: exam.subject,
      studentUid: adminUid,
      studentName: tpl.studentName,
      nisn: tpl.nisn,
      schoolId: school.id,
      schoolName: school.name,
      answers: tpl.answers,
      answeredCount,
      totalQuestions: exam.questions.length,
      durationSeconds: tpl.durationSeconds,
      status: 'submitted',
      submittedAt: serverTimestamp(),
    });

    subBatch.set(doc(db, 'gradeRecords', tpl.id), {
      submissionId: tpl.id,
      examId: exam.id,
      examTitle: exam.title,
      subject: exam.subject,
      studentUid: adminUid,
      studentName: tpl.studentName,
      nisn: tpl.nisn,
      schoolId: school.id,
      schoolName: school.name,
      score: calc.score,
      correctCount: calc.correctCount,
      totalQuestions: calc.totalQuestions,
      durationSeconds: tpl.durationSeconds,
      gradedBy: adminUid,
      submittedAt: serverTimestamp(),
      gradedAt: serverTimestamp(),
    });
  }

  try {
    await subBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_submissions');
  }
}

export function timestampToMs(ts: Timestamp | null | undefined): number {
  if (!ts) return 0;
  try {
    return ts.toMillis();
  } catch {
    return 0;
  }
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getPredikat(score: number): {
  label: string;
  tone: 'emerald' | 'blue' | 'amber' | 'red';
} {
  if (score >= 90) return { label: 'Sangat Baik', tone: 'emerald' };
  if (score >= 75) return { label: 'Baik (Tuntas)', tone: 'blue' };
  if (score >= 60) return { label: 'Cukup', tone: 'amber' };
  return { label: 'Perlu Bimbingan', tone: 'red' };
}

export function mergeEvaluatedRows(
  submissions: Submission[],
  examKeys: Record<string, ExamKey>,
  gradeRecords: Record<string, GradeRecord>,
): StudentRankingRow[] {
  const rows: StudentRankingRow[] = [];

  for (const sub of submissions) {
    const grade = gradeRecords[sub.id];
    const key = examKeys[sub.examId];
    let score = grade?.score ?? 0;
    let correctCount = grade?.correctCount ?? 0;
    let totalQuestions = grade?.totalQuestions ?? sub.totalQuestions;

    if (!grade && key) {
      const calc = computeScoreFromAnswers(sub.answers, key.answers);
      score = calc.score;
      correctCount = calc.correctCount;
      totalQuestions = calc.totalQuestions;
    }

    rows.push({
      rank: 0,
      submissionId: sub.id,
      studentName: sub.studentName,
      nisn: sub.nisn,
      schoolId: sub.schoolId,
      schoolName: sub.schoolName,
      examId: sub.examId,
      examTitle: sub.examTitle,
      subject: sub.subject,
      score,
      correctCount,
      totalQuestions,
      durationSeconds: sub.durationSeconds,
      submittedAtMs: timestampToMs(sub.submittedAt),
    });
  }

  rows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.durationSeconds !== b.durationSeconds) return a.durationSeconds - b.durationSeconds;
    return a.studentName.localeCompare(b.studentName, 'id');
  });

  return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

export function normalizeDistrictName(raw?: string): { key: string; label: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { key: '__tanpa_kecamatan__', label: 'Kecamatan Belum Diisi' };
  }
  return { key: trimmed.toLowerCase().replace(/\s+/g, ' '), label: trimmed };
}

export function computeSchoolRankings(
  evaluatedRows: StudentRankingRow[],
  schools: School[],
): SchoolRankingRow[] {
  const schoolMap = new Map<string, School>();
  for (const s of schools) {
    schoolMap.set(s.id, s);
  }

  const grouped = new Map<string, StudentRankingRow[]>();
  for (const row of evaluatedRows) {
    const list = grouped.get(row.schoolId) || [];
    list.push(row);
    grouped.set(row.schoolId, list);
  }

  const results: SchoolRankingRow[] = [];
  const allIds = new Set<string>([...grouped.keys(), ...schools.map((s) => s.id)]);

  for (const schoolId of allIds) {
    const items = grouped.get(schoolId) || [];
    const schoolMeta = schoolMap.get(schoolId);
    const schoolName = schoolMeta?.name || items[0]?.schoolName || 'Sekolah Tidak Terdaftar';
    const normDistrict = normalizeDistrictName(schoolMeta?.district);
    const district = schoolMeta?.district?.trim() || '-';

    if (items.length === 0) {
      results.push({
        rank: 0,
        districtRank: 0,
        schoolId,
        schoolName,
        district,
        districtKey: normDistrict.key,
        totalSubmissions: 0,
        uniqueStudents: 0,
        avgScore: 0,
        highestScore: 0,
        lowestScore: 0,
        passRate: 0,
        avgDurationSeconds: 0,
      });
      continue;
    }

    const totalScore = items.reduce((acc, r) => acc + r.score, 0);
    const totalDuration = items.reduce((acc, r) => acc + r.durationSeconds, 0);
    const highest = Math.max(...items.map((r) => r.score));
    const lowest = Math.min(...items.map((r) => r.score));
    const passed = items.filter((r) => r.score >= 75).length;
    const uniqueNisn = new Set(items.map((r) => `${r.nisn}_${r.studentName.toLowerCase()}`)).size;

    results.push({
      rank: 0,
      districtRank: 0,
      schoolId,
      schoolName,
      district,
      districtKey: normDistrict.key,
      totalSubmissions: items.length,
      uniqueStudents: uniqueNisn,
      avgScore: Math.round((totalScore / items.length) * 10) / 10,
      highestScore: highest,
      lowestScore: lowest,
      passRate: Math.round((passed / items.length) * 1000) / 10,
      avgDurationSeconds: Math.round(totalDuration / items.length),
    });
  }

  results.sort((a, b) => {
    if (a.totalSubmissions === 0 && b.totalSubmissions > 0) return 1;
    if (b.totalSubmissions === 0 && a.totalSubmissions > 0) return -1;
    if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
    if (b.totalSubmissions !== a.totalSubmissions) return b.totalSubmissions - a.totalSubmissions;
    return a.schoolName.localeCompare(b.schoolName, 'id');
  });

  const districtRankCounters = new Map<string, number>();
  return results.map((row, idx) => {
    const nextDistRank = (districtRankCounters.get(row.districtKey) || 0) + 1;
    districtRankCounters.set(row.districtKey, nextDistRank);
    return { ...row, rank: idx + 1, districtRank: nextDistRank };
  });
}

export function computeDistrictRankings(
  evaluatedRows: StudentRankingRow[],
  schools: School[],
): DistrictRankingRow[] {
  const schoolMap = new Map<string, School>();
  for (const s of schools) {
    schoolMap.set(s.id, s);
  }

  const allSchoolRankings = computeSchoolRankings(evaluatedRows, schools);
  const schoolsByDistrictKey = new Map<string, SchoolRankingRow[]>();
  for (const schRow of allSchoolRankings) {
    const list = schoolsByDistrictKey.get(schRow.districtKey) || [];
    list.push(schRow);
    schoolsByDistrictKey.set(schRow.districtKey, list);
  }

  const buckets = new Map<
    string,
    { key: string; label: string; schoolIds: Set<string>; items: StudentRankingRow[] }
  >();

  for (const s of schools) {
    const { key, label } = normalizeDistrictName(s.district);
    const bucket = buckets.get(key) || {
      key,
      label,
      schoolIds: new Set<string>(),
      items: [],
    };
    bucket.schoolIds.add(s.id);
    buckets.set(key, bucket);
  }

  for (const row of evaluatedRows) {
    const schoolMeta = schoolMap.get(row.schoolId);
    const { key, label } = normalizeDistrictName(schoolMeta?.district);
    const bucket = buckets.get(key) || {
      key,
      label,
      schoolIds: new Set<string>(),
      items: [],
    };
    bucket.schoolIds.add(row.schoolId);
    bucket.items.push(row);
    buckets.set(key, bucket);
  }

  const results: DistrictRankingRow[] = [];

  for (const bucket of buckets.values()) {
    const { key, label, schoolIds, items } = bucket;
    const districtSchools = schoolsByDistrictKey.get(key) || [];
    if (items.length === 0) {
      results.push({
        rank: 0,
        district: label,
        districtKey: key,
        schoolCount: schoolIds.size,
        totalSubmissions: 0,
        uniqueStudents: 0,
        avgScore: 0,
        highestScore: 0,
        lowestScore: 0,
        passRate: 0,
        avgDurationSeconds: 0,
        schools: districtSchools,
      });
      continue;
    }

    const totalScore = items.reduce((acc, r) => acc + r.score, 0);
    const totalDuration = items.reduce((acc, r) => acc + r.durationSeconds, 0);
    const highest = Math.max(...items.map((r) => r.score));
    const lowest = Math.min(...items.map((r) => r.score));
    const passed = items.filter((r) => r.score >= 75).length;
    const uniqueNisn = new Set(items.map((r) => `${r.nisn}_${r.studentName.toLowerCase()}`)).size;

    results.push({
      rank: 0,
      district: label,
      districtKey: key,
      schoolCount: schoolIds.size,
      totalSubmissions: items.length,
      uniqueStudents: uniqueNisn,
      avgScore: Math.round((totalScore / items.length) * 10) / 10,
      highestScore: highest,
      lowestScore: lowest,
      passRate: Math.round((passed / items.length) * 1000) / 10,
      avgDurationSeconds: Math.round(totalDuration / items.length),
      schools: districtSchools,
    });
  }

  results.sort((a, b) => {
    if (a.totalSubmissions === 0 && b.totalSubmissions > 0) return 1;
    if (b.totalSubmissions === 0 && a.totalSubmissions > 0) return -1;
    if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
    if (b.totalSubmissions !== a.totalSubmissions) return b.totalSubmissions - a.totalSubmissions;
    return a.district.localeCompare(b.district, 'id');
  });

  return results.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

export function exportGradeRecapCsv(rows: StudentRankingRow[], filename: string): void {
  const headers = [
    'Peringkat',
    'Nama Siswa',
    'NISN',
    'Sekolah',
    'Paket TKA',
    'Mata Pelajaran',
    'Jawaban Benar',
    'Total Soal',
    'Nilai Akhir',
    'Predikat',
    'Durasi (Detik)',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.rank,
        r.studentName,
        r.nisn,
        r.schoolName,
        r.examTitle,
        r.subject,
        r.correctCount,
        r.totalQuestions,
        r.score,
        getPredikat(r.score).label,
        r.durationSeconds,
      ]
        .map(escapeCsv)
        .join(','),
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
