import { useMemo, useState } from 'react';
import { formatDuration } from '../services/tkaService';
import type { SchoolRankingRow, StudentRankingRow } from '../types';

interface AdminChartsProps {
  studentRows: StudentRankingRow[];
  schoolRows: SchoolRankingRow[];
  totalActiveExams: number;
  selectedSchoolName?: string | null;
}

export function AdminCharts({
  studentRows,
  schoolRows,
  totalActiveExams,
  selectedSchoolName,
}: AdminChartsProps) {
  const [completionMode, setCompletionMode] = useState<'school' | 'student'>('school');
  const [scoreMode, setScoreMode] = useState<'school' | 'student'>('school');
  const [hoveredCompletionId, setHoveredCompletionId] = useState<string | null>(null);
  const [hoveredScoreId, setHoveredScoreId] = useState<string | null>(null);
  const [hoveredSubject, setHoveredSubject] = useState<string | null>(null);

  // Aggregation per student for completion chart
  const studentCompletionList = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        studentName: string;
        schoolName: string;
        count: number;
        totalDuration: number;
        avgScore: number;
        scores: number[];
      }
    >();

    for (const r of studentRows) {
      const k = `${r.nisn}_${r.studentName.toLowerCase()}`;
      const existing = map.get(k);
      if (existing) {
        existing.count += 1;
        existing.totalDuration += r.durationSeconds;
        existing.scores.push(r.score);
        existing.avgScore =
          Math.round(
            (existing.scores.reduce((a, b) => a + b, 0) / existing.scores.length) * 10,
          ) / 10;
      } else {
        map.set(k, {
          key: k,
          studentName: r.studentName,
          schoolName: r.schoolName,
          count: 1,
          totalDuration: r.durationSeconds,
          avgScore: r.score,
          scores: [r.score],
        });
      }
    }

    return Array.from(map.values())
      .sort((a, b) => b.count - a.count || a.totalDuration - b.totalDuration)
      .slice(0, 10);
  }, [studentRows]);

  const schoolsWithSubmissions = useMemo(
    () => schoolRows.filter((s) => s.totalSubmissions > 0),
    [schoolRows],
  );

  const maxSchoolSubmissions = useMemo(
    () => Math.max(1, ...schoolRows.map((s) => s.totalSubmissions)),
    [schoolRows],
  );

  const maxStudentSubmissions = useMemo(
    () => Math.max(1, totalActiveExams, ...studentCompletionList.map((s) => s.count)),
    [studentCompletionList, totalActiveExams],
  );

  // Score distribution buckets for students
  const scoreBuckets = useMemo(() => {
    const buckets = [
      { id: 'lt60', label: '< 60 (Perlu Bimbingan)', count: 0, color: '#DC2626' },
      { id: '60_74', label: '60 – 74 (Cukup)', count: 0, color: '#D97706' },
      { id: '75_89', label: '75 – 89 (Baik)', count: 0, color: '#2563EB' },
      { id: '90_100', label: '90 – 100 (Sangat Baik)', count: 0, color: '#059669' },
    ];

    for (const r of studentRows) {
      if (r.score < 60) buckets[0].count += 1;
      else if (r.score < 75) buckets[1].count += 1;
      else if (r.score < 90) buckets[2].count += 1;
      else buckets[3].count += 1;
    }

    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    return { buckets, maxCount };
  }, [studentRows]);

  const topStudentsByScore = useMemo(
    () => studentRows.slice(0, 10),
    [studentRows],
  );

  // Average scores grouped by subject
  const subjectStats = useMemo(() => {
    const subjectOrder = ['Matematika', 'Bahasa Indonesia', 'IPAS', 'Simulasi Terpadu'];
    const subjectColors: Record<string, string> = {
      Matematika: '#1E40AF',
      'Bahasa Indonesia': '#059669',
      IPAS: '#0284C7',
      'Simulasi Terpadu': '#7C3AED',
    };

    const grouped = new Map<
      string,
      {
        subject: string;
        scores: number[];
        students: Set<string>;
      }
    >();

    for (const r of studentRows) {
      const subj = (r.subject || 'Lainnya').trim();
      const entry = grouped.get(subj);
      const studentKey = `${r.nisn}_${r.studentName.toLowerCase()}`;
      if (entry) {
        entry.scores.push(r.score);
        entry.students.add(studentKey);
      } else {
        grouped.set(subj, {
          subject: subj,
          scores: [r.score],
          students: new Set([studentKey]),
        });
      }
    }

    const items = Array.from(grouped.values()).map((entry) => {
      const sum = entry.scores.reduce((acc, v) => acc + v, 0);
      const avgScore = Math.round((sum / entry.scores.length) * 10) / 10;
      const highestScore = Math.max(...entry.scores);
      const lowestScore = Math.min(...entry.scores);
      const passed = entry.scores.filter((s) => s >= 75).length;
      const passRate = Math.round((passed / entry.scores.length) * 1000) / 10;
      return {
        subject: entry.subject,
        count: entry.scores.length,
        uniqueStudents: entry.students.size,
        avgScore,
        highestScore,
        lowestScore,
        passRate,
        color: subjectColors[entry.subject] || '#334155',
      };
    });

    return items.sort((a, b) => {
      const ia = subjectOrder.indexOf(a.subject);
      const ib = subjectOrder.indexOf(b.subject);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return b.avgScore - a.avgScore;
    });
  }, [studentRows]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* 1. GRAFIK PENGERJAAN */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                Grafik Pengerjaan TKA
              </h3>
              {selectedSchoolName && (
                <span className="px-2 py-0.5 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-md">
                  {selectedSchoolName}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Volume pengumpulan tugas dan rata-rata durasi pengerjaan.
            </p>
          </div>

          <div
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
            role="tablist"
            aria-label="Pemetaan grafik pengerjaan"
          >
            <button
              type="button"
              role="tab"
              aria-selected={completionMode === 'school'}
              onClick={() => setCompletionMode('school')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                completionMode === 'school'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Menurut Sekolah
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={completionMode === 'student'}
              onClick={() => setCompletionMode('student')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                completionMode === 'student'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Menurut Siswa
            </button>
          </div>
        </div>

        {studentRows.length === 0 ? (
          <div className="h-64 flex items-center justify-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
            Belum ada data pengerjaan tugas untuk ditampilkan.
          </div>
        ) : completionMode === 'school' ? (
          <div className="space-y-3">
            {schoolRows.map((sch) => {
              const pct = Math.round((sch.totalSubmissions / maxSchoolSubmissions) * 100);
              const isHovered = hoveredCompletionId === sch.schoolId;

              return (
                <div
                  key={sch.schoolId}
                  onMouseEnter={() => setHoveredCompletionId(sch.schoolId)}
                  onMouseLeave={() => setHoveredCompletionId(null)}
                  className={`p-2.5 rounded-lg transition-colors ${
                    isHovered ? 'bg-slate-50' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-xs mb-1.5">
                    <span className="font-semibold text-slate-800 truncate">
                      {sch.schoolName}
                    </span>
                    <span className="font-mono text-slate-600 tabular-nums shrink-0">
                      {sch.totalSubmissions} tugas · {sch.uniqueStudents} siswa
                      {sch.totalSubmissions > 0
                        ? ` · rata-rata ${formatDuration(sch.avgDurationSeconds)}`
                        : ''}
                    </span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-800 rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(sch.totalSubmissions > 0 ? 4 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {studentCompletionList.map((stu) => {
              const pct = Math.round((stu.count / maxStudentSubmissions) * 100);
              const isHovered = hoveredCompletionId === stu.key;
              return (
                <div
                  key={stu.key}
                  onMouseEnter={() => setHoveredCompletionId(stu.key)}
                  onMouseLeave={() => setHoveredCompletionId(null)}
                  className={`p-2.5 rounded-lg transition-colors ${
                    isHovered ? 'bg-slate-50' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-xs mb-1.5">
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-slate-800">{stu.studentName}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-500">{stu.schoolName}</span>
                    </div>
                    <span className="font-mono text-slate-700 tabular-nums shrink-0">
                      {stu.count} paket selesai · {formatDuration(Math.round(stu.totalDuration / stu.count))}
                    </span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(6, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. GRAFIK NILAI */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                Grafik Nilai TKA
              </h3>
              {selectedSchoolName && (
                <span className="px-2 py-0.5 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-md">
                  {selectedSchoolName}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbandingan rata-rata nilai dan sebaran capaian terhadap batas tuntas (75).
            </p>
          </div>

          <div
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
            role="tablist"
            aria-label="Pemetaan grafik nilai"
          >
            <button
              type="button"
              role="tab"
              aria-selected={scoreMode === 'school'}
              onClick={() => setScoreMode('school')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scoreMode === 'school'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Menurut Sekolah
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scoreMode === 'student'}
              onClick={() => setScoreMode('student')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scoreMode === 'student'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Menurut Siswa
            </button>
          </div>
        </div>

        {studentRows.length === 0 ? (
          <div className="h-64 flex items-center justify-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
            Belum ada nilai terekam untuk ditampilkan.
          </div>
        ) : scoreMode === 'school' ? (
          <div className="space-y-4">
            {/* SVG Column Chart with KKM 75 benchmark */}
            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 560 230"
                className="w-full h-56 select-none"
                role="img"
                aria-label="Grafik rata-rata nilai menurut sekolah"
              >
                {/* Horizontal gridlines */}
                {[0, 25, 50, 75, 100].map((val) => {
                  const y = 185 - (val / 100) * 155;
                  const isKkm = val === 75;
                  return (
                    <g key={val}>
                      <line
                        x1="38"
                        y1={y}
                        x2="544"
                        y2={y}
                        stroke={isKkm ? '#D97706' : '#E2E8F0'}
                        strokeWidth={isKkm ? '1.5' : '1'}
                        strokeDasharray={isKkm ? '4 4' : undefined}
                      />
                      <text
                        x="30"
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-400 text-[10px] font-mono"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {schoolsWithSubmissions.slice(0, 8).map((sch, idx, arr) => {
                  const slotWidth = 500 / Math.max(1, arr.length);
                  const barWidth = Math.min(46, slotWidth * 0.56);
                  const x = 44 + idx * slotWidth + (slotWidth - barWidth) / 2;
                  const barHeight = Math.max(4, (sch.avgScore / 100) * 155);
                  const y = 185 - barHeight;
                  const isHovered = hoveredScoreId === sch.schoolId;
                  const fill = sch.avgScore >= 75 ? '#1E40AF' : '#D97706';

                  return (
                    <g
                      key={sch.schoolId}
                      onMouseEnter={() => setHoveredScoreId(sch.schoolId)}
                      onMouseLeave={() => setHoveredScoreId(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        rx="4"
                        fill={fill}
                        opacity={hoveredScoreId && !isHovered ? 0.45 : 1}
                      />
                      <text
                        x={x + barWidth / 2}
                        y={y - 6}
                        textAnchor="middle"
                        className="fill-slate-800 text-[11px] font-mono font-bold"
                      >
                        {sch.avgScore}
                      </text>
                      <text
                        x={x + barWidth / 2}
                        y={204}
                        textAnchor="middle"
                        className="fill-slate-600 text-[10px] font-medium"
                      >
                        {sch.schoolName.length > 14
                          ? `${sch.schoolName.slice(0, 13)}…`
                          : sch.schoolName}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
              <span>Garis putus-putus oranye: Batas Ketuntasan Minimal (75)</span>
              <span className="font-mono tabular-nums">
                {schoolsWithSubmissions.length} sekolah aktif dinilai
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Student Score Distribution Histogram */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">
                Sebaran Nilai Seluruh Pengerjaan Siswa
              </p>
              <div className="space-y-2">
                {scoreBuckets.buckets.map((bucket) => {
                  const pct = Math.round((bucket.count / scoreBuckets.maxCount) * 100);
                  return (
                    <div key={bucket.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 font-medium">{bucket.label}</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {bucket.count} pengerjaan
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(bucket.count > 0 ? 4 : 0, pct)}%`,
                            backgroundColor: bucket.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Students Score Comparison */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Capaian Nilai Tertinggi per Siswa
              </p>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {topStudentsByScore.map((row) => (
                  <div
                    key={row.submissionId}
                    className="flex items-center gap-3 text-xs"
                  >
                    <span className="w-6 font-mono text-slate-400 tabular-nums">
                      #{row.rank}
                    </span>
                    <div className="w-40 sm:w-48 truncate">
                      <span className="font-medium text-slate-800">{row.studentName}</span>
                    </div>
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          row.score >= 75 ? 'bg-blue-800' : 'bg-amber-600'
                        }`}
                        style={{ width: `${Math.max(4, row.score)}%` }}
                      />
                    </div>
                    <span className="w-10 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {row.score}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 3. GRAFIK BATANG RATA-RATA NILAI PER MATA PELAJARAN */}
      <section className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                Grafik Batang Rata-Rata Nilai per Mata Pelajaran
              </h3>
              {selectedSchoolName && (
                <span className="px-2 py-0.5 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-md">
                  {selectedSchoolName}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbandingan rata-rata capaian nilai siswa pada setiap mata pelajaran TKA terhadap batas ketuntasan (75).
            </p>
          </div>

          <span className="px-2.5 py-1 text-xs font-mono font-semibold text-slate-600 bg-slate-100 rounded-md tabular-nums">
            {subjectStats.length} mata pelajaran · {studentRows.length} pengerjaan
          </span>
        </div>

        {subjectStats.length === 0 ? (
          <div className="h-56 flex items-center justify-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
            Belum ada nilai per mata pelajaran untuk ditampilkan.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* SVG Bar Chart */}
            <div className="lg:col-span-7 w-full overflow-x-auto">
              <svg
                viewBox="0 0 580 250"
                className="w-full h-60 select-none"
                role="img"
                aria-label="Grafik batang rata-rata nilai siswa berdasarkan mata pelajaran"
              >
                {/* Horizontal gridlines */}
                {[0, 25, 50, 75, 100].map((val) => {
                  const y = 195 - (val / 100) * 160;
                  const isKkm = val === 75;
                  return (
                    <g key={val}>
                      <line
                        x1="40"
                        y1={y}
                        x2="562"
                        y2={y}
                        stroke={isKkm ? '#D97706' : '#E2E8F0'}
                        strokeWidth={isKkm ? '1.5' : '1'}
                        strokeDasharray={isKkm ? '4 4' : undefined}
                      />
                      <text
                        x="32"
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-400 text-[10px] font-mono"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {subjectStats.map((item, idx, arr) => {
                  const slotWidth = 510 / Math.max(1, arr.length);
                  const barWidth = Math.min(68, slotWidth * 0.52);
                  const x = 46 + idx * slotWidth + (slotWidth - barWidth) / 2;
                  const barHeight = Math.max(6, (item.avgScore / 100) * 160);
                  const y = 195 - barHeight;
                  const isHovered = hoveredSubject === item.subject;

                  return (
                    <g
                      key={item.subject}
                      onMouseEnter={() => setHoveredSubject(item.subject)}
                      onMouseLeave={() => setHoveredSubject(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        rx="6"
                        fill={item.color}
                        opacity={hoveredSubject && !isHovered ? 0.42 : 1}
                      />
                      <text
                        x={x + barWidth / 2}
                        y={y - 7}
                        textAnchor="middle"
                        className="fill-slate-900 text-[12px] font-mono font-bold"
                      >
                        {item.avgScore}
                      </text>
                      <text
                        x={x + barWidth / 2}
                        y={215}
                        textAnchor="middle"
                        className="fill-slate-700 text-[11px] font-semibold"
                      >
                        {item.subject.length > 18
                          ? `${item.subject.slice(0, 17)}…`
                          : item.subject}
                      </text>
                      <text
                        x={x + barWidth / 2}
                        y={231}
                        textAnchor="middle"
                        className="fill-slate-400 text-[10px] font-mono"
                      >
                        {item.count} siswa/ujian
                      </text>
                    </g>
                  );
                })}
              </svg>
              <p className="text-[11px] text-slate-500 mt-1">
                Garis putus-putus oranye menunjukkan Batas Ketuntasan Minimal (75).
              </p>
            </div>

            {/* Subject Breakdown Cards */}
            <div className="lg:col-span-5 space-y-2.5">
              {subjectStats.map((item) => {
                const isHovered = hoveredSubject === item.subject;
                return (
                  <div
                    key={item.subject}
                    onMouseEnter={() => setHoveredSubject(item.subject)}
                    onMouseLeave={() => setHoveredSubject(null)}
                    className={`p-3.5 rounded-xl border transition-colors ${
                      isHovered
                        ? 'bg-slate-50 border-slate-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {item.subject}
                        </span>
                      </div>
                      <span
                        className={`font-mono text-sm font-bold tabular-nums ${
                          item.avgScore >= 75 ? 'text-blue-800' : 'text-amber-700'
                        }`}
                      >
                        {item.avgScore}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>
                        {item.count} pengerjaan ({item.uniqueStudents} siswa)
                      </span>
                      <span>
                        Min {item.lowestScore} · Maks {item.highestScore} · Tuntas {item.passRate}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
