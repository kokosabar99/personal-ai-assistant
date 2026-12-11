# Personal AI Assistant

## Backend mandiri

Gunakan satu server Linux yang sudah Anda miliki agar tidak menambah biaya hosting. Backend Express memakai HTTPS dan WebSocket melalui Caddy. Firebase tetap menyediakan autentikasi, Firestore, dan FCM. Gemini diakses dari server sebagai API. Biaya dan kuota Firebase, Gemini, atau integrasi lain mengikuti akun masing-masing.

1. Arahkan DNS domain atau subdomain ke server dan buka port 80 dan 443.
2. Salin `.env.example` menjadi `.env`. Isi `ASSISTANT_DOMAIN` dengan nama host polos, `GEMINI_API_KEY` dengan kunci API, dan `FIREBASE_SERVICE_ACCOUNT_JSON` dengan JSON service account satu baris yang dibungkus tanda petik tunggal. Gunakan service account dari proyek Firebase yang sama. Jika perlu menerima webhook, isi `WEBHOOK_SHARED_SECRET` dengan nilai acak. Batasi akses file dengan `chmod 600 .env`.
3. Dari folder proyek jalankan `docker compose up -d --build`. Caddy mengurus sertifikat TLS dan meneruskan WebSocket.
4. Buka `https://DOMAIN/api/health` dan periksa respon `{"ok":true}`. Di aplikasi Android, isi alamat `https://DOMAIN` di **Pengaturan → URL Backend HTTPS**. Memasukkan URL ini tidak memerlukan instal APK ulang.
5. Jika menggunakan model AI khusus, ubah konfigurasi model di server sesuai akses akun. Jangan letakkan service account dan kunci Gemini dalam APK.

Alternatif hosting rentang biaya rendah adalah konfigurasi Render di `render.yaml`. Paket gratis dapat tidur saat idle sehingga koneksi Voice AI dan notifikasi bisa tertunda.

## Build ulang Android secara lokal

Gunakan Node.js 24, JDK 21 dan Android SDK Platform 36. Jalankan `npm ci` lalu `npm run mobile:android`. Secara opsional isi `VITE_API_BASE_URL` dengan alamat backend HTTPS sebelum build.

Untuk memperbarui APK yang memakai sertifikat lama, isi variabel lingkungan `ASSISTANT_ANDROID_KEYSTORE` dengan path absolut ke keystore debug lama, atau pasang keystore tersebut sebagai `~/.android/debug.keystore`. Cocokkan fingerprint dengan `ANDROID-FINGERPRINTS.txt`. Jangan sertakan keystore dalam paket proyek. Konfigurasi Google untuk `com.personalai.assistant` sudah ada di `mobile-config/google-services.json`. Lanjutkan dengan `cd android` dan `./gradlew assembleDebug testDebugUnitTest` (Windows `gradlew.bat assembleDebug testDebugUnitTest`). APK berada di `android/app/build/outputs/apk/debug/app-debug.apk`.

## Pengujian end-to-end

- Buka APK di Android 7.0 atau lebih baru dengan Google Play Services. Masuk dengan akun Google yang diizinkan dalam konfigurasi OAuth dan periksa bahwa profil Firestore terbuka.
- Atur URL backend. Di Voice AI, uji Aktifkan, Jeda dan Lanjutkan mikrofon, serta Stop Bicara saat asisten berbicara.
- Izinkan notifikasi. Setelah perangkat sempat mendaftarkan token ke backend, keluar ke layar Home dan hapus aplikasi dari daftar aplikasi terbaru. Kirim pesan pengujian menggunakan webhook inbound backend dengan `X-Webhook-Secret` dan JSON berisi `targetUid`, `senderName`, `subject`, dan `body`. Pastikan notifikasi muncul dan bisa diketuk. Uji Force stop secara terpisah karena Android dapat menahan pengiriman sampai aplikasi dibuka kembali.
- Push latar belakang di source berlaku untuk pesan webhook inbound. Reminder terjadwal dan penyimpanan otomatis pesan webhook ke inbox ketika aplikasi tertutup belum tersedia dalam source awal.
