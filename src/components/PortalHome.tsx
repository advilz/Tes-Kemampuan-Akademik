import type { User } from 'firebase/auth';
import { ArrowRight, ArrowUpRight, BarChart3, BookOpen, Building2, CheckCircle2, ChevronRight, ClipboardCheck, Clock3, GraduationCap, HelpCircle, Laptop, Layers3, LockKeyhole, ShieldCheck, Sparkles, Users } from 'lucide-react';
import type { AppView } from './TopNav';
import heroImage from '../assets/images/hero_tka_classroom_1795709686445.jpg';

interface PortalHomeProps {
  user: User | null;
  isAdmin: boolean;
  schoolCount: number;
  examCount: number;
  onNavigate: (view: AppView) => void;
  onSignIn: () => void;
}

export function PortalHome({ user, isAdmin, schoolCount, examCount, onNavigate, onSignIn }: PortalHomeProps) {
  return (
    <main className="portal-main">
      <div className="page-heading">
        <div><div className="breadcrumb">Portal TKA <ChevronRight size={13} /> <span>Beranda</span></div><h1>Langkah kecil, masa depan besar<span>.</span></h1><p>Selamat datang di portal Tes Kemampuan Akademik. Siap melangkah lebih jauh?</p></div>
        <span className="year-label"><span /> Tahun Ajaran 2025 / 2026</span>
      </div>

      <section className="hero-panel">
        <div className="hero-copy">
          <span className="hero-eyebrow"><span /> PLATFORM ASESMEN DIGITAL KELAS 6</span>
          <h2>Kenali potensimu.<br />Raih prestasi <span>terbaikmu.</span></h2>
          <p>Pengalaman ujian yang lebih mudah, terarah, dan nyaman.<br className="desktop-break" /> Bersiap menghadapi TKA dengan sistem ujian berbasis CAT.</p>
          <div className="hero-actions"><button className="button button-white" onClick={() => onNavigate('student')}>Mulai Ujian CAT <ArrowRight size={17} /></button><button className="hero-guide" onClick={() => onNavigate('guide')}><BookOpen size={17} /> Panduan Pengerjaan</button></div>
          <div className="hero-assurance"><ShieldCheck size={15} /> Aman & terintegrasi <span>•</span> Dirancang untuk siswa Indonesia</div>
        </div>
        <div className="hero-visual"><img src={heroImage} alt="Meja belajar dengan buku matematika dan tablet di ruang kelas" /><div className="image-shade" /><div className="photo-label"><span className="photo-icon"><GraduationCap size={24} /></span><div><strong>Belajar dengan semangat.</strong><span>Kerjakan dengan jujur, raih hasil terbaik.</span></div><span className="sparkle">✧</span></div><div className="image-caption">#JUJUR &nbsp; #GEMBIRA</div></div>
      </section>

      <section className="stat-strip" aria-label="Informasi portal">
        {[{ icon: Building2, value: schoolCount.toString().padStart(2, '0'), label: 'Sekolah terdaftar', note: 'Terhubung dalam satu portal', color: 'green' }, { icon: Layers3, value: examCount.toString().padStart(2, '0'), label: 'Paket ujian aktif', note: 'Siap untuk dikerjakan', color: 'blue' }, { icon: Laptop, value: 'CAT', label: 'Sistem ujian digital', note: 'Praktis, terarah, dan interaktif', color: 'purple' }, { icon: ShieldCheck, value: 'Terjaga', label: 'Keamanan data', note: 'Privasi peserta jadi prioritas', color: 'orange' }].map(({icon: Icon, value, label, note, color}) => <div className="stat-item" key={label}><span className={'stat-icon ' + color}><Icon size={22} strokeWidth={1.7} /></span><div><div className="stat-title"><strong>{value}</strong><span>{label}</span></div><p>{note}</p></div></div>)}
      </section>

      <section className="access-section"><div className="section-heading"><div><span className="section-kicker">SATU PORTAL, BERBAGAI KEBUTUHAN</span><h2>Pilih aksesmu</h2><p>Masuk sesuai peranmu untuk memulai aktivitas di portal TKA.</p></div><span className="section-note"><LockKeyhole size={14} /> Akses mudah dan aman</span></div>
        <div className="access-grid">
          <article className="access-card student-card"><div className="card-top"><span className="access-icon"><GraduationCap size={25} /></span><span className="role-tag">UNTUK SISWA</span></div><h3>Portal Peserta</h3><p>Sudah siap menguji kemampuanmu? Masuk dan kerjakan paket ujian yang telah disiapkan sekolah.</p><div className="card-checks"><span><CheckCircle2 size={14} /> Tanpa akun Google</span><span><CheckCircle2 size={14} /> Navigasi soal interaktif</span></div><button className="button button-teal" onClick={() => onNavigate('student')}>Masuk sebagai Peserta <ArrowRight size={17} /></button></article>
          <article className="access-card"><div className="card-top"><span className="access-icon blue"><BarChart3 size={24} /></span><span className="role-tag">UNTUK PENGELOLA</span></div><h3>Dashboard Admin</h3><p>Kelola data sekolah, atur paket ujian, dan pantau perkembangan hasil belajar dalam satu tempat.</p><div className="card-checks"><span><CheckCircle2 size={14} /> Rekap & analitik nilai</span><span><CheckCircle2 size={14} /> Data terpusat</span></div><button className="button button-outline" onClick={() => isAdmin ? onNavigate('admin') : user ? onNavigate('admin') : onSignIn()}>{isAdmin ? 'Buka Dashboard' : 'Masuk sebagai Admin'} <ArrowRight size={17} /></button></article>
          <article className="access-card"><div className="card-top"><span className="access-icon orange"><BookOpen size={24} /></span><span className="role-tag">MULAI DARI SINI</span></div><h3>Panduan Penggunaan</h3><p>Pertama kali menggunakan portal? Kenali alur ujian dan temukan informasi yang kamu butuhkan.</p><div className="card-checks"><span><CheckCircle2 size={14} /> Langkah demi langkah</span><span><CheckCircle2 size={14} /> Mudah dipahami</span></div><button className="button button-outline" onClick={() => onNavigate('guide')}>Baca Panduan <ArrowUpRight size={18} /></button></article>
        </div>
      </section>

      <section className="getting-started"><div className="getting-intro"><span className="section-kicker">MUDAH UNTUK MEMULAI</span><h2>Tiga langkah menuju<br />pengalaman ujianmu.</h2><button onClick={() => onNavigate('guide')}>Lihat panduan lengkap <ArrowRight size={15} /></button></div><div className="steps">{[{title: 'Masuk ke portal', text: 'Isi identitas dan pilih sekolahmu.'}, {title: 'Pilih paket ujian', text: 'Baca petunjuk sebelum memulai.'}, {title: 'Kerjakan dengan percaya diri', text: 'Periksa jawaban, lalu kumpulkan.'}].map((step, index) => <div className="step" key={step.title}><span className="step-number">0{index + 1}</span><h3>{step.title}</h3><p>{step.text}</p></div>)}</div></section>
      <div className="help-banner"><span><HelpCircle size={18} /><strong>Butuh bantuan?</strong> Hubungi guru atau administrator sekolahmu jika mengalami kendala.</span><button onClick={() => onNavigate('guide')}>Pusat panduan <ArrowUpRight size={15} /></button></div>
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
