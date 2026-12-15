import { ComponentMetadata, ComponentType, LabDomain, SimulationModelId } from '../types';

export const METADATA_CATALOGUE: Record<ComponentType, ComponentMetadata> = {
  power_source: {
    type: 'power_source',
    displayName: 'DC Power Source',
    category: 'electrical',
    defaultLabelPrefix: 'V',
    connectable: true,
    properties: [
      {
        key: 'voltage',
        label: 'Supply Voltage',
        type: 'number',
        unit: 'V',
        defaultValue: 6,
        min: 0,
        max: 48,
        step: 0.5,
        editable: true
      }
    ]
  },
  resistor: {
    type: 'resistor',
    displayName: 'Resistor',
    category: 'electrical',
    defaultLabelPrefix: 'R',
    connectable: true,
    properties: [
      {
        key: 'resistance',
        label: 'Resistance',
        type: 'number',
        unit: 'Ω',
        defaultValue: 100,
        min: 1,
        max: 10000,
        step: 1,
        editable: true
      }
    ]
  },
  capacitor: {
    type: 'capacitor',
    displayName: 'Capacitor',
    category: 'electrical',
    defaultLabelPrefix: 'C',
    connectable: true,
    properties: [
      {
        key: 'capacitance',
        label: 'Capacitance',
        type: 'number',
        unit: 'μF',
        defaultValue: 470,
        min: 1,
        max: 10000,
        step: 10,
        editable: true
      }
    ]
  },
  switch: {
    type: 'switch',
    displayName: 'Circuit Switch',
    category: 'electrical',
    defaultLabelPrefix: 'S',
    connectable: true,
    properties: [
      {
        key: 'closed',
        label: 'Switch Closed',
        type: 'boolean',
        unit: '',
        defaultValue: true,
        editable: true
      }
    ]
  },
  ammeter: {
    type: 'ammeter',
    displayName: 'Ammeter',
    category: 'instrumentation',
    defaultLabelPrefix: 'A',
    connectable: true,
    properties: []
  },
  voltmeter: {
    type: 'voltmeter',
    displayName: 'Voltmeter',
    category: 'instrumentation',
    defaultLabelPrefix: 'VM',
    connectable: true,
    properties: []
  },
  pendulum_bob: {
    type: 'pendulum_bob',
    displayName: 'Pendulum Assembly',
    category: 'physics',
    defaultLabelPrefix: 'P',
    connectable: false,
    properties: [
      {
        key: 'length',
        label: 'String Length',
        type: 'number',
        unit: 'm',
        defaultValue: 1.5,
        min: 0.3,
        max: 3.0,
        step: 0.1,
        editable: true
      },
      {
        key: 'mass',
        label: 'Bob Mass',
        type: 'number',
        unit: 'kg',
        defaultValue: 1.0,
        min: 0.2,
        max: 5.0,
        step: 0.1,
        editable: true
      },
      {
        key: 'initialAngle',
        label: 'Initial Angle',
        type: 'number',
        unit: 'deg',
        defaultValue: 25,
        min: -75,
        max: 75,
        step: 1,
        editable: true
      }
    ]
  },
  spring: {
    type: 'spring',
    displayName: 'Helical Spring',
    category: 'physics',
    defaultLabelPrefix: 'SP',
    connectable: true,
    properties: [
      {
        key: 'stiffness',
        label: 'Spring Constant (k)',
        type: 'number',
        unit: 'N/m',
        defaultValue: 18,
        min: 2,
        max: 100,
        step: 1,
        editable: true
      },
      {
        key: 'displacement',
        label: 'Initial Displacement',
        type: 'number',
        unit: 'm',
        defaultValue: 0.5,
        min: -1.0,
        max: 1.0,
        step: 0.05,
        editable: true
      }
    ]
  },
  mass_block: {
    type: 'mass_block',
    displayName: 'Mass Block',
    category: 'physics',
    defaultLabelPrefix: 'M',
    connectable: true,
    properties: [
      {
        key: 'mass',
        label: 'Mass',
        type: 'number',
        unit: 'kg',
        defaultValue: 1.5,
        min: 0.2,
        max: 10.0,
        step: 0.1,
        editable: true
      }
    ]
  },
  launcher: {
    type: 'launcher',
    displayName: 'Projectile Launcher',
    category: 'physics',
    defaultLabelPrefix: 'L',
    connectable: false,
    properties: [
      {
        key: 'velocity',
        label: 'Launch Speed',
        type: 'number',
        unit: 'm/s',
        defaultValue: 22,
        min: 5,
        max: 50,
        step: 1,
        editable: true
      },
      {
        key: 'angle',
        label: 'Launch Angle',
        type: 'number',
        unit: 'deg',
        defaultValue: 45,
        min: 5,
        max: 85,
        step: 1,
        editable: true
      }
    ]
  },
  environment: {
    type: 'environment',
    displayName: 'Gravitational Field',
    category: 'physics',
    defaultLabelPrefix: 'ENV',
    connectable: false,
    properties: [
      {
        key: 'gravity',
        label: 'Gravity (g)',
        type: 'number',
        unit: 'm/s²',
        defaultValue: 9.81,
        min: 1.6,
        max: 24.8,
        step: 0.01,
        editable: true
      }
    ]
  },
  sensor: {
    type: 'sensor',
    displayName: 'Telemetry Sensor',
    category: 'instrumentation',
    defaultLabelPrefix: 'SN',
    connectable: true,
    properties: []
  },
  gas_chamber: {
    type: 'gas_chamber',
    displayName: 'Gas Piston Chamber',
    category: 'chemistry',
    defaultLabelPrefix: 'GC',
    connectable: false,
    properties: [
      {
        key: 'temperature',
        label: 'Temperature (T)',
        type: 'number',
        unit: 'K',
        defaultValue: 300,
        min: 150,
        max: 900,
        step: 10,
        editable: true
      },
      {
        key: 'volume',
        label: 'Volume (V)',
        type: 'number',
        unit: 'L',
        defaultValue: 22.4,
        min: 5,
        max: 60,
        step: 0.5,
        editable: true
      },
      {
        key: 'moles',
        label: 'Gas Moles (n)',
        type: 'number',
        unit: 'mol',
        defaultValue: 1.0,
        min: 0.2,
        max: 5.0,
        step: 0.1,
        editable: true
      }
    ]
  },
  burette: {
    type: 'burette',
    displayName: 'NaOH Titrant Burette',
    category: 'chemistry',
    defaultLabelPrefix: 'BR',
    connectable: false,
    properties: [
      {
        key: 'baseAdded',
        label: 'Base Added (NaOH)',
        type: 'number',
        unit: 'mL',
        defaultValue: 20,
        min: 0,
        max: 50,
        step: 0.5,
        editable: true
      },
      {
        key: 'baseMolarity',
        label: 'Base Molarity',
        type: 'number',
        unit: 'M',
        defaultValue: 0.1,
        min: 0.05,
        max: 0.5,
        step: 0.05,
        editable: true
      }
    ]
  },
  flask: {
    type: 'flask',
    displayName: 'HCl Analyte Flask',
    category: 'chemistry',
    defaultLabelPrefix: 'FL',
    connectable: false,
    properties: [
      {
        key: 'acidVolume',
        label: 'Acid Volume',
        type: 'number',
        unit: 'mL',
        defaultValue: 25,
        min: 10,
        max: 50,
        step: 1,
        editable: true
      },
      {
        key: 'acidMolarity',
        label: 'Acid Molarity',
        type: 'number',
        unit: 'M',
        defaultValue: 0.1,
        min: 0.05,
        max: 0.5,
        step: 0.05,
        editable: true
      }
    ]
  },
  light_source: {
    type: 'light_source',
    displayName: 'Monochromatic Laser',
    category: 'optics',
    defaultLabelPrefix: 'LAS',
    connectable: false,
    properties: [
      {
        key: 'incidentAngle',
        label: 'Incident Angle (θ₁)',
        type: 'number',
        unit: 'deg',
        defaultValue: 35,
        min: 0,
        max: 85,
        step: 1,
        editable: true
      },
      {
        key: 'wavelength',
        label: 'Wavelength (λ)',
        type: 'number',
        unit: 'nm',
        defaultValue: 532,
        min: 400,
        max: 700,
        step: 5,
        editable: true
      }
    ]
  },
  prism_medium: {
    type: 'prism_medium',
    displayName: 'Optical Medium',
    category: 'optics',
    defaultLabelPrefix: 'MED',
    connectable: false,
    properties: [
      {
        key: 'n1',
        label: 'Upper Index (n₁)',
        type: 'number',
        unit: '',
        defaultValue: 1.0,
        min: 1.0,
        max: 2.5,
        step: 0.05,
        editable: true
      },
      {
        key: 'n2',
        label: 'Lower Index (n₂)',
        type: 'number',
        unit: '',
        defaultValue: 1.52,
        min: 1.0,
        max: 2.5,
        step: 0.02,
        editable: true
      }
    ]
  },
  wave_generator: {
    type: 'wave_generator',
    displayName: 'Wave Oscillator',
    category: 'physics',
    defaultLabelPrefix: 'WG',
    connectable: false,
    properties: [
      {
        key: 'frequency',
        label: 'Frequency (f)',
        type: 'number',
        unit: 'Hz',
        defaultValue: 2.5,
        min: 0.5,
        max: 10.0,
        step: 0.1,
        editable: true
      },
      {
        key: 'amplitude',
        label: 'Amplitude (A)',
        type: 'number',
        unit: 'm',
        defaultValue: 1.2,
        min: 0.2,
        max: 2.5,
        step: 0.1,
        editable: true
      },
      {
        key: 'waveSpeed',
        label: 'Wave Speed (v)',
        type: 'number',
        unit: 'm/s',
        defaultValue: 12,
        min: 2,
        max: 40,
        step: 0.5,
        editable: true
      }
    ]
  },
  param_node: {
    type: 'param_node',
    displayName: 'Experimental Variable',
    category: 'instrumentation',
    defaultLabelPrefix: 'VAR',
    connectable: false,
    properties: [
      {
        key: 'value',
        label: 'Parameter Value',
        type: 'number',
        unit: '',
        defaultValue: 10,
        min: -100000,
        max: 100000,
        step: 0.1,
        editable: true
      }
    ]
  }
};

export interface ModelMetadata {
  modelId: SimulationModelId;
  label: string;
  domain: LabDomain;
  allowedComponents: ComponentType[];
}

export const APPROVED_MODELS: Record<SimulationModelId, ModelMetadata> = {
  ohms_law: {
    modelId: 'ohms_law',
    label: "Ohm's Law DC Circuit",
    domain: 'electrical',
    allowedComponents: ['power_source', 'resistor', 'switch', 'ammeter', 'voltmeter', 'sensor']
  },
  rc_circuit: {
    modelId: 'rc_circuit',
    label: 'RC Charging & Time Constant',
    domain: 'electronics',
    allowedComponents: ['power_source', 'resistor', 'capacitor', 'switch', 'ammeter', 'voltmeter', 'sensor']
  },
  pendulum: {
    modelId: 'pendulum',
    label: 'Simple Pendulum Kinematics',
    domain: 'physics',
    allowedComponents: ['pendulum_bob', 'environment', 'sensor']
  },
  spring_mass: {
    modelId: 'spring_mass',
    label: 'Harmonic Spring-Mass System',
    domain: 'mechanics',
    allowedComponents: ['spring', 'mass_block', 'environment', 'sensor']
  },
  projectile: {
    modelId: 'projectile',
    label: 'Projectile Ballistics',
    domain: 'physics',
    allowedComponents: ['launcher', 'environment', 'sensor']
  },
  ideal_gas: {
    modelId: 'ideal_gas',
    label: 'Ideal Gas Law (PV = nRT)',
    domain: 'thermodynamics',
    allowedComponents: ['gas_chamber', 'sensor']
  },
  acid_base_titration: {
    modelId: 'acid_base_titration',
    label: 'Acid–Base Titration & pH Curve',
    domain: 'chemistry',
    allowedComponents: ['burette', 'flask', 'sensor']
  },
  optics_refraction: {
    modelId: 'optics_refraction',
    label: "Snell's Law Optics Refraction",
    domain: 'optics',
    allowedComponents: ['light_source', 'prism_medium', 'sensor']
  },
  wave_motion: {
    modelId: 'wave_motion',
    label: 'Transverse Wave Mechanics',
    domain: 'physics',
    allowedComponents: ['wave_generator', 'sensor']
  },
  universal_stem: {
    modelId: 'universal_stem',
    label: 'Adaptive Universal STEM Model',
    domain: 'physics',
    allowedComponents: ['param_node', 'sensor']
  }
};

export function convertToCanonicalUnit(
  value: number,
  fromUnit: string | undefined,
  canonicalUnit: string
): { valid: boolean; value: number; error?: string } {
  if (!fromUnit || fromUnit.trim() === '' || fromUnit.trim().toLowerCase() === canonicalUnit.toLowerCase()) {
    return { valid: true, value };
  }

  const u = fromUnit.trim().toLowerCase();
  const c = canonicalUnit.trim().toLowerCase();

  if (c === 'ω' || c === 'ohm' || c === 'ohms') {
    if (u === 'ohm' || u === 'ohms' || u === 'ω') return { valid: true, value };
    if (u === 'kω' || u === 'kohm' || u === 'kohms' || u === 'k') return { valid: true, value: value * 1000 };
    if (u === 'mω' || u === 'mohm') return { valid: true, value: value * 0.001 };
  }

  if (c === 'v') {
    if (u === 'v' || u === 'volt' || u === 'volts') return { valid: true, value };
    if (u === 'mv') return { valid: true, value: value * 0.001 };
    if (u === 'kv') return { valid: true, value: value * 1000 };
  }

  if (c === 'μf') {
    if (u === 'uf' || u === 'μf' || u === 'microfarad') return { valid: true, value };
    if (u === 'mf') return { valid: true, value: value * 1000 };
    if (u === 'nf') return { valid: true, value: value * 0.001 };
  }

  if (c === 'm') {
    if (u === 'm' || u === 'meter' || u === 'meters') return { valid: true, value };
    if (u === 'cm') return { valid: true, value: value * 0.01 };
    if (u === 'mm') return { valid: true, value: value * 0.001 };
  }

  if (c === 'kg') {
    if (u === 'kg') return { valid: true, value };
    if (u === 'g' || u === 'gram' || u === 'grams') return { valid: true, value: value * 0.001 };
  }

  if (c === 'deg') {
    if (u === 'deg' || u === 'degree' || u === 'degrees' || u === '°') return { valid: true, value };
    if (u === 'rad' || u === 'radian' || u === 'radians') return { valid: true, value: (value * 180) / Math.PI };
  }

  if (c === 'm/s') {
    if (u === 'm/s') return { valid: true, value };
    if (u === 'km/h') return { valid: true, value: value / 3.6 };
  }

  if (c === 'n/m' && (u === 'n/m' || u === 'kn/m')) {
    return { valid: true, value: u === 'kn/m' ? value * 1000 : value };
  }

  if (c === 'm/s²' && (u === 'm/s2' || u === 'm/s^2' || u === 'm/s²')) {
    return { valid: true, value };
  }

  if (c === 'k' && (u === 'k' || u === 'kelvin')) {
    return { valid: true, value };
  }

  if (c === 'l' && (u === 'l' || u === 'liter' || u === 'liters')) {
    return { valid: true, value };
  }

  if (c === 'ml' && (u === 'ml' || u === 'milliliter')) {
    return { valid: true, value };
  }

  if (c === 'hz' && (u === 'hz' || u === 'khz')) {
    return { valid: true, value: u === 'khz' ? value * 1000 : value };
  }

  if (c === '') {
    return { valid: true, value };
  }

  return {
    valid: false,
    value,
    error: `Incompatible unit "${fromUnit}" for property expecting "${canonicalUnit}".`
  };
}
