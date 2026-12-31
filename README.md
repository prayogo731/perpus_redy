# Pustaka Digital

## Cara menjalankan
1. Buat project di https://supabase.com.
2. SQL Editor: tempel seluruh isi `database.sql`, lalu Run.
3. Project Settings > API Keys: salin Project URL dan publishable (atau anon) key ke `config.js`.
4. Buka folder ini di VS Code, pasang ekstensi Live Server, klik kanan `index.html` > Open with Live Server.
5. Authentication > URL Configuration: isi Site URL dan Redirect URL dengan alamat Live Server (mis. http://127.0.0.1:5500/index.html).
   Untuk uji lokal, "Confirm email" boleh dimatikan di pengaturan provider Email.

## Membuat admin
Daftar lewat website, lalu jalankan di SQL Editor:

    update public.profiles set role = 'admin' where email = 'email-anda@contoh.com';

Muat ulang halaman; menu **Admin** akan muncul.

## Daftar uji
- Tamu: lihat koleksi, cari, filter, detail.
- Pengguna: daftar, masuk, favorit, baca, unduh, lihat riwayat, ubah nama, logout.
- Admin: tambah (dengan cover dan PDF), edit, hapus buku.
- Keamanan: akun biasa membuka #admin akan dialihkan, dan RLS menolak perubahan buku.

## Catatan
- Data contoh memakai PDF uji dari w3.org. Unduhan file luar bisa terbuka di tab baru; PDF yang Anda upload akan terunduh langsung.
- Jangan pernah menaruh secret / service_role key di frontend.
