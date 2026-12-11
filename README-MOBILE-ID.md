# Personal AI Assistant — Android & iOS

Proyek mobile berbasis Capacitor 8 dengan antarmuka React asli, Firebase Auth/Firestore, backend Express, Gemini dan WebSocket. Package Android: `com.personalai.assistant`. Seluruh 13 menu asli tetap ada. Antarmuka ponsel ditambah navigasi bawah, safe area, ikon aplikasi dari aset asli dan tombol kembali Android. Aplikasi native memuat frontend lokal, tidak sekadar membuka situs di browser.

Untuk Android, gunakan JDK 21, Android SDK Platform 36 dan Node 24. Lihat [DEPLOY-ANDROID-ID.md](DEPLOY-ANDROID-ID.md) untuk backend mandiri, build lokal, dan pengujian perangkat.

## 1. Backend (wajib untuk AI dan sinkronisasi)

1. Ekstrak ZIP, buka terminal pada folder yang berisi `package.json`, lalu `npm ci`.
2. Deploy Express pada host Node yang mendukung HTTPS dan upgrade WebSocket `/ws` dan `/ws/live` (misalnya Render). Build web dengan `npm run build`; start produksi dengan `NODE_ENV=production npm run start`. Atur environment server `GEMINI_API_KEY`, `APP_URL` (origin HTTPS backend) dan `FIREBASE_SERVICE_ACCOUNT_JSON` (service account server, atau ADC pada host Google Cloud), dan kredensial integrasi resmi yang diperlukan. Untuk pengembangan `npm run dev` tetap tersedia.
3. Aktifkan Google sign-in dan API Gmail/Calendar di Google Cloud/Firebase; deploy `firestore.rules` ke database yang tercantum di `firebase-applet-config.json`. OAuth consent screen, test users dan verifikasi scope harus sesuai. Firebase API key web adalah konfigurasi klien, bukan kunci Gemini. Jika API key dibatasi oleh referrer, sesuaikan batasan agar mobile JS SDK berfungsi.
4. Pastikan `https://HOST/api/health` memberi JSON `{ "ok": true, ... }`. Set `WEBHOOK_SHARED_SECRET` untuk produksi dan konfigurasi pengirim webhook; endpoint dinonaktifkan apabila secret belum diatur. Jangan menggunakan layanan webhook untuk data yang belum memiliki otorisasi pemilik akun.
5. Isi **Pengaturan → URL Backend HTTPS** di aplikasi atau set `VITE_API_BASE_URL=https://HOST` sebelum build. Jangan masukkan token rahasia ke variabel `VITE_*`. CORS sudah mengizinkan origin WebView default Android/iOS. Jika hostname WebView diubah, sesuaikan CORS server.

## 2. Android — APK / AAB

Persyaratan: Android SDK Platform 36, JDK 21, dan Node 24. Android Studio opsional.

- Gunakan keystore debug yang telah disiapkan dan cocokkan fingerprint dengan `ANDROID-FINGERPRINTS.txt`.
- Ambil SHA-1/SHA-256 melalui `keytool -list -v -keystore "$HOME/.android/debug.keystore" -alias androiddebugkey -storepass android`.
- Di Firebase Console daftarkan Android app `com.personalai.assistant` dalam project yang sama dengan konfigurasi web, tambahkan fingerprint, aktifkan Google Sign-In dan simpan file terbaru `google-services.json` ke `mobile-config/`.

```sh
npm run mobile:android
npm run mobile:open:android
```

Pilih emulator atau HP Android dengan USB debugging. Klik Run di Android Studio. Untuk menghasilkan APK debug, dari folder `android` jalankan `./gradlew assembleDebug` (macOS/Linux) atau `gradlew.bat assembleDebug` (Windows). Hasil: `android/app/build/outputs/apk/debug/app-debug.apk`. Untuk AAB distribusi gunakan Android Studio > Build > Generate Signed Bundle / APK, simpan signing key sendiri, dan tambahkan fingerprint sertifikat distribusi Google Play ke Firebase.

## 3. iOS — iPhone / TestFlight / App Store

Persyaratan: macOS, Xcode yang kompatibel Capacitor 8, CocoaPods dan Node 22+. Akun Apple Developer/signing diperlukan untuk distribusi TestFlight dan App Store.

1. Daftarkan iOS app `com.personalai.assistant` pada Firebase project yang sama dan simpan `GoogleService-Info.plist` ke `mobile-config/`.
2. Jalankan:

```sh
npm run mobile:ios
npm run mobile:open:ios
```

3. Di Xcode, tambahkan `ios/App/App/GoogleService-Info.plist` ke project (Add Files to App, Target Membership App, pastikan masuk Copy Bundle Resources). Verifikasi URL Types memuat `REVERSED_CLIENT_ID` dari file konfigurasi. Jika konfigurasi native Firebase belum otomatis diinisialisasi, ikuti panduan Firebase/plugin di bawah. Pastikan `CapacitorFirebaseAuthentication/Google` terpasang di Podfile dan `pod install` berhasil.
4. Pilih Team di Signing & Capabilities, iPhone/simulator yang sesuai, kemudian Run. Untuk IPA/ distribusi: Product > Archive > Distribute App. Review App Store dapat memerlukan pengaturan privasi, penghapusan akun, atau opsi login tambahan tergantung kasus penggunaan.

## 4. Setelah perubahan source

Jalankan `npm run mobile:android` atau `npm run mobile:ios` lagi. Script membangun ulang web dan melakukan sync tanpa menghapus proyek native yang sudah ada. Konfigurasi aplikasi native jangan disimpan ke publik jika tidak diperlukan. Jika pindah Firebase project, sesuaikan config web dan backend dengan project baru.

## 5. Batasan & pengujian

- Login Google native menggunakan kredensial dari plugin, lalu meneruskannya ke Firebase JS SDK agar Firestore tetap bekerja. Scope Gmail dan Calendar diminta; izin, akses token dan kebijakan Google menentukan apakah sinkronisasi bekerja. Token Google hanya disimpan di memori seperti aplikasi asal, sehingga dapat perlu login ulang. Pastikan memilih akun yang sama ketika memperbarui izin.
- AI Chat, Voice Live, TTS dan integrasi bergantung pada server serta kredensial yang valid. Izin mikrofon ditambahkan, tetapi audio harus diuji di WebView Android dan iOS fisik.
- Smart Notifications dan Call Reminder pada source asli berbasis WebSocket dan timer saat aplikasi aktif. Paket ini sudah memiliki source registrasi FCM Android dan pengiriman push untuk webhook inbound; belum teruji. Tidak ada native background scheduler atau akses pesan pribadi WhatsApp/LINE. Panggilan Twilio memerlukan konfigurasi asli. Tidak menjanjikan reminder saat aplikasi ditutup.
- Test sebelum distribusi: Google login/logout dan relaunch, Firestore data isolation, chat AI, mikrofon, voice WebSocket, Gmail/Calendar consent, semua 13 menu, rotasi layar, Android back, safe-area, koneksi putus/sambung dan izin ditolak. Periksa webhook secret dan aturan Firestore sebelum production.
- Manifest web ikut ditambahkan; apabila web sudah di-host lewat HTTPS, browser yang mendukung dapat menambahkan shortcut ke home screen. Ini bukan pengganti APK/IPA dan tidak memberi kemampuan offline.

Referensi resmi: https://capacitorjs.com/docs/v8/getting-started/environment-setup ; https://github.com/capawesome-team/capacitor-firebase/blob/main/packages/authentication/docs/firebase-setup.md ; https://github.com/capawesome-team/capacitor-firebase/blob/main/packages/authentication/docs/setup-google.md ; https://github.com/capawesome-team/capacitor-firebase/blob/main/packages/authentication/docs/firebase-js-sdk.md . Pilih dokumentasi yang cocok dengan major version plugin yang terpasang.


## Pembaruan tambahan (11 Des 2026)

- Tampilan layar Voice AI dirapikan agar tombol **Jeda Mikrofon** dan **Stop Bicara** tetap dekat dengan orb dan mudah ditekan di layar HP.
- Ditambahkan source push Android melalui Capacitor + Firebase Cloud Messaging. Jalur iOS belum lengkap (perlu FCM token iOS dan APNs).
- Backend kini menyediakan endpoint penyimpanan push token (`/api/mobile/push-token`) dan mencoba mengirim push notification saat ada pesan masuk dari webhook resmi.
- Untuk iOS, capability **Push Notifications** dan **Background Modes > Remote notifications** masih perlu diaktifkan di Xcode saat build final.
