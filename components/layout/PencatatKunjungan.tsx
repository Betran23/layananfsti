'use client';

import { useEffect } from 'react';

const KUNCI_SESI = 'fsti-kunjungan-tercatat';

/**
 * Mencatat satu kunjungan per sesi browser ke /api/kunjungan.
 * Tidak menampilkan apa pun; angka kunjungan dilihat admin di dashboard.
 */
export default function PencatatKunjungan() {
  useEffect(() => {
    let sudahTercatat = false;
    try {
      sudahTercatat = sessionStorage.getItem(KUNCI_SESI) === '1';
    } catch {}

    if (sudahTercatat) return;

    fetch('/api/kunjungan', { method: 'POST' })
      .then((res) => res.json())
      .then((json) => {
        if (json.ok) {
          try {
            sessionStorage.setItem(KUNCI_SESI, '1');
          } catch {}
        }
      })
      .catch(() => {
        /* pencatatan bersifat best-effort; abaikan kegagalan */
      });
  }, []);

  return null;
}
