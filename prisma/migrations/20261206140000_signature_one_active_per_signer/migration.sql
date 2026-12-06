-- Satu tanda tangan aktif per penanda tangan (NIP).
--
-- Sebelumnya tidak ada batasan ini: baris lama bisa tetap `is_active = true`
-- sehingga satu pejabat punya beberapa TTD aktif sekaligus, dan pengaturan
-- ukuran/posisi (PATCH) ikut mengenai semua baris itu.
--
-- Index parsial hanya berlaku untuk baris aktif; riwayat unggahan lama
-- (is_active = false) tetap tersimpan tanpa batas.

CREATE UNIQUE INDEX IF NOT EXISTS signatures_satu_aktif_per_penanda_tangan
  ON signatures (signer_nip)
  WHERE is_active = true AND signer_nip IS NOT NULL;
