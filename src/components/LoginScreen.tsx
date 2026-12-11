import React, { useState } from 'react';
import { ShieldCheck, Mic, CalendarClock, BellRing } from 'lucide-react';
import { HoloOrb } from './HoloOrb.tsx';

interface LoginScreenProps {
  onSignIn: () => Promise<void>;
  errorMessage: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onSignIn, errorMessage }) => {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    try {
      await onSignIn();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden holo-canvas flex items-center justify-center p-4 sm:p-8 lg:p-12">
      {/* Full-screen holographic architectural backdrop */}
      <img
        src="/src/assets/images/holo_command_backdrop_1796944632656.jpg"
        alt="Holographic Executive AI Command Backdrop"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-35"
      />
      <div
        className="absolute inset-0 bg-gradient-to-br from-[#040711]/92 via-[#040711]/78 to-[#071124]/92"
        aria-hidden="true"
      />
      <div className="absolute inset-0 holo-grid opacity-50 pointer-events-none" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 holo-panel-bright rounded-2xl overflow-hidden">
        <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-between gap-10">
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <HoloOrb size="md" state="idle" />
              <div>
                <h1 className="text-xl font-semibold tracking-tight holo-text-prism">
                  PERSONAL AI ASSISTANT
                </h1>
                <p className="text-xs text-[#94A3B8]">
                  Your Smart Digital Secretary · Holographic Executive Interface
                </p>
              </div>
            </div>

            <div className="space-y-4 pt-2">
              <h2 className="text-3xl sm:text-4xl font-semibold leading-tight text-[#F0F6FC]">
                Satu pusat kendali holografik untuk komunikasi, jadwal, dan pengingat harian Anda.
              </h2>
              <p className="text-sm sm:text-base text-[#94A3B8] leading-relaxed max-w-xl">
                Berkomunikasi lewat chat atau suara dalam Bahasa Indonesia dan Inggris, rangkum pesan penting dari Gmail &amp; saluran resmi, atur agenda kalender, hingga panggilan pengingat AI otomatis.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6 border-t border-[#38BDF8]/15">
            <div className="flex items-start gap-3">
              <Mic className="w-4 h-4 text-[#38BDF8] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-[#F0F6FC]">Voice &amp; Smart AI Call</p>
                <p className="text-xs text-[#94A3B8]">Interaksi suara natural &amp; panggilan pengingat terjadwal</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CalendarClock className="w-4 h-4 text-[#38BDF8] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-[#F0F6FC]">Gmail &amp; Calendar Sync</p>
                <p className="text-xs text-[#94A3B8]">Akses resmi berbasis izin untuk email &amp; agenda</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <BellRing className="w-4 h-4 text-[#38BDF8] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-[#F0F6FC]">Smart Triage &amp; Automation</p>
                <p className="text-xs text-[#94A3B8]">Deteksi pesan mendesak &amp; laporan harian otomatis</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-[#38BDF8] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-[#F0F6FC]">Zero-Trust Privacy</p>
                <p className="text-xs text-[#94A3B8]">Data terisolasi per akun dengan konfirmasi sebelum kirim</p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#050A17]/85 border-t lg:border-t-0 lg:border-l border-[#38BDF8]/20 p-8 sm:p-12 flex flex-col justify-center gap-6">
          <div className="space-y-2">
            <p className="text-xs text-[#38BDF8] font-medium">
              Private Executive Workspace
            </p>
            <h3 className="text-2xl font-semibold text-[#F0F6FC]">Sign in to continue</h3>
            <p className="text-sm text-[#94A3B8]">
              Masuk dengan akun Google Anda untuk mengaktifkan asisten pribadi holografik, sinkronisasi Gmail &amp; Calendar, dan memori terenkripsi.
            </p>
          </div>

          {errorMessage && (
            <div className="p-3.5 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/40 text-xs text-[#FCA5A5]">
              {errorMessage}
            </div>
          )}

          <button
            type="button"
            onClick={handleClick}
            disabled={loading}
            className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-lg bg-[#F8FAFC] text-[#040711] font-semibold text-sm hover:bg-[#E0F2FE] transition-colors disabled:opacity-60 cursor-pointer shadow-[0_0_24px_-6px_rgba(56,189,248,0.4)]"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            <span>{loading ? 'Connecting workspace...' : 'Sign in with Google'}</span>
          </button>

          <p className="text-xs text-[#64748B] leading-relaxed">
            Token akses Google disimpan sementara di memori sesi browser dan tidak pernah disimpan dalam bentuk kata sandi media sosial.
          </p>
        </div>
      </div>
    </div>
  );
};
