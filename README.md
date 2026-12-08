# Web Pelanggan Suko

Proyek mandiri untuk halaman pemesanan pelanggan. Kode dashboard/admin tidak disertakan.

## Menjalankan secara lokal

1. Salin `.env.example` menjadi `.env.local`.
2. Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` dari pengaturan API Supabase.
3. Jalankan `npm install`.
4. Jalankan `npm run dev`.
5. Buka alamat yang ditampilkan Vite. Tanpa kredensial Supabase, halaman menjalankan katalog demo dan checkout simulasi. Setelah Supabase dikonfigurasi, halaman memuat menu penjual bawaan.

Untuk membuka penjual tertentu, gunakan parameter `?menu=<ID_PENJUAL>`.

Contoh menu bawaan/demo: `http://localhost:5175/`

Contoh penjual lain: `http://localhost:5175/?menu=ID_PENJUAL`

Jangan masukkan Supabase service-role key atau Midtrans server key ke dalam variabel `VITE_`. Halaman ini memakai RPC dan Edge Functions yang sudah dikonfigurasi pada proyek Supabase.
