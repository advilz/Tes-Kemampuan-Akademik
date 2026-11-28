import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import type { AppView } from './TopNav';

interface PortalHomeProps {
  user: User | null;
  isAdmin: boolean;
  schoolCount: number;
  examCount: number;
  onNavigate: (view: AppView) => void;
  onSignIn: () => void;
}

const HERO_IMAGE_SRC = '/assets/aistudio/logo_tka_853cb761.jpg';

export function PortalHome({
  user,
  isAdmin,
  schoolCount,
  examCount,
  onNavigate,
  onSignIn,
}: PortalHomeProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-2xl p-6 sm:p-10">
          <div className="space-y-5">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 leading-[1.15] text-balance">
              Tes Kemampuan Akademik
            </h1>

            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              Platform pengerjaan tugas dan evaluasi TKA kelas 6 berbasis Computer Assisted Test (CAT).
              Dilengkapi pengelolaan kategori sekolah manual oleh admin, grafik pengerjaan, grafik nilai,
              serta pemeringkatan menurut siswa dan sekolah secara real-time.
            </p>
          </div>

          <div className="pt-8 mt-8 border-t border-slate-100 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('student')}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Login Peserta & Ujian CAT
              <ArrowRight className="w-4 h-4" />
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Buka Dashboard Admin
              </button>
            ) : !user ? (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Masuk Admin
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onNavigate('guide')}
              className="px-4 py-3 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Baca Panduan CAT
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="flex-1 min-h-[220px] bg-white flex items-center justify-center p-6 sm:p-8">
            {!imgFailed ? (
              <img
                src={HERO_IMAGE_SRC}
                alt="Logo TKA #JUJUR,GEMBIRA"
                onError={() => setImgFailed(true)}
                className="w-full max-h-[240px] object-contain"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-blue-50 rounded-xl">
                <BookOpen className="w-12 h-12 text-blue-800 mb-3" />
                <p className="font-display font-semibold text-slate-800">Tes Kemampuan Akademik</p>
              </div>
            )}
          </div>
          <div className="border-t border-slate-100 bg-slate-50/80 px-6 py-5 text-slate-900">
            <p className="text-xs font-medium text-slate-500">Kesiapan Portal Saat Ini</p>
            <div className="mt-1 flex items-baseline gap-4 tabular-nums">
              <span className="text-lg font-bold text-slate-900">{schoolCount} Sekolah Terdaftar</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-sm font-medium text-slate-600">{examCount} Paket TKA Aktif</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4-column Feature Strip */}
      <section aria-label="Fitur utama sistem" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-800 flex items-center justify-center">
            <Clock className="w-4 h-4" />
          </div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Pengerjaan Model CAT
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Navigasi nomor soal interaktif, penanda ragu-ragu, penghitung waktu mundur, serta pengumpulan otomatis saat waktu berakhir.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
            <Building2 className="w-4 h-4" />
          </div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Input Sekolah Manual
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Admin dapat menambah, mengubah, atau menonaktifkan kategori nama sekolah dan wilayah langsung dari dashboard.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <BarChart3 className="w-4 h-4" />
          </div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Grafik & Pemeringkatan
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Visualisasi grafik pengerjaan, distribusi nilai, dan pemeringkatan yang dipetakan menurut siswa maupun menurut sekolah.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
            <Lock className="w-4 h-4" />
          </div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Rekap Nilai Khusus Admin
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Kunci jawaban dan rekap nilai terlindungi aturan keamanan database sehingga hanya admin terverifikasi yang dapat mengaksesnya.
          </p>
        </div>
      </section>
    </main>
  );
}

export function GuideView({
  onNavigate,
  isAdmin,
}: {
  onNavigate: (view: AppView) => void;
  isAdmin: boolean;
}) {
  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-medium text-slate-500">Dokumentasi Penggunaan</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          Panduan Pelaksanaan TKA Kelas 6 Model CAT
        </h1>
        <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
          Tata cara pengerjaan untuk peserta didik serta alur pengelolaan data sekolah dan rekap nilai bagi administrator.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5 text-blue-800">
            <ClipboardCheck className="w-5 h-5" />
            <h2 className="font-display text-lg font-bold text-slate-900">Alur Siswa (Model CAT)</h2>
          </div>
          <ol className="space-y-3 text-sm text-slate-600 list-decimal pl-5 leading-relaxed">
            <li>Buka menu <strong>Login &amp; Ujian Siswa</strong> tanpa perlu akun Google.</li>
            <li>Login model TKA Pusmendik dengan menginputkan <strong>Nama Lengkap</strong>, <strong>NISN</strong>, dan memilih <strong>Sekolah</strong> dari daftar yang disediakan admin.</li>
            <li>Periksa kartu konfirmasi data peserta lalu pilih paket soal TKA Kelas 6 (Matematika, Bahasa Indonesia, IPAS, atau Simulasi Terpadu).</li>
            <li>Kerjakan soal satu per satu. Gunakan tombol <strong>Ragu-ragu</strong> apabila ingin meninjau ulang soal sebelum dikumpulkan.</li>
            <li>Tekan <strong>Selesai &amp; Kumpulkan</strong> jika telah selesai. Bukti pengumpulan akan tampil tanpa menampilkan nilai demi menjaga kerahasiaan evaluasi.</li>
          </ol>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onNavigate('student')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors cursor-pointer"
            >
              Ke Halaman Ujian CAT
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2.5 text-slate-800">
            <ShieldCheck className="w-5 h-5" />
            <h2 className="font-display text-lg font-bold text-slate-900">Alur Admin & Rekap Nilai</h2>
          </div>
          <ol className="space-y-3 text-sm text-slate-600 list-decimal pl-5 leading-relaxed">
            <li>Masuk dengan akun administrator terverifikasi untuk membuka menu <strong>Dashboard Admin</strong>.</li>
            <li>Kelola kategori <strong>Nama Sekolah</strong> secara manual (tambah sekolah baru, ubah NPSN/kecamatan, atau aktif/nonaktifkan).</li>
            <li>Buat atau perbarui paket soal TKA Kelas 6 beserta kunci jawaban terenkapsulasi.</li>
            <li>Pantau <strong>Grafik Pengerjaan</strong> dan <strong>Grafik Nilai</strong> dengan filter pemetaan menurut siswa maupun menurut sekolah.</li>
            <li>Buka tab <strong>Pemeringkatan</strong> dan <strong>Rekap Nilai</strong> untuk melihat detail jawaban serta mengunduh laporan CSV resmi.</li>
          </ol>
          {isAdmin && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                Buka Dashboard Admin
              </button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
