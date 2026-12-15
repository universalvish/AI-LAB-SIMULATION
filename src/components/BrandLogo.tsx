import React from 'react';
import { cn } from '../lib/utils';

export function WebsiteLogoMark({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="brandBgGrad" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id="brandLiquidGrad" x1="20" y1="38" x2="44" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#EF4444" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill="url(#brandBgGrad)"
        stroke="#1E40AF"
        strokeWidth="2"
      />
      <ellipse
        cx="32"
        cy="34"
        rx="22"
        ry="9"
        transform="rotate(-24 32 34)"
        stroke="#93C5FD"
        strokeWidth="2"
        strokeOpacity="0.8"
      />
      <ellipse
        cx="32"
        cy="34"
        rx="22"
        ry="9"
        transform="rotate(24 32 34)"
        stroke="#FDE047"
        strokeWidth="2"
        strokeOpacity="0.72"
      />
      <path
        d="M26 16H38V24.5L47.8 43.2C49.2 45.9 47.2 49 44.2 49H19.8C16.8 49 14.8 45.9 16.2 43.2L26 24.5V16Z"
        fill="#0F172A"
        fillOpacity="0.38"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M20.5 39H43.5L45.7 43.3C46.3 44.5 45.4 46 44 46H20C18.6 46 17.7 44.5 18.3 43.3L20.5 39Z"
        fill="url(#brandLiquidGrad)"
      />
      <line x1="24" y1="16" x2="40" y2="16" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
      <path
        d="M32 7L34.1 11.4L38.5 13.5L34.1 15.6L32 20L29.9 15.6L25.5 13.5L29.9 11.4L32 7Z"
        fill="#FACC15"
      />
      <circle cx="51" cy="25" r="3" fill="#38BDF8" />
      <circle cx="13" cy="43" r="3" fill="#FACC15" />
    </svg>
  );
}

export function HeroBrandLogo({
  siteName = 'AI Lab Builder',
  className = ''
}: {
  siteName?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'relative w-full h-full flex flex-col items-center justify-center p-3 select-none',
        className
      )}
    >
      <svg
        viewBox="0 0 360 190"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full max-h-[185px]"
        role="img"
        aria-label={`${siteName} official hero emblem`}
      >
        <defs>
          <radialGradient id="heroGlowBlue" cx="50%" cy="48%" r="50%">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="heroGlowGold" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FACC15" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#FACC15" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="crestShield" x1="120" y1="22" x2="240" y2="148" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="55%" stopColor="#1D4ED8" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>
          <linearGradient id="heroFlaskLiquid" x1="150" y1="92" x2="210" y2="132" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FACC15" />
            <stop offset="60%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#EF4444" />
          </linearGradient>
        </defs>

        {/* Ambient Scientific Studio Glow */}
        <circle cx="180" cy="88" r="82" fill="url(#heroGlowBlue)" />
        <circle cx="235" cy="54" r="46" fill="url(#heroGlowGold)" />

        {/* Subtle Circuit Traces Left & Right */}
        <path
          d="M 44 64 H 90 L 106 80"
          stroke="#2563EB"
          strokeOpacity="0.35"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="42" cy="64" r="4.5" fill="#2563EB" fillOpacity="0.65" />
        <path
          d="M 36 106 H 82 L 98 94"
          stroke="#EF4444"
          strokeOpacity="0.35"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="34" cy="106" r="4.5" fill="#EF4444" fillOpacity="0.65" />

        <path
          d="M 316 64 H 270 L 254 80"
          stroke="#CA8A04"
          strokeOpacity="0.45"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="318" cy="64" r="4.5" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.5" />
        <path
          d="M 324 106 H 278 L 262 94"
          stroke="#2563EB"
          strokeOpacity="0.35"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="326" cy="106" r="4.5" fill="#38BDF8" />

        {/* Outer Orbital Rings */}
        <ellipse
          cx="180"
          cy="86"
          rx="86"
          ry="31"
          transform="rotate(-22 180 86)"
          stroke="#2563EB"
          strokeOpacity="0.55"
          strokeWidth="2.5"
          strokeDasharray="6 5"
        />
        <ellipse
          cx="180"
          cy="86"
          rx="86"
          ry="31"
          transform="rotate(22 180 86)"
          stroke="#EF4444"
          strokeOpacity="0.5"
          strokeWidth="2.5"
        />

        {/* Central Hexagonal Emblem */}
        <path
          d="M180 22 L232 50 V112 L180 142 L128 112 V50 Z"
          fill="url(#crestShield)"
          stroke="#93C5FD"
          strokeOpacity="0.65"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Inner Lab Flask */}
        <path
          d="M168 48 H192 V67 L210 105 C212.5 110.5 208.5 117 202.5 117 H157.5 C151.5 117 147.5 110.5 150 105 L168 67 V48 Z"
          fill="#0F172A"
          fillOpacity="0.45"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M158.5 92 H201.5 L206 102 C207.8 106 204.9 111 200.5 111 H159.5 C155.1 111 152.2 106 154 102 L158.5 92 Z"
          fill="url(#heroFlaskLiquid)"
        />
        <line x1="164" y1="48" x2="196" y2="48" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />

        {/* Reaction Bubbles */}
        <circle cx="173" cy="100" r="3.5" fill="#FFFFFF" fillOpacity="0.9" />
        <circle cx="187" cy="96" r="2.5" fill="#FEF08A" />
        <circle cx="181" cy="83" r="2.8" fill="#38BDF8" />

        {/* Top AI Synapse Spark */}
        <path
          d="M180 14 L184 24 L194 28 L184 32 L180 42 L176 32 L166 28 L176 24 L180 14 Z"
          fill="#FACC15"
          stroke="#CA8A04"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Orbiting Electron Nodes */}
        <circle cx="256" cy="60" r="6" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="2" />
        <circle cx="104" cy="112" r="6" fill="#FACC15" stroke="#0F172A" strokeWidth="2" />
        <circle cx="252" cy="114" r="5" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.8" />

        {/* Bottom Brand Crest Pill */}
        <rect
          x="92"
          y="150"
          width="176"
          height="28"
          rx="14"
          fill="#0F172A"
          stroke="#2563EB"
          strokeWidth="2"
        />
        <circle cx="110" cy="164" r="4" fill="#FACC15" />
        <text
          x="186"
          y="168.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="11"
          fontWeight="800"
          fontFamily="Outfit, Plus Jakarta Sans, sans-serif"
          letterSpacing="1.2"
        >
          {siteName.toUpperCase().slice(0, 18)} · STEM AI
        </text>
      </svg>
    </div>
  );
}
