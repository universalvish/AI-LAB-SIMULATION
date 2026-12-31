import { LabOutput, LabSpec, UniversalOutputFormula } from '../types';

function numProp(
  spec: LabSpec,
  type: string,
  key: string,
  fallback: number
): number {
  const comp = spec.components.find(c => c.type === type);
  const val = comp?.properties?.[key];
  return typeof val === 'number' && !isNaN(val) ? val : fallback;
}

function allNumProps(spec: LabSpec, type: string, key: string): number[] {
  return spec.components
    .filter(c => c.type === type)
    .map(c => c.properties?.[key])
    .filter((v): v is number => typeof v === 'number' && !isNaN(v));
}

function isCircuitClosed(spec: LabSpec): boolean {
  const switches = spec.components.filter(c => c.type === 'switch');
  if (switches.length === 0) return true;
  return switches.every(s => s.properties?.closed !== false);
}

function hasValidCircuitLoop(spec: LabSpec): boolean {
  const hasSource = spec.components.some(c => c.type === 'power_source');
  const hasLoad = spec.components.some(c => c.type === 'resistor' || c.type === 'capacitor');
  if (!hasSource || !hasLoad) return false;

  if (spec.connections.length > 0) {
    const sourceIds = new Set(spec.components.filter(c => c.type === 'power_source').map(c => c.id));
    return spec.connections.some(conn => sourceIds.has(conn.from) || sourceIds.has(conn.to));
  }
  return true;
}

function calculateTitrationPh(
  vaMl: number,
  ma: number,
  vbMl: number,
  mb: number
): number {
  const totalVol = Math.max(1, vaMl + vbMl);
  const molesAcid = vaMl * ma;
  const molesBase = vbMl * mb;
  const diff = molesAcid - molesBase;

  if (Math.abs(diff) < 1e-6) return 7.0;
  if (diff > 0) {
    const hConc = diff / totalVol;
    return Math.max(0.5, Math.min(7, -Math.log10(Math.max(1e-7, hConc))));
  }
  const ohConc = Math.abs(diff) / totalVol;
  const poh = -Math.log10(Math.max(1e-7, ohConc));
  return Math.max(7, Math.min(13.8, 14 - poh));
}

function evaluateUniversalFormula(
  formula: UniversalOutputFormula,
  paramValues: number[]
): number {
  const safePow = (base: number, exp: number): number => {
    const res = Math.pow(base, exp);
    if (Number.isFinite(res)) return res;
    const absRes = Math.pow(Math.abs(base), exp);
    return Number.isFinite(absRes) ? absRes : 0;
  };
  const x = Number.isFinite(paramValues[formula.xIndex]) ? paramValues[formula.xIndex] : 1;
  const rawY = formula.yIndex !== undefined ? paramValues[formula.yIndex] : 1;
  const y = Number.isFinite(rawY) ? rawY : 1;
  const xp = Number.isFinite(formula.xPower) ? (formula.xPower as number) : 1;
  const yp = Number.isFinite(formula.yPower) ? (formula.yPower as number) : 1;
  const k = isFinite(formula.coefficient) ? formula.coefficient : 1;

  if (formula.mode === 'ratio') {
    const denom = Math.max(1e-4, Math.abs(safePow(Math.max(1e-4, Math.abs(y)), yp)));
    return k * (safePow(x, xp) / denom);
  }
  if (formula.mode === 'power') {
    return k * safePow(x, xp);
  }
  if (formula.mode === 'exponential_decay') {
    return k * Math.exp(-Math.abs(x) * Math.max(0.01, Math.abs(yp)));
  }
  if (formula.mode === 'sum') {
    return k * (x + y);
  }
  return k * safePow(x, xp) * safePow(y, yp);
}

export function runDeterministicSimulation(spec: LabSpec): LabOutput[] {
  const modelId = spec.simulation.modelId;

  if (modelId === 'ohms_law') {
    const closed = isCircuitClosed(spec);
    const connected = hasValidCircuitLoop(spec);
    const voltage = numProp(spec, 'power_source', 'voltage', 0);
    const resistors = allNumProps(spec, 'resistor', 'resistance');
    const totalResistance = resistors.reduce((acc, r) => acc + Math.max(0.1, r), 0);

    const active = closed && connected && totalResistance > 0;
    const current = active ? voltage / totalResistance : 0;
    const power = active ? voltage * current : 0;

    return [
      {
        key: 'totalResistance',
        label: 'Equivalent Resistance',
        unit: 'Ω',
        value: Number(totalResistance.toFixed(2)),
        formulaText: 'R_eq = Σ R_i'
      },
      {
        key: 'current',
        label: 'Circuit Current (I)',
        unit: 'A',
        value: Number(current.toFixed(4)),
        formulaText: 'I = V / R_eq'
      },
      {
        key: 'power',
        label: 'Dissipated Power (P)',
        unit: 'W',
        value: Number(power.toFixed(3)),
        formulaText: 'P = V × I'
      },
      {
        key: 'voltage',
        label: 'Source Voltage (V)',
        unit: 'V',
        value: Number(voltage.toFixed(2))
      }
    ];
  }

  if (modelId === 'rc_circuit') {
    const closed = isCircuitClosed(spec);
    const connected = hasValidCircuitLoop(spec);
    const voltage = numProp(spec, 'power_source', 'voltage', 0);
    const resistors = allNumProps(spec, 'resistor', 'resistance');
    const totalR = resistors.reduce((acc, r) => acc + Math.max(0.1, r), 0) || 100;
    const capacitanceUf = numProp(spec, 'capacitor', 'capacitance', 470);
    const capacitanceF = capacitanceUf * 1e-6;

    const tau = totalR * capacitanceF;
    const maxCurrent = closed && connected ? voltage / totalR : 0;
    const storedEnergyMj = 0.5 * capacitanceF * voltage * voltage * 1000;

    return [
      {
        key: 'timeConstant',
        label: 'Time Constant (τ)',
        unit: 'ms',
        value: Number((tau * 1000).toFixed(2)),
        formulaText: 'τ = R × C'
      },
      {
        key: 'maxCurrent',
        label: 'Peak Current (I₀)',
        unit: 'A',
        value: Number(maxCurrent.toFixed(4)),
        formulaText: 'I₀ = V / R'
      },
      {
        key: 'storedEnergy',
        label: 'Max Energy (E)',
        unit: 'mJ',
        value: Number(storedEnergyMj.toFixed(3)),
        formulaText: 'E = ½ C V²'
      },
      {
        key: 'voltage',
        label: 'Supply Voltage',
        unit: 'V',
        value: Number(voltage.toFixed(2))
      }
    ];
  }

  if (modelId === 'pendulum') {
    const length = numProp(spec, 'pendulum_bob', 'length', 1.5);
    const mass = numProp(spec, 'pendulum_bob', 'mass', 1.0);
    const angleDeg = numProp(spec, 'pendulum_bob', 'initialAngle', 25);
    const gravity = numProp(spec, 'environment', 'gravity', 9.81);

    const period = 2 * Math.PI * Math.sqrt(Math.max(0, length) / Math.max(0.1, gravity));
    const frequency = 1 / period;
    const rad = (angleDeg * Math.PI) / 180;
    const maxSpeed = Math.sqrt(Math.max(0, 2 * gravity * length * (1 - Math.cos(rad))));
    const potentialEnergy = mass * gravity * length * (1 - Math.cos(rad));

    return [
      {
        key: 'period',
        label: 'Period (T)',
        unit: 's',
        value: Number(period.toFixed(3)),
        formulaText: 'T = 2π√(L / g)'
      },
      {
        key: 'frequency',
        label: 'Frequency (f)',
        unit: 'Hz',
        value: Number(frequency.toFixed(3)),
        formulaText: 'f = 1 / T'
      },
      {
        key: 'maxSpeed',
        label: 'Peak Speed (vₘₐₓ)',
        unit: 'm/s',
        value: Number(maxSpeed.toFixed(3)),
        formulaText: 'vₘₐₓ = √(2gL(1 - cos θ₀))'
      },
      {
        key: 'potentialEnergy',
        label: 'Max Potential Energy',
        unit: 'J',
        value: Number(potentialEnergy.toFixed(3))
      }
    ];
  }

  if (modelId === 'spring_mass') {
    const k = numProp(spec, 'spring', 'stiffness', 18);
    const x0 = numProp(spec, 'spring', 'displacement', 0.5);
    const mass = numProp(spec, 'mass_block', 'mass', 1.5);

    const period = 2 * Math.PI * Math.sqrt(Math.max(0, mass) / Math.max(0.1, k));
    const frequency = 1 / period;
    const restoringForce = -k * x0;
    const elasticEnergy = 0.5 * k * x0 * x0;

    return [
      {
        key: 'period',
        label: 'Period (T)',
        unit: 's',
        value: Number(period.toFixed(3)),
        formulaText: 'T = 2π√(m / k)'
      },
      {
        key: 'frequency',
        label: 'Frequency (f)',
        unit: 'Hz',
        value: Number(frequency.toFixed(3))
      },
      {
        key: 'restoringForce',
        label: 'Initial Force (F)',
        unit: 'N',
        value: Number(restoringForce.toFixed(2)),
        formulaText: 'F = -kx'
      },
      {
        key: 'elasticEnergy',
        label: 'Elastic Energy (U)',
        unit: 'J',
        value: Number(elasticEnergy.toFixed(3)),
        formulaText: 'U = ½ k x²'
      }
    ];
  }

  if (modelId === 'ideal_gas') {
    const T = numProp(spec, 'gas_chamber', 'temperature', 300);
    const V = numProp(spec, 'gas_chamber', 'volume', 22.4);
    const n = numProp(spec, 'gas_chamber', 'moles', 1.0);
    const R = 0.082057; // L·atm/(mol·K)
    const P = (n * R * T) / Math.max(0.5, V);
    const P_kPa = P * 101.325;
    const kineticEnergyJ = 1.5 * n * 8.314 * T;

    return [
      {
        key: 'pressure',
        label: 'Gas Pressure (P)',
        unit: 'atm',
        value: Number(P.toFixed(3)),
        formulaText: 'P = nRT / V'
      },
      {
        key: 'pressureKpa',
        label: 'Pressure (kPa)',
        unit: 'kPa',
        value: Number(P_kPa.toFixed(1)),
        formulaText: 'P(kPa) = P(atm) × 101.3'
      },
      {
        key: 'kineticEnergy',
        label: 'Internal Thermal Energy',
        unit: 'J',
        value: Number(kineticEnergyJ.toFixed(1)),
        formulaText: 'U = (3/2) nRT'
      }
    ];
  }

  if (modelId === 'acid_base_titration') {
    const vb = numProp(spec, 'burette', 'baseAdded', 20);
    const mb = numProp(spec, 'burette', 'baseMolarity', 0.1);
    const va = numProp(spec, 'flask', 'acidVolume', 25);
    const ma = numProp(spec, 'flask', 'acidMolarity', 0.1);
    const ph = calculateTitrationPh(va, ma, vb, mb);
    const eqVol = (va * ma) / Math.max(0.01, mb);

    return [
      {
        key: 'ph',
        label: 'Solution pH',
        unit: 'pH',
        value: Number(ph.toFixed(2)),
        formulaText: 'pH = -log₁₀[H⁺]'
      },
      {
        key: 'equivalenceVolume',
        label: 'Equivalence Point (V_eq)',
        unit: 'mL',
        value: Number(eqVol.toFixed(1)),
        formulaText: 'V_eq = (M₁ × V₁) / M₂'
      },
      {
        key: 'totalVolume',
        label: 'Total Flask Volume',
        unit: 'mL',
        value: Number((va + vb).toFixed(1))
      }
    ];
  }

  if (modelId === 'optics_refraction') {
    const theta1Deg = numProp(spec, 'light_source', 'incidentAngle', 35);
    const wavelength = numProp(spec, 'light_source', 'wavelength', 532);
    const n1 = numProp(spec, 'prism_medium', 'n1', 1.0);
    const n2 = numProp(spec, 'prism_medium', 'n2', 1.52);

    const sinTheta2 = (n1 * Math.sin((theta1Deg * Math.PI) / 180)) / Math.max(0.5, n2);
    const isTIR = Math.abs(sinTheta2) > 1;
    const theta2Deg = isTIR
      ? theta1Deg
      : (Math.asin(Math.max(-1, Math.min(1, sinTheta2))) * 180) / Math.PI;
    const criticalDeg = n1 > n2 ? (Math.asin(n2 / n1) * 180) / Math.PI : 90;

    return [
      {
        key: 'refractedAngle',
        label: isTIR ? 'Total Reflection Angle' : 'Refracted Angle (θ₂)',
        unit: 'deg',
        value: Number(theta2Deg.toFixed(2)),
        formulaText: 'n₁ sin(θ₁) = n₂ sin(θ₂)'
      },
      {
        key: 'criticalAngle',
        label: 'Critical Angle (θ_c)',
        unit: 'deg',
        value: Number(criticalDeg.toFixed(1)),
        formulaText: 'sin(θ_c) = n₂ / n₁'
      },
      {
        key: 'speedRatio',
        label: 'Light Speed in Medium',
        unit: '×10⁸ m/s',
        value: Number((2.998 / Math.max(0.5, n2)).toFixed(2)),
        formulaText: 'v = c / n₂'
      },
      {
        key: 'wavelengthMedium',
        label: 'Medium Wavelength',
        unit: 'nm',
        value: Number((wavelength / Math.max(0.5, n2)).toFixed(1))
      }
    ];
  }

  if (modelId === 'wave_motion') {
    const freq = numProp(spec, 'wave_generator', 'frequency', 2.5);
    const amp = numProp(spec, 'wave_generator', 'amplitude', 1.2);
    const speed = numProp(spec, 'wave_generator', 'waveSpeed', 12);
    const wavelength = speed / Math.max(0.1, freq);
    const period = 1 / Math.max(0.1, freq);
    const maxParticleVel = 2 * Math.PI * freq * amp;

    return [
      {
        key: 'wavelength',
        label: 'Wavelength (λ)',
        unit: 'm',
        value: Number(wavelength.toFixed(2)),
        formulaText: 'λ = v / f'
      },
      {
        key: 'period',
        label: 'Wave Period (T)',
        unit: 's',
        value: Number(period.toFixed(3)),
        formulaText: 'T = 1 / f'
      },
      {
        key: 'maxVel',
        label: 'Max Transverse Speed',
        unit: 'm/s',
        value: Number(maxParticleVel.toFixed(2)),
        formulaText: 'v_y = 2πfA'
      }
    ];
  }

  if (modelId === 'universal_stem') {
    const paramValues = spec.components
      .filter(c => c.type === 'param_node')
      .map(c => Number(c.properties?.value ?? 1));
    const uCfg = spec.simulation.universalConfig;
    if (uCfg && Array.isArray(uCfg.outputs) && uCfg.outputs.length > 0) {
      return uCfg.outputs.slice(0, 4).map(f => {
        const val = evaluateUniversalFormula(f, paramValues);
        return {
          key: f.key,
          label: f.label,
          unit: f.unit,
          value: Number((isFinite(val) ? val : 0).toFixed(3)),
          formulaText: f.formulaText
        };
      });
    }
    const p0 = paramValues[0] ?? 10;
    const p1 = paramValues[1] ?? 2;
    return [
      {
        key: 'result',
        label: 'Primary Response',
        unit: 'units',
        value: Number((p0 * p1).toFixed(2)),
        formulaText: 'Y = X₁ × X₂'
      }
    ];
  }

  // projectile
  const v0 = numProp(spec, 'launcher', 'velocity', 22);
  const angleDeg = numProp(spec, 'launcher', 'angle', 45);
  const gravity = numProp(spec, 'environment', 'gravity', 9.81);
  const rad = (angleDeg * Math.PI) / 180;

  const flightTime = (2 * v0 * Math.sin(rad)) / Math.max(0.1, gravity);
  const maxHeight = Math.pow(v0 * Math.sin(rad), 2) / (2 * Math.max(0.1, gravity));
  const range = (v0 * v0 * Math.sin(2 * rad)) / Math.max(0.1, gravity);

  return [
    {
      key: 'range',
      label: 'Horizontal Range (R)',
      unit: 'm',
      value: Number(range.toFixed(2)),
      formulaText: 'R = u² sin(2θ) / g'
    },
    {
      key: 'maxHeight',
      label: 'Apex Height (H)',
      unit: 'm',
      value: Number(maxHeight.toFixed(2)),
      formulaText: 'H = u² sin²(θ) / 2g'
    },
    {
      key: 'flightTime',
      label: 'Flight Time (T)',
      unit: 's',
      value: Number(flightTime.toFixed(2)),
      formulaText: 'T = 2u sin(θ) / g'
    }
  ];
}

export function generateCharacteristicSeries(spec: LabSpec): Record<string, number>[] {
  const modelId = spec.simulation.modelId;

  if (modelId === 'ohms_law') {
    const closed = isCircuitClosed(spec) && hasValidCircuitLoop(spec);
    const totalR = allNumProps(spec, 'resistor', 'resistance').reduce((a, b) => a + Math.max(0.1, b), 0) || 100;
    const maxV = Math.max(12, numProp(spec, 'power_source', 'voltage', 6) * 1.5);
    const pts: Record<string, number>[] = [];
    for (let i = 0; i <= 10; i++) {
      const v = Number(((maxV * i) / 10).toFixed(2));
      const curr = closed ? Number((v / totalR).toFixed(4)) : 0;
      pts.push({ voltage: v, current: curr });
    }
    return pts;
  }

  if (modelId === 'rc_circuit') {
    const closed = isCircuitClosed(spec) && hasValidCircuitLoop(spec);
    const v0 = numProp(spec, 'power_source', 'voltage', 6);
    const totalR = allNumProps(spec, 'resistor', 'resistance').reduce((a, b) => a + Math.max(0.1, b), 0) || 100;
    const capF = numProp(spec, 'capacitor', 'capacitance', 470) * 1e-6;
    const tauMs = Math.max(1, totalR * capF * 1000);
    const pts: Record<string, number>[] = [];
    for (let i = 0; i <= 20; i++) {
      const tMs = Number(((tauMs * 5 * i) / 20).toFixed(1));
      const vc = closed ? Number((v0 * (1 - Math.exp(-tMs / tauMs))).toFixed(3)) : 0;
      pts.push({ timeMs: tMs, capacitorVoltage: vc });
    }
    return pts;
  }

  if (modelId === 'pendulum') {
    const length = numProp(spec, 'pendulum_bob', 'length', 1.5);
    const angle0 = numProp(spec, 'pendulum_bob', 'initialAngle', 25);
    const gravity = numProp(spec, 'environment', 'gravity', 9.81);
    const omega = Math.sqrt(Math.max(0.1, gravity) / Math.max(0.1, length));
    const pts: Record<string, number>[] = [];
    for (let i = 0; i <= 30; i++) {
      const t = Number((i * 0.2).toFixed(2));
      const angle = Number((angle0 * Math.cos(omega * t)).toFixed(2));
      pts.push({ time: t, angle });
    }
    return pts;
  }

  if (modelId === 'spring_mass') {
    const k = numProp(spec, 'spring', 'stiffness', 18);
    const x0 = numProp(spec, 'spring', 'displacement', 0.5);
    const mass = numProp(spec, 'mass_block', 'mass', 1.5);
    const omega = Math.sqrt(Math.max(0.1, k) / Math.max(0.1, mass));
    const pts: Record<string, number>[] = [];
    for (let i = 0; i <= 30; i++) {
      const t = Number((i * 0.15).toFixed(2));
      const displacement = Number((x0 * Math.cos(omega * t)).toFixed(3));
      pts.push({ time: t, displacement });
    }
    return pts;
  }

  if (modelId === 'ideal_gas') {
    const T = numProp(spec, 'gas_chamber', 'temperature', 300);
    const n = numProp(spec, 'gas_chamber', 'moles', 1.0);
    const pts: Record<string, number>[] = [];
    for (let i = 0; i <= 15; i++) {
      const vol = 6 + i * 3.5;
      const press = Number(((n * 0.082057 * T) / vol).toFixed(3));
      pts.push({ volume: vol, pressure: press });
    }
    return pts;
  }

  if (modelId === 'acid_base_titration') {
    const mb = numProp(spec, 'burette', 'baseMolarity', 0.1);
    const va = numProp(spec, 'flask', 'acidVolume', 25);
    const ma = numProp(spec, 'flask', 'acidMolarity', 0.1);
    const pts: Record<string, number>[] = [];
    for (let vb = 0; vb <= 50; vb += 2.5) {
      pts.push({
        baseMl: vb,
        ph: Number(calculateTitrationPh(va, ma, vb, mb).toFixed(2))
      });
    }
    return pts;
  }

  if (modelId === 'optics_refraction') {
    const n1 = numProp(spec, 'prism_medium', 'n1', 1.0);
    const n2 = numProp(spec, 'prism_medium', 'n2', 1.52);
    const pts: Record<string, number>[] = [];
    for (let a = 0; a <= 85; a += 5) {
      const s = (n1 * Math.sin((a * Math.PI) / 180)) / Math.max(0.5, n2);
      const t2 = Math.abs(s) <= 1 ? (Math.asin(s) * 180) / Math.PI : a;
      pts.push({ incident: a, refracted: Number(t2.toFixed(1)) });
    }
    return pts;
  }

  if (modelId === 'wave_motion') {
    const freq = numProp(spec, 'wave_generator', 'frequency', 2.5);
    const amp = numProp(spec, 'wave_generator', 'amplitude', 1.2);
    const speed = numProp(spec, 'wave_generator', 'waveSpeed', 12);
    const lambda = speed / Math.max(0.1, freq);
    const pts: Record<string, number>[] = [];
    for (let i = 0; i <= 30; i++) {
      const x = Number((i * 0.4).toFixed(2));
      const y = Number((amp * Math.sin((2 * Math.PI * x) / Math.max(0.2, lambda))).toFixed(3));
      pts.push({ x, y });
    }
    return pts;
  }

  if (modelId === 'universal_stem') {
    const ctrl0 = spec.controls[0];
    const min = ctrl0?.min ?? 1;
    const max = ctrl0?.max ?? 20;
    const span = Math.max(1, max - min);
    const curve = spec.simulation.universalConfig?.curveMode || 'linear';
    const baseOut = spec.outputs[0]?.value ?? 10;
    const rawActiveX = Number(
      spec.components.find(c => c.id === ctrl0?.componentId)?.properties?.[ctrl0?.property || 'value'] ??
        (min + max) / 2
    );
    const activeX = Number.isFinite(rawActiveX) ? rawActiveX : (min + max) / 2;
    const normBase = Math.max(0.1, Math.abs(activeX));
    const pts: Record<string, number>[] = [];
    for (let i = 0; i <= 16; i++) {
      const x = Number((min + (span * i) / 16).toFixed(2));
      const ratio = x / normBase;
      let y = baseOut * ratio;
      if (curve === 'inverse') y = baseOut / Math.max(0.15, ratio);
      else if (curve === 'quadratic') y = baseOut * ratio * ratio;
      else if (curve === 'exponential') y = baseOut * Math.exp(-0.5 * Math.max(0, ratio - 1));
      else if (curve === 'sine') y = baseOut * Math.sin((Math.PI * i) / 8);
      else if (curve === 'sigmoid') y = baseOut * (2 / (1 + Math.exp(-4 * (ratio - 1))));
      pts.push({
        [spec.graph.xKey]: x,
        [spec.graph.yKey]: Number((isFinite(y) ? y : 0).toFixed(2))
      });
    }
    return pts;
  }

  // projectile trajectory y(x)
  const v0 = numProp(spec, 'launcher', 'velocity', 22);
  const angleDeg = numProp(spec, 'launcher', 'angle', 45);
  const gravity = numProp(spec, 'environment', 'gravity', 9.81);
  const rad = (angleDeg * Math.PI) / 180;
  const totalT = (2 * v0 * Math.sin(rad)) / Math.max(0.1, gravity);
  const pts: Record<string, number>[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = (totalT * i) / 20;
    const x = Number((v0 * Math.cos(rad) * t).toFixed(2));
    const y = Number(Math.max(0, v0 * Math.sin(rad) * t - 0.5 * gravity * t * t).toFixed(2));
    pts.push({ x, y });
  }
  return pts;
}
