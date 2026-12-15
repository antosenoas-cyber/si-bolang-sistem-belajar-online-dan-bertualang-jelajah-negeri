import React from 'react';

interface MascotAvatarProps {
  imageUrl?: string;
  alt?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-10 h-10',
  md: 'w-14 h-14',
  lg: 'w-24 h-24',
  xl: 'w-32 h-32 md:w-36 md:h-36',
};

export const MascotAvatar: React.FC<MascotAvatarProps> = ({
  imageUrl,
  alt = 'Ikon Si Bolang',
  size = 'lg',
  className = '',
}) => {
  const dim = SIZE_CLASSES[size];

  return (
    <div
      className={`relative rounded-full overflow-hidden shrink-0 border-4 border-[#6F4528] bg-gradient-to-b from-[#FFF3DA] to-[#E8C58E] shadow-[0_6px_0_#3A2213,0_12px_20px_rgba(43,24,16,0.22)] ${dim} ${className}`}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : (
        /* Cute 3D-inspired Pixar-style Indonesian explorer bubblehead SVG */
        <svg viewBox="0 0 120 120" className="w-full h-full" aria-label={alt}>
          <defs>
            <radialGradient id="bolangBg" cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFEAC2" />
              <stop offset="100%" stopColor="#D69E5C" />
            </radialGradient>
            <radialGradient id="skinTone" cx="45%" cy="35%" r="60%">
              <stop offset="0%" stopColor="#F8C89B" />
              <stop offset="100%" stopColor="#D9945E" />
            </radialGradient>
            <linearGradient id="hatGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#8B5A33" />
              <stop offset="100%" stopColor="#4A2E1B" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r="60" fill="url(#bolangBg)" />
          {/* Backpack straps & shirt */}
          <path d="M24 120 C26 92 94 92 96 120 Z" fill="#2E9D5B" />
          <path d="M40 94 L40 120 M80 94 L80 120" stroke="#6F4528" strokeWidth="6" strokeLinecap="round" />
          {/* Merah Putih neckerchief */}
          <path d="M44 90 Q60 104 76 90 L66 105 L54 105 Z" fill="#E53935" />
          <path d="M52 96 Q60 101 68 96 L64 103 L56 103 Z" fill="#FFFFFF" />
          {/* Ears */}
          <circle cx="27" cy="64" r="8" fill="#DC9B67" />
          <circle cx="93" cy="64" r="8" fill="#DC9B67" />
          {/* Big Bubblehead Face */}
          <ellipse cx="60" cy="63" rx="32" ry="30" fill="url(#skinTone)" />
          {/* Hair peeks */}
          <path d="M30 50 Q45 34 60 37 Q75 34 90 50 Q78 40 60 41 Q42 40 30 50 Z" fill="#2B1810" />
          {/* Big expressive eyes */}
          <ellipse cx="47" cy="62" rx="6.5" ry="7.5" fill="#FFFFFF" />
          <ellipse cx="73" cy="62" rx="6.5" ry="7.5" fill="#FFFFFF" />
          <circle cx="48" cy="62" r="4.2" fill="#2B1810" />
          <circle cx="72" cy="62" r="4.2" fill="#2B1810" />
          <circle cx="49.5" cy="60" r="1.6" fill="#FFFFFF" />
          <circle cx="73.5" cy="60" r="1.6" fill="#FFFFFF" />
          {/* Rosy cheeks */}
          <ellipse cx="37" cy="70" rx="5" ry="3" fill="#F08080" opacity="0.45" />
          <ellipse cx="83" cy="70" rx="5" ry="3" fill="#F08080" opacity="0.45" />
          {/* Cheerful smile */}
          <path d="M49 74 Q60 85 71 74" fill="none" stroke="#5A2A14" strokeWidth="3.2" strokeLinecap="round" />
          {/* Explorer Hat */}
          <path d="M26 42 Q60 14 94 42 Z" fill="url(#hatGrad)" />
          <ellipse cx="60" cy="43" rx="41" ry="8" fill="#6F4528" stroke="#3A2213" strokeWidth="2" />
          {/* Nusantara badge on hat */}
          <circle cx="60" cy="30" r="6" fill="#FBBF24" stroke="#4A2E1B" strokeWidth="1.5" />
          <path d="M60 26 L61.3 28.8 L64.3 29.2 L62.1 31.3 L62.6 34.2 L60 32.8 L57.4 34.2 L57.9 31.3 L55.7 29.2 L58.7 28.8 Z" fill="#4A2E1B" />
        </svg>
      )}
      <div className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-inset ring-white/40" />
    </div>
  );
};

interface StudentAvatarBadgeProps {
  name: string;
  avatarUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  ringColor?: string;
}

const BADGE_SIZE = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-sm',
  md: 'w-12 h-12 text-base',
  lg: 'w-16 h-16 text-xl',
};

export const StudentAvatarBadge: React.FC<StudentAvatarBadgeProps> = ({
  name,
  avatarUrl,
  size = 'sm',
  ringColor = 'border-[#6F4528]',
}) => {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || 'SB';

  return (
    <div
      className={`rounded-full overflow-hidden shrink-0 border-2 ${ringColor} bg-gradient-to-br from-[#FBBF24] to-[#B47E50] text-[#2B1810] font-display font-bold flex items-center justify-center shadow-sm ${BADGE_SIZE[size]}`}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
};
