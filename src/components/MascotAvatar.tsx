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

interface ProvinceGuideAvatarProps {
  name: string;
  avatarUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const GUIDE_SIZE = {
  xs: 'w-8 h-8',
  sm: 'w-11 h-11',
  md: 'w-16 h-16',
  lg: 'w-20 h-20 md:w-24 md:h-24',
};

export const ProvinceGuideAvatar: React.FC<ProvinceGuideAvatarProps> = ({
  name,
  avatarUrl,
  size = 'md',
  className = '',
}) => {
  return (
    <div
      className={`relative rounded-full overflow-hidden shrink-0 border-3 border-[#4A2E1B] bg-gradient-to-b from-[#FEF3C7] to-[#E5B873] shadow-[0_4px_0_#3A2213,0_8px_16px_rgba(43,24,16,0.18)] ${GUIDE_SIZE[size]} ${className}`}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={`Sahabat Pemandu ${name}`}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : (
        <svg
          viewBox="0 0 120 120"
          className="w-full h-full"
          aria-label={`Sahabat Pemandu ${name}`}
        >
          <defs>
            <radialGradient id="guideBg" cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#E6F9EE" />
              <stop offset="100%" stopColor="#9EDBB6" />
            </radialGradient>
            <radialGradient id="guideSkin" cx="45%" cy="35%" r="60%">
              <stop offset="0%" stopColor="#F5C396" />
              <stop offset="100%" stopColor="#D38C57" />
            </radialGradient>
          </defs>
          <circle cx="60" cy="60" r="60" fill="url(#guideBg)" />
          {/* Tour guide vest & shirt */}
          <path d="M22 120 C26 90 94 90 98 120 Z" fill="#C97A2B" />
          <path d="M40 93 L54 120 L66 120 L80 93 Z" fill="#FFFDF8" />
          {/* Tour guide neckerchief */}
          <path d="M45 90 Q60 105 75 90 L65 107 L55 107 Z" fill="#1F9B54" />
          {/* Compass badge on vest */}
          <circle cx="77" cy="107" r="6.5" fill="#FBBF24" stroke="#3A2213" strokeWidth="1.5" />
          <circle cx="77" cy="107" r="2.2" fill="#3A2213" />
          {/* Ears */}
          <circle cx="29" cy="63" r="7.5" fill="#D5915B" />
          <circle cx="91" cy="63" r="7.5" fill="#D5915B" />
          {/* Face */}
          <ellipse cx="60" cy="62" rx="30" ry="29" fill="url(#guideSkin)" />
          {/* Hair */}
          <path d="M29 53 Q40 28 60 31 Q80 28 91 53 Q77 41 60 42 Q43 41 29 53 Z" fill="#2B1810" />
          {/* Eyes */}
          <ellipse cx="48" cy="61" rx="5.8" ry="6.8" fill="#FFFFFF" />
          <ellipse cx="72" cy="61" rx="5.8" ry="6.8" fill="#FFFFFF" />
          <circle cx="49" cy="61" r="3.7" fill="#2B1810" />
          <circle cx="71" cy="61" r="3.7" fill="#2B1810" />
          <circle cx="50.5" cy="59.2" r="1.4" fill="#FFFFFF" />
          <circle cx="72.5" cy="59.2" r="1.4" fill="#FFFFFF" />
          {/* Cheeks & warm smile */}
          <ellipse cx="38" cy="69" rx="4.5" ry="2.8" fill="#F08080" opacity="0.45" />
          <ellipse cx="82" cy="69" rx="4.5" ry="2.8" fill="#F08080" opacity="0.45" />
          <path d="M50 74 Q60 83 70 74" fill="none" stroke="#5A2A14" strokeWidth="3" strokeLinecap="round" />
          {/* Friendly Nusantara headband / ikat */}
          <path d="M31 46 Q60 37 89 46 L87 52 Q60 43 33 52 Z" fill="#FBBF24" stroke="#4A2E1B" strokeWidth="1.5" />
          <circle cx="60" cy="43" r="3.5" fill="#E53935" />
        </svg>
      )}
      <div className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-inset ring-white/40" />
    </div>
  );
};

