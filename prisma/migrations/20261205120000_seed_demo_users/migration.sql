-- Akun demo internal (tendik + pimpinan). Password: demo1234
-- Idempoten: aman dijalankan ulang, tidak menimpa akun yang sudah ada.
INSERT INTO "users" ("id", "email", "name", "role", "nip", "password_hash", "created_at", "updated_at")
VALUES
  (gen_random_uuid(), 'desy.tendik@fsti.itk.ac.id', 'Desy Ratnasari', 'tendik', NULL,
   '$2b$10$wLnTFrCt.vrS2jhzg0OlyO9XTa2f/wysMEnx/RT1zeFkhEkYFfWUG', now(), now()),
  (gen_random_uuid(), 'dekan@fsti.itk.ac.id', 'Adi Mahmud Jaya Marindra, S.T., M.Eng., Ph.D.', 'pimpinan',
   '198506152014041001', '$2b$10$wLnTFrCt.vrS2jhzg0OlyO9XTa2f/wysMEnx/RT1zeFkhEkYFfWUG', now(), now()),
  (gen_random_uuid(), 'wd1.akademik@fsti.itk.ac.id', 'Irma Fitria, S.Si., M.Si.', 'pimpinan',
   '199303232022032016', '$2b$10$wLnTFrCt.vrS2jhzg0OlyO9XTa2f/wysMEnx/RT1zeFkhEkYFfWUG', now(), now())
ON CONFLICT ("email") DO NOTHING;
