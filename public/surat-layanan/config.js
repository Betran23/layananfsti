// Data tetap penandatangan & pemetaan prodi -> jurusan.
// Ubah di sini sekali, semua surat ikut berubah.
module.exports = {
  pejabat: {
    nama: 'Irma Fitria, S.Si., M.Si.',
    nip: '199303232022032016',
    pangkat: 'Penata, III/c',
    jabatan: 'Wakil Dekan Bidang Akademik dan Kemahasiswaan',
    jabatanEn: 'Vice Dean for Academic and Student Affairs',
  },
  // Dipakai pada paragraf pembuka Surat Permohonan Magang / Kerja Praktik.
  // Tambahkan prodi lain di sini, atau kirim `jurusanSurat` & `jurusanSingkat` langsung di data.
  jurusan: {
    'Sistem Informasi': { nama: 'Teknik Elektro, Informatika dan Bisnis', singkat: 'JTEIB' },
    'Fisika':           { nama: 'Sains dan Analitika Data',               singkat: 'JSAD'  },
  },
};
