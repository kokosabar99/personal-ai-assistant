import React from 'react';

interface HoloOrbProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  state?: 'idle' | 'listening' | 'thinking' | 'speaking' | 'offline';
  audioLevel?: number;
  className?: string;
}

export const HoloOrb: React.FC<HoloOrbProps> = ({
  size = 'md',
  state = 'idle',
  audioLevel = 0,
  className = '',
}) => {
  const dimensions =
    size === 'sm'
      ? 'w-10 h-10'
      : size === 'xl'
        ? 'w-60 h-60 sm:w-72 sm:h-72'
        : size === 'lg'
          ? 'w-44 h-44 sm:w-52 sm:h-52'
          : 'w-20 h-20';

  const coreInset =
    size === 'sm'
      ? 'inset-2'
      : size === 'xl'
        ? 'inset-9 sm:inset-11'
        : size === 'lg'
          ? 'inset-7'
          : 'inset-3.5';

  const isOffline = state === 'offline';
  const isBusy = state === 'thinking' || state === 'speaking' || state === 'listening';

  const ringColor =
    state === 'listening'
      ? 'border-[#2DD4BF]/75'
      : state === 'speaking'
        ? 'border-[#818CF8]/80'
        : isOffline
          ? 'border-[#475569]/40'
          : 'border-[#38BDF8]/60';

  const reactiveScale = isOffline ? 1 : 1 + Math.min(0.12, audioLevel * 0.16);

  return (
    <div
      className={`relative ${dimensions} flex items-center justify-center shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      {/* Ambient Radial Aura */}
      <div
        className={`absolute inset-0 rounded-full blur-2xl transition-all duration-150 ${
          isOffline
            ? 'bg-slate-600/10 opacity-30'
            : state === 'listening'
              ? 'bg-[#2DD4BF]/30 opacity-95'
              : state === 'speaking'
                ? 'bg-[#818CF8]/35 opacity-100'
                : 'bg-[#38BDF8]/25 opacity-85'
        }`}
        style={{ transform: `scale(${reactiveScale})` }}
      />

      {/* Outer Precision Orbital Ring */}
      <div
        className={`absolute inset-0 rounded-full border border-dashed ${ringColor} ${
          isOffline ? '' : 'animate-holo-cw'
        }`}
        style={{ animationDuration: isBusy ? '8s' : '20s' }}
      />

      {/* Middle Counter-Rotating Segmented Ring */}
      <svg
        viewBox="0 0 100 100"
        className={`absolute inset-1.5 w-[calc(100%-0.75rem)] h-[calc(100%-0.75rem)] ${
          isOffline ? 'opacity-30' : 'animate-holo-ccw'
        }`}
        style={{ animationDuration: isBusy ? '10s' : '26s' }}
      >
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke={state === 'listening' ? '#2DD4BF' : state === 'speaking' ? '#818CF8' : '#38BDF8'}
          strokeWidth="1.2"
          strokeOpacity="0.6"
          strokeDasharray="18 10 6 12"
        />
        <circle
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke="#BAE6FD"
          strokeWidth="0.8"
          strokeOpacity="0.32"
          strokeDasharray="4 8"
        />
      </svg>

      {/* Core Crystal Sphere */}
      <div
        className={`absolute ${coreInset} rounded-full overflow-hidden border border-[#7DD3FC]/55 shadow-[0_0_32px_rgba(56,189,248,0.4)] bg-gradient-to-br from-[#0EA5E9]/30 via-[#0F172A] to-[#6366F1]/30 transition-transform duration-150 ${
          isOffline ? 'grayscale opacity-50' : 'animate-holo-breathe'
        }`}
        style={!isOffline && audioLevel > 0.02 ? { transform: `scale(${reactiveScale})` } : undefined}
      >
        <img
          src="/src/assets/images/holo_ai_core_1796944632076.jpg"
          alt="Holographic AI Core"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover scale-110"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#040711]/45 via-transparent to-[#7DD3FC]/15" />
      </div>
    </div>
  );
};
