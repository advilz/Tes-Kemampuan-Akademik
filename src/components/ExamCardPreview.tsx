import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { Download, Printer } from 'lucide-react';
import type { Student } from '../types';

interface BarcodeSvgProps {
  value: string;
  height?: number;
  width?: number;
  fontSize?: number;
}

export function BarcodeSvg({
  value,
  height = 44,
  width = 1.55,
  fontSize = 11,
}: BarcodeSvgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !value) return;
    try {
      JsBarcode(svg, value, {
        format: 'CODE128',
        lineColor: '#0f172a',
        background: '#ffffff',
        width,
        height,
        displayValue: true,
        font: 'JetBrains Mono, monospace',
        fontSize,
        textMargin: 3,
        margin: 4,
      });
    } catch {
      // Fallback: leave empty if invalid chars
    }
  }, [value, height, width, fontSize]);

  return (
    <svg
      ref={svgRef}
      role="img"
      aria-label={`Barcode kartu ujian ${value}`}
      className="max-w-full h-auto block"
    />
  );
}

export async function downloadExamCardPng(
  student: Student,
  examYearLabel = 'Tahun Pelajaran 2026/2027',
): Promise<void> {
  const cardWidth = 960;
  const cardHeight = 560;
  const canvas = document.createElement('canvas');
  canvas.width = cardWidth;
  canvas.height = cardHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // White card background & crisp outer border
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cardWidth, cardHeight);
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, cardWidth - 24, cardHeight - 24);

  // Header band
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(14, 14, cardWidth - 28, 96);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('KARTU PESERTA UJIAN', 40, 56);
  ctx.font = '500 17px "DM Sans", sans-serif';
  ctx.fillStyle = '#dbeafe';
  ctx.fillText(`Tes Kemampuan Akademik · ${examYearLabel}`, 40, 86);

  // Right header school badge text
  ctx.textAlign = 'right';
  ctx.font = 'bold 16px "JetBrains Mono", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(student.participantNumber, cardWidth - 40, 68);
  ctx.textAlign = 'left';

  // Participant details
  const rows: [string, string][] = [
    ['Nomor Peserta', student.participantNumber],
    ['Password Login', student.examPassword || 'Belum Digenerate'],
    ['NISN', student.nisn],
    ['Nama Peserta', student.studentName],
    ['Jenis Kelamin', student.gender],
    ['Asal Sekolah', student.schoolName],
    ['Kelas / Rombel', student.className || 'Kelas 6'],
    [
      'Ruang & Sesi',
      [student.roomName, student.sessionName].filter(Boolean).join(' · ') || 'Sesuai Jadwal Sekolah',
    ],
  ];

  let y = 148;
  for (const [label, val] of rows) {
    ctx.font = '500 15px "DM Sans", sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText(label, 42, y);
    ctx.fillText(':', 195, y);

    ctx.font =
      label === 'Nomor Peserta' || label === 'Password Login' || label === 'NISN'
        ? 'bold 17px "JetBrains Mono", monospace'
        : 'bold 16px "DM Sans", sans-serif';
    ctx.fillStyle = label === 'Password Login' ? '#1e3a8a' : '#0f172a';
    ctx.fillText(val.slice(0, 44), 214, y);
    y += 31;
  }

  // 3x4 Photo placeholder box on right
  const photoX = cardWidth - 178;
  const photoY = 140;
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(photoX, photoY, 132, 172);
  ctx.setLineDash([]);
  ctx.font = '500 14px "DM Sans", sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.textAlign = 'center';
  ctx.fillText('Pas Foto', photoX + 66, photoY + 78);
  ctx.fillText('3 x 4', photoX + 66, photoY + 100);
  ctx.textAlign = 'left';

  // Divider above barcode & signature
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(40, 396);
  ctx.lineTo(cardWidth - 40, 396);
  ctx.stroke();

  // Render SVG barcode into canvas
  const tempSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  JsBarcode(tempSvg, student.participantNumber, {
    format: 'CODE128',
    lineColor: '#0f172a',
    background: '#ffffff',
    width: 2.1,
    height: 68,
    displayValue: true,
    font: 'monospace',
    fontSize: 15,
    textMargin: 4,
    margin: 6,
  });

  const serialized = new XMLSerializer().serializeToString(tempSvg);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  await new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 36, 412, Math.min(460, img.width), 116);
      URL.revokeObjectURL(svgUrl);
      resolve();
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      resolve();
    };
    img.src = svgUrl;
  });

  // Signature block bottom-right
  ctx.fillStyle = '#334155';
  ctx.font = '500 14px "DM Sans", sans-serif';
  ctx.fillText('Panitia Pelaksana TKA', cardWidth - 260, 434);
  ctx.font = '400 13px "DM Sans", sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.fillText('Kepala Sekolah / Proktor', cardWidth - 260, 514);
  ctx.strokeStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(cardWidth - 260, 494);
  ctx.lineTo(cardWidth - 52, 494);
  ctx.stroke();

  const pngUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = `kartu_ujian_${student.nisn}_${student.participantNumber}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

interface ExamCardItemProps {
  student: Student;
  examYearLabel?: string;
  compact?: boolean;
  onDownloadPng?: (student: Student) => void;
}

export function ExamCardItem({
  student,
  examYearLabel = 'Tahun Pelajaran 2026/2027',
  compact = false,
  onDownloadPng,
}: ExamCardItemProps) {
  return (
    <article className="bg-white border-2 border-blue-900 rounded-lg overflow-hidden break-inside-avoid print:rounded-none print:border-[1.5px]">
      {/* Card Header */}
      <div className="bg-blue-900 text-white px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium text-blue-100 leading-tight">
            Tes Kemampuan Akademik · {examYearLabel}
          </p>
          <h3 className="font-display text-sm sm:text-base font-bold tracking-wide leading-tight mt-0.5">
            KARTU PESERTA UJIAN
          </h3>
        </div>
        <span className="font-mono text-xs font-semibold text-blue-100 tabular-nums text-right">
          {student.participantNumber}
        </span>
      </div>

      {/* Card Body */}
      <div className={compact ? 'p-4 space-y-3' : 'p-5 space-y-4'}>
        <div className="flex items-start justify-between gap-4">
          <dl className="flex-1 grid grid-cols-[110px_1fr] gap-y-1.5 gap-x-2 text-xs">
            <dt className="text-slate-500">Nomor Peserta</dt>
            <dd className="font-mono font-bold text-slate-900 tabular-nums">
              {student.participantNumber}
            </dd>

            <dt className="text-slate-500">Password</dt>
            <dd className="font-mono font-bold text-blue-900 tabular-nums">
              {student.examPassword || '-'}
            </dd>

            <dt className="text-slate-500">NISN</dt>
            <dd className="font-mono font-semibold text-slate-900 tabular-nums">
              {student.nisn}
            </dd>

            <dt className="text-slate-500">Nama Peserta</dt>
            <dd className="font-bold text-slate-900">{student.studentName}</dd>

            <dt className="text-slate-500">Jenis Kelamin</dt>
            <dd className="text-slate-800">{student.gender}</dd>

            <dt className="text-slate-500">Asal Sekolah</dt>
            <dd className="font-medium text-slate-900">{student.schoolName}</dd>

            <dt className="text-slate-500">Kelas / Rombel</dt>
            <dd className="text-slate-800">{student.className || 'Kelas 6'}</dd>

            <dt className="text-slate-500">Ruang / Sesi</dt>
            <dd className="text-slate-800">
              {[student.roomName, student.sessionName].filter(Boolean).join(' · ') ||
                'Sesuai Jadwal Sekolah'}
            </dd>
          </dl>

          <div className="w-20 h-24 shrink-0 border border-dashed border-slate-400 rounded flex flex-col items-center justify-center text-[10px] text-slate-500 text-center bg-slate-50">
            <span>Pas Foto</span>
            <span className="font-semibold">3 x 4</span>
          </div>
        </div>

        {/* Barcode & Signature Footer */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-end justify-between gap-4">
          <div className="bg-white border border-slate-200 rounded px-2 py-1">
            <BarcodeSvg
              value={student.participantNumber}
              height={compact ? 36 : 46}
              width={compact ? 1.35 : 1.6}
              fontSize={compact ? 10 : 11}
            />
          </div>

          <div className="text-right text-[11px] text-slate-600 min-w-[130px]">
            <p>Panitia Pelaksana</p>
            <div className="h-9" />
            <p className="border-t border-slate-400 pt-1 text-slate-700 font-medium">
              Kepala Sekolah / Proktor
            </p>
          </div>
        </div>

        {onDownloadPng && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2 print:hidden">
            <button
              type="button"
              onClick={() => onDownloadPng(student)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh PNG
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 rounded-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
