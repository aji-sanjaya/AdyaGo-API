import React from 'react';

const PORTRAIT_PRESETS = {
  EMP_COORDINATOR: {
    name: 'Nadia',
    bg: '#86D3D1',
    shirt: '#4F46E5',
    skin: '#F6CBB1',
    hair: '#2D243B',
    hairStyle: 'bob',
    glasses: false,
    headset: true,
    facial: 'none',
  },
  EMP_EMAIL_RECEIVER: {
    name: 'Raka',
    bg: '#F8D477',
    shirt: '#0284C7',
    skin: '#E6AE8C',
    hair: '#1E293B',
    hairStyle: 'short',
    glasses: false,
    headset: true,
    facial: 'none',
  },
  EMP_PO_READER: {
    name: 'Sinta',
    bg: '#C5B8F6',
    shirt: '#7C3AED',
    skin: '#F7D2BD',
    hair: '#3F271E',
    hairStyle: 'long',
    glasses: true,
    headset: false,
    facial: 'none',
  },
  EMP_CUSTOMER_ANALYST: {
    name: 'Dimas',
    bg: '#99E2D8',
    shirt: '#0D9488',
    skin: '#DDA17E',
    hair: '#2B2118',
    hairStyle: 'wavy',
    glasses: false,
    headset: false,
    facial: 'mustache',
  },
  EMP_PO_VALIDATOR: {
    name: 'Bima',
    bg: '#FBD38D',
    shirt: '#D97706',
    skin: '#ECC1A3',
    hair: '#1F2937',
    hairStyle: 'parted',
    glasses: true,
    headset: false,
    facial: 'beard',
  },
  EMP_ERP_OPERATOR: {
    name: 'Arif',
    bg: '#93C5FD',
    shirt: '#2563EB',
    skin: '#D69975',
    hair: '#172554',
    hairStyle: 'short',
    glasses: true,
    headset: false,
    facial: 'none',
  },
  EMP_QUALITY_CHECKER: {
    name: 'Tara',
    bg: '#A7F3D0',
    shirt: '#059669',
    skin: '#F5CBB2',
    hair: '#451A03',
    hairStyle: 'bun',
    glasses: true,
    headset: false,
    facial: 'none',
  },
  MANAGER: {
    name: 'Manager Marketing',
    bg: '#FDA4AF',
    shirt: '#BE123C',
    skin: '#F3C6AA',
    hair: '#27272A',
    hairStyle: 'parted',
    glasses: false,
    headset: false,
    facial: 'none',
  },
};

export default function AvatarPortrait({ code, size = 48, className = '' }) {
  const p = PORTRAIT_PRESETS[code] || PORTRAIT_PRESETS.EMP_COORDINATOR;
  const uid = `av_${code || 'default'}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`select-none ${className}`}
      aria-label={p.name}
    >
      <defs>
        <clipPath id={`${uid}_clip`}>
          <circle cx="50" cy="50" r="48" />
        </clipPath>
      </defs>

      <circle cx="50" cy="50" r="48" fill={p.bg} />

      <g clipPath={`url(#${uid}_clip)`}>
        {/* Back hair for long/bob/bun */}
        {p.hairStyle === 'long' && (
          <path d="M24 44 C22 72 24 88 28 96 L72 96 C76 88 78 72 76 44 Z" fill={p.hair} />
        )}
        {p.hairStyle === 'bob' && (
          <path d="M24 44 C23 64 26 74 32 76 L68 76 C74 74 77 64 76 44 Z" fill={p.hair} />
        )}
        {p.hairStyle === 'bun' && <circle cx="50" cy="18" r="11" fill={p.hair} />}

        {/* Shoulders / Shirt */}
        <path d="M18 104 C20 79 34 73 50 73 C66 73 80 79 82 104 Z" fill={p.shirt} />
        <path d="M40 73 L50 85 L60 73 Z" fill="#FFFFFF" opacity="0.88" />

        {/* Neck */}
        <rect x="43" y="61" width="14" height="16" rx="6" fill={p.skin} />

        {/* Ears */}
        <circle cx="29" cy="48" r="5.5" fill={p.skin} />
        <circle cx="71" cy="48" r="5.5" fill={p.skin} />

        {/* Head */}
        <rect x="30" y="24" width="40" height="44" rx="20" fill={p.skin} />

        {/* Front Hair */}
        {p.hairStyle === 'short' && (
          <path d="M28 42 C28 24 38 19 52 19 C64 19 72 26 72 41 C66 31 59 29 50 30 C40 31 33 34 28 42 Z" fill={p.hair} />
        )}
        {p.hairStyle === 'parted' && (
          <path d="M28 43 C27 25 38 18 51 19 C64 20 73 27 72 42 C66 32 57 31 48 28 C41 33 34 36 28 43 Z" fill={p.hair} />
        )}
        {p.hairStyle === 'wavy' && (
          <path d="M27 43 C26 23 39 16 52 17 C65 18 74 26 72 42 C65 34 57 31 48 31 C41 31 33 35 27 43 Z" fill={p.hair} />
        )}
        {(p.hairStyle === 'bob' || p.hairStyle === 'long' || p.hairStyle === 'bun') && (
          <path d="M29 43 C29 24 39 19 50 19 C61 19 71 24 71 43 C65 33 58 29 50 29 C42 29 35 33 29 43 Z" fill={p.hair} />
        )}

        {/* Eyes & Eyebrows */}
        <path d="M36 41 Q40 38.5 44 41" fill="none" stroke="#1E293B" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M56 41 Q60 38.5 64 41" fill="none" stroke="#1E293B" strokeWidth="2.1" strokeLinecap="round" />
        <circle cx="40" cy="46.5" r="2.7" fill="#1E293B" />
        <circle cx="60" cy="46.5" r="2.7" fill="#1E293B" />
        <circle cx="40.9" cy="45.6" r="0.9" fill="#FFFFFF" />
        <circle cx="60.9" cy="45.6" r="0.9" fill="#FFFFFF" />

        {/* Subtle Cheek Blush */}
        <ellipse cx="35.5" cy="52.5" rx="3.5" ry="2" fill="#F43F5E" opacity="0.22" />
        <ellipse cx="64.5" cy="52.5" rx="3.5" ry="2" fill="#F43F5E" opacity="0.22" />

        {/* Glasses */}
        {p.glasses && (
          <g stroke="#1E293B" strokeWidth="2" fill="none">
            <rect x="33.5" y="42.5" width="13" height="9" rx="3.2" fill="#FFFFFF" fillOpacity="0.16" />
            <rect x="53.5" y="42.5" width="13" height="9" rx="3.2" fill="#FFFFFF" fillOpacity="0.16" />
            <line x1="46.5" y1="47" x2="53.5" y2="47" />
          </g>
        )}

        {/* Beard / Mustache */}
        {p.facial === 'beard' && (
          <path d="M34 54 C35 67 65 67 66 54 L63 59 C58 63 42 63 37 59 Z" fill={p.hair} opacity="0.85" />
        )}
        {p.facial === 'mustache' && (
          <path d="M41 55 Q46 51.5 50 54.5 Q54 51.5 59 55 Q54 57 50 55.5 Q46 57 41 55 Z" fill={p.hair} />
        )}

        {/* Friendly Smile */}
        <path
          d="M44.5 57.5 Q50 61.5 55.5 57.5"
          fill="none"
          stroke={p.facial === 'beard' ? '#FFF' : '#7C2D12'}
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Headset */}
        {p.headset && (
          <g>
            <path d="M28 47 C27 25 38 17 50 17 C62 17 73 25 72 47" fill="none" stroke="#334155" strokeWidth="3" />
            <rect x="25.5" y="42.5" width="5.5" height="10.5" rx="2.5" fill="#1E293B" />
            <path d="M28 53 Q31 59 41 59" fill="none" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
            <circle cx="41.5" cy="59" r="1.8" fill="#06B6D4" />
          </g>
        )}
      </g>
    </svg>
  );
}
