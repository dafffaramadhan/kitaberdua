# Kita Berdua

Web app buat tracking berdua: target berat badan, pola makan, persiapan nikah (checklist, budget, tabungan), dan aktivitas harian.

## Pasang di iPhone
1. Buka link GitHub Pages repo ini di **Safari**.
2. Tap tombol **Bagikan**, lalu pilih **Tambah ke Layar Utama**.
3. Buka dari ikon "Kita Berdua", app tampil layar penuh dan tetap bisa dipakai tanpa internet.

## Data
Semua data disimpan di perangkat (localStorage browser), nggak dikirim ke server mana pun. Tap catatan mana pun buat edit. Pakai **Setelan → Cadangkan data** buat bikin cadangan.

## Sync berdua (opsional)
1. Bikin project gratis di [Supabase](https://supabase.com) (region Singapore).
2. Jalankan isi `supabase.sql` di SQL Editor.
3. Matikan *Confirm email* di Authentication → Providers → Email.
4. Isi `config.js` dengan Project URL dan **anon/publishable key** (jangan pernah service_role/secret).
5. Di app: tap status di Beranda → daftar → *Bikin kode undangan* → kirim ke pasangan → pasangan daftar dan tap *Gabung*.
