import { LabSpec } from '../types';
import { runDeterministicSimulation } from './simulationEngine';

function withOutputs(spec: Omit<LabSpec, 'outputs'>): LabSpec {
  const full: LabSpec = { ...spec, outputs: [] };
  full.outputs = runDeterministicSimulation(full);
  return full;
}

export const OHMS_LAW_SPEC: LabSpec = withOutputs({
  schemaVersion: '1.0',
  labId: 'LAB_OHMS_01',
  version: 1,
  labName: "Ohm's Law Verification",
  domain: 'electrical',
  subtitle: 'Series DC circuit with battery, resistor, switch, and meters',
  aim: "To verify Ohm's Law (V = IR) by measuring circuit current across a known resistor and observing linear proportionality with supply voltage.",
  theory:
    "Ohm's Law states that the electric current I flowing through an ohmic conductor is directly proportional to the potential difference V across its ends at constant temperature: I = V / R_eq, where R_eq is the sum of series resistances.",
  procedure:
    '1. Verify switch S1 is closed (ON) and circuit connections form a complete loop.\n2. Adjust Supply Voltage (V1) or Resistance (R1) via controls or the Lab Guide.\n3. Observe recalculated current on Ammeter A1 and voltage across V1.\n4. Click Record Reading to log measurements and export CSV/Excel.',
  result:
    'Current varies linearly with applied voltage and inversely with total circuit resistance while preserving unrelated components and wiring.',
  vivaQuestions: [
    "Why does doubling R1 halve the circuit current when V1 stays constant?",
    'What happens to the ammeter reading when switch S1 is opened?',
    'How does adding a second resistor R2 in series change equivalent resistance?',
    'Why must an ammeter be connected in series and a voltmeter in parallel?'
  ],
  components: [
    { id: 'battery_01', type: 'power_source', label: 'V1', properties: { voltage: 6 }, position: { x: 140, y: 220 } },
    { id: 'resistor_01', type: 'resistor', label: 'R1', properties: { resistance: 100 }, position: { x: 380, y: 120 } },
    { id: 'ammeter_01', type: 'ammeter', label: 'A1', properties: {}, position: { x: 620, y: 220 } },
    { id: 'voltmeter_01', type: 'voltmeter', label: 'VM1', properties: {}, position: { x: 380, y: 220 } },
    { id: 'switch_01', type: 'switch', label: 'S1', properties: { closed: true }, position: { x: 380, y: 330 } }
  ],
  connections: [
    { id: 'conn_1', from: 'battery_01', to: 'resistor_01' },
    { id: 'conn_2', from: 'resistor_01', to: 'ammeter_01' },
    { id: 'conn_3', from: 'ammeter_01', to: 'switch_01' },
    { id: 'conn_4', from: 'switch_01', to: 'battery_01' }
  ],
  controls: [
    { id: 'ctrl_v1', componentId: 'battery_01', property: 'voltage', label: 'V1 Supply Voltage', min: 0, max: 48, step: 0.5, unit: 'V' },
    { id: 'ctrl_r1', componentId: 'resistor_01', property: 'resistance', label: 'R1 Resistance', min: 1, max: 2000, step: 5, unit: 'Ω' }
  ],
  simulation: { modelId: 'ohms_law', settings: { showElectrons: true } },
  graph: { xKey: 'voltage', yKey: 'current', xLabel: 'Voltage (V)', yLabel: 'Current (A)' }
});

export const RC_CIRCUIT_SPEC: LabSpec = withOutputs({
  schemaVersion: '1.0',
  labId: 'LAB_RC_01',
  version: 1,
  labName: 'RC Transient Charging Circuit',
  domain: 'electronics',
  subtitle: 'Time constant τ = RC, exponential charging & capacitive energy',
  aim: 'To measure the RC time constant τ = R × C and analyze exponential capacitor charging under DC excitation.',
  theory:
    'In a series RC circuit connected to DC voltage V₀, capacitor voltage grows as V_c(t) = V₀(1 − e^(−t/RC)). One time constant τ = RC is the duration required to reach 63.2% of supply voltage.',
  procedure:
    '1. Ensure switch S1 is closed.\n2. Vary R1 resistance or C1 capacitance using sliders or natural-language commands.\n3. Observe τ = RC, initial surge current I₀, and the exponential charging curve.',
  result: 'Increasing either resistance or capacitance linearly extends the charging time constant τ = RC.',
  vivaQuestions: [
    'What percentage of final voltage does a capacitor reach after one time constant τ?',
    'What is the initial current immediately after closing the switch on an uncharged capacitor?',
    'How is energy stored in the electric field of the capacitor calculated?'
  ],
  components: [
    { id: 'battery_01', type: 'power_source', label: 'V1', properties: { voltage: 12 }, position: { x: 140, y: 220 } },
    { id: 'resistor_01', type: 'resistor', label: 'R1', properties: { resistance: 500 }, position: { x: 340, y: 120 } },
    { id: 'capacitor_01', type: 'capacitor', label: 'C1', properties: { capacitance: 470 }, position: { x: 560, y: 160 } },
    { id: 'switch_01', type: 'switch', label: 'S1', properties: { closed: true }, position: { x: 380, y: 330 } }
  ],
  connections: [
    { id: 'conn_1', from: 'battery_01', to: 'resistor_01' },
    { id: 'conn_2', from: 'resistor_01', to: 'capacitor_01' },
    { id: 'conn_3', from: 'capacitor_01', to: 'switch_01' },
    { id: 'conn_4', from: 'switch_01', to: 'battery_01' }
  ],
  controls: [
    { id: 'ctrl_v1', componentId: 'battery_01', property: 'voltage', label: 'V1 Supply Voltage', min: 0, max: 48, step: 0.5, unit: 'V' },
    { id: 'ctrl_r1', componentId: 'resistor_01', property: 'resistance', label: 'R1 Resistance', min: 10, max: 5000, step: 10, unit: 'Ω' },
    { id: 'ctrl_c1', componentId: 'capacitor_01', property: 'capacitance', label: 'C1 Capacitance', min: 10, max: 2200, step: 10, unit: 'μF' }
  ],
  simulation: { modelId: 'rc_circuit', settings: {} },
  graph: { xKey: 'timeMs', yKey: 'capacitorVoltage', xLabel: 'Time (ms)', yLabel: 'Vc (V)' }
});

export const PENDULUM_SPEC: LabSpec = withOutputs({
  schemaVersion: '1.0',
  labId: 'LAB_PEND_01',
  version: 1,
  labName: 'Simple Pendulum Mechanics',
  domain: 'physics',
  subtitle: 'Isochronous harmonic oscillation & gravitational acceleration',
  aim: 'To verify the relation T = 2π√(L/g) for a simple pendulum and inspect angular displacement over time.',
  theory:
    'For small angular displacements, the restoring torque τ = −mgL sin(θ) ≈ −mgLθ generates harmonic oscillation with period T = 2π√(L/g), independent of bob mass m.',
  procedure:
    '1. Adjust String Length (P1), Bob Mass, or Gravity (ENV1).\n2. Press Start to animate real-time oscillation.\n3. Record readings and verify period invariance with respect to bob mass.',
  result: 'Oscillation period scales with √L and 1/√g while remaining independent of bob mass.',
  vivaQuestions: [
    'Why is the period of an ideal pendulum independent of mass?',
    'Where is kinetic energy maximum during a swing?',
    'How does lunar gravity (1.62 m/s²) affect the pendulum period?'
  ],
  components: [
    { id: 'pendulum_01', type: 'pendulum_bob', label: 'P1', properties: { length: 1.5, mass: 1.0, initialAngle: 25 }, position: { x: 390, y: 120 } },
    { id: 'env_01', type: 'environment', label: 'ENV1', properties: { gravity: 9.81 }, position: { x: 140, y: 100 } }
  ],
  connections: [],
  controls: [
    { id: 'ctrl_len', componentId: 'pendulum_01', property: 'length', label: 'P1 String Length', min: 0.3, max: 3.0, step: 0.1, unit: 'm' },
    { id: 'ctrl_mass', componentId: 'pendulum_01', property: 'mass', label: 'P1 Bob Mass', min: 0.2, max: 5.0, step: 0.1, unit: 'kg' },
    { id: 'ctrl_ang', componentId: 'pendulum_01', property: 'initialAngle', label: 'P1 Initial Angle', min: -75, max: 75, step: 1, unit: 'deg' },
    { id: 'ctrl_grav', componentId: 'env_01', property: 'gravity', label: 'ENV1 Gravity', min: 1.6, max: 24.8, step: 0.05, unit: 'm/s²' }
  ],
  simulation: { modelId: 'pendulum', settings: {} },
  graph: { xKey: 'time', yKey: 'angle', xLabel: 'Time (s)', yLabel: 'Angle (deg)' }
});

export const SPRING_MASS_SPEC: LabSpec = withOutputs({
  schemaVersion: '1.0',
  labId: 'LAB_SPRING_01',
  version: 1,
  labName: 'Harmonic Spring-Mass Oscillator',
  domain: 'mechanics',
  subtitle: "Hooke's law restoring force, stiffness & oscillatory period",
  aim: "To verify Hooke's Law F = −kx and analyze simple harmonic oscillation period T = 2π√(m/k).",
  theory:
    'A mass m coupled to an elastic spring of stiffness k experiences restoring force F = −kx, oscillating sinusoidally with period T = 2π√(m/k) and elastic potential energy U = ½kx².',
  procedure:
    '1. Configure Spring Stiffness (SP1), Displacement, and Block Mass (M1).\n2. Press Start to simulate oscillation around equilibrium.\n3. Record readings and inspect restoring force & elastic energy.',
  result: 'Oscillation period grows with √m and shortens with √k.',
  vivaQuestions: [
    "State Hooke's Law and its physical validity limit.",
    'At what displacement is restoring force maximum?',
    'How does quadrupling spring stiffness change oscillation frequency?'
  ],
  components: [
    { id: 'spring_01', type: 'spring', label: 'SP1', properties: { stiffness: 18, displacement: 0.5 }, position: { x: 390, y: 120 } },
    { id: 'mass_01', type: 'mass_block', label: 'M1', properties: { mass: 1.5 }, position: { x: 390, y: 260 } }
  ],
  connections: [{ id: 'conn_1', from: 'spring_01', to: 'mass_01' }],
  controls: [
    { id: 'ctrl_k', componentId: 'spring_01', property: 'stiffness', label: 'SP1 Stiffness (k)', min: 2, max: 100, step: 1, unit: 'N/m' },
    { id: 'ctrl_x', componentId: 'spring_01', property: 'displacement', label: 'SP1 Displacement', min: -1.0, max: 1.0, step: 0.05, unit: 'm' },
    { id: 'ctrl_m', componentId: 'mass_01', property: 'mass', label: 'M1 Block Mass', min: 0.2, max: 10.0, step: 0.1, unit: 'kg' }
  ],
  simulation: { modelId: 'spring_mass', settings: {} },
  graph: { xKey: 'time', yKey: 'displacement', xLabel: 'Time (s)', yLabel: 'Displacement (m)' }
});

export const PROJECTILE_SPEC: LabSpec = withOutputs({
  schemaVersion: '1.0',
  labId: 'LAB_PROJ_01',
  version: 1,
  labName: 'Projectile Ballistics',
  domain: 'physics',
  subtitle: 'Parabolic trajectory, apex altitude & horizontal range',
  aim: 'To evaluate horizontal range R = u²sin(2θ)/g and apex height H = u²sin²(θ)/(2g) across launch angles.',
  theory:
    'Under uniform gravity without air drag, horizontal speed u·cos(θ) stays constant while vertical velocity varies as u·sin(θ) − gt, tracing a symmetric parabola.',
  procedure:
    '1. Set Launch Speed and Angle on Launcher L1 and Gravity on ENV1.\n2. Press Start to fire the projectile.\n3. Compare range across complementary angles (30° and 60°).',
  result: 'Maximum horizontal range occurs at θ = 45° for level launch and impact elevation.',
  vivaQuestions: [
    'Why do complementary launch angles produce equal range?',
    'What is the vertical velocity at the apex?',
    'How does doubling launch velocity affect horizontal range?'
  ],
  components: [
    { id: 'launcher_01', type: 'launcher', label: 'L1', properties: { velocity: 22, angle: 45 }, position: { x: 110, y: 340 } },
    { id: 'env_01', type: 'environment', label: 'ENV1', properties: { gravity: 9.81 }, position: { x: 140, y: 90 } }
  ],
  connections: [],
  controls: [
    { id: 'ctrl_vel', componentId: 'launcher_01', property: 'velocity', label: 'L1 Launch Speed', min: 5, max: 50, step: 1, unit: 'm/s' },
    { id: 'ctrl_ang', componentId: 'launcher_01', property: 'angle', label: 'L1 Launch Angle', min: 5, max: 85, step: 1, unit: 'deg' },
    { id: 'ctrl_grav', componentId: 'env_01', property: 'gravity', label: 'ENV1 Gravity', min: 1.6, max: 24.8, step: 0.1, unit: 'm/s²' }
  ],
  simulation: { modelId: 'projectile', settings: {} },
  graph: { xKey: 'x', yKey: 'y', xLabel: 'Distance x (m)', yLabel: 'Height y (m)' }
});

export const IDEAL_GAS_SPEC: LabSpec = withOutputs({
  schemaVersion: '1.0',
  labId: 'LAB_GAS_01',
  version: 1,
  labName: 'Ideal Gas Law Piston Chamber',
  domain: 'thermodynamics',
  subtitle: 'Kinetic molecular collisions, Boyle & Charles pressure laws',
  aim: 'To verify PV = nRT by observing pressure changes as gas volume, temperature, and moles vary.',
  theory:
    'An ideal gas obeys PV = nRT where particle kinetic energy scales directly with absolute temperature T in Kelvin and pressure is inversely proportional to container volume V.',
  procedure:
    '1. Adjust Piston Volume (V), Temperature (T), or Gas Moles (n).\n2. Watch molecule collision speed and pressure gauge react live.\n3. Record P-V isotherms in the Observation Table.',
  result: 'Pressure increases proportionally with T and n, and inversely with volume V.',
  vivaQuestions: [
    'Why do gas particles bounce faster at higher Kelvin temperatures?',
    'What happens to pressure if volume is halved at constant temperature?',
    'Why must temperature be measured in Kelvin in PV = nRT?'
  ],
  components: [
    { id: 'gas_01', type: 'gas_chamber', label: 'GC1', properties: { temperature: 300, volume: 22.4, moles: 1.0 }, position: { x: 400, y: 220 } }
  ],
  connections: [],
  controls: [
    { id: 'ctrl_t', componentId: 'gas_01', property: 'temperature', label: 'Temperature (T)', min: 150, max: 900, step: 10, unit: 'K' },
    { id: 'ctrl_v', componentId: 'gas_01', property: 'volume', label: 'Piston Volume (V)', min: 5, max: 60, step: 0.5, unit: 'L' },
    { id: 'ctrl_n', componentId: 'gas_01', property: 'moles', label: 'Gas Moles (n)', min: 0.2, max: 5.0, step: 0.1, unit: 'mol' }
  ],
  simulation: { modelId: 'ideal_gas', settings: {} },
  graph: { xKey: 'volume', yKey: 'pressure', xLabel: 'Volume (L)', yLabel: 'Pressure (atm)' }
});

export const TITRATION_SPEC: LabSpec = withOutputs({
  schemaVersion: '1.0',
  labId: 'LAB_CHEM_01',
  version: 1,
  labName: 'Acid–Base Titration & pH Curve',
  domain: 'chemistry',
  subtitle: 'NaOH burette neutralization, equivalence point & indicator shift',
  aim: 'To determine equivalence point volume and track pH sigmoidal response during strong acid–strong base titration.',
  theory:
    'Hydroxide ions from NaOH neutralize hydronium ions from HCl in a 1:1 molar ratio. Near equivalence (pH 7), small drops produce rapid pH shifts and phenolphthalein color transitions.',
  procedure:
    '1. Set HCl volume and molarity in flask FL1.\n2. Gradually increase NaOH volume from burette BR1.\n3. Observe indicator color change and record pH titration curve.',
  result: 'Equivalence occurs when moles of added OH⁻ equal initial moles of H⁺.',
  vivaQuestions: [
    'What is the pH at the equivalence point of HCl + NaOH?',
    'Why does phenolphthalein turn pink past pH 8.2?',
    'How does doubling acid molarity affect equivalence volume?'
  ],
  components: [
    { id: 'burette_01', type: 'burette', label: 'BR1', properties: { baseAdded: 20, baseMolarity: 0.1 }, position: { x: 400, y: 120 } },
    { id: 'flask_01', type: 'flask', label: 'FL1', properties: { acidVolume: 25, acidMolarity: 0.1 }, position: { x: 400, y: 310 } }
  ],
  connections: [],
  controls: [
    { id: 'ctrl_vb', componentId: 'burette_01', property: 'baseAdded', label: 'NaOH Added (V_b)', min: 0, max: 50, step: 0.5, unit: 'mL' },
    { id: 'ctrl_mb', componentId: 'burette_01', property: 'baseMolarity', label: 'NaOH Molarity', min: 0.05, max: 0.5, step: 0.05, unit: 'M' },
    { id: 'ctrl_va', componentId: 'flask_01', property: 'acidVolume', label: 'HCl Volume (V_a)', min: 10, max: 50, step: 1, unit: 'mL' },
    { id: 'ctrl_ma', componentId: 'flask_01', property: 'acidMolarity', label: 'HCl Molarity', min: 0.05, max: 0.5, step: 0.05, unit: 'M' }
  ],
  simulation: { modelId: 'acid_base_titration', settings: {} },
  graph: { xKey: 'baseMl', yKey: 'ph', xLabel: 'NaOH Added (mL)', yLabel: 'Solution pH' }
});

export const OPTICS_REFRACTION_SPEC: LabSpec = withOutputs({
  schemaVersion: '1.0',
  labId: 'LAB_OPTICS_01',
  version: 1,
  labName: "Snell's Law Optics & Refraction",
  domain: 'optics',
  subtitle: 'Laser ray bending, refractive index & total internal reflection',
  aim: "To verify Snell's Law (n₁ sin θ₁ = n₂ sin θ₂) and locate the critical angle for total internal reflection.",
  theory:
    'When light crosses a boundary between media of refractive indices n₁ and n₂, its phase velocity changes, bending according to n₁ sin θ₁ = n₂ sin θ₂.',
  procedure:
    '1. Adjust incident laser angle θ₁ and wavelength on LAS1.\n2. Vary optical indices n₁ and n₂ (e.g., water n=1.33, glass n=1.52, diamond n=2.42).\n3. Set n₁ > n₂ at steep angles to observe Total Internal Reflection.',
  result: 'Light bends toward the normal when entering a denser medium (n₂ > n₁).',
  vivaQuestions: [
    'When does total internal reflection occur?',
    'What happens to light speed and frequency as it enters glass?',
    'Why does diamond sparkle intensely compared to water?'
  ],
  components: [
    { id: 'laser_01', type: 'light_source', label: 'LAS1', properties: { incidentAngle: 35, wavelength: 532 }, position: { x: 200, y: 120 } },
    { id: 'medium_01', type: 'prism_medium', label: 'MED1', properties: { n1: 1.0, n2: 1.52 }, position: { x: 420, y: 260 } }
  ],
  connections: [],
  controls: [
    { id: 'ctrl_theta1', componentId: 'laser_01', property: 'incidentAngle', label: 'Incident Angle (θ₁)', min: 0, max: 85, step: 1, unit: 'deg' },
    { id: 'ctrl_lambda', componentId: 'laser_01', property: 'wavelength', label: 'Laser Wavelength', min: 400, max: 700, step: 5, unit: 'nm' },
    { id: 'ctrl_n1', componentId: 'medium_01', property: 'n1', label: 'Upper Medium (n₁)', min: 1.0, max: 2.5, step: 0.05, unit: '' },
    { id: 'ctrl_n2', componentId: 'medium_01', property: 'n2', label: 'Lower Medium (n₂)', min: 1.0, max: 2.5, step: 0.02, unit: '' }
  ],
  simulation: { modelId: 'optics_refraction', settings: {} },
  graph: { xKey: 'incident', yKey: 'refracted', xLabel: 'Incident θ₁ (deg)', yLabel: 'Refracted θ₂ (deg)' }
});

export const WAVE_MOTION_SPEC: LabSpec = withOutputs({
  schemaVersion: '1.0',
  labId: 'LAB_WAVE_01',
  version: 1,
  labName: 'Transverse Wave Oscillator',
  domain: 'physics',
  subtitle: 'Frequency, amplitude, wavelength λ = v/f & harmonic energy',
  aim: 'To explore the relationship between wave speed v, frequency f, amplitude A, and wavelength λ.',
  theory:
    'A traveling transverse harmonic wave satisfies y(x, t) = A sin(2π(x/λ − ft)) with wave speed v = fλ.',
  procedure:
    '1. Vary frequency f, amplitude A, and wave speed v on Wave Generator WG1.\n2. Observe crest spacing and oscillation speed in real time.\n3. Verify λ = v / f in Live Measurements.',
  result: 'Increasing frequency at fixed wave speed shortens wavelength inversely.',
  vivaQuestions: [
    'How does doubling amplitude affect wave speed?',
    'What is the difference between transverse and longitudinal waves?',
    'Calculate λ when f = 5 Hz and v = 20 m/s.'
  ],
  components: [
    { id: 'wave_01', type: 'wave_generator', label: 'WG1', properties: { frequency: 2.5, amplitude: 1.2, waveSpeed: 12 }, position: { x: 180, y: 220 } }
  ],
  connections: [],
  controls: [
    { id: 'ctrl_f', componentId: 'wave_01', property: 'frequency', label: 'Frequency (f)', min: 0.5, max: 10.0, step: 0.1, unit: 'Hz' },
    { id: 'ctrl_a', componentId: 'wave_01', property: 'amplitude', label: 'Amplitude (A)', min: 0.2, max: 2.5, step: 0.1, unit: 'm' },
    { id: 'ctrl_v', componentId: 'wave_01', property: 'waveSpeed', label: 'Wave Speed (v)', min: 2, max: 40, step: 0.5, unit: 'm/s' }
  ],
  simulation: { modelId: 'wave_motion', settings: {} },
  graph: { xKey: 'x', yKey: 'y', xLabel: 'Position x (m)', yLabel: 'Displacement y (m)' }
});

export const HERO_PRESET_SPECS: LabSpec[] = [
  OHMS_LAW_SPEC,
  RC_CIRCUIT_SPEC,
  PENDULUM_SPEC,
  SPRING_MASS_SPEC,
  PROJECTILE_SPEC
];

export const PRESET_SPECS: LabSpec[] = [
  OHMS_LAW_SPEC,
  RC_CIRCUIT_SPEC,
  PENDULUM_SPEC,
  SPRING_MASS_SPEC,
  PROJECTILE_SPEC,
  IDEAL_GAS_SPEC,
  TITRATION_SPEC,
  OPTICS_REFRACTION_SPEC,
  WAVE_MOTION_SPEC
];
