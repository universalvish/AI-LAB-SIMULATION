import React, { useState } from 'react';
import { SimulationModelId } from '../types';

export const HERO_ROCKET_IMAGE = '/src/assets/images/hero_science_rocket_1797005918625.jpg';

const MODEL_IMAGE_MAP: Partial<Record<SimulationModelId, { src: string; alt: string }>> = {
  ohms_law: {
    src: '/src/assets/images/exp_circuit_cartoon_1797005918584.jpg',
    alt: 'Cartoon circuit with battery, glowing lightbulb, resistor, and switch'
  },
  pendulum: {
    src: '/src/assets/images/exp_pendulum_cartoon_1797005917160.jpg',
    alt: 'Cartoon swinging pendulum on a blue stand with protractor arc'
  },
  spring_mass: {
    src: '/src/assets/images/exp_spring_cartoon_1797005921452.jpg',
    alt: 'Cartoon bouncy spring holding a yellow and red weight block beside a ruler'
  },
  projectile: {
    src: '/src/assets/images/exp_rocket_projectile_1797005919893.jpg',
    alt: 'Cartoon red and yellow rocket launching along a blue parabolic arc toward a target'
  }
};

export function HeroRocketIllustration({ className = '' }: { className?: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className={`w-full h-full bg-white flex items-center justify-center p-4 ${className}`}>
        <svg viewBox="0 0 260 150" className="w-full h-full max-h-40">
          <rect width="260" height="150" rx="16" fill="#FFFFFF" />
          <g transform="translate(145, 75) rotate(-32)">
            <path d="M -14 14 L -26 28 L -8 24 Z" fill="#FACC15" stroke="#0F172A" strokeWidth="2.5" />
            <path d="M 14 14 L 26 28 L 8 24 Z" fill="#FACC15" stroke="#0F172A" strokeWidth="2.5" />
            <path d="M 0 -36 C 18 -14 18 12 14 26 L -14 26 C -18 12 -18 -14 0 -36 Z" fill="#EF4444" stroke="#0F172A" strokeWidth="2.5" />
            <path d="M 0 -36 C 8 -26 11 -18 13 -12 L -13 -12 C -11 -18 -8 -26 0 -36 Z" fill="#FACC15" stroke="#0F172A" strokeWidth="2.5" />
            <circle cx="0" cy="2" r="8" fill="#93C5FD" stroke="#0F172A" strokeWidth="2.5" />
          </g>
          <path d="M 48 68 L 48 92 L 32 122 Q 30 128 36 128 L 76 128 Q 82 128 80 122 L 64 92 L 64 68 Z" fill="#2563EB" stroke="#0F172A" strokeWidth="2.5" />
          <circle cx="52" cy="112" r="5" fill="#FACC15" />
          <circle cx="62" cy="100" r="4" fill="#FFFFFF" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={HERO_ROCKET_IMAGE}
      alt="Cartoon science rocket blasting off beside colorful laboratory flasks and atom rings"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-contain bg-white ${className}`}
    />
  );
}

export function ExperimentCartoonPicture({
  modelId,
  className = ''
}: {
  modelId: SimulationModelId;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const mapped = MODEL_IMAGE_MAP[modelId];

  if (!mapped || failed) {
    return (
      <div className={`w-full h-full bg-white flex items-center justify-center p-2 ${className}`}>
        {modelId === 'ideal_gas' ? (
          <svg viewBox="0 0 200 140" className="w-full h-full">
            <rect width="200" height="140" rx="12" fill="#FFFFFF" />
            <rect x="52" y="26" width="96" height="92" rx="12" fill="#EFF6FF" stroke="#2563EB" strokeWidth="4" />
            <rect x="46" y="42" width="108" height="14" rx="5" fill="#FACC15" stroke="#0F172A" strokeWidth="2.5" />
            <rect x="92" y="14" width="16" height="28" rx="4" fill="#EF4444" stroke="#0F172A" strokeWidth="2" />
            <circle cx="76" cy="80" r="7" fill="#EF4444" stroke="#0F172A" strokeWidth="2" />
            <circle cx="118" cy="72" r="7" fill="#2563EB" stroke="#0F172A" strokeWidth="2" />
            <circle cx="98" cy="98" r="7" fill="#FACC15" stroke="#0F172A" strokeWidth="2" />
            <circle cx="126" cy="96" r="6" fill="#EF4444" stroke="#0F172A" strokeWidth="2" />
          </svg>
        ) : modelId === 'acid_base_titration' ? (
          <svg viewBox="0 0 200 140" className="w-full h-full">
            <rect width="200" height="140" rx="12" fill="#FFFFFF" />
            <rect x="94" y="14" width="12" height="38" rx="4" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2.5" />
            <circle cx="100" cy="60" r="4" fill="#2563EB" />
            <path d="M 86 68 L 114 68 L 114 82 L 138 118 Q 140 124 132 124 L 68 124 Q 60 124 62 118 L 86 82 Z" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.5" />
            <path d="M 73 102 L 127 102 L 136 118 Q 138 122 132 122 L 68 122 Q 62 122 64 118 Z" fill="#EF4444" fillOpacity="0.82" />
            <circle cx="94" cy="112" r="4" fill="#FACC15" />
            <circle cx="109" cy="108" r="3" fill="#FFFFFF" />
          </svg>
        ) : modelId === 'optics_refraction' ? (
          <svg viewBox="0 0 200 140" className="w-full h-full">
            <rect width="200" height="140" rx="12" fill="#FFFFFF" />
            <polygon points="100,24 152,114 48,114" fill="#EFF6FF" stroke="#2563EB" strokeWidth="3.5" strokeLinejoin="round" />
            <line x1="20" y1="62" x2="77" y2="70" stroke="#FACC15" strokeWidth="4.5" strokeLinecap="round" />
            <line x1="77" y1="70" x2="124" y2="82" stroke="#EF4444" strokeWidth="4" strokeLinecap="round" />
            <line x1="124" y1="82" x2="180" y2="104" stroke="#2563EB" strokeWidth="4.5" strokeLinecap="round" />
          </svg>
        ) : modelId === 'wave_motion' ? (
          <svg viewBox="0 0 200 140" className="w-full h-full">
            <rect width="200" height="140" rx="12" fill="#FFFFFF" />
            <line x1="20" y1="70" x2="180" y2="70" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="4 4" />
            <path d="M 20 70 Q 45 20 70 70 T 120 70 T 170 70" fill="none" stroke="#2563EB" strokeWidth="5" strokeLinecap="round" />
            <circle cx="45" cy="45" r="6" fill="#EF4444" stroke="#0F172A" strokeWidth="2" />
            <circle cx="95" cy="95" r="6" fill="#FACC15" stroke="#0F172A" strokeWidth="2" />
            <circle cx="145" cy="45" r="6" fill="#EF4444" stroke="#0F172A" strokeWidth="2" />
          </svg>
        ) : modelId === 'universal_stem' ? (
          <svg viewBox="0 0 200 140" className="w-full h-full">
            <rect width="200" height="140" rx="12" fill="#FFFFFF" />
            <ellipse cx="100" cy="70" rx="64" ry="24" transform="rotate(28 100 70)" fill="none" stroke="#2563EB" strokeWidth="3.5" />
            <ellipse cx="100" cy="70" rx="64" ry="24" transform="rotate(-28 100 70)" fill="none" stroke="#EF4444" strokeWidth="3.5" />
            <circle cx="100" cy="70" r="14" fill="#FACC15" stroke="#0F172A" strokeWidth="2.5" />
            <circle cx="148" cy="46" r="6" fill="#2563EB" />
            <circle cx="52" cy="94" r="6" fill="#EF4444" />
          </svg>
        ) : (
          <svg viewBox="0 0 200 140" className="w-full h-full">
            <rect width="200" height="140" rx="12" fill="#FFFFFF" />
            <rect x="28" y="32" width="144" height="78" rx="14" fill="none" stroke="#2563EB" strokeWidth="5" />
            <rect x="16" y="48" width="28" height="46" rx="8" fill="#FACC15" stroke="#0F172A" strokeWidth="2.5" />
            <text x="30" y="75" textAnchor="middle" className="fill-slate-900 text-[11px] font-bold">
              +V
            </text>
            <rect x="74" y="20" width="52" height="24" rx="7" fill="#EF4444" stroke="#0F172A" strokeWidth="2.5" />
            <polyline points="82,32 89,25 97,39 105,25 113,39 119,32" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <rect x="154" y="50" width="32" height="42" rx="8" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2.5" />
            <line x1="164" y1="59" x2="164" y2="83" stroke="#2563EB" strokeWidth="4" strokeLinecap="round" />
            <line x1="176" y1="59" x2="176" y2="83" stroke="#EF4444" strokeWidth="4" strokeLinecap="round" />
            <circle cx="96" cy="110" r="6" fill="#FACC15" stroke="#0F172A" strokeWidth="2" />
            <circle cx="116" cy="110" r="4" fill="#EF4444" />
          </svg>
        )}
      </div>
    );
  }

  return (
    <img
      src={mapped.src}
      alt={mapped.alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-contain bg-white ${className}`}
    />
  );
}
