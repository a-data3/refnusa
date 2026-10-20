// One row per dataset in the datasets table; the order is the load order (prayer_times needs wilayah).
export const DATASETS = [
  ['holidays', 'Hari libur nasional dan cuti bersama (SKB 3 Menteri)'],
  ['wages_ump', 'Upah minimum provinsi (Kepgub per provinsi)'],
  ['wages_umk', 'Upah minimum kabupaten/kota'],
  ['wilayah', 'Kode wilayah administrasi (Kepmendagri, via cahyadsn/wilayah)'],
  ['postal_codes', 'Kode pos per kelurahan/desa, dihimpun dari data terbuka cahyadsn (GitHub) yang bersumber dari data Kemendagri/Pos Indonesia; belum diverifikasi ke dokumen resmi'],
  ['tax_pph21_ter', 'Tarif efektif rata-rata PPh 21 (PP 58/2023)'],
  ['tax_ptkp', 'Penghasilan tidak kena pajak (PMK 101/PMK.010/2016)'],
  ['prayer_times', 'Jadwal salat, dihitung (hisab), bukan feed resmi Kemenag'],
  ['plate_prefixes', 'Kode wilayah plat nomor kendaraan'],
  ['bank_codes', 'Sandi bank (OJK, daftar kantor pusat bank umum dan syariah, Juni 2026)'],
  ['fuel_prices', 'Harga jual eceran BBM bersubsidi dan penugasan (Kepmen ESDM 218.K/MG.01/MEM.M/2022)'],
  ['passport_fees', 'Tarif PNBP paspor dan visa kunjungan (PP 45/2024)'],
  ['kbli', 'Klasifikasi Baku Lapangan Usaha Indonesia 2020 (Peraturan BPS 2/2020)'],
  ['tax_rates', 'Tarif PPN, bea meterai dan cukai hasil tembakau (PMK 131/2024, UU 10/2020, PMK 97/2024)'],
  ['ojol_tariffs', 'Tarif ojek online per zona (KP 667/2022)'],
  ['zakat', 'Zakat fitrah dan nisab zakat penghasilan 2026 (SK BAZNAS 14 dan 15/2026)'],
  ['het_prices', 'HET beras (Keputusan Kepala Bapanas 299/2025) dan LPG 3 kg Jawa Timur (Kepgub 801/2024)'],
  ['food_prices', 'Harga pangan pokok per provinsi, PIHPS Nasional (Bank Indonesia): 10 kelompok dan 21 komoditas, pasar tradisional dan modern, hari terbaru; deret bulanan sejak Mei 2017'],
  ['bpjs_rates', 'Iuran BPJS Ketenagakerjaan dan BPJS Kesehatan (PP 44, 45, 46/2015; PP 6/2025; Perpres 64/2020)'],
  ['stats', 'Statistik wilayah BPS: pengangguran, kemiskinan, IPM, upah, penduduk, PDRB per kapita, harapan hidup, inflasi dan IHK'],
  ['faostat_idn', 'FAOSTAT Indonesia: indikator ketahanan pangan dan neraca pangan (FAO, metodologi FAO)']
];
