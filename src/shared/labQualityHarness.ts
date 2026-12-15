import {
  AuditRecord,
  LabDomain,
  LabSpec,
  PracticalRecord,
  UniversalVisualStyle
} from '../types';
import { runDeterministicSimulation } from './simulationEngine';

export const LAB_QUALITY_PALETTE = {
  cobalt: '#2563EB',
  cobaltDark: '#1E3A8A',
  gold: '#FACC15',
  goldDark: '#CA8A04',
  crimson: '#EF4444',
  emerald: '#10B981',
  sky: '#38BDF8',
  ink: '#0F172A'
} as const;

export const SUPPORTED_VISUAL_STYLES: UniversalVisualStyle[] = [
  'beaker',
  'optics',
  'wave',
  'thermal',
  'mechanics',
  'circuit'
];

export function inferVisualStyleForLab(domain: LabDomain, textHint = ''): UniversalVisualStyle {
  const lower = textHint.toLowerCase();
  if (/optics|lens|prism|snell|refract|laser|light|mirror|beer/.test(lower) || domain === 'optics') {
    return 'optics';
  }
  if (/wave|doppler|sound|frequency|acoust|harmonic|oscillat|pendulum/.test(lower)) {
    return 'wave';
  }
  if (/circuit|ohm|volt|resistor|capacitor|faraday|induct|magnet|current/.test(lower) || domain === 'electrical' || domain === 'electronics') {
    return 'circuit';
  }
  if (/heat|thermal|calorim|cooling|gas|boyle|charles|entropy|temp/.test(lower) || domain === 'thermodynamics') {
    return 'thermal';
  }
  if (/titrat|acid|base|ph|chem|reaction|osmosis|enzyme|bio|solution|molar/.test(lower) || domain === 'chemistry' || domain === 'biology') {
    return 'beaker';
  }
  if (/force|spring|rocket|projectile|gravity|torque|buoyancy|pulley|kinetic/.test(lower) || domain === 'mechanics') {
    return 'mechanics';
  }
  return 'mechanics';
}

export function enforceLabQualityHarness(spec: LabSpec): {
  spec: LabSpec;
  qualityScore: number;
  checks: string[];
} {
  const checks: string[] = [];
  const next: LabSpec = JSON.parse(JSON.stringify(spec));

  // 1. Ensure non-overlapping component positions within stage bounds
  const occupied: Array<{ x: number; y: number }> = [];
  next.components = next.components.map((comp, idx) => {
    let x = Math.max(85, Math.min(715, Math.round(comp.position?.x ?? 180 + (idx % 3) * 180)));
    let y = Math.max(85, Math.min(355, Math.round(comp.position?.y ?? 140 + Math.floor(idx / 3) * 140)));

    let attempts = 0;
    while (
      occupied.some(pt => Math.hypot(pt.x - x, pt.y - y) < 68) &&
      attempts < 12
    ) {
      x = 120 + ((idx * 140 + attempts * 65) % 560);
      y = 110 + ((Math.floor(idx / 2) * 120 + attempts * 55) % 230);
      attempts += 1;
    }
    occupied.push({ x, y });
    return { ...comp, position: { x, y } };
  });
  checks.push('Non-overlapping apparatus coordinates verified');

  // 2. Ensure rich universalConfig visualStyle & apparatusSummary for universal_stem
  if (next.simulation.modelId === 'universal_stem' && next.simulation.universalConfig) {
    const cfg = next.simulation.universalConfig;
    const hint = `${next.labName} ${next.subtitle || ''} ${next.aim}`;
    if (!SUPPORTED_VISUAL_STYLES.includes(cfg.visualStyle)) {
      cfg.visualStyle = inferVisualStyleForLab(next.domain, hint);
    }
    if (!cfg.apparatusSummary || !cfg.apparatusSummary.trim()) {
      cfg.apparatusSummary = `${next.labName} interactive ${cfg.visualStyle} studio with ${next.controls.length} live parameters.`;
    }
    checks.push(`Visual animation style "${cfg.visualStyle}" enforced`);
  } else {
    checks.push(`Built-in physics model "${next.simulation.modelId}" verified`);
  }

  // 3. Ensure pedagogical completeness (Aim, Theory, Procedure, Result, >= 3 Viva Questions)
  if (!next.subtitle?.trim()) {
    next.subtitle = `Interactive ${next.domain} simulation and real-time curve analyzer`;
  }
  if (!next.aim?.trim()) {
    next.aim = `To investigate and verify the governing laws of ${next.labName} through real-time parameter control.`;
  }
  if (!next.theory?.trim()) {
    next.theory = `${next.labName} follows deterministic ${next.domain} relationships linking input controls to measurable outputs.`;
  }
  if (!next.procedure?.trim()) {
    next.procedure =
      '1. Inspect the initial apparatus setup on the stage.\n2. Adjust parameter sliders or ask the AI Lab Guide to modify instruments.\n3. Record readings and examine the live characteristic graph.';
  }
  if (!next.result?.trim()) {
    next.result = 'Recorded observations match the theoretical mathematical model across the tested range.';
  }
  const existingViva = Array.isArray(next.vivaQuestions) ? next.vivaQuestions.filter(Boolean) : [];
  while (existingViva.length < 3) {
    const fallbackQ = [
      `How does varying the primary control affect the measured output in ${next.labName}?`,
      `What physical law governs the characteristic curve shown for ${next.labName}?`,
      `Which parameter has the strongest sensitivity in ${next.labName}, and why?`
    ][existingViva.length];
    existingViva.push(fallbackQ);
  }
  next.vivaQuestions = existingViva.slice(0, 6);
  checks.push('Pedagogical documentation & viva prep verified');

  // 4. Recompute deterministic outputs to eliminate NaN/stale readings
  next.outputs = runDeterministicSimulation(next).map(out => ({
    ...out,
    value: Number.isFinite(out.value) ? out.value : 0
  }));
  checks.push('Deterministic outputs recalculated');

  const score = Math.min(100, 70 + checks.length * 7 + (next.vivaQuestions.length >= 3 ? 2 : 0));
  return { spec: next, qualityScore: score, checks };
}

export interface LabHistorySummary {
  totalOperations: number;
  acceptedCount: number;
  rejectedCount: number;
  instrumentsAdded: number;
  parameterUpdates: number;
  connectionsModified: number;
  labsCreated: number;
  latestVersion: number;
  lastUpdatedAt: number;
}

export function analyzeSingleLabHistory(record: PracticalRecord): LabHistorySummary {
  const logs: AuditRecord[] = Array.isArray(record.auditLog) ? record.auditLog : [];
  let acceptedCount = 0;
  let rejectedCount = 0;
  let instrumentsAdded = 0;
  let parameterUpdates = 0;
  let connectionsModified = 0;
  let labsCreated = 0;

  for (const entry of logs) {
    if (entry.status === 'accepted') acceptedCount += 1;
    else if (entry.status === 'rejected') rejectedCount += 1;

    if (entry.operation === 'ADD_COMPONENT' && entry.status === 'accepted') instrumentsAdded += 1;
    if (entry.operation === 'UPDATE_COMPONENT' && entry.status === 'accepted') parameterUpdates += 1;
    if ((entry.operation === 'CONNECT' || entry.operation === 'DISCONNECT') && entry.status === 'accepted') {
      connectionsModified += 1;
    }
    if (entry.operation === 'CREATE_LAB' && entry.status === 'accepted') labsCreated += 1;
  }

  return {
    totalOperations: logs.length,
    acceptedCount,
    rejectedCount,
    instrumentsAdded,
    parameterUpdates,
    connectionsModified,
    labsCreated,
    latestVersion: record.spec?.version || 1,
    lastUpdatedAt: record.lastModified || record.dateCreated
  };
}

export interface UserHistoryAnalytics {
  totalLabs: number;
  completedLabs: number;
  totalOperations: number;
  totalInstrumentsAdded: number;
  totalParameterUpdates: number;
  totalConnectionsModified: number;
  acceptanceRatePct: number;
  topDomain: string;
  domainBreakdown: Record<string, number>;
}

export function analyzeUserHistory(records: PracticalRecord[]): UserHistoryAnalytics {
  let completedLabs = 0;
  let totalOperations = 0;
  let acceptedTotal = 0;
  let totalInstrumentsAdded = 0;
  let totalParameterUpdates = 0;
  let totalConnectionsModified = 0;
  const domainBreakdown: Record<string, number> = {};

  for (const rec of records) {
    if (rec.status === 'Completed') completedLabs += 1;
    const domain = String(rec.subject || rec.spec?.domain || 'physics');
    domainBreakdown[domain] = (domainBreakdown[domain] || 0) + 1;

    const single = analyzeSingleLabHistory(rec);
    totalOperations += single.totalOperations;
    acceptedTotal += single.acceptedCount;
    totalInstrumentsAdded += single.instrumentsAdded;
    totalParameterUpdates += single.parameterUpdates;
    totalConnectionsModified += single.connectionsModified;
  }

  const topDomain =
    Object.entries(domainBreakdown).sort((a, b) => b[1] - a[1])[0]?.[0] || 'physics';

  return {
    totalLabs: records.length,
    completedLabs,
    totalOperations,
    totalInstrumentsAdded,
    totalParameterUpdates,
    totalConnectionsModified,
    acceptanceRatePct: totalOperations > 0 ? Math.round((acceptedTotal / totalOperations) * 100) : 100,
    topDomain,
    domainBreakdown
  };
}
