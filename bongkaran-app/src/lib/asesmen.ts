/**
 * Asesmen SOP SPBU (25 soal per jabatan: 10 soal umum + 15 soal khusus peran) dan 360 feedback.
 * Soal mengacu SOP yang dipakai di HERMES (batas & alur di aplikasi) dan keselamatan umum SPBU.
 * ABH tidak mengerjakan asesmen; ABH (dan pengawas) melihat rekap. Sekali per bulan, lulus ≥ 80.
 */
import type { Role } from '@/lib/roles'

export interface Soal {
  id: string
  q: string
  o: [string, string, string, string]
  /** Indeks jawaban benar (0–3). */
  a: number
  /** Penjelasan singkat (ditampilkan saat pembahasan). */
  p: string
}

export const NILAI_LULUS = 80
export const JUMLAH_SOAL = 25

const UMUM: Soal[] = [
  { id: 'u1', q: 'Terjadi kebakaran kecil di area dispenser. APAR yang tepat digunakan adalah…', o: ['APAR powder (DCP)', 'Air dari selang', 'Kain lap kering', 'Kipas angin untuk meniup api'], a: 0, p: 'Api BBM (kelas B) dipadamkan dengan APAR powder/DCP. Air dapat menyebarkan BBM yang terbakar.' },
  { id: 'u2', q: 'Urutan memakai APAR (PASS) yang benar adalah…', o: ['Tekan tuas, tarik pin, sapukan, arahkan', 'Tarik pin, arahkan ke pangkal api, tekan tuas, sapukan', 'Arahkan ke atas api, tarik pin, tekan tuas', 'Kocok tabung, tekan tuas, tarik pin'], a: 1, p: 'PASS: Pull (tarik pin), Aim (arahkan ke pangkal api), Squeeze (tekan tuas), Sweep (sapukan).' },
  { id: 'u3', q: 'Semprotan APAR diarahkan ke…', o: ['Ujung nyala api', 'Asap yang paling tebal', 'Pangkal/sumber api', 'Sekeliling api'], a: 2, p: 'Media pemadam harus mengenai sumber/pangkal api.' },
  { id: 'u4', q: 'Hal yang dilarang di area SPBU adalah…', o: ['Menyapa pelanggan', 'Merokok dan menyalakan api', 'Memakai seragam lengkap', 'Mencatat transaksi'], a: 1, p: 'Uap BBM mudah terbakar; rokok dan api terbuka dilarang di seluruh area SPBU.' },
  { id: 'u5', q: 'Ada tumpahan BBM kecil di lantai. Tindakan yang benar…', o: ['Disiram air ke selokan', 'Dibiarkan menguap sendiri', 'Jauhkan sumber api, tutup dengan pasir/absorben lalu bersihkan', 'Dilap lalu kain dibuang ke tempat sampah biasa'], a: 2, p: 'Tumpahan diserap absorben/pasir; limbahnya diperlakukan sebagai limbah berbahaya, bukan dibuang ke selokan.' },
  { id: 'u6', q: 'Yang dimaksud near miss adalah…', o: ['Kejadian yang menimbulkan korban', 'Kejadian hampir celaka yang belum menimbulkan kerugian', 'Kerusakan alat yang sudah diperbaiki', 'Keluhan pelanggan'], a: 1, p: 'Near miss = hampir celaka. Tetap wajib dilaporkan agar tidak terulang.' },
  { id: 'u7', q: 'Melihat kondisi tidak aman (mis. kabel terkelupas), petugas sebaiknya…', o: ['Diam saja karena bukan tugasnya', 'Melaporkan lewat Lapor Kejadian di HERMES dan memberi tahu kepala shift', 'Memperbaiki sendiri tanpa APD', 'Menunggu sampai ada yang celaka'], a: 1, p: 'Kondisi tidak aman dilaporkan lewat Lapor Kejadian agar ditindaklanjuti sampai Closed.' },
  { id: 'u8', q: 'Absen masuk dinilai "Excellent" bila dilakukan…', o: ['Tepat saat jam shift', '≥ 15 menit sebelum pergantian shift', '5 menit setelah jam shift', 'Kapan saja selama shift'], a: 1, p: 'Excellent ≥ 15 menit sebelum shift (ikut briefing); Good 5–14 menit; Cukup 0–4 menit; Late lewat jam shift.' },
  { id: 'u9', q: 'Briefing pergantian shift dimulai…', o: ['Tepat jam pergantian shift', '15 menit sebelum pergantian shift', '30 menit setelah shift mulai', 'Hanya bila ada masalah'], a: 1, p: 'Briefing 15 menit sebelum pergantian shift: 05:45, 13:45, 21:45.' },
  { id: 'u10', q: 'Selama pembongkaran BBM satu produk berlangsung…', o: ['Semua dispenser tetap melayani seperti biasa', 'Penyaluran nozzle produk yang dibongkar dihentikan sementara', 'SPBU ditutup total', 'Hanya pembayaran tunai yang diterima'], a: 1, p: 'Nozzle produk yang dibongkar berhenti menyalurkan sampai bongkar selesai; tercatat otomatis sebagai stop penyaluran.' },
]

const OPERATOR: Soal[] = [
  { id: 'op1', q: 'Sebelum mengisi BBM, operator memastikan angka meter dispenser…', o: ['Melanjutkan angka pelanggan sebelumnya', 'Dimulai dari nol dan ditunjukkan ke pelanggan', 'Tidak perlu dilihat', 'Ditutup agar tidak terlihat'], a: 1, p: 'Mulai dari nol dan tunjukkan ke pelanggan agar transparan.' },
  { id: 'op2', q: 'Standar sapaan pelayanan 3S adalah…', o: ['Siap, Sigap, Selesai', 'Senyum, Salam, Sapa', 'Sopan, Santun, Sabar', 'Salam, Sapa, Selesai'], a: 1, p: '3S: Senyum, Salam, Sapa.' },
  { id: 'op3', q: 'Saat pengisian BBM, mesin kendaraan harus…', o: ['Tetap menyala agar cepat', 'Dimatikan', 'Boleh menyala bila mobil baru', 'Menyala bila pelanggan buru-buru'], a: 1, p: 'Mesin wajib mati selama pengisian untuk mencegah sumber api.' },
  { id: 'op4', q: 'Pelanggan memakai HP di dekat dispenser saat pengisian. Operator…', o: ['Membiarkan', 'Menegur dengan sopan dan meminta tidak memakai HP selama pengisian', 'Menghentikan pelayanan tanpa penjelasan', 'Meminjam HP pelanggan'], a: 1, p: 'Tegur dengan sopan; keselamatan tetap diutamakan.' },
  { id: 'op5', q: 'Setelah pengisian selesai, nozzle…', o: ['Dibiarkan di lubang tangki kendaraan', 'Diletakkan di lantai', 'Dikembalikan ke tempatnya (holster) dengan benar', 'Diserahkan ke pelanggan'], a: 2, p: 'Nozzle dikembalikan ke holster agar tidak tertarik kendaraan atau menetes.' },
  { id: 'op6', q: 'Uji takaran dispenser memakai bejana ukur standar berukuran…', o: ['5 liter', '10 liter', '20 liter', '50 liter'], a: 2, p: 'Uji kuantitas memakai bejana ukur 20 liter.' },
  { id: 'op7', q: 'Hasil uji bejana menunjukkan kurang 80 ml (batas di HERMES −60 ml). Tindakan…', o: ['Abaikan', 'Laporkan ke kepala shift/pengawas karena melewati batas', 'Isi ulang sampai pas lalu tidak dicatat', 'Tambah takaran ke pelanggan berikutnya'], a: 1, p: 'Selisih di bawah −60 ml ditandai lewat batas dan wajib dilaporkan.' },
  { id: 'op8', q: 'Saat mengisi sepeda motor, pengendara dan penumpang…', o: ['Tetap duduk di motor', 'Diminta turun dari kendaraan', 'Boleh merokok', 'Menyalakan mesin'], a: 1, p: 'Pengendara/penumpang turun demi keselamatan.' },
  { id: 'op9', q: 'Terjadi luapan BBM (overfill) saat mengisi. Langkah pertama…', o: ['Lanjutkan pengisian', 'Hentikan pengisian, jauhkan sumber api, bersihkan dengan absorben, laporkan', 'Siram dengan air', 'Minta pelanggan pergi tanpa penjelasan'], a: 1, p: 'Hentikan, amankan, bersihkan dengan absorben, laporkan ke kepala shift.' },
  { id: 'op10', q: 'Biosolar dan Pertalite termasuk…', o: ['BBK (non-subsidi)', 'BBM JBT & JBKP (subsidi/kompensasi)', 'Pelumas', 'Gas'], a: 1, p: 'Biosolar = JBT, Pertalite = JBKP. Penyalurannya diawasi lewat sampling subsidi.' },
  { id: 'op11', q: 'Dispenser menunjukkan error/tidak normal. Operator…', o: ['Terus melayani', 'Menghentikan penggunaan, lapor kepala shift, dicatat sebagai stop penyaluran/kerusakan', 'Membongkar dispenser sendiri', 'Mematikan listrik seluruh SPBU'], a: 1, p: 'Hentikan, laporkan, dan catat di HERMES agar ada tindak lanjut.' },
  { id: 'op12', q: 'Uang pembayaran dari pelanggan…', o: ['Dihitung di depan pelanggan dan kembalian diberikan sesuai', 'Langsung dimasukkan saku', 'Dihitung setelah pelanggan pergi', 'Kembalian dibulatkan ke bawah'], a: 0, p: 'Hitung di depan pelanggan agar tidak terjadi selisih/komplain.' },
  { id: 'op13', q: 'Atribut seragam yang dicek di checklist briefing operator adalah…', o: ['Topi, kemeja, celana, kaos kaki, sepatu, buku saku', 'Jam tangan dan cincin', 'HP dan dompet', 'Jaket dan tas'], a: 0, p: 'Checklist seragam: topi, kemeja, celana, kaos kaki, sepatu, buku saku.' },
  { id: 'op14', q: 'Checklist kebersihan pompa dispenser di awal shift meliputi…', o: ['Nozzle, badan dispenser, display, selang nozzle', 'Atap kantor', 'Toilet', 'Parkir motor karyawan'], a: 0, p: 'Pompa: nozzle, badan dispenser, display, selang nozzle.' },
  { id: 'op15', q: 'Ada pelanggan merokok di area pengisian. Operator…', o: ['Melanjutkan pengisian', 'Menghentikan pengisian dan meminta dengan sopan agar rokok dimatikan', 'Ikut merokok', 'Menyiram pelanggan'], a: 1, p: 'Hentikan pengisian sampai sumber api hilang.' },
]

const KASHIFT: Soal[] = [
  { id: 'ks1', q: 'Stok awal shift harus diisi…', o: ['Sekali seminggu', 'Setiap awal shift untuk setiap produk', 'Hanya saat ada bongkaran', 'Di akhir bulan'], a: 1, p: 'Stok awal wajib tiap shift; modul lain (mis. bongkaran) terkunci sebelum diisi.' },
  { id: 'ks2', q: 'Uji kualitas harian (density) shift 1 paling lambat selesai pukul…', o: ['08:00', '10:00', '14:00', '22:00'], a: 1, p: 'Batas harian pukul 10:00; lewat dari itu tercatat terlambat.' },
  { id: 'ks3', q: 'Toleransi selisih Density std. 15 °C (bawaan HERMES) adalah…', o: ['±0,0003', '±0,003', '±0,03', '±0,3'], a: 1, p: 'Batas bawaan ±0,003 (dapat diatur di Pengaturan).' },
  { id: 'ks4', q: 'Setelah pengisian tangki selesai, sebelum membaca ATG/Tank Delivery Report minyak didiamkan minimal…', o: ['1 menit', '10 menit', '1 jam', 'Tidak perlu'], a: 1, p: 'Diamkan minimal 10 menit agar permukaan minyak stabil.' },
  { id: 'ks5', q: 'Hasil water content kompartemen MT terdapat air. Tindakan…', o: ['Lanjut bongkar tanpa catatan', 'Draining terlebih dahulu dan lampirkan foto draining', 'Tolak semua produk tanpa laporan', 'Campur dengan produk lain'], a: 1, p: 'Air wajib nihil; bila ada air, draining dan foto wajib.' },
  { id: 'ks6', q: 'Selisih deepstick kompartemen MT dengan T2 buku tera lebih dari 10 mm. Maka…', o: ['Langsung lanjut', 'Perlu izin penanggung jawab (nama, jabatan, alasan) sebelum lanjut', 'Ubah angka agar pas', 'Lewati tahap tersebut'], a: 1, p: 'Melewati toleransi tera wajib izin penanggung jawab dan tercatat di BA.' },
  { id: 'ks7', q: 'Toleransi transport loss adalah…', o: ['−0,15% dari total kapasitas kompartemen', '−1,5% dari volume DO', '−5 liter tetap', 'Tidak ada batas'], a: 0, p: 'Transport loss dibandingkan −0,15% kapasitas kompartemen.' },
  { id: 'ks8', q: 'Acuan stok awal & stok akhir untuk discharge loss dan Berita Acara adalah…', o: ['Perkiraan petugas', 'Tank Delivery Report', 'Volume DO saja', 'Totalisator nozzle'], a: 1, p: 'Stok awal & akhir diisi dari Tank Delivery Report di tahap akhir bongkar.' },
  { id: 'ks9', q: 'Segel kompartemen MT harus…', o: ['Dibuka sebelum dicek', 'Utuh dan nomornya cocok dengan dokumen LO', 'Diganti dengan segel SPBU', 'Tidak perlu dicek'], a: 1, p: 'Cocokkan nomor segel dengan LO; ketidaksesuaian adalah temuan.' },
  { id: 'ks10', q: 'Hose MT harus dipasang pada…', o: ['Fillport tangki mana saja yang kosong', 'Fillport tangki pendam yang sesuai produk', 'Lubang ventilasi', 'Dispenser'], a: 1, p: 'Salah fillport = produk tercampur. Foto hose & fillport wajib.' },
  { id: 'ks11', q: 'Penanda tangan wajib Berita Acara bongkaran adalah…', o: ['Kepala shift, security, supir MT', 'Operator dan kasir', 'Pelanggan', 'Hanya ABH'], a: 0, p: 'Wajib: kepala shift, security, supir MT. Pengawas & ABH opsional.' },
  { id: 'ks12', q: 'Totalisator digital akhir shift diisi oleh…', o: ['Security', 'Kepala shift', 'Cleaning service', 'Pelanggan'], a: 1, p: 'Manual oleh security; digital oleh kepala shift; keduanya dibandingkan.' },
  { id: 'ks13', q: 'Hasil briefing pergantian shift dikirim dalam bentuk…', o: ['Lisan saja', 'PDF form briefing ke grup WhatsApp, foto otomatis terhapus setelah terkirim', 'Surat tulisan tangan', 'Tidak dicatat'], a: 1, p: 'PDF 3 lembar dikirim ke grup WA; bukti tetap di kalender briefing.' },
  { id: 'ks14', q: 'Closing shift dengan "hitung buta" artinya…', o: ['Menghitung uang tanpa melihat angka penjualan sistem lebih dulu', 'Tidak menghitung uang', 'Menghitung dengan mata tertutup', 'Menyalin angka sistem'], a: 0, p: 'Hitung buta mencegah penyesuaian angka; selisih terlihat jujur.' },
  { id: 'ks15', q: 'Selisih density saat bongkar melebihi toleransi. Maka…', o: ['Bongkar dilanjutkan', 'Pembongkaran dihentikan dan berstatus anomali', 'Density diisi ulang sampai sesuai', 'Diabaikan bila produk Pertalite'], a: 1, p: 'Anomali density menghentikan pembongkaran.' },
]

const SECURITY: Soal[] = [
  { id: 'sc1', q: 'Jam pergantian shift security adalah…', o: ['06:00 dan 18:00', '06:00, 14:00, 22:00', '08:00 dan 16:00', '00:00 dan 12:00'], a: 0, p: 'Security bergantian pukul 06:00 dan 18:00.' },
  { id: 'sc2', q: 'Sampling penyaluran subsidi dilakukan…', o: ['Sekali sehari', 'Tiap slot 2 jam, minimal 1 transaksi JBT dan 1 JBKP', 'Hanya saat ramai', 'Seminggu sekali'], a: 1, p: '12 slot 2 jam per hari, masing-masing minimal 1 JBT (Biosolar) dan 1 JBKP (Pertalite).' },
  { id: 'sc3', q: 'Selama pembongkaran BBM, security…', o: ['Tetap sampling subsidi seperti biasa', 'Mengawasi pembongkaran; sampling subsidi dijeda', 'Pulang lebih awal', 'Melayani pengisian'], a: 1, p: 'Security mengawasi bongkar; slot sampling yang beririsan dijeda.' },
  { id: 'sc4', q: 'Sebelum bongkar dimulai, safety yang dipastikan adalah…', o: ['APAR DCP minimal 9 kg, kabel arde terpasang, atribut safety petugas', 'Musik menyala', 'Lampu kantor mati', 'Pintu toilet terkunci'], a: 0, p: 'APAR DCP ≥ 9 kg di area bongkar, arde terpasang, petugas memakai atribut safety.' },
  { id: 'sc5', q: 'Kabel arde (grounding) pada mobil tangki berfungsi untuk…', o: ['Mengunci roda', 'Mengalirkan listrik statis ke tanah', 'Menyalakan lampu MT', 'Mengukur volume'], a: 1, p: 'Listrik statis dapat memicu percikan; arde mengalirkannya ke tanah.' },
  { id: 'sc6', q: 'Totalisator manual (mekanik) dibaca security…', o: ['Sebulan sekali', 'Setiap pergantian shift, angka dan foto', 'Hanya bila diminta', 'Tidak perlu foto'], a: 1, p: 'Tiap shift, per nozzle, dengan foto wajib.' },
  { id: 'sc7', q: 'Pemeriksaan sumur pantau bertujuan…', o: ['Mengecek air minum', 'Mendeteksi tanda kebocoran tangki pendam (lapisan/bau BBM)', 'Mengisi air tangki', 'Membersihkan selokan'], a: 1, p: 'Hasil normal: nihil. Ada lapisan/bau BBM = temuan.' },
  { id: 'sc8', q: 'Oil catcher berfungsi untuk…', o: ['Menangkap minyak sebelum air buangan keluar SPBU', 'Menampung BBM jual', 'Menyimpan oli bekas pelanggan', 'Menangkap sampah plastik saja'], a: 0, p: 'Oil catcher memisahkan minyak dari air buangan; penuh = temuan.' },
  { id: 'sc9', q: 'Ada pengunjung merokok di area SPBU. Security…', o: ['Membiarkan', 'Menegur dengan sopan dan meminta mematikan/menjauh dari area', 'Memotret lalu pergi', 'Ikut merokok'], a: 1, p: 'Tegur dengan sopan; area SPBU bebas api.' },
  { id: 'sc10', q: 'Inspeksi APAR mengecek…', o: ['Warna cat saja', 'Tekanan (jarum hijau), pin/segel, selang, masa berlaku isi ulang', 'Berat badan petugas', 'Merek APAR'], a: 1, p: 'Tekanan, pin & segel, selang/nozzle, fisik tabung, masa berlaku.' },
  { id: 'sc11', q: 'Terjadi kebakaran. Urutan tindakan yang benar…', o: ['Rekam video dulu', 'Bunyikan alarm, tekan emergency stop, padamkan dengan APAR bila aman, evakuasi, hubungi 113', 'Lari tanpa memberi tahu', 'Siram air ke dispenser'], a: 1, p: 'Alarm, emergency stop, APAR bila aman, evakuasi, telepon pemadam kebakaran 113.' },
  { id: 'sc12', q: 'Mobil tangki di area bongkar harus…', o: ['Mesin menyala', 'Posisi aman, mesin mati, area dibatasi', 'Diparkir di jalur pengisian', 'Ditinggal supir'], a: 1, p: 'Mesin mati, area bongkar dibatasi, supir tetap mendampingi.' },
  { id: 'sc13', q: 'Hasil sampling subsidi tidak sesuai ketentuan. Security…', o: ['Tidak dicatat', 'Mengisi keterangan alasan dan melaporkan ke kepala shift/pengawas', 'Menghapus foto', 'Mengubah nopol'], a: 1, p: 'Pilih "tidak sesuai", isi keterangan; data menjadi temuan.' },
  { id: 'sc14', q: 'Menemukan barang mencurigakan di area SPBU…', o: ['Diambil dan dibuka', 'Jangan disentuh, amankan area, laporkan ke pengawas/pihak berwajib', 'Dibuang ke tempat sampah', 'Dibiarkan'], a: 1, p: 'Amankan area dan laporkan; jangan disentuh.' },
  { id: 'sc15', q: 'Whistleblowing System (WBS) digunakan untuk…', o: ['Absensi', 'Melaporkan pelanggaran/kecurangan secara rahasia', 'Mengajukan petty cash', 'Mengisi jadwal shift'], a: 1, p: 'WBS: laporan rahasia pelanggaran; hanya ABH yang membaca.' },
]

const CS: Soal[] = [
  { id: 'cs1', q: 'Checklist housekeeping harian diisi oleh…', o: ['Operator', 'Cleaning Service', 'Supir MT', 'Pelanggan'], a: 1, p: 'Housekeeping diisi Cleaning Service dan diparaf pengawas.' },
  { id: 'cs2', q: 'Lantai pulau pompa licin oleh minyak. Tindakan…', o: ['Disiram air saja', 'Bersihkan dengan absorben/degreaser dan pasang tanda lantai licin', 'Dibiarkan', 'Ditutup kardus'], a: 1, p: 'Bersihkan dengan absorben dan pasang tanda peringatan.' },
  { id: 'cs3', q: 'Toilet pelanggan dibersihkan…', o: ['Seminggu sekali', 'Berkala sesuai jadwal checklist harian', 'Hanya bila ada komplain', 'Tidak perlu'], a: 1, p: 'Ikuti jadwal checklist harian agar selalu bersih.' },
  { id: 'cs4', q: 'Kain majun bekas menyerap BBM dibuang ke…', o: ['Tempat sampah biasa', 'Tempat limbah B3 yang terpisah', 'Selokan', 'Dibakar'], a: 1, p: 'Majun berminyak adalah limbah B3 dan mudah terbakar.' },
  { id: 'cs5', q: 'Membersihkan area dispenser saat ada pengisian…', o: ['Langsung menyapu di antara kendaraan', 'Jaga jarak aman, jangan mengganggu operator & kendaraan', 'Meminta pelanggan pindah', 'Menyiram air ke kendaraan'], a: 1, p: 'Utamakan keselamatan; tunggu atau jaga jarak aman.' },
  { id: 'cs6', q: 'Air bekas pel yang berminyak tidak boleh…', o: ['Dibuang langsung ke saluran umum', 'Dialirkan lewat oil catcher', 'Ditampung', 'Dilaporkan'], a: 0, p: 'Air berminyak harus melewati oil catcher, bukan saluran umum.' },
  { id: 'cs7', q: 'Bahan kimia pembersih disimpan…', o: ['Di dekat dispenser', 'Di tempat tertutup berlabel, jauh dari sumber api', 'Di toilet pelanggan', 'Di botol minum'], a: 1, p: 'Simpan tertutup, berlabel, jauh dari api.' },
  { id: 'cs8', q: 'APD saat membersihkan area SPBU…', o: ['Sandal jepit', 'Sarung tangan dan sepatu anti slip', 'Tanpa APD', 'Jas hujan saja'], a: 1, p: 'Sarung tangan dan sepatu anti slip mencegah cedera.' },
  { id: 'cs9', q: 'Menemukan lampu mati atau keran bocor…', o: ['Didiamkan', 'Dilaporkan lewat Lapor Kejadian (kerusakan) di HERMES', 'Dibongkar sendiri', 'Ditutup lakban'], a: 1, p: 'Kerusakan dilaporkan agar segera ditindaklanjuti.' },
  { id: 'cs10', q: 'Tempat sampah di area SPBU…', o: ['Dikosongkan sebelum penuh dan tertutup', 'Dibiarkan penuh', 'Dibakar di tempat', 'Diletakkan di jalur kendaraan'], a: 0, p: 'Kosongkan sebelum penuh, selalu tertutup.' },
  { id: 'cs11', q: 'Sikap kepada pelanggan yang bertanya…', o: ['Mengabaikan', 'Menerapkan 3S: Senyum, Salam, Sapa', 'Menyuruh tanya operator saja dengan ketus', 'Berpura-pura sibuk'], a: 1, p: 'Semua personil menerapkan 3S.' },
  { id: 'cs12', q: 'Area pulau dispenser yang dijaga kebersihannya meliputi…', o: ['Lantai pulau, drive way, tiang kanopi, lampu', 'Isi tangki pendam', 'Mesin kendaraan pelanggan', 'Server kantor'], a: 0, p: 'Lantai pulau, drive way, laci, tiang kanopi, lampu.' },
  { id: 'cs13', q: 'Merokok saat bekerja di area SPBU…', o: ['Boleh di dekat toilet', 'Dilarang', 'Boleh saat sepi', 'Boleh di bawah kanopi'], a: 1, p: 'Larangan merokok berlaku di seluruh area SPBU.' },
  { id: 'cs14', q: 'Melihat tumpahan BBM dalam jumlah besar…', o: ['Disiram air', 'Jauhkan orang & sumber api, segera lapor kepala shift/security', 'Disapu ke selokan', 'Ditutup plastik dan ditinggal'], a: 1, p: 'Amankan area, jauhkan api, laporkan segera.' },
  { id: 'cs15', q: 'Absensi personil dilakukan…', o: ['Dari HP sendiri di dalam area SPBU', 'Dititipkan ke teman', 'Dari rumah', 'Tidak perlu'], a: 0, p: 'Absen dari HP & akun sendiri dengan GPS di area SPBU.' },
]

const ADMIN: Soal[] = [
  { id: 'ad1', q: 'Alur persetujuan petty cash yang benar…', o: ['Pengaju → Admin → ABH (bila di atas Rp200.000) → realisasi oleh Admin', 'Pengaju langsung belanja', 'ABH → Pengaju', 'Kasir menyetujui sendiri tanpa ABH'], a: 0, p: 'Menunggu Admin → (di atas Rp200.000: Menunggu ABH) → Disetujui → realisasi oleh Admin/Cashier.' },
  { id: 'ad2', q: 'Target settlement petty cash adalah…', o: ['Kurang dari 1 hari', '1 bulan', 'Akhir tahun', 'Tidak ada target'], a: 0, p: 'Settlement ≤ 1 hari.' },
  { id: 'ad3', q: 'Realisasi petty cash wajib dilampiri…', o: ['Nota/bukti pembayaran dan akun COA', 'Foto selfie', 'Tanda tangan pelanggan', 'Tidak perlu lampiran'], a: 0, p: 'Nota dan akun COA wajib untuk pertanggungjawaban.' },
  { id: 'ad4', q: 'Cara mengecek keaslian uang kertas…', o: ['Dilihat, diraba, diterawang (3D)', 'Dicium', 'Ditimbang', 'Dilipat'], a: 0, p: 'Metode 3D: dilihat, diraba, diterawang.' },
  { id: 'ad5', q: 'Terdapat selisih kas saat closing…', o: ['Ditutup dengan uang pribadi tanpa laporan', 'Dicatat dan dilaporkan sesuai kenyataan', 'Diabaikan', 'Dibagi ke operator'], a: 1, p: 'Selisih dicatat apa adanya agar dapat ditelusuri.' },
  { id: 'ad6', q: 'Laporan Stock Opname (BA bulanan) dibuat…', o: ['Setiap bulan', 'Setiap tahun', 'Bila diminta auditor saja', 'Setiap jam'], a: 0, p: 'Stock opname / BA laporan bulanan dibuat tiap bulan.' },
  { id: 'ad7', q: 'Penjualan bersih per nozzle dihitung dari…', o: ['Selisih totalisator dikurangi pump test', 'Jumlah pelanggan', 'Uang setoran saja', 'Perkiraan operator'], a: 0, p: 'Penjualan bersih = totalisator akhir − awal − pump test.' },
  { id: 'ad8', q: 'Uang setoran disimpan…', o: ['Di laci terbuka', 'Di brankas/tempat aman dengan akses terbatas', 'Dibawa pulang', 'Di meja operator'], a: 1, p: 'Simpan di brankas dengan akses terbatas.' },
  { id: 'ad9', q: 'Dokumen SO/LO dicocokkan dengan…', o: ['Volume DO yang diterima di BA bongkaran', 'Jadwal shift', 'Daftar APAR', 'Absensi'], a: 0, p: 'SO/LO dan volume DO harus sesuai BA bongkaran.' },
  { id: 'ad10', q: 'Kata sandi akun HERMES…', o: ['Dibagikan ke rekan kerja', 'Dirahasiakan dan diganti setelah login pertama', 'Ditulis di dinding kantor', 'Sama untuk semua orang'], a: 1, p: 'Setiap akun pribadi; ganti sandi awal di Profil.' },
  { id: 'ad11', q: 'Voucher realisasi petty cash diterbitkan oleh…', o: ['Admin/Cashier', 'Security', 'Supir MT', 'Pelanggan'], a: 0, p: 'Realisasi & voucher oleh Admin/Cashier.' },
  { id: 'ad12', q: 'Pengajuan petty cash ditolak harus…', o: ['Tanpa alasan', 'Disertai alasan yang jelas', 'Dihapus diam-diam', 'Disetujui saja'], a: 1, p: 'Penolakan disertai alasan agar pengaju dapat memperbaiki.' },
  { id: 'ad13', q: 'Transaksi keuangan diinput…', o: ['Pada hari yang sama sesuai bukti', 'Akhir bulan dari ingatan', 'Bila sempat', 'Tidak perlu bukti'], a: 0, p: 'Input hari yang sama dengan bukti asli.' },
  { id: 'ad14', q: 'Menemukan indikasi kecurangan…', o: ['Diam', 'Melaporkan melalui WBS', 'Ikut menutupi', 'Menyebarkan di grup WA umum'], a: 1, p: 'Laporkan lewat WBS (rahasia).' },
  { id: 'ad15', q: 'Rekonsiliasi penjualan dilakukan dengan membandingkan…', o: ['Totalisator dengan setoran kasir', 'Jadwal shift dengan absensi', 'APAR dengan grounding', 'Plan dengan cuaca'], a: 0, p: 'Totalisator (volume × harga) dibandingkan setoran kasir.' },
]

const PENGAWAS: Soal[] = [
  { id: 'pg1', q: 'Target discharge loss pada KPI adalah…', o: ['≥ −0,5%', '≥ −5%', 'Tepat 0%', 'Tidak ada target'], a: 0, p: 'Discharge loss tidak boleh lebih buruk dari −0,5%.' },
  { id: 'pg2', q: 'Target SLA pengiriman (Gate out – MT datang) adalah…', o: ['≤ 8 jam', '≤ 24 jam', '≤ 3 hari', 'Tidak dihitung'], a: 0, p: 'SLA ≤ 8 jam.' },
  { id: 'pg3', q: 'Form operasional/perawatan diparaf oleh…', o: ['Pengawas', 'Pelanggan', 'Supir MT', 'Operator'], a: 0, p: 'Pengawas memparaf form operasional & housekeeping.' },
  { id: 'pg4', q: 'Masa berlaku tera metrologi nozzle sudah lewat. Tindakan…', o: ['Dibiarkan', 'Jadwalkan tera ulang dan tindak lanjuti', 'Hapus data nozzle', 'Ubah tanggal tera'], a: 1, p: 'Tera wajib berlaku; jadwalkan tera ulang.' },
  { id: 'pg5', q: 'Pengukuran grounding diulang setiap… dengan batas…', o: ['6 bulan, ≤ 5 Ω', '5 tahun, ≤ 50 Ω', '1 minggu, ≤ 500 Ω', 'Tidak perlu diukur'], a: 0, p: 'Ukur ulang tiap 6 bulan; nilai ≤ 5 Ω.' },
  { id: 'pg6', q: 'Plan pengiriman (MS2) sebaiknya dibuat…', o: ['Sebelum stok kritis; HERMES mengingatkan bila plan besok belum ada', 'Setelah stok habis', 'Sebulan sekali', 'Tidak perlu'], a: 0, p: 'Pengingat 06:00 bila plan besok belum dibuat.' },
  { id: 'pg7', q: 'Uji pasca penerimaan dilakukan dengan…', o: ['Sampel tangki pendam setelah bongkar selesai, density dibandingkan depot & bongkar', 'Sampel dari dispenser lain', 'Menebak density', 'Mengambil sampel sebelum bongkar'], a: 0, p: 'Setelah bongkar selesai; selisih dibandingkan depot & hasil bongkar.' },
  { id: 'pg8', q: 'Selisih totalisator digital vs manual melewati batas (5 L). Pengawas…', o: ['Mengabaikan', 'Memeriksa angka & foto, klarifikasi petugas', 'Mengubah angka agar sama', 'Menghapus laporan'], a: 1, p: 'Periksa foto & angka, klarifikasi, dan koreksi bila salah ketik.' },
  { id: 'pg9', q: 'Laporan bongkaran berstatus anomali…', o: ['Dihapus', 'Ditindaklanjuti dan ditandatangani pengawas/ABH', 'Dibiarkan', 'Diubah jadi selesai'], a: 1, p: 'Anomali butuh tindak lanjut dan tanda tangan pengawas/ABH.' },
  { id: 'pg10', q: 'Laporan stop penyaluran harus mencatat…', o: ['Jam mulai & selesai, alasan, nozzle/produk terdampak', 'Hanya nama pelapor', 'Cuaca', 'Tidak perlu dicatat'], a: 0, p: 'Durasi & alasan menentukan KPI lama stop penyaluran.' },
  { id: 'pg11', q: 'Target lama stop penyaluran adalah…', o: ['< 1 hari', '< 1 minggu', '< 1 bulan', 'Tidak ada'], a: 0, p: 'Target kurang dari 1 hari.' },
  { id: 'pg12', q: 'Titik lokasi & radius absensi diatur oleh…', o: ['Pengawas/ABH', 'Operator', 'Pelanggan', 'Supir MT'], a: 0, p: 'Pengaturan absensi oleh pengawas/ABH.' },
  { id: 'pg13', q: 'Jadwal shift bulanan dimasukkan dengan…', o: ['Unggah file Timeshift (.xlsx)', 'Foto papan tulis', 'Pesan WA', 'Tidak perlu jadwal'], a: 0, p: 'Unggah file Timeshift; personil dicocokkan otomatis.' },
  { id: 'pg14', q: 'Tanggal tank cleaning & kalibrasi tangki dicatat di…', o: ['Database tangki', 'Absensi', 'Petty cash', 'WBS'], a: 0, p: 'Per tangki di Database Tangki; tampil di Executive Summary.' },
  { id: 'pg15', q: 'Personil yang sudah tidak bekerja…', o: ['Dihapus dari anggota & daftar personil/jadwal', 'Akunnya dibiarkan aktif', 'Diberikan ke personil baru', 'Tetap dijadwalkan'], a: 0, p: 'Hapus dari anggota agar tidak bisa membuka data SPBU.' },
]

const KHUSUS: Partial<Record<Role, Soal[]>> = {
  operator: OPERATOR,
  kashift: KASHIFT,
  security: SECURITY,
  cs: CS,
  admin: ADMIN,
  pengawas: PENGAWAS,
}

/** 25 soal untuk peran (10 umum + 15 khusus); null untuk ABH. */
export function soalUntuk(role: Role): Soal[] | null {
  const k = KHUSUS[role]
  return k ? [...UMUM, ...k] : null
}
export const soalById = (id: string) => [...UMUM, ...Object.values(KHUSUS).flat()].find((s) => s!.id === id) ?? null

/** Acak urutan (Fisher–Yates). */
export function acak<T>(xs: T[]): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export interface JawabanAsesmen {
  id: string
  /** Urutan pilihan yang ditampilkan (indeks asli). */
  urut: number[]
  /** Indeks asli pilihan yang dijawab; null = tidak dijawab. */
  pilih: number | null
}

export interface AsesmenData {
  nama: string
  role: Role
  jabatan: string
  jawaban: JawabanAsesmen[]
  benar: number
  total: number
  skor: number
  lulus: boolean
  mulai: string
  selesai: string
}

export interface AsesmenRecord {
  id: string
  bulan: string
  userId: string
  data: AsesmenData
  createdAt: number
}

export function nilaiAsesmen(jawaban: JawabanAsesmen[]) {
  const benar = jawaban.filter((j) => j.pilih !== null && soalById(j.id)?.a === j.pilih).length
  const total = jawaban.length
  const skor = total ? Math.round((benar / total) * 100) : 0
  return { benar, total, skor, lulus: skor >= NILAI_LULUS }
}

// ---------- 360 feedback ----------

export const KOMPETENSI = [
  ['disiplin', 'Disiplin & ketepatan waktu'],
  ['kerjasama', 'Kerja sama tim'],
  ['pelayanan', 'Pelayanan pelanggan (3S)'],
  ['sop', 'Kepatuhan SOP & keselamatan'],
  ['jujur', 'Tanggung jawab & kejujuran'],
  ['komunikasi', 'Komunikasi'],
] as const
export type KunciKompetensi = (typeof KOMPETENSI)[number][0]

export type Hubungan = 'atasan' | 'rekan' | 'bawahan'
const LEVEL: Partial<Record<Role, number>> = { operator: 1, cs: 1, security: 1, admin: 1, kashift: 2, pengawas: 3, abh: 4 }
/** Hubungan penilai terhadap yang dinilai: "atasan" = yang dinilai adalah atasan penilai. */
export function hubungan(penilai: Role, dinilai: Role): Hubungan {
  const a = LEVEL[penilai] ?? 1
  const b = LEVEL[dinilai] ?? 1
  return b > a ? 'atasan' : b < a ? 'bawahan' : 'rekan'
}
export const LABEL_HUBUNGAN: Record<Hubungan, string> = { atasan: 'Atasan', rekan: 'Rekan', bawahan: 'Bawahan' }

/** Minimal jumlah penilai sebelum rata-rata ditampilkan ke yang dinilai (menjaga anonimitas). */
export const MIN_PENILAI = 2

export interface FeedbackInput {
  bulan: string
  dinilai: string
  hubungan: Hubungan
  skor: Record<KunciKompetensi, number>
  komentar: string
}

export interface RekapFeedback {
  dinilai: string
  n: number
  rata: Partial<Record<KunciKompetensi, number>>
  rataTotal: number | null
  komentar: string[]
}

/** Rekap rata-rata (mode lokal; di server dihitung bbm_feedback_rekap). */
export function rekapLokal(rows: FeedbackInput[]): RekapFeedback[] {
  const per = new Map<string, FeedbackInput[]>()
  for (const r of rows) per.set(r.dinilai, [...(per.get(r.dinilai) ?? []), r])
  return [...per].map(([dinilai, xs]) => {
    const rata: Partial<Record<KunciKompetensi, number>> = {}
    for (const [k] of KOMPETENSI) {
      const v = xs.map((x) => x.skor[k]).filter((n) => n >= 1 && n <= 5)
      if (v.length) rata[k] = Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100
    }
    const vals = Object.values(rata)
    return { dinilai, n: xs.length, rata, rataTotal: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : null, komentar: xs.map((x) => x.komentar.trim()).filter(Boolean) }
  })
}
