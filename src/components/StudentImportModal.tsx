import { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import {
  generateExamPassword,
  generateParticipantNumber,
  importStudentsBatch,
  type StudentPayload,
} from '../services/tkaService';
import type { School, Student } from '../types';

interface StudentImportModalProps {
  uid: string;
  schools: School[];
  existingStudents: Student[];
  defaultSchoolId: string;
  onClose: () => void;
  onImported: (summaryMsg: string) => void;
}

interface ParsedStudentRow {
  rowNumber: number;
  studentName: string;
  nisn: string;
  gender: 'Laki-Laki' | 'Perempuan';
  schoolInput: string;
  school: School | null;
  className: string;
  participantNumber: string;
  examPassword: string;
  roomName: string;
  sessionName: string;
  isActive: boolean;
  isDuplicateExisting: boolean;
  isDuplicateInFile: boolean;
  error: string | null;
}

function normalizeHeader(key: string): string {
  return key
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function getField(row: Record<string, unknown>, aliases: string[]): string {
  for (const [rawKey, rawVal] of Object.entries(row)) {
    const norm = normalizeHeader(rawKey);
    if (aliases.includes(norm)) {
      if (rawVal === null || rawVal === undefined) return '';
      return String(rawVal).trim();
    }
  }
  return '';
}

function parseGender(raw: string): 'Laki-Laki' | 'Perempuan' | null {
  const val = raw.trim().toLowerCase();
  if (!val) return 'Laki-Laki';
  if (
    val === 'l' ||
    val === 'lk' ||
    val === 'laki' ||
    val === 'lakilaki' ||
    val === 'laki-laki' ||
    val === 'pria' ||
    val === 'm' ||
    val === 'male'
  ) {
    return 'Laki-Laki';
  }
  if (
    val === 'p' ||
    val === 'pr' ||
    val === 'perempuan' ||
    val === 'wanita' ||
    val === 'f' ||
    val === 'female'
  ) {
    return 'Perempuan';
  }
  return null;
}

function parseActiveStatus(raw: string): boolean {
  const val = raw.trim().toLowerCase();
  if (!val) return true;
  if (val === 'nonaktif' || val === 'tidak' || val === 'false' || val === '0' || val === 'no') {
    return false;
  }
  return true;
}

function sanitizeCodeToken(raw: string): string {
  return raw.trim().replace(/\s+/g, '').replace(/[^a-zA-Z0-9_-]/g, '');
}

export function StudentImportModal({
  uid,
  schools,
  existingStudents,
  defaultSchoolId,
  onClose,
  onImported,
}: StudentImportModalProps) {
  const sortedSchools = useMemo(
    () => schools.slice().sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [schools],
  );

  const [fallbackSchoolId, setFallbackSchoolId] = useState<string>(
    defaultSchoolId !== 'all' ? defaultSchoolId : sortedSchools[0]?.id || '',
  );
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update'>('skip');
  const [fileName, setFileName] = useState('');
  const [rawObjects, setRawObjects] = useState<Record<string, unknown>[]>([]);
  const [parseError, setParseError] = useState('');
  const [importing, setImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const existingNisnSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of existingStudents) {
      set.add(s.nisn.trim().toLowerCase());
    }
    return set;
  }, [existingStudents]);

  const schoolLookup = useMemo(() => {
    const byName = new Map<string, School>();
    const byNpsn = new Map<string, School>();
    for (const sch of schools) {
      byName.set(sch.name.trim().toLowerCase().replace(/\s+/g, ' '), sch);
      if (sch.npsn.trim()) {
        byNpsn.set(sch.npsn.trim().toLowerCase(), sch);
      }
    }
    return { byName, byNpsn };
  }, [schools]);

  const parsedRows: ParsedStudentRow[] = useMemo(() => {
    const fallbackSchool = schools.find((s) => s.id === fallbackSchoolId) || null;
    const seenInFile = new Set<string>();

    return rawObjects.map((obj, idx) => {
      const rowNumber = idx + 2; // Excel row 1 is header
      const studentName = getField(obj, [
        'namalengkap',
        'namasiswa',
        'nama',
        'studentname',
        'namapeserta',
      ]).slice(0, 100);

      const rawNisn = getField(obj, ['nisn', 'kodenik', 'nik', 'idpeserta']);
      const nisn = sanitizeCodeToken(rawNisn).slice(0, 30);

      const rawGender = getField(obj, ['jeniskelamin', 'jk', 'gender', 'kelamin']);
      const gender = parseGender(rawGender);

      const schoolInput = getField(obj, [
        'namasekolah',
        'asalsekolah',
        'sekolah',
        'schoolname',
        'npsn',
      ]);

      let matchedSchool: School | null = null;
      if (schoolInput) {
        const normSchool = schoolInput.trim().toLowerCase().replace(/\s+/g, ' ');
        matchedSchool =
          schoolLookup.byName.get(normSchool) ||
          schoolLookup.byNpsn.get(schoolInput.trim().toLowerCase()) ||
          null;
      } else {
        matchedSchool = fallbackSchool;
      }

      const className = (getField(obj, ['kelas', 'classname', 'rombel']) || 'Kelas 6').slice(
        0,
        40,
      );

      const rawPart = getField(obj, [
        'nomorpeserta',
        'nopeserta',
        'kodebarcode',
        'participantnumber',
      ]);
      const cleanPart = sanitizeCodeToken(rawPart).replace(/-/g, '').toUpperCase().slice(0, 40);
      const participantNumber =
        cleanPart || (nisn.length >= 4 ? generateParticipantNumber(nisn) : '');

      const rawPass = getField(obj, [
        'password',
        'passwordujian',
        'katasandi',
        'exampassword',
      ]);
      const cleanPass = rawPass.trim().slice(0, 32);
      const examPassword = cleanPass || generateExamPassword();

      const roomName = (getField(obj, ['ruang', 'ruangan', 'room', 'roomname']) || 'Ruang 01').slice(
        0,
        60,
      );
      const sessionName = (getField(obj, ['sesi', 'session', 'sessionname']) || 'Sesi 1').slice(
        0,
        40,
      );
      const isActive = parseActiveStatus(getField(obj, ['status', 'aktif', 'isactive']));

      const nisnLower = nisn.toLowerCase();
      const isDuplicateInFile = nisn.length >= 4 && seenInFile.has(nisnLower);
      if (nisn.length >= 4) {
        seenInFile.add(nisnLower);
      }
      const isDuplicateExisting = nisn.length >= 4 && existingNisnSet.has(nisnLower);

      let error: string | null = null;
      if (studentName.length < 2) {
        error = 'Nama siswa minimal 2 huruf.';
      } else if (!/^[a-zA-Z0-9_-]{4,30}$/.test(nisn)) {
        error = 'NISN wajib 4–30 karakter angka/huruf tanpa spasi.';
      } else if (!gender) {
        error = `Jenis kelamin "${rawGender}" tidak dikenali (isi L/P atau Laki-Laki/Perempuan).`;
      } else if (!matchedSchool) {
        error = schoolInput
          ? `Sekolah "${schoolInput}" belum terdaftar di Kategori Sekolah.`
          : 'Kolom Nama Sekolah kosong dan belum ada Sekolah Default.';
      } else if (!/^[a-zA-Z0-9_-]{2,40}$/.test(participantNumber)) {
        error = 'Nomor peserta hanya boleh huruf/angka/tanda hubung (-/_).';
      } else if (cleanPass && cleanPass.length < 4) {
        error = 'Password minimal 4 karakter (atau kosongkan agar dibuat otomatis).';
      } else if (isDuplicateInFile) {
        error = `Duplikat NISN "${nisn}" dalam berkas Excel yang sama.`;
      }

      return {
        rowNumber,
        studentName,
        nisn,
        gender: gender || 'Laki-Laki',
        schoolInput,
        school: matchedSchool,
        className,
        participantNumber,
        examPassword,
        roomName,
        sessionName,
        isActive,
        isDuplicateExisting,
        isDuplicateInFile,
        error,
      };
    });
  }, [rawObjects, schools, fallbackSchoolId, schoolLookup, existingNisnSet]);

  const summary = useMemo(() => {
    let validNew = 0;
    let validDuplicate = 0;
    let invalid = 0;
    for (const r of parsedRows) {
      if (r.error) {
        invalid += 1;
      } else if (r.isDuplicateExisting) {
        validDuplicate += 1;
      } else {
        validNew += 1;
      }
    }
    const actionableCount =
      duplicateMode === 'update' ? validNew + validDuplicate : validNew;
    return {
      total: parsedRows.length,
      validNew,
      validDuplicate,
      invalid,
      actionableCount,
    };
  }, [parsedRows, duplicateMode]);

  const handleDownloadTemplate = () => {
    const sampleSchool =
      schools.find((s) => s.id === fallbackSchoolId) || sortedSchools[0];
    const sampleSchoolName = sampleSchool?.name || 'SDN 01 Contoh';

    const studentRows = [
      [
        'Nama Lengkap',
        'NISN',
        'Jenis Kelamin',
        'Nama Sekolah',
        'Kelas',
        'Nomor Peserta',
        'Password',
        'Ruang',
        'Sesi',
        'Status',
      ],
      [
        'Bintang Pratama',
        '0134567891',
        'Laki-Laki',
        sampleSchoolName,
        'Kelas 6',
        '',
        '',
        'Ruang 01',
        'Sesi 1',
        'Aktif',
      ],
      [
        'Nayla Azzahra',
        '0134567892',
        'Perempuan',
        sampleSchoolName,
        'Kelas 6',
        '',
        '',
        'Ruang 01',
        'Sesi 1',
        'Aktif',
      ],
    ];

    const schoolRefRows = [
      ['Nama Sekolah', 'NPSN', 'Kecamatan / Wilayah', 'Status'],
      ...sortedSchools.map((s) => [
        s.name,
        s.npsn || '-',
        s.district || '-',
        s.isActive ? 'Aktif' : 'Nonaktif',
      ]),
    ];

    const wb = XLSX.utils.book_new();
    const wsStudents = XLSX.utils.aoa_to_sheet(studentRows);
    wsStudents['!cols'] = [
      { wch: 26 },
      { wch: 16 },
      { wch: 16 },
      { wch: 28 },
      { wch: 12 },
      { wch: 22 },
      { wch: 14 },
      { wch: 12 },
      { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, wsStudents, 'Data_Siswa');

    const wsSchools = XLSX.utils.aoa_to_sheet(schoolRefRows);
    wsSchools['!cols'] = [{ wch: 30 }, { wch: 16 }, { wch: 24 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, wsSchools, 'Daftar_Sekolah');

    XLSX.writeFile(wb, 'Template_Import_Siswa_TKA.xlsx');
  };

  const handleParseFile = async (file: File | null) => {
    if (!file) return;
    setParseError('');
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setParseError('Berkas Excel tidak memiliki sheet data.');
        setRawObjects([]);
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
        raw: false,
      });

      const nonEmptyRows = rows.filter((row) =>
        Object.values(row).some((val) => String(val ?? '').trim().length > 0),
      );

      if (nonEmptyRows.length === 0) {
        setParseError('Sheet pertama pada berkas Excel masih kosong.');
        setRawObjects([]);
        return;
      }

      setRawObjects(nonEmptyRows);
    } catch {
      setParseError(
        'Gagal membaca berkas. Pastikan format berkas adalah Excel (.xlsx / .xls) atau CSV yang valid.',
      );
      setRawObjects([]);
    }
  };

  const handleConfirmImport = async () => {
    const validPayloads: StudentPayload[] = parsedRows
      .filter((r) => !r.error && r.school)
      .map((r) => ({
        studentName: r.studentName,
        nisn: r.nisn,
        gender: r.gender,
        school: r.school as School,
        className: r.className,
        participantNumber: r.participantNumber,
        examPassword: r.examPassword,
        roomName: r.roomName,
        sessionName: r.sessionName,
        isActive: r.isActive,
      }));

    if (validPayloads.length === 0) return;

    setImporting(true);
    setParseError('');
    try {
      const res = await importStudentsBatch(
        uid,
        validPayloads,
        existingStudents,
        duplicateMode,
      );
      const parts: string[] = [];
      if (res.createdCount > 0) parts.push(`${res.createdCount} siswa baru ditambahkan`);
      if (res.updatedCount > 0) parts.push(`${res.updatedCount} data siswa diperbarui`);
      if (res.skippedCount > 0) parts.push(`${res.skippedCount} duplikat dilewati`);
      onImported(
        parts.length > 0
          ? `Import Excel selesai: ${parts.join(', ')}.`
          : 'Tidak ada data siswa baru yang diimpor.',
      );
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Gagal mengimpor data siswa ke database.',
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4 print:hidden">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Import Data Siswa dari Excel
              </h2>
              <p className="text-xs text-slate-500">
                Unggah berkas .xlsx, .xls, atau .csv untuk menambahkan banyak siswa sekaligus.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
            aria-label="Tutup modal import siswa"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {schools.length === 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                Belum ada sekolah terdaftar. Tambahkan minimal satu sekolah di menu <strong>Kategori Sekolah</strong> terlebih dahulu sebelum mengimpor data siswa.
              </span>
            </div>
          )}

          {/* Step 1 & Options */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  1. Unduh Template Excel Resmi
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  Gunakan format kolom standar dan sheet referensi daftar sekolah terdaftar agar seluruh baris langsung terbaca valid.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh Template Excel (.xlsx)
              </button>
            </div>

            <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <p className="text-xs font-bold text-slate-900">
                2. Pengaturan Sekolah Default &amp; Duplikasi NISN
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="import-fallback-school"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Sekolah Default (jika kolom Sekolah kosong)
                  </label>
                  <select
                    id="import-fallback-school"
                    value={fallbackSchoolId}
                    onChange={(e) => setFallbackSchoolId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  >
                    {sortedSchools.length === 0 ? (
                      <option value="">Belum ada sekolah terdaftar</option>
                    ) : (
                      sortedSchools.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="import-duplicate-mode"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Jika NISN Sudah Terdaftar
                  </label>
                  <select
                    id="import-duplicate-mode"
                    value={duplicateMode}
                    onChange={(e) => setDuplicateMode(e.target.value as 'skip' | 'update')}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                  >
                    <option value="skip">Lewati siswa yang sudah ada</option>
                    <option value="update">Perbarui data siswa yang sudah ada</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Upload Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0] || null;
              void handleParseFile(file);
            }}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
              isDragging
                ? 'border-blue-700 bg-blue-50/70'
                : 'border-slate-300 bg-white hover:border-slate-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                void handleParseFile(e.target.files?.[0] || null);
                e.target.value = '';
              }}
            />
            <Upload className="w-7 h-7 text-blue-800 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-900">
              {fileName ? `Berkas dipilih: ${fileName}` : 'Pilih atau seret berkas Excel (.xlsx / .xls / .csv) ke sini'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Kolom didukung: Nama Lengkap, NISN, Jenis Kelamin (L/P), Nama Sekolah, Kelas, Nomor Peserta (opsional), Ruang, Sesi, Status.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-3 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {fileName ? 'Ganti Berkas Excel' : 'Pilih Berkas Excel'}
            </button>
          </div>

          {parseError && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Preview & Validation Summary */}
          {parsedRows.length > 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
                  <p className="text-[11px] font-medium text-slate-500">Total Baris</p>
                  <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {summary.total}
                  </p>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
                  <p className="text-[11px] font-medium text-emerald-700">Siswa Baru Valid</p>
                  <p className="font-mono text-lg font-bold text-emerald-800 tabular-nums">
                    {summary.validNew}
                  </p>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
                  <p className="text-[11px] font-medium text-amber-700">NISN Sudah Ada</p>
                  <p className="font-mono text-lg font-bold text-amber-800 tabular-nums">
                    {summary.validDuplicate}
                  </p>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                  <p className="text-[11px] font-medium text-red-700">Baris Bermasalah</p>
                  <p className="font-mono text-lg font-bold text-red-800 tabular-nums">
                    {summary.invalid}
                  </p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="max-h-72 overflow-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Baris</th>
                        <th className="py-2.5 px-3 font-semibold">Nama &amp; NISN</th>
                        <th className="py-2.5 px-3 font-semibold">Sekolah</th>
                        <th className="py-2.5 px-3 font-semibold">No. Peserta &amp; Ruang</th>
                        <th className="py-2.5 px-3 font-semibold">Validasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedRows.map((row) => (
                        <tr
                          key={row.rowNumber}
                          className={row.error ? 'bg-red-50/50' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2.5 px-3 font-mono text-slate-500 tabular-nums">
                            #{row.rowNumber}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">
                              {row.studentName || '-'}
                            </div>
                            <div className="font-mono text-slate-500">
                              {row.nisn || '-'} · {row.gender}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {row.school?.name || row.schoolInput || '-'}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-mono text-blue-900">
                              {row.participantNumber || '-'}
                            </div>
                            <div className="text-slate-500">
                              {[row.className, row.roomName, row.sessionName]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            {row.error ? (
                              <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                {row.error}
                              </span>
                            ) : row.isDuplicateExisting ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                                {duplicateMode === 'update'
                                  ? 'Perbarui Data'
                                  : 'Duplikat (Dilewati)'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                Siap Diimpor
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            {parsedRows.length > 0
              ? `${summary.actionableCount} siswa siap diproses ke Firestore.`
              : 'Unggah berkas Excel untuk melihat pratinjau data sebelum disimpan.'}
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={importing || summary.actionableCount === 0 || schools.length === 0}
              onClick={() => void handleConfirmImport()}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {importing
                ? 'Mengimpor...'
                : `Import ${summary.actionableCount} Siswa`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
