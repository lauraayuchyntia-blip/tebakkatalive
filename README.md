# Tebak Kata Live

## Build APK (GitHub Actions)
1. Buat repo baru di GitHub (sebaiknya private).
2. Ekstrak zip, upload SEMUA isi folder `TebakKataLive` ke root repo, termasuk folder tersembunyi `.github`.
   Lewat terminal:
   ```
   git init && git add . && git commit -m "init"
   git branch -M main
   git remote add origin https://github.com/USERNAME/REPO.git
   git push -u origin main
   ```
3. Buka tab **Actions** → run "Build APK" → unduh artifact **TebakKataLive-apk** → ekstrak → instal `app-debug.apk`.

Upload lewat browser HP kadang melewatkan folder `.github`. Kalau tab Actions kosong, buat file
`.github/workflows/build.yml` manual lewat "Add file → Create new file" lalu tempel isinya.

## Cara pakai
- Mulai live YouTube (publik / unlisted, chat aktif), salin link, tempel, tekan **Mulai Live**.
- Siarkan layar HP (screen share) atau pakai scrcpy + OBS di PC.
- Pengaturan tersembunyi: tahan nama Host 1 detik (suara, rasio 9:16, lewati kata, reset leaderboard).
- Mode tes: tombol di layar awal. Skor mode tes tidak disimpan.

## Ubah sendiri
- Daftar kata: `app/src/main/assets/words.js`
- Cooldown, bonus, durasi timer: bagian atas `app/src/main/assets/core.js`
- Tampilan: `app/src/main/assets/style.css`

## Catatan
- Live chat dibaca dari halaman web YouTube (InnerTube), bukan API resmi. Kalau YouTube mengubah
  strukturnya, yang perlu disesuaikan hanya `YouTubeParser.kt`.
- Poin: +1 tiap huruf kuning/hijau yang baru terungkap di babak itu, +15 untuk penebak kata.
- "Pemain aktif" = penonton yang menebak dalam 3 menit terakhir. Kalau makin ramai, sisa waktu
  dipotong ke durasi baru (tidak pernah ditambah di tengah babak).
- `keystore/debug.keystore` hanya untuk APK pribadi, jangan dipakai rilis ke Play Store.
