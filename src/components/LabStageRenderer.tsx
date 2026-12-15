import React, { useEffect, useRef, useState } from 'react';
import { LabComponent, LabPosition, LabSpec } from '../types';
import { METADATA_CATALOGUE } from '../shared/metadataCatalogue';
import { cn } from '../lib/utils';

interface LabStageRendererProps {
  spec: LabSpec;
  simRunning: boolean;
  selectedComponentId: string | null;
  onSelectComponent: (id: string | null) => void;
  onMoveComponent: (id: string, pos: LabPosition) => void;
  onToggleSwitch: (id: string, nextClosed: boolean) => void;
  onConnectComponents?: (fromId: string, toId: string) => void;
  connectFromId?: string | null;
  theme?: 'light' | 'dark';
}

const VIEW_W = 800;
const VIEW_H = 440;

export function LabStageRenderer({
  spec,
  simRunning,
  selectedComponentId,
  onSelectComponent,
  onMoveComponent,
  onToggleSwitch,
  onConnectComponents,
  connectFromId,
  theme = 'light'
}: LabStageRendererProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<LabPosition | null>(null);
  const [simTime, setSimTime] = useState(0);

  const isDark = theme === 'dark';

  useEffect(() => {
    setSimTime(0);
  }, [spec.labId, spec.simulation.modelId]);

  useEffect(() => {
    if (!simRunning) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setSimTime(t => t + dt);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [simRunning]);

  const toSvgCoords = (clientX: number, clientY: number): LabPosition => {
    const svg = svgRef.current;
    if (!svg) return { x: 400, y: 220 };
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * VIEW_W;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * VIEW_H;
    return {
      x: Math.round(Math.max(58, Math.min(VIEW_W - 58, x))),
      y: Math.round(Math.max(58, Math.min(VIEW_H - 58, y)))
    };
  };

  const getCompPos = (comp: LabComponent): LabPosition => {
    if (draggingId === comp.id && dragPos) return dragPos;
    return comp.position;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingId) return;
    setDragPos(toSvgCoords(e.clientX, e.clientY));
  };

  const handlePointerUp = () => {
    if (draggingId && dragPos) {
      const orig = spec.components.find(c => c.id === draggingId)?.position;
      if (orig && (Math.abs(orig.x - dragPos.x) > 3 || Math.abs(orig.y - dragPos.y) > 3)) {
        onMoveComponent(draggingId, dragPos);
      }
    }
    setDraggingId(null);
    setDragPos(null);
  };

  const modelId = spec.simulation.modelId;
  const currentOut = spec.outputs.find(o => o.key === 'current' || o.key === 'maxCurrent')?.value ?? 0;
  const voltageOut = spec.outputs.find(o => o.key === 'voltage')?.value ?? 0;

  const renderPhysicsStage = () => {
    if (modelId === 'pendulum') {
      const bobComp = spec.components.find(c => c.type === 'pendulum_bob');
      const envComp = spec.components.find(c => c.type === 'environment');
      const length = Number(bobComp?.properties?.length ?? 1.5);
      const mass = Number(bobComp?.properties?.mass ?? 1.0);
      const initDeg = Number(bobComp?.properties?.initialAngle ?? 25);
      const gravity = Number(envComp?.properties?.gravity ?? 9.81);

      const omega = Math.sqrt(gravity / Math.max(0.2, length));
      const angleRad = ((initDeg * Math.PI) / 180) * Math.cos(omega * simTime);
      const pivotX = bobComp ? getCompPos(bobComp).x : 410;
      const pivotY = 74;
      const pxLen = Math.min(260, Math.max(95, length * 88));
      const bobX = pivotX + pxLen * Math.sin(angleRad);
      const bobY = pivotY + pxLen * Math.cos(angleRad);
      const radius = 16 + mass * 2.5;

      return (
        <g>
          <rect x={pivotX - 180} y={pivotY - 12} width={220} height={14} rx={7} fill="#2563EB" stroke="#1E3A8A" strokeWidth={2} />
          <rect x={pivotX - 165} y={pivotY - 12} width={14} height={VIEW_H - pivotY - 24} rx={6} fill="#2563EB" stroke="#1E3A8A" strokeWidth={2} />
          <rect x={pivotX - 205} y={VIEW_H - 40} width={96} height={14} rx={7} fill="#1D4ED8" stroke="#1E3A8A" strokeWidth={2} />

          <path
            d={`M ${pivotX - pxLen * 0.72} ${pivotY + pxLen * 0.72} A ${pxLen} ${pxLen} 0 0 0 ${pivotX + pxLen * 0.72} ${pivotY + pxLen * 0.72}`}
            fill="none"
            stroke="#93C5FD"
            strokeWidth={2}
            strokeDasharray="6 6"
          />
          <line
            x1={pivotX}
            y1={pivotY}
            x2={pivotX}
            y2={VIEW_H - 42}
            stroke={isDark ? '#334155' : '#CBD5E1'}
            strokeDasharray="5 5"
            strokeWidth={1.5}
          />

          <line x1={pivotX} y1={pivotY} x2={bobX} y2={bobY} stroke={isDark ? '#E2E8F0' : '#1E293B'} strokeWidth={3} />
          <circle cx={pivotX} cy={pivotY} r={8} fill="#FACC15" stroke="#1E293B" strokeWidth={2} />

          <g
            className="cursor-pointer"
            onClick={e => {
              e.stopPropagation();
              if (bobComp) onSelectComponent(bobComp.id);
            }}
          >
            {selectedComponentId === bobComp?.id && (
              <circle cx={bobX} cy={bobY} r={radius + 6} fill="none" stroke="#2563EB" strokeWidth={2.5} strokeDasharray="5 4" />
            )}
            <circle cx={bobX} cy={bobY} r={radius} fill="#EF4444" stroke="#1E293B" strokeWidth={2.5} />
            <path
              d={`M ${bobX - radius} ${bobY} A ${radius} ${radius} 0 0 0 ${bobX + radius} ${bobY} Z`}
              fill="#FACC15"
              stroke="#1E293B"
              strokeWidth={2}
            />
            <circle cx={bobX - radius * 0.28} cy={bobY - radius * 0.3} r={radius * 0.16} fill="#FFFFFF" fillOpacity={0.7} />
          </g>

          <rect x={bobX - 58} y={bobY + radius + 10} width={116} height={22} rx={11} fill={isDark ? '#1E293B' : '#FFFFFF'} stroke="#2563EB" strokeWidth={1.5} />
          <text x={bobX} y={bobY + radius + 25} textAnchor="middle" className={cn('text-[11px] font-mono font-semibold', isDark ? 'fill-white' : 'fill-slate-900')}>
            {bobComp?.label || 'P1'} ({length.toFixed(1)}m, {mass.toFixed(1)}kg)
          </text>

          <rect x={20} y={16} width={250} height={28} rx={10} fill="#EFF6FF" stroke="#BFDBFE" strokeWidth={1.5} />
          <text x={32} y={34} className="fill-blue-700 text-[11px] font-mono font-semibold">
            θ(t) = {((angleRad * 180) / Math.PI).toFixed(1)}° · g = {gravity.toFixed(2)} m/s²
          </text>
        </g>
      );
    }

    if (modelId === 'spring_mass') {
      const springComp = spec.components.find(c => c.type === 'spring');
      const massComp = spec.components.find(c => c.type === 'mass_block');
      const k = Number(springComp?.properties?.stiffness ?? 18);
      const x0 = Number(springComp?.properties?.displacement ?? 0.5);
      const mass = Number(massComp?.properties?.mass ?? 1.5);

      const omega = Math.sqrt(k / Math.max(0.2, mass));
      const xNow = x0 * Math.cos(omega * simTime);
      const anchorX = springComp ? getCompPos(springComp).x : 390;
      const anchorY = 66;
      const eqY = 232;
      const blockY = eqY + xNow * 92;
      const blockW = 66 + mass * 3.5;
      const blockH = 54 + mass * 2.5;

      const coils = 14;
      const span = Math.max(44, blockY - blockH / 2 - anchorY);
      const pts: string[] = [`${anchorX},${anchorY}`];
      for (let i = 1; i <= coils; i++) {
        const offset = i === coils ? 0 : i % 2 === 0 ? 22 : -22;
        pts.push(`${anchorX + offset},${anchorY + (span * i) / coils}`);
      }

      return (
        <g>
          <rect x={anchorX - 95} y={anchorY - 14} width={190} height={14} rx={7} fill="#2563EB" stroke="#1E3A8A" strokeWidth={2} />
          <rect x={anchorX + 125} y={88} width={34} height={270} rx={8} fill={isDark ? '#1E293B' : '#FFFFFF'} stroke="#94A3B8" strokeWidth={1.5} />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map(tick => (
            <g key={tick}>
              <line x1={anchorX + 125} y1={108 + tick * 28} x2={anchorX + 140} y2={108 + tick * 28} stroke="#2563EB" strokeWidth={1.5} />
              <text x={anchorX + 143} y={112 + tick * 28} className="fill-slate-500 text-[9px] font-mono">
                {tick * 5}
              </text>
            </g>
          ))}

          <line x1={anchorX - 150} y1={eqY} x2={anchorX + 115} y2={eqY} stroke="#EF4444" strokeOpacity={0.45} strokeDasharray="6 5" strokeWidth={1.5} />
          <text x={anchorX - 148} y={eqY - 8} className="fill-red-600 text-[10px] font-mono font-semibold">
            Equilibrium x = 0
          </text>

          <polyline
            points={pts.join(' ')}
            fill="none"
            stroke="#2563EB"
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="cursor-pointer"
            onClick={e => {
              e.stopPropagation();
              if (springComp) onSelectComponent(springComp.id);
            }}
          />

          <g
            className="cursor-pointer"
            onClick={e => {
              e.stopPropagation();
              if (massComp) onSelectComponent(massComp.id);
            }}
          >
            {selectedComponentId === massComp?.id && (
              <rect x={anchorX - blockW / 2 - 5} y={blockY - blockH / 2 - 5} width={blockW + 10} height={blockH + 10} rx={14} fill="none" stroke="#2563EB" strokeWidth={2.5} strokeDasharray="5 4" />
            )}
            <rect x={anchorX - blockW / 2} y={blockY - blockH / 2} width={blockW} height={blockH} rx={10} fill="#FACC15" stroke="#1E293B" strokeWidth={2.5} />
            <rect x={anchorX - blockW / 2 + 2} y={blockY - 11} width={blockW - 4} height={22} fill="#EF4444" />
            <text x={anchorX} y={blockY + 4} textAnchor="middle" className="fill-white text-[12px] font-mono font-bold pointer-events-none">
              {mass.toFixed(1)} kg
            </text>
          </g>

          <rect x={20} y={16} width={285} height={28} rx={10} fill="#FEF9C3" stroke="#FDE047" strokeWidth={1.5} />
          <text x={32} y={34} className="fill-slate-900 text-[11px] font-mono font-semibold">
            x(t) = {xNow.toFixed(2)} m · k = {k} N/m · F = {(-k * xNow).toFixed(1)} N
          </text>
        </g>
      );
    }

    if (modelId === 'projectile') {
      const launcher = spec.components.find(c => c.type === 'launcher');
      const env = spec.components.find(c => c.type === 'environment');
      const v0 = Number(launcher?.properties?.velocity ?? 22);
      const deg = Number(launcher?.properties?.angle ?? 45);
      const g = Number(env?.properties?.gravity ?? 9.81);
      const rad = (deg * Math.PI) / 180;

      const totalT = (2 * v0 * Math.sin(rad)) / Math.max(0.2, g);
      const maxR = Math.max(20, (v0 * v0 * Math.sin(2 * rad)) / g);
      const maxH = Math.max(10, Math.pow(v0 * Math.sin(rad), 2) / (2 * g));

      const originX = 76;
      const groundY = VIEW_H - 56;
      const scale = Math.min((VIEW_W - 156) / maxR, (groundY - 76) / maxH);

      const pathPts: string[] = [];
      for (let i = 0; i <= 40; i++) {
        const t = (totalT * i) / 40;
        const px = originX + v0 * Math.cos(rad) * t * scale;
        const py = groundY - (v0 * Math.sin(rad) * t - 0.5 * g * t * t) * scale;
        pathPts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
      }

      const loopT = totalT > 0 ? simTime % (totalT + 0.6) : 0;
      const activeT = Math.min(loopT, totalT);
      const curX = v0 * Math.cos(rad) * activeT;
      const curY = Math.max(0, v0 * Math.sin(rad) * activeT - 0.5 * g * activeT * activeT);
      const vx = v0 * Math.cos(rad);
      const vy = v0 * Math.sin(rad) - g * activeT;
      const rocketAngleDeg = (Math.atan2(-vy, vx) * 180) / Math.PI + 90;
      const targetX = originX + maxR * scale;

      return (
        <g>
          <rect x={0} y={groundY} width={VIEW_W} height={VIEW_H - groundY} fill={isDark ? '#1E293B' : '#EFF6FF'} />
          <line x1={0} y1={groundY} x2={VIEW_W} y2={groundY} stroke="#2563EB" strokeWidth={2.5} />
          <polyline points={pathPts.join(' ')} fill="none" stroke="#2563EB" strokeDasharray="7 6" strokeWidth={2.5} />
          <ellipse cx={targetX} cy={groundY + 2} rx={26} ry={8} fill="#FACC15" stroke="#1E293B" strokeWidth={1.8} />
          <ellipse cx={targetX} cy={groundY + 2} rx={15} ry={4.5} fill="#EF4444" />

          <g
            className="cursor-pointer"
            onClick={e => {
              e.stopPropagation();
              if (launcher) onSelectComponent(launcher.id);
            }}
          >
            <rect x={originX - 24} y={groundY - 12} width={48} height={14} rx={5} fill="#1E293B" />
            <line
              x1={originX}
              y1={groundY - 6}
              x2={originX + 42 * Math.cos(rad)}
              y2={groundY - 6 - 42 * Math.sin(rad)}
              stroke="#2563EB"
              strokeWidth={8}
              strokeLinecap="round"
            />
            <circle cx={originX} cy={groundY - 6} r={7} fill="#FACC15" stroke="#1E293B" strokeWidth={2} />
          </g>

          <g transform={`translate(${originX + curX * scale}, ${groundY - curY * scale}) rotate(${rocketAngleDeg})`}>
            {simRunning && activeT < totalT && (
              <path d="M -5 16 L 0 28 L 5 16 Z" fill="#FACC15" stroke="#EF4444" strokeWidth={1.5} />
            )}
            <path d="M -7 6 L -15 16 L -5 14 Z" fill="#FACC15" stroke="#1E293B" strokeWidth={1.6} />
            <path d="M 7 6 L 15 16 L 5 14 Z" fill="#FACC15" stroke="#1E293B" strokeWidth={1.6} />
            <path d="M 0 -20 C 9 -10 9 6 7 15 L -7 15 C -9 6 -9 -10 0 -20 Z" fill="#EF4444" stroke="#1E293B" strokeWidth={1.8} />
            <path d="M 0 -20 C 4 -15 5 -11 6 -8 L -6 -8 C -5 -11 -4 -15 0 -20 Z" fill="#FACC15" stroke="#1E293B" strokeWidth={1.4} />
            <circle cx={0} cy={1} r={4.5} fill="#93C5FD" stroke="#1E293B" strokeWidth={1.5} />
          </g>

          <rect x={20} y={16} width={290} height={28} rx={10} fill="#FEE2E2" stroke="#FCA5A5" strokeWidth={1.5} />
          <text x={32} y={34} className="fill-red-700 text-[11px] font-mono font-semibold">
            x = {curX.toFixed(1)} m · y = {curY.toFixed(1)} m · v₀ = {v0} m/s @ {deg}°
          </text>
        </g>
      );
    }

    if (modelId === 'ideal_gas') {
      const chamber = spec.components.find(c => c.type === 'gas_chamber');
      const T = Number(chamber?.properties?.temperature ?? 300);
      const V = Number(chamber?.properties?.volume ?? 22.4);
      const n = Number(chamber?.properties?.moles ?? 1.0);
      const P = spec.outputs.find(o => o.key === 'pressure')?.value ?? 1;

      const boxX = 235;
      const bottomY = 380;
      const boxW = 330;
      const maxH = 265;
      const gasHeight = Math.max(70, Math.min(maxH, (V / 60) * maxH));
      const pistonY = bottomY - gasHeight;
      const particleCount = Math.min(24, Math.max(6, Math.round(n * 8)));
      const speedMult = T / 260;

      const particles = Array.from({ length: particleCount }, (_, i) => {
        const px =
          boxX +
          24 +
          Math.abs(Math.sin(simTime * speedMult * (1.2 + (i % 4) * 0.35) + i * 1.9)) * (boxW - 48);
        const py =
          pistonY +
          24 +
          Math.abs(Math.cos(simTime * speedMult * (1.1 + (i % 5) * 0.3) + i * 2.3)) *
            Math.max(16, gasHeight - 38);
        const colors = ['#EF4444', '#2563EB', '#FACC15'];
        return { x: px, y: py, color: colors[i % 3] };
      });

      return (
        <g>
          {/* Cylinder Wall */}
          <rect
            x={boxX}
            y={bottomY - maxH - 22}
            width={boxW}
            height={maxH + 22}
            rx={14}
            fill={isDark ? '#1E293B' : '#F8FAFC'}
            stroke="#2563EB"
            strokeWidth={4}
            className="cursor-pointer"
            onClick={e => {
              e.stopPropagation();
              if (chamber) onSelectComponent(chamber.id);
            }}
          />
          {/* Gas Region */}
          <rect x={boxX + 4} y={pistonY} width={boxW - 8} height={gasHeight - 4} rx={8} fill="#EFF6FF" fillOpacity={0.75} />

          {/* Bouncing Molecules */}
          {particles.map((pt, idx) => (
            <circle key={idx} cx={pt.x} cy={pt.y} r={6.5} fill={pt.color} stroke="#0F172A" strokeWidth={1.5} />
          ))}

          {/* Yellow Movable Piston Head */}
          <rect x={boxX + 4} y={pistonY - 14} width={boxW - 8} height={18} rx={6} fill="#FACC15" stroke="#0F172A" strokeWidth={2.5} />
          <rect x={boxX + boxW / 2 - 12} y={42} width={24} height={Math.max(18, pistonY - 56)} rx={6} fill="#EF4444" stroke="#0F172A" strokeWidth={2} />

          {/* Pressure & Temp Readout Badge */}
          <rect x={20} y={16} width={280} height={28} rx={10} fill="#EFF6FF" stroke="#BFDBFE" strokeWidth={1.5} />
          <text x={32} y={34} className="fill-blue-700 text-[11px] font-mono font-semibold">
            P = {P.toFixed(2)} atm · V = {V.toFixed(1)} L · T = {T} K
          </text>
        </g>
      );
    }

    if (modelId === 'acid_base_titration') {
      const burette = spec.components.find(c => c.type === 'burette');
      const flask = spec.components.find(c => c.type === 'flask');
      const vb = Number(burette?.properties?.baseAdded ?? 20);
      const va = Number(flask?.properties?.acidVolume ?? 25);
      const ph = spec.outputs.find(o => o.key === 'ph')?.value ?? 7;

      const liquidColor =
        ph < 6.8 ? '#93C5FD' : ph < 8.2 ? '#FDE047' : '#EC4899';
      const fillRatio = Math.min(0.85, (va + vb) / 100);
      const dropY = 175 + ((simTime * 110) % 78);

      return (
        <g>
          {/* Stand Pole */}
          <rect x={290} y={48} width={14} height={350} rx={6} fill="#2563EB" stroke="#1E3A8A" strokeWidth={2} />
          <rect x={265} y={390} width={250} height={14} rx={7} fill="#1E293B" />
          <rect x={295} y={96} width={105} height={10} rx={5} fill="#FACC15" stroke="#0F172A" strokeWidth={2} />

          {/* Burette Tube */}
          <g
            className="cursor-pointer"
            onClick={e => {
              e.stopPropagation();
              if (burette) onSelectComponent(burette.id);
            }}
          >
            <rect x={386} y={46} width={28} height={122} rx={8} fill="#FFFFFF" stroke="#2563EB" strokeWidth={3} />
            <rect x={390} y={46 + (vb / 50) * 90} width={20} height={Math.max(12, 118 - (vb / 50) * 90)} rx={4} fill="#BFDBFE" />
            <rect x={396} y={168} width={8} height={18} fill="#2563EB" />
            <circle cx={400} cy={164} r={7} fill="#EF4444" stroke="#0F172A" strokeWidth={1.8} />
          </g>

          {/* Animated Drop */}
          {simRunning && vb > 0 && (
            <circle cx={400} cy={dropY} r={4.5} fill="#2563EB" />
          )}

          {/* Erlenmeyer Flask */}
          <g
            className="cursor-pointer"
            onClick={e => {
              e.stopPropagation();
              if (flask) onSelectComponent(flask.id);
            }}
          >
            <path
              d="M 372 254 L 428 254 L 428 286 L 478 372 Q 484 388 466 388 L 334 388 Q 316 388 322 372 L 372 286 Z"
              fill="#FFFFFF"
              stroke="#0F172A"
              strokeWidth={3}
            />
            <path
              d={`M ${372 - fillRatio * 52} ${384 - fillRatio * 75} L ${428 + fillRatio * 52} ${384 - fillRatio * 75} L 474 374 Q 478 384 464 384 L 336 384 Q 322 384 326 374 Z`}
              fill={liquidColor}
              fillOpacity={0.8}
            />
            <text x={400} y={356} textAnchor="middle" className="fill-slate-900 text-[13px] font-mono font-bold">
              pH {ph.toFixed(2)}
            </text>
          </g>

          <rect x={20} y={16} width={290} height={28} rx={10} fill="#FEE2E2" stroke="#FCA5A5" strokeWidth={1.5} />
          <text x={32} y={34} className="fill-red-700 text-[11px] font-mono font-semibold">
            Added NaOH: {vb.toFixed(1)} mL · pH = {ph.toFixed(2)}
          </text>
        </g>
      );
    }

    if (modelId === 'optics_refraction') {
      const laser = spec.components.find(c => c.type === 'light_source');
      const med = spec.components.find(c => c.type === 'prism_medium');
      const theta1 = Number(laser?.properties?.incidentAngle ?? 35);
      const wavelength = Number(laser?.properties?.wavelength ?? 532);
      const n1 = Number(med?.properties?.n1 ?? 1.0);
      const n2 = Number(med?.properties?.n2 ?? 1.52);

      const cx = 400;
      const cy = 220;
      const sinT2 = (n1 * Math.sin((theta1 * Math.PI) / 180)) / Math.max(0.5, n2);
      const isTIR = Math.abs(sinT2) > 1;
      const theta2 = isTIR ? theta1 : (Math.asin(sinT2) * 180) / Math.PI;

      const r1 = (theta1 * Math.PI) / 180;
      const r2 = (theta2 * Math.PI) / 180;
      const rayLen = 175;
      const srcX = cx - rayLen * Math.sin(r1);
      const srcY = cy - rayLen * Math.cos(r1);
      const endX = cx + rayLen * Math.sin(r2);
      const endY = isTIR ? cy - rayLen * Math.cos(r2) : cy + rayLen * Math.cos(r2);

      const laserColor =
        wavelength < 490 ? '#2563EB' : wavelength < 580 ? '#16A34A' : '#EF4444';

      return (
        <g>
          {/* Upper & Lower Optical Media */}
          <rect x={40} y={cy} width={VIEW_W - 80} height={180} rx={14} fill="#EFF6FF" stroke="#2563EB" strokeWidth={2.5} />
          <line x1={cx} y1={42} x2={cx} y2={398} stroke="#94A3B8" strokeDasharray="6 5" strokeWidth={2} />

          {/* Incident Ray */}
          <line x1={srcX} y1={srcY} x2={cx} y2={cy} stroke={laserColor} strokeWidth={4.5} strokeLinecap="round" />
          {/* Refracted or TIR Ray */}
          <line x1={cx} y1={cy} x2={endX} y2={endY} stroke={laserColor} strokeWidth={4.5} strokeLinecap="round" />

          {/* Laser Pointer Housing */}
          <g
            className="cursor-pointer"
            onClick={e => {
              e.stopPropagation();
              if (laser) onSelectComponent(laser.id);
            }}
          >
            <circle cx={srcX} cy={srcY} r={14} fill="#FACC15" stroke="#0F172A" strokeWidth={2.5} />
            <circle cx={cx} cy={cy} r={6} fill="#0F172A" />
          </g>

          <rect x={20} y={16} width={330} height={28} rx={10} fill="#EFF6FF" stroke="#BFDBFE" strokeWidth={1.5} />
          <text x={32} y={34} className="fill-blue-700 text-[11px] font-mono font-semibold">
            {isTIR ? `Total Internal Reflection (θ=${theta1}°)` : `θ₁=${theta1}° (n₁=${n1.toFixed(2)}) → θ₂=${theta2.toFixed(1)}° (n₂=${n2.toFixed(2)})`}
          </text>
        </g>
      );
    }

    if (modelId === 'wave_motion') {
      const wg = spec.components.find(c => c.type === 'wave_generator');
      const freq = Number(wg?.properties?.frequency ?? 2.5);
      const amp = Number(wg?.properties?.amplitude ?? 1.2);
      const speed = Number(wg?.properties?.waveSpeed ?? 12);
      const lambda = speed / Math.max(0.1, freq);

      const midY = 230;
      const startX = 70;
      const width = 660;
      const pxAmp = amp * 52;
      const pts: string[] = [];
      for (let i = 0; i <= 80; i++) {
        const xPx = startX + (width * i) / 80;
        const xMeters = (i / 80) * 12;
        const y = midY - pxAmp * Math.sin(2 * Math.PI * (xMeters / Math.max(0.25, lambda) - freq * simTime * 0.45));
        pts.push(`${xPx.toFixed(1)},${y.toFixed(1)}`);
      }

      return (
        <g>
          <line x1={startX} y1={midY} x2={startX + width} y2={midY} stroke="#CBD5E1" strokeDasharray="6 5" strokeWidth={2} />
          <polyline points={pts.join(' ')} fill="none" stroke="#2563EB" strokeWidth={4.5} strokeLinecap="round" />
          <circle
            cx={startX}
            cy={midY - pxAmp * Math.sin(-2 * Math.PI * freq * simTime * 0.45)}
            r={12}
            fill="#EF4444"
            stroke="#0F172A"
            strokeWidth={2.5}
            className="cursor-pointer"
            onClick={e => {
              e.stopPropagation();
              if (wg) onSelectComponent(wg.id);
            }}
          />
          <rect x={20} y={16} width={285} height={28} rx={10} fill="#FEF9C3" stroke="#FDE047" strokeWidth={1.5} />
          <text x={32} y={34} className="fill-slate-900 text-[11px] font-mono font-semibold">
            f = {freq.toFixed(1)} Hz · A = {amp.toFixed(1)} m · λ = {lambda.toFixed(2)} m
          </text>
        </g>
      );
    }

    if (modelId === 'universal_stem') {
      const style = spec.simulation.universalConfig?.visualStyle || 'beaker';
      const params = spec.components.filter(c => c.type === 'param_node');
      const primaryOut = spec.outputs[0];
      const primaryCtrl = spec.controls[0];
      const normFactor = primaryCtrl
        ? Math.max(
            0.15,
            Math.min(
              1.0,
              (Number(params[0]?.properties?.value ?? primaryCtrl.min) - primaryCtrl.min) /
                Math.max(1e-6, primaryCtrl.max - primaryCtrl.min)
            )
          )
        : 0.55;
      const pulse = Math.sin(simTime * (2.2 + normFactor * 2.5)) * 6;
      const strokeOutline = isDark ? '#E2E8F0' : '#0F172A';

      return (
        <g>
          {/* Rich Studio-Grade Animated Apparatus per Visual Style */}
          {style === 'beaker' ? (
            <g>
              {/* Lab Stand & Base */}
              <rect x={282} y={76} width={12} height={304} rx={6} fill="#2563EB" stroke="#1E3A8A" strokeWidth={2} />
              <rect x={264} y={372} width={272} height={14} rx={7} fill={isDark ? '#334155' : '#1E293B'} />
              <rect x={288} y={136} width={92} height={10} rx={5} fill="#FACC15" stroke={strokeOutline} strokeWidth={1.8} />
              {/* Erlenmeyer Flask Body */}
              <path
                d="M 372 118 L 428 118 L 428 164 L 486 346 Q 492 366 470 366 L 330 366 Q 308 366 314 346 L 372 164 Z"
                fill={isDark ? '#1E293B' : '#FFFFFF'}
                stroke={strokeOutline}
                strokeWidth={3}
              />
              {/* Animated Liquid Fill */}
              <path
                d={`M ${346 - normFactor * 14} ${288 - normFactor * 48 + pulse * 0.45} Q 400 ${280 - normFactor * 48 - pulse * 0.8} ${454 + normFactor * 14} ${288 - normFactor * 48 + pulse * 0.45} L 480 348 Q 484 360 468 360 L 332 360 Q 316 360 320 348 Z`}
                fill={normFactor > 0.65 ? '#EF4444' : normFactor > 0.35 ? '#38BDF8' : '#2563EB'}
                fillOpacity={0.72}
              />
              {/* Rising Effervescent Bubbles */}
              {[0, 1, 2, 3, 4].map(i => {
                const bx = 358 + ((i * 23) % 86);
                const by = 345 - ((simTime * (36 + i * 11) + i * 28) % 85);
                return (
                  <circle
                    key={i}
                    cx={bx}
                    cy={by}
                    r={3.5 + (i % 3)}
                    fill={i % 2 === 0 ? '#FACC15' : '#FFFFFF'}
                    fillOpacity={0.85}
                  />
                );
              })}
              {/* Rim */}
              <rect x={364} y={110} width={72} height={10} rx={5} fill="#2563EB" stroke={strokeOutline} strokeWidth={2} />
            </g>
          ) : style === 'thermal' ? (
            <g>
              {/* Insulated Calorimeter Chamber */}
              <rect
                x={310}
                y={108}
                width={180}
                height={224}
                rx={18}
                fill={isDark ? '#1E293B' : '#F8FAFC'}
                stroke="#2563EB"
                strokeWidth={3.5}
              />
              <rect
                x={318}
                y={144}
                width={164}
                height={180}
                rx={12}
                fill={normFactor > 0.6 ? '#FEE2E2' : '#EFF6FF'}
                fillOpacity={isDark ? 0.25 : 0.85}
              />
              {/* Animated Heating Base Coil */}
              <rect x={330} y={338} width={140} height={14} rx={7} fill="#EF4444" stroke={strokeOutline} strokeWidth={2} />
              {simRunning && (
                <path
                  d={`M 355 338 Q 370 ${318 + pulse} 385 338 Q 400 ${316 - pulse} 415 338 Q 430 ${318 + pulse} 445 338`}
                  fill="#FACC15"
                  stroke="#EF4444"
                  strokeWidth={2}
                />
              )}
              {/* Thermal Convection Particles */}
              {Array.from({ length: 10 }, (_, i) => {
                const speed = 1 + normFactor * 1.8;
                const px = 335 + Math.abs(Math.sin(simTime * speed + i * 1.4)) * 130;
                const py = 160 + Math.abs(Math.cos(simTime * speed * 1.15 + i * 1.9)) * 145;
                const pColor = i % 3 === 0 ? '#EF4444' : i % 3 === 1 ? '#FACC15' : '#2563EB';
                return <circle key={i} cx={px} cy={py} r={5.5} fill={pColor} stroke="#0F172A" strokeWidth={1.4} />;
              })}
              {/* Side Thermometer Gauge */}
              <rect x={508} y={128} width={18} height={188} rx={9} fill={isDark ? '#1E293B' : '#FFFFFF'} stroke={strokeOutline} strokeWidth={2} />
              <rect
                x={512}
                y={280 - normFactor * 135}
                width={10}
                height={30 + normFactor * 135}
                rx={5}
                fill="#EF4444"
              />
              <circle cx={517} cy={306} r={12} fill="#EF4444" stroke={strokeOutline} strokeWidth={2} />
            </g>
          ) : style === 'optics' ? (
            <g>
              {/* Optical Bench Rail */}
              <rect x={210} y={326} width={380} height={14} rx={7} fill="#2563EB" stroke="#1E3A8A" strokeWidth={2} />
              {/* Glass Prism */}
              <polygon
                points="400,114 494,304 306,304"
                fill="#EFF6FF"
                fillOpacity={isDark ? 0.22 : 0.9}
                stroke="#2563EB"
                strokeWidth={3.5}
                strokeLinejoin="round"
              />
              <line x1={328} y1={212} x2={472} y2={212} stroke="#94A3B8" strokeDasharray="5 5" strokeWidth={1.8} />
              {/* Laser Source */}
              <rect x={198} y={178} width={44} height={24} rx={8} fill="#FACC15" stroke={strokeOutline} strokeWidth={2.2} />
              <line
                x1={242}
                y1={190}
                x2={358}
                y2={208}
                stroke="#FACC15"
                strokeWidth={5}
                strokeLinecap="round"
              />
              {/* Refracted Multi-Color Spectrum Dispersion */}
              <line x1={358} y1={208} x2={446} y2={214} stroke="#EF4444" strokeWidth={4} strokeLinecap="round" />
              <line x1={446} y1={214} x2={598} y2={232 + normFactor * 26} stroke="#EF4444" strokeWidth={4} strokeLinecap="round" />
              <line x1={446} y1={214} x2={598} y2={248 + normFactor * 30} stroke="#FACC15" strokeWidth={3.5} strokeLinecap="round" />
              <line x1={446} y1={214} x2={598} y2={264 + normFactor * 34} stroke="#10B981" strokeWidth={3.5} strokeLinecap="round" />
              <line x1={446} y1={214} x2={598} y2={280 + normFactor * 38} stroke="#2563EB" strokeWidth={4} strokeLinecap="round" />
              {simRunning && (
                <circle
                  cx={242 + ((simTime * 160) % 116)}
                  cy={190 + ((simTime * 160) % 116) * 0.155}
                  r={4.5}
                  fill="#FFFFFF"
                />
              )}
            </g>
          ) : style === 'wave' ? (
            <g>
              {(() => {
                const wavePts: string[] = [];
                const midY = 224;
                const ampPx = 28 + normFactor * 54;
                const freq = 1.6 + normFactor * 2.4;
                for (let i = 0; i <= 72; i++) {
                  const x = 220 + (360 * i) / 72;
                  const y = midY - ampPx * Math.sin((i / 72) * Math.PI * 2 * freq - simTime * 3.8);
                  wavePts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
                }
                const srcY = midY - ampPx * Math.sin(-simTime * 3.8);
                return (
                  <g>
                    <line x1={220} y1={midY} x2={580} y2={midY} stroke="#94A3B8" strokeDasharray="6 5" strokeWidth={2} />
                    <polyline points={wavePts.join(' ')} fill="none" stroke="#2563EB" strokeWidth={4.5} strokeLinecap="round" />
                    <polyline points={wavePts.join(' ')} fill="none" stroke="#38BDF8" strokeOpacity={0.45} strokeWidth={9} strokeLinecap="round" />
                    <circle cx={220} cy={srcY} r={12} fill="#EF4444" stroke={strokeOutline} strokeWidth={2.5} />
                    <circle cx={400} cy={midY} r={6} fill="#FACC15" stroke={strokeOutline} strokeWidth={1.8} />
                  </g>
                );
              })()}
            </g>
          ) : style === 'circuit' ? (
            <g>
              {/* Animated Closed DC / Electromagnetic Loop */}
              <rect
                x={255}
                y={128}
                width={290}
                height={186}
                rx={22}
                fill="none"
                stroke="#2563EB"
                strokeWidth={5}
              />
              {simRunning && (
                <rect
                  x={255}
                  y={128}
                  width={290}
                  height={186}
                  rx={22}
                  fill="none"
                  stroke="#FACC15"
                  strokeWidth={3}
                  strokeDasharray="8 18"
                  strokeDashoffset={-((simTime * (35 + normFactor * 60)) % 26)}
                />
              )}
              {/* Battery Node Left */}
              <rect x={232} y={190} width={46} height={62} rx={12} fill="#FACC15" stroke={strokeOutline} strokeWidth={2.5} />
              <text x={255} y={226} textAnchor="middle" className="fill-slate-900 text-[13px] font-mono font-extrabold">
                +V
              </text>
              {/* Zigzag Resistor Top */}
              <rect x={352} y={108} width={96} height={40} rx={12} fill="#EF4444" stroke={strokeOutline} strokeWidth={2.5} />
              <polyline
                points="366,128 377,118 389,138 401,118 413,138 425,118 434,128"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={2.6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Capacitor / Load Right */}
              <rect x={522} y={190} width={46} height={62} rx={12} fill={isDark ? '#1E293B' : '#EFF6FF'} stroke="#2563EB" strokeWidth={2.5} />
              <line x1={538} y1={206} x2={538} y2={236} stroke="#2563EB" strokeWidth={4} strokeLinecap="round" />
              <line x1={552} y1={206} x2={552} y2={236} stroke="#EF4444" strokeWidth={4} strokeLinecap="round" />
              {/* Bottom Meter Pill */}
              <rect x={356} y={294} width={88} height={38} rx={12} fill="#2563EB" stroke={strokeOutline} strokeWidth={2.2} />
              <text x={400} y={317} textAnchor="middle" className="fill-white text-[11px] font-mono font-bold">
                ACTIVE
              </text>
            </g>
          ) : (
            /* Mechanics: Animated Harmonic Spring & Vector Block */
            <g>
              <rect x={315} y={88} width={170} height={14} rx={7} fill="#2563EB" stroke="#1E3A8A" strokeWidth={2} />
              {(() => {
                const eqY = 236;
                const disp = (18 + normFactor * 36) * Math.cos(simTime * (2.4 + normFactor * 2));
                const blockY = eqY + disp;
                const span = Math.max(46, blockY - 28 - 102);
                const pts: string[] = ['400,102'];
                for (let i = 1; i <= 12; i++) {
                  const off = i === 12 ? 0 : i % 2 === 0 ? 18 : -18;
                  pts.push(`${400 + off},${102 + (span * i) / 12}`);
                }
                return (
                  <g>
                    <line x1={275} y1={eqY} x2={525} y2={eqY} stroke="#EF4444" strokeOpacity={0.45} strokeDasharray="6 5" strokeWidth={2} />
                    <polyline points={pts.join(' ')} fill="none" stroke="#2563EB" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
                    <rect x={356} y={blockY - 26} width={88} height={52} rx={12} fill="#FACC15" stroke={strokeOutline} strokeWidth={2.5} />
                    <rect x={358} y={blockY - 9} width={84} height={18} fill="#EF4444" />
                    <text x={400} y={blockY + 4} textAnchor="middle" className="fill-white text-[11px] font-mono font-bold">
                      {primaryOut ? `${primaryOut.value} ${primaryOut.unit}` : 'SYSTEM'}
                    </text>
                  </g>
                );
              })()}
            </g>
          )}

          {/* Parameter Cards on Stage */}
          {params.slice(0, 4).map((p, idx) => {
            const x = p.position?.x ?? (idx % 2 === 0 ? 130 : 670);
            const y = p.position?.y ?? (idx < 2 ? 140 : 280);
            const ctrl = spec.controls.find(c => c.componentId === p.id);
            const isSel = selectedComponentId === p.id;
            return (
              <g
                key={p.id}
                transform={`translate(${x}, ${y})`}
                className="cursor-pointer"
                onClick={e => {
                  e.stopPropagation();
                  onSelectComponent(p.id);
                }}
              >
                <rect
                  x={-78}
                  y={-30}
                  width={156}
                  height={60}
                  rx={12}
                  fill={isDark ? '#1E293B' : '#FFFFFF'}
                  stroke={isSel ? '#2563EB' : isDark ? '#475569' : '#0F172A'}
                  strokeWidth={isSel ? 3 : 2}
                />
                <rect x={-77} y={-29} width={154} height={20} rx={10} fill={idx % 2 === 0 ? '#FACC15' : '#2563EB'} />
                <text
                  x={0}
                  y={-15}
                  textAnchor="middle"
                  fill={idx % 2 === 0 ? '#0F172A' : '#FFFFFF'}
                  className="text-[10px] font-mono font-bold"
                >
                  {p.label}
                </text>
                <text
                  x={0}
                  y={14}
                  textAnchor="middle"
                  className={cn('text-[13px] font-mono font-bold', isDark ? 'fill-white' : 'fill-slate-900')}
                >
                  {Number(p.properties?.value ?? 0)} {ctrl?.unit || String(p.properties?.unit || '')}
                </text>
              </g>
            );
          })}

          {primaryOut && (
            <g>
              <rect x={20} y={16} width={340} height={28} rx={10} fill={isDark ? '#1E293B' : '#EFF6FF'} stroke="#2563EB" strokeOpacity={0.5} strokeWidth={1.5} />
              <text x={32} y={34} className={cn('text-[11px] font-mono font-semibold', isDark ? 'fill-sky-300' : 'fill-blue-700')}>
                {primaryOut.label}: {primaryOut.value} {primaryOut.unit}
              </text>
            </g>
          )}
        </g>
      );
    }

    return null;
  };

  const renderCircuitNode = (comp: LabComponent) => {
    const pos = getCompPos(comp);
    const isSelected = selectedComponentId === comp.id;
    const isConnectSrc = connectFromId === comp.id;
    const meta = METADATA_CATALOGUE[comp.type];

    let headerBg = '#2563EB';
    let headerText = '#FFFFFF';
    let badgeTag = 'NODE';

    if (comp.type === 'power_source') {
      headerBg = '#FACC15';
      headerText = '#0F172A';
      badgeTag = 'BATTERY';
    } else if (comp.type === 'resistor') {
      headerBg = '#EF4444';
      headerText = '#FFFFFF';
      badgeTag = 'RESISTOR';
    } else if (comp.type === 'capacitor') {
      headerBg = '#2563EB';
      headerText = '#FFFFFF';
      badgeTag = 'CAPACITOR';
    } else if (comp.type === 'switch') {
      headerBg = comp.properties.closed !== false ? '#2563EB' : '#EF4444';
      headerText = '#FFFFFF';
      badgeTag = 'SWITCH';
    } else if (comp.type === 'ammeter') {
      headerBg = '#FACC15';
      headerText = '#0F172A';
      badgeTag = 'AMMETER';
    } else if (comp.type === 'voltmeter') {
      headerBg = '#2563EB';
      headerText = '#FFFFFF';
      badgeTag = 'VOLTMETER';
    }

    return (
      <g
        key={comp.id}
        transform={`translate(${pos.x}, ${pos.y})`}
        onPointerDown={e => {
          e.stopPropagation();
          if (connectFromId && connectFromId !== comp.id && onConnectComponents) {
            onConnectComponents(connectFromId, comp.id);
            return;
          }
          onSelectComponent(comp.id);
          setDraggingId(comp.id);
          setDragPos(pos);
        }}
        className="cursor-grab active:cursor-grabbing"
      >
        {(isSelected || isConnectSrc) && (
          <rect
            x={-55}
            y={-38}
            width={110}
            height={76}
            rx={16}
            fill="none"
            stroke={isConnectSrc ? '#EF4444' : '#2563EB'}
            strokeWidth={2.5}
            strokeDasharray={isConnectSrc ? '5 4' : undefined}
          />
        )}

        <rect x={-48} y={-29} width={96} height={62} rx={12} fill={isDark ? '#0F172A' : '#CBD5E1'} />
        <rect
          x={-48}
          y={-32}
          width={96}
          height={62}
          rx={12}
          fill={isDark ? '#1E293B' : '#FFFFFF'}
          stroke={isSelected ? '#2563EB' : isDark ? '#334155' : '#1E293B'}
          strokeWidth={2}
        />

        <path d="M -47 -20 A 11 11 0 0 1 -36 -31 L 36 -31 A 11 11 0 0 1 47 -20 L 47 -12 L -47 -12 Z" fill={headerBg} />
        <text x={0} y={-18} textAnchor="middle" fill={headerText} className="text-[9.5px] font-mono font-bold tracking-wider">
          {comp.label} · {badgeTag}
        </text>

        {comp.type === 'power_source' && (
          <text x={0} y={13} textAnchor="middle" className={cn('text-[14px] font-mono font-bold', isDark ? 'fill-white' : 'fill-slate-900')}>
            {Number(comp.properties.voltage ?? 0).toFixed(1)} V
          </text>
        )}

        {comp.type === 'resistor' && (
          <g>
            <polyline points="-26,4 -18,-2 -10,10 -2,-2 6,10 14,-2 22,4" fill="none" stroke="#EF4444" strokeWidth={2} />
            <text x={0} y={23} textAnchor="middle" className={cn('text-[11px] font-mono font-bold', isDark ? 'fill-white' : 'fill-slate-900')}>
              {Number(comp.properties.resistance ?? 0).toFixed(0)} Ω
            </text>
          </g>
        )}

        {comp.type === 'capacitor' && (
          <text x={0} y={13} textAnchor="middle" className={cn('text-[13px] font-mono font-bold', isDark ? 'fill-white' : 'fill-slate-900')}>
            {Number(comp.properties.capacitance ?? 0).toFixed(0)} μF
          </text>
        )}

        {comp.type === 'switch' && (
          <g
            onClick={e => {
              e.stopPropagation();
              onToggleSwitch(comp.id, comp.properties.closed === false);
            }}
            className="cursor-pointer"
          >
            <text
              x={0}
              y={13}
              textAnchor="middle"
              className={cn(
                'text-[12px] font-mono font-bold',
                comp.properties.closed !== false ? 'fill-blue-600 dark:fill-blue-400' : 'fill-red-600 dark:fill-red-400'
              )}
            >
              {comp.properties.closed !== false ? 'CLOSED (ON)' : 'OPEN (OFF)'}
            </text>
          </g>
        )}

        {comp.type === 'ammeter' && (
          <text x={0} y={13} textAnchor="middle" className="fill-blue-600 dark:fill-sky-400 text-[13px] font-mono font-bold">
            {currentOut.toFixed(3)} A
          </text>
        )}

        {comp.type === 'voltmeter' && (
          <text x={0} y={13} textAnchor="middle" className="fill-red-600 dark:fill-rose-400 text-[13px] font-mono font-bold">
            {voltageOut.toFixed(2)} V
          </text>
        )}

        {(comp.type === 'sensor' || comp.type === 'environment') && (
          <text x={0} y={13} textAnchor="middle" className={cn('text-[11px] font-mono font-semibold', isDark ? 'fill-slate-200' : 'fill-slate-800')}>
            {comp.type === 'environment'
              ? `g = ${Number(comp.properties.gravity ?? 9.81).toFixed(2)}`
              : meta.displayName}
          </text>
        )}
      </g>
    );
  };

  const isCircuitModel = modelId === 'ohms_law' || modelId === 'rc_circuit';

  return (
    <div className="relative w-full h-full bg-white dark:bg-[#0F172A] lab-stage-surface select-none overflow-hidden">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full block touch-none"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onClick={() => onSelectComponent(null)}
      >
        <defs>
          <pattern id="labDotGrid" width="28" height="28" patternUnits="userSpaceOnUse">
            <circle cx="14" cy="14" r="1.3" fill={isDark ? 'rgba(148,163,184,0.16)' : 'rgba(37,99,235,0.13)'} />
          </pattern>
        </defs>

        <rect width={VIEW_W} height={VIEW_H} fill="url(#labDotGrid)" />

        {!isCircuitModel && renderPhysicsStage()}

        {isCircuitModel &&
          spec.connections.map(conn => {
            const from = spec.components.find(c => c.id === conn.from);
            const to = spec.components.find(c => c.id === conn.to);
            if (!from || !to) return null;
            const p1 = getCompPos(from);
            const p2 = getCompPos(to);
            const pulseOffset = ((simTime * Math.min(65, Math.max(10, currentOut * 450))) % 24) * -1;

            return (
              <g key={conn.id}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={currentOut > 0 ? '#2563EB' : isDark ? '#475569' : '#94A3B8'}
                  strokeWidth={4.5}
                  strokeLinecap="round"
                />
                {simRunning && currentOut > 0 && (
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#FACC15"
                    strokeWidth={3}
                    strokeDasharray="5 19"
                    strokeDashoffset={pulseOffset}
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}

        {isCircuitModel
          ? spec.components.map(comp => renderCircuitNode(comp))
          : spec.components
              .filter(c => c.type === 'environment' || c.type === 'sensor')
              .map(comp => renderCircuitNode(comp))}
      </svg>

      <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono text-slate-500 dark:text-slate-400">
        <span className="truncate px-2.5 py-1 rounded-lg bg-white/85 dark:bg-slate-900/85 backdrop-blur-xs border border-slate-200/70 dark:border-slate-700/60">
          {isCircuitModel
            ? 'Tap a part to select · Drag to move · Tap switch to flip ON/OFF'
            : 'Tap apparatus or parameters to select for Lab Guide'}
        </span>
        <span className="shrink-0 px-2 py-1 rounded-lg bg-white/85 dark:bg-slate-900/85 backdrop-blur-xs border border-slate-200/70 dark:border-slate-700/60">
          LabSpec v{spec.version}
        </span>
      </div>
    </div>
  );
}
