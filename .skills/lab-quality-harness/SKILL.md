---
name: lab-quality-harness
description: Quality harness and visual-animation standard for AI-generated STEM laboratories, instrument additions, and per-user lab history tracking.
---

# SynapseLab Quality & Animation Harness

Every lab generated via `CREATE_LAB` or modified via `ADD_COMPONENT` / `UPDATE_COMPONENT` / `CONNECT` MUST preserve the studio's visual, physical, and audit quality.

## 1. Visual Color & Shape Standards
- **Primary Cobalt**: `#2563EB` (frames, primary circuits, active badges, optical medium borders)
- **Solar Gold**: `#FACC15` / `#CA8A04` (energy, pistons, batteries, highlights, active triggers)
- **Crimson Accent**: `#EF4444` (resistors, heat, launch rockets, alerts, force vectors)
- **Emerald / Cyan**: `#10B981`, `#38BDF8` (optical spectrum, verified indicators, electron nodes)
- **Crisp Outlines**: `#0F172A` / `#1E293B` (`strokeWidth: 2–3.5`, rounded corners `rx: 8–18`)

## 2. Animation & `universalVisualStyle` Mapping
Every `universal_stem` simulation MUST declare an appropriate `visualStyle` matching its STEM domain:
- `beaker` (chemistry, biology, titration, reaction rate, osmosis): rounded Erlenmeyer flask, animated shimmering liquid level, rising bubbles, concentration color shift.
- `thermal` (thermodynamics, calorimetry, Newton cooling, ideal gas): insulated vessel, animated heating glow, moving convection particles colored by temperature, thermometer column.
- `optics` (optics, lenses, Beer-Lambert, refraction, diffraction): prism/lens geometry, normal axis, animated laser beam + multi-color refracted spectrum rays.
- `wave` (waves, Doppler, acoustics, interference, SHM): oscillating source node, animated traveling harmonic wave, baseline axis, crest/trough markers.
- `mechanics` (kinematics, buoyancy, pulley, torque, projectile): oscillating spring/rig, force vector arrow, calibrated scale ruler, dynamic readout badge.
- `circuit` (electromagnetism, Faraday induction, Ohm/RC variants): closed rectangular loop, battery `+V`, zigzag resistor, capacitor/coil plates, animated yellow current pulses.

## 3. Structural & Pedagogical Completeness
- Non-overlapping component positions within `[85, 715] x [85, 360]`.
- 2–4 editable controls with valid `[min, max, step]` and physical units.
- 1–3 deterministic `outputs` computed by `runDeterministicSimulation()` (zero `eval()`).
- Complete `aim`, `theory`, `procedure`, `result`, and at least 3 `vivaQuestions`.

## 4. Per-User Lab History & Change Analysis
- Every lab creation (`CREATE_LAB`), instrument addition (`ADD_COMPONENT`), wiring (`CONNECT`), and AI/slider edit (`UPDATE_COMPONENT`) MUST append an `AuditRecord` and persist the `PracticalRecord` scoped to that particular `user.uid` (or `guest` when signed out).
- Users can inspect per-lab history analysis (versions, instruments added, parameter changes, accepted vs rejected operations) inside the Archive.
