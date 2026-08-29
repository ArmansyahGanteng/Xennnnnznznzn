# XenzioChat — VPS Server

Aplikasi ini dijalankan langsung sebagai web server Node.js di VPS. UI, file frontend, dan struktur aplikasi tidak diubah. Konfigurasi khusus Netlify/Vercel sudah dihapus.

## Menjalankan di VPS

```bash
npm install
npm start
```

Server akan mendengarkan pada semua interface jaringan (`0.0.0.0`) dan menggunakan `PORT` dari environment. Jika `PORT` tidak diatur, port default adalah `8787`.

Akses aplikasi melalui IP publik atau domain VPS, misalnya `http://IP-VPS:8787`. Untuk domain HTTPS, gunakan reverse proxy seperti Nginx atau Caddy dan arahkan ke port aplikasi.

## Environment

Simpan API key dan konfigurasi provider di `.env`. Jangan membagikan file `.env` ke publik atau memasukkannya ke repository.
