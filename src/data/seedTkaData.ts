import type { AnswerValue, QuestionPublic, SubjectType } from '../types';

export interface SeedSchool {
  id: string;
  name: string;
  npsn: string;
  district: string;
  isActive: boolean;
}

export interface SeedExam {
  id: string;
  title: string;
  subject: SubjectType;
  description: string;
  durationMinutes: number;
  isActive: boolean;
  questions: (QuestionPublic & { correctAnswer: AnswerValue })[];
}

export interface SeedSubmissionTemplate {
  id: string;
  examId: string;
  schoolId: string;
  studentName: string;
  nisn: string;
  answers: AnswerValue[];
  durationSeconds: number;
}

export const SEED_SCHOOLS: SeedSchool[] = [
  {
    id: 'sdn_01_menteng',
    name: 'SDN 01 Menteng',
    npsn: '20104401',
    district: 'Menteng',
    isActive: true,
  },
  {
    id: 'sdn_05_kebayoran',
    name: 'SDN 05 Kebayoran Baru',
    npsn: '20105512',
    district: 'Kebayoran Baru',
    isActive: true,
  },
  {
    id: 'sd_muhammadiyah_12',
    name: 'SD Muhammadiyah 12',
    npsn: '20106218',
    district: 'Setiabudi',
    isActive: true,
  },
  {
    id: 'sdit_al_azhar_kemang',
    name: 'SDIT Al-Azhar Kemang',
    npsn: '20107104',
    district: 'Mampang Prapatan',
    isActive: true,
  },
];

export const SEED_EXAMS: SeedExam[] = [
  {
    id: 'tka6_matematika_paket_a',
    title: 'TKA Matematika Kelas 6 — Paket Utama',
    subject: 'Matematika',
    description:
      'Evaluasi kompetensi bilangan bulat, pecahan, perbandingan skala, geometri bangun ruang, dan pengolahan data kelas 6 SD/MI.',
    durationMinutes: 30,
    isActive: true,
    questions: [
      {
        id: 'mat_1',
        topic: 'Bilangan Bulat & Operasi Hitung',
        prompt:
          'Suhu di dalam lemari pendingin mula-mula -4°C. Setelah listrik padam selama 2 jam, suhunya naik 9°C. Suhu di dalam lemari pendingin sekarang adalah ....',
        options: ['-13°C', '-5°C', '5°C', '13°C'],
        correctAnswer: 2,
      },
      {
        id: 'mat_2',
        topic: 'Pecahan & Persentase',
        prompt:
          'Ibu membeli 2,5 kg tepung terigu. Sebanyak 3/4 kg digunakan untuk membuat kue bolu dan 0,5 kg untuk membuat gorengan. Sisa tepung terigu Ibu adalah ....',
        options: ['1,25 kg', '1,50 kg', '1,75 kg', '2,00 kg'],
        correctAnswer: 0,
      },
      {
        id: 'mat_3',
        topic: 'FPB & KPK',
        prompt:
          'Lampu taman A menyala setiap 12 detik, sedangkan lampu B menyala setiap 18 detik. Jika pada pukul 19.00 kedua lampu menyala bersama-sama, keduanya akan menyala bersama lagi pada pukul ....',
        options: ['19.00.24', '19.00.30', '19.00.36', '19.01.12'],
        correctAnswer: 2,
      },
      {
        id: 'mat_4',
        topic: 'Perbandingan & Skala',
        prompt:
          'Jarak dua kota pada peta dengan skala 1 : 500.000 adalah 6 cm. Jarak sebenarnya kedua kota tersebut adalah ....',
        options: ['3 km', '30 km', '300 km', '3.000 km'],
        correctAnswer: 1,
      },
      {
        id: 'mat_5',
        topic: 'Geometri Lingkaran',
        prompt:
          'Sebuah taman berbentuk lingkaran memiliki diameter 14 meter. Keliling taman tersebut adalah .... (π = 22/7)',
        options: ['22 meter', '44 meter', '88 meter', '154 meter'],
        correctAnswer: 1,
      },
      {
        id: 'mat_6',
        topic: 'Volume Bangun Ruang',
        prompt:
          'Bak mandi berbentuk balok berukuran panjang 80 cm, lebar 60 cm, dan tinggi 50 cm. Jika bak diisi air setengah bagian, volume air di dalamnya adalah ....',
        options: ['120 liter', '180 liter', '240 liter', '480 liter'],
        correctAnswer: 0,
      },
      {
        id: 'mat_7',
        topic: 'Kecepatan & Debit',
        prompt:
          'Sebuah keran mengalirkan air dengan debit 15 liter/menit. Waktu yang diperlukan untuk mengisi tangki berkapasitas 300 liter hingga penuh adalah ....',
        options: ['15 menit', '20 menit', '25 menit', '30 menit'],
        correctAnswer: 1,
      },
      {
        id: 'mat_8',
        topic: 'Statistika & Rata-Rata',
        prompt:
          'Nilai ulangan harian matematika Rani berturut-turut adalah 80, 85, 90, 75, dan 95. Rata-rata nilai ulangan Rani adalah ....',
        options: ['82', '84', '85', '86'],
        correctAnswer: 2,
      },
    ],
  },
  {
    id: 'tka6_bahasa_indonesia_paket_a',
    title: 'TKA Bahasa Indonesia Kelas 6 — Literasi Bacaan',
    subject: 'Bahasa Indonesia',
    description:
      'Mengukur pemahaman gagasan utama, makna kosakata baku, simpulan teks informatif, serta kaidah EYD kelas 6 SD/MI.',
    durationMinutes: 25,
    isActive: true,
    questions: [
      {
        id: 'bind_1',
        topic: 'Gagasan Pokok Paragraf',
        prompt:
          'Bacalah kutipan berikut: "Sampah plastik membutuhkan ratusan tahun untuk terurai di tanah. Oleh sebab itu, sekolah mulai menerapkan program membawa botol minum isi ulang untuk mengurangi limbah plastik harian." Gagasan pokok paragraf tersebut adalah ....',
        options: [
          'Harga botol minum isi ulang di sekolah sangat terjangkau',
          'Upaya sekolah mengurangi limbah plastik dengan botol isi ulang',
          'Semua jenis sampah plastik dapat didaur ulang menjadi mainan',
          'Siswa kelas 6 wajib membersihkan halaman sekolah setiap pagi',
        ],
        correctAnswer: 1,
      },
      {
        id: 'bind_2',
        topic: 'Kosakata Baku',
        prompt: 'Penulisan kata baku yang tepat dalam kalimat resmi adalah ....',
        options: [
          'Para siswa sedang melakukan praktek laboratorium IPA.',
          'Apotik di dekat sekolah buka mulai pukul tujuh pagi.',
          'Tim dokter memberikan nasihat tentang pola makan bergizi.',
          'Jadwal ujian TKA akan diumumkan pada hari Jum’at.',
        ],
        correctAnswer: 2,
      },
      {
        id: 'bind_3',
        topic: 'Makna Ungkapan',
        prompt:
          'Meskipun menjadi juara kelas, Rafi tetap "rendah hati" dan mau membantu teman-temannya belajar. Makna ungkapan rendah hati adalah ....',
        options: ['Pemalu', 'Tidak sombong', 'Mudah menyerah', 'Suka menyendiri'],
        correctAnswer: 1,
      },
      {
        id: 'bind_4',
        topic: 'Tanda Baca & Ejaan',
        prompt: 'Penggunaan tanda koma yang tepat terdapat pada kalimat ....',
        options: [
          'Ibu membeli, beras, gula dan minyak goreng di pasar.',
          'Karena hujan deras, kegiatan upacara ditunda sementara.',
          'Adik belajar membaca, menulis dan, berhitung.',
          'Pak Guru berkata "Kumpulkan tugas tepat waktu."',
        ],
        correctAnswer: 1,
      },
      {
        id: 'bind_5',
        topic: 'Jenis Teks Eksplanasi',
        prompt:
          'Teks yang menjelaskan proses terjadinya fenomena alam seperti pelangi, hujan, atau gempa bumi secara ilmiah disebut teks ....',
        options: ['Narasi', 'Prosedur', 'Eksplanasi', 'Persuasi'],
        correctAnswer: 2,
      },
      {
        id: 'bind_6',
        topic: 'Amanat Cerita',
        prompt:
          'Dalam cerita fabel tentang Semut dan Belalang, semut bekerja giat mengumpulkan makanan sebelum musim hujan tiba, sedangkan belalang hanya bernyanyi. Amanat cerita tersebut adalah ....',
        options: [
          'Kita harus selalu bernyanyi agar hati senang',
          'Persiapan dan kerja keras sangat penting untuk masa depan',
          'Musim hujan membuat semua hewan tidak bisa keluar rumah',
          'Belalang adalah hewan yang paling pandai bermusik',
        ],
        correctAnswer: 1,
      },
    ],
  },
  {
    id: 'tka6_ipas_paket_a',
    title: 'TKA IPAS Kelas 6 — Sains & Sosial Terpadu',
    subject: 'IPAS',
    description:
      'Asesmen konsep tata surya, energi terbarukan, adaptasi makhluk hidup, serta keragaman budaya dan geografi Indonesia.',
    durationMinutes: 25,
    isActive: true,
    questions: [
      {
        id: 'ipas_1',
        topic: 'Tata Surya',
        prompt:
          'Planet dalam tata surya yang dikenal sebagai planet terbesar dan memiliki bintik merah raksasa adalah ....',
        options: ['Mars', 'Jupiter', 'Saturnus', 'Uranus'],
        correctAnswer: 1,
      },
      {
        id: 'ipas_2',
        topic: 'Adaptasi Tumbuhan',
        prompt:
          'Kaktus memiliki daun berbentuk duri dan batang tebal berlapis lilin. Tujuan adaptasi tersebut adalah ....',
        options: [
          'Mempercepat penguapan air pada siang hari',
          'Mengurangi penguapan air di lingkungan kering',
          'Menarik serangga agar membantu penyerbukan',
          'Memudahkan akar menembus air yang dalam',
        ],
        correctAnswer: 1,
      },
      {
        id: 'ipas_3',
        topic: 'Perubahan Energi',
        prompt:
          'Panel surya yang dipasang di atap sekolah mengubah energi cahaya matahari menjadi energi ....',
        options: ['Listrik', 'Bunyi', 'Gerak', 'Kimia'],
        correctAnswer: 0,
      },
      {
        id: 'ipas_4',
        topic: 'Rangkaian Listrik',
        prompt:
          'Pada rangkaian listrik paralel dengan dua lampu, apabila satu lampu padam karena putus, kondisi lampu lainnya adalah ....',
        options: [
          'Ikut padam seketika',
          'Tetap menyala normal',
          'Menyala lalu meredup',
          'Menimbulkan arus pendek',
        ],
        correctAnswer: 1,
      },
      {
        id: 'ipas_5',
        topic: 'Geografi & ASEAN',
        prompt:
          'Garis khayal yang membelah bumi menjadi belahan utara dan selatan serta melintasi wilayah Kalimantan dan Sumatra adalah garis ....',
        options: ['Bujur Barat', 'Khatulistiwa', 'Balik Utara', 'Meridian Utama'],
        correctAnswer: 1,
      },
      {
        id: 'ipas_6',
        topic: 'Pelestarian Lingkungan',
        prompt:
          'Penanaman kembali hutan bakau (mangrove) di kawasan pesisir pantai bertujuan utama untuk ....',
        options: [
          'Mencegah abrasi pantai oleh ombak laut',
          'Memperluas lahan tambak garam warga',
          'Mengurangi jumlah ikan di sekitar pantai',
          'Membuat air laut menjadi lebih asin',
        ],
        correctAnswer: 0,
      },
    ],
  },
  {
    id: 'tka6_simulasi_terpadu_paket_b',
    title: 'TKA Simulasi AKM Terpadu — Model Soal Beragam',
    subject: 'Simulasi Terpadu',
    description:
      'Latihan lengkap TKA Kelas 6 dengan variasi soal pilihan ganda tunggal, pilihan centang lebih dari satu jawaban, benar/salah, dan memasangkan.',
    durationMinutes: 30,
    isActive: true,
    questions: [
      {
        id: 'sim_1',
        type: 'single',
        topic: 'Literasi Cerita Fabel',
        prompt:
          'Bacalah kutipan cerita berikut!\n\nDi sebuah hutan yang lebat, Kancil dikenal sebagai hewan yang paling cerdik. Suatu hari, ia melihat segerombolan kerbau sedang kebingungan di tepi sungai yang arusnya deras. Tanpa ragu, Kancil meyakinkan buaya-buaya di sungai untuk berbaris rapi membentuk jembatan agar para kerbau dapat menyeberang dengan aman.\n\nSifat utama Kancil yang dapat diteladani dari kutipan cerita tersebut adalah ....',
        options: [
          'Kekuatan fisiknya yang luar biasa.',
          'Kecerdikannya dalam menyelesaikan masalah.',
          'Keberaniannya melawan hewan buas.',
          'Kepatuhannya pada perintah Raja Hutan.',
        ],
        correctAnswer: 1,
      },
      {
        id: 'sim_2',
        type: 'multiple',
        topic: 'Sifat Bangun Ruang Kubus (Pilih >1)',
        prompt:
          'Pilihlah lebih dari satu pernyataan yang benar mengenai sifat-sifat bangun ruang kubus!',
        options: [
          'Memiliki 6 buah sisi berbentuk persegi yang sama luas.',
          'Memiliki 12 buah rusuk yang sama panjang.',
          'Memiliki alas berbentuk lingkaran.',
          'Memiliki 8 buah titik sudut.',
        ],
        correctAnswer: { kind: 'multiple', values: [0, 1, 3] },
      },
      {
        id: 'sim_3',
        type: 'true_false',
        topic: 'Pelestarian Energi & Lingkungan',
        prompt:
          'Tentukan apakah setiap pernyataan mengenai pemanfaatan energi terbarukan berikut Benar atau Salah!',
        options: [],
        statements: [
          'Panel surya menghasilkan listrik dengan memanfaatkan energi cahaya matahari.',
          'Batu bara dan minyak bumi termasuk sumber energi yang dapat diperbarui dalam waktu singkat.',
          'Kincir angin di pembangkit listrik tenaga bayu mengubah energi gerak angin menjadi energi listrik.',
        ],
        correctAnswer: { kind: 'true_false', values: [1, 0, 1] },
      },
      {
        id: 'sim_4',
        type: 'matching',
        topic: 'Besaran Satuan & Perhitungan Matematika',
        prompt:
          'Pasangkan setiap persoalan matematika di kolom kiri dengan hasil perhitungan yang tepat di kolom kanan!',
        options: [],
        matchLeft: [
          'Keliling persegi dengan panjang sisi 12 cm',
          'Hasil dari 3,5 jam dalam satuan menit',
          'Nilai FPB dari bilangan 18 dan 24',
        ],
        matchRight: ['210 menit', '6', '48 cm', '36 cm'],
        correctAnswer: { kind: 'matching', values: [2, 0, 1] },
      },
    ],
  },
];

export const SEED_SUBMISSIONS: SeedSubmissionTemplate[] = [
  {
    id: 'seed_sub_01',
    examId: 'tka6_matematika_paket_a',
    schoolId: 'sdn_01_menteng',
    studentName: 'Alya Putri Ramadhani',
    nisn: '0134829101',
    answers: [2, 0, 2, 1, 1, 0, 1, 2],
    durationSeconds: 1120,
  },
  {
    id: 'seed_sub_02',
    examId: 'tka6_matematika_paket_a',
    schoolId: 'sdit_al_azhar_kemang',
    studentName: 'Bima Pratama Wijaya',
    nisn: '0134829102',
    answers: [2, 0, 2, 1, 1, 0, 0, 2],
    durationSeconds: 1050,
  },
  {
    id: 'seed_sub_03',
    examId: 'tka6_matematika_paket_a',
    schoolId: 'sdn_05_kebayoran',
    studentName: 'Citra Dewi Lestari',
    nisn: '0134829103',
    answers: [2, 1, 2, 1, 1, 0, 1, 1],
    durationSeconds: 1340,
  },
  {
    id: 'seed_sub_04',
    examId: 'tka6_matematika_paket_a',
    schoolId: 'sd_muhammadiyah_12',
    studentName: 'Dimas Aditya Nugroho',
    nisn: '0134829104',
    answers: [1, 0, 0, 1, 1, 0, 1, 2],
    durationSeconds: 1410,
  },
  {
    id: 'seed_sub_05',
    examId: 'tka6_bahasa_indonesia_paket_a',
    schoolId: 'sdn_01_menteng',
    studentName: 'Alya Putri Ramadhani',
    nisn: '0134829101',
    answers: [1, 2, 1, 1, 2, 1],
    durationSeconds: 820,
  },
  {
    id: 'seed_sub_06',
    examId: 'tka6_bahasa_indonesia_paket_a',
    schoolId: 'sdn_05_kebayoran',
    studentName: 'Farhan Hakim Santoso',
    nisn: '0134829105',
    answers: [1, 2, 1, 0, 2, 1],
    durationSeconds: 910,
  },
  {
    id: 'seed_sub_07',
    examId: 'tka6_ipas_paket_a',
    schoolId: 'sdit_al_azhar_kemang',
    studentName: 'Nadia Kusuma Wardhani',
    nisn: '0134829106',
    answers: [1, 1, 0, 1, 1, 0],
    durationSeconds: 780,
  },
  {
    id: 'seed_sub_08',
    examId: 'tka6_ipas_paket_a',
    schoolId: 'sd_muhammadiyah_12',
    studentName: 'Raka Mahendra Putra',
    nisn: '0134829107',
    answers: [1, 1, 0, 0, 1, 2],
    durationSeconds: 990,
  },
  {
    id: 'seed_sub_09',
    examId: 'tka6_simulasi_terpadu_paket_b',
    schoolId: 'sdn_01_menteng',
    studentName: 'Alya Putri Ramadhani',
    nisn: '0134829101',
    answers: [
      1,
      { kind: 'multiple', values: [0, 1, 3] },
      { kind: 'true_false', values: [1, 0, 1] },
      { kind: 'matching', values: [2, 0, 1] },
    ],
    durationSeconds: 870,
  },
  {
    id: 'seed_sub_10',
    examId: 'tka6_simulasi_terpadu_paket_b',
    schoolId: 'sdit_al_azhar_kemang',
    studentName: 'Bima Pratama Wijaya',
    nisn: '0134829102',
    answers: [
      1,
      { kind: 'multiple', values: [0, 1] },
      { kind: 'true_false', values: [1, 0, 1] },
      { kind: 'matching', values: [2, 0, 1] },
    ],
    durationSeconds: 940,
  },
];
