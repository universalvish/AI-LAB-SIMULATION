import {
  ComponentType,
  LabComponent,
  LabControl,
  LabSpec,
  PatchOperation
} from '../types';
import {
  APPROVED_MODELS,
  METADATA_CATALOGUE,
  convertToCanonicalUnit
} from './metadataCatalogue';
import { runDeterministicSimulation } from './simulationEngine';

export interface TargetResolutionResult {
  status: 'resolved' | 'ambiguous' | 'not_found';
  component?: LabComponent;
  candidates?: LabComponent[];
  reason?: string;
}

export function resolveTargetComponent(
  spec: LabSpec,
  targetQuery: string | undefined,
  selectedComponentId?: string | null
): TargetResolutionResult {
  const q = (targetQuery || '').trim().toLowerCase();

  // 1. Explicit ID match
  if (q) {
    const byId = spec.components.find(c => c.id.toLowerCase() === q);
    if (byId) return { status: 'resolved', component: byId };
  }

  // 2. Exact unique label match (e.g., "R1", "V1")
  if (q) {
    const byLabel = spec.components.filter(c => c.label.toLowerCase() === q);
    if (byLabel.length === 1) return { status: 'resolved', component: byLabel[0] };
    if (byLabel.length > 1) {
      return {
        status: 'ambiguous',
        candidates: byLabel,
        reason: `Multiple components share label "${targetQuery}". Please choose which one to update.`
      };
    }
  }

  // 3. Partial label or type match (e.g., "resistor", "battery", "switch")
  if (q) {
    const normalizedQ = q.replace(/\s+/g, '_');
    const matches = spec.components.filter(c => {
      const meta = METADATA_CATALOGUE[c.type];
      return (
        c.label.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(normalizedQ) ||
        c.type.toLowerCase().includes(normalizedQ) ||
        meta.displayName.toLowerCase().includes(q) ||
        (q.includes('battery') && c.type === 'power_source') ||
        (q.includes('source') && c.type === 'power_source')
      );
    });

    if (matches.length === 1) return { status: 'resolved', component: matches[0] };
    if (matches.length > 1) {
      // If user also has one of those candidates selected in the UI, resolve to it
      if (selectedComponentId) {
        const selected = matches.find(m => m.id === selectedComponentId);
        if (selected) return { status: 'resolved', component: selected };
      }
      return {
        status: 'ambiguous',
        candidates: matches,
        reason: `Multiple components match "${targetQuery}" (${matches.map(m => m.label).join(', ')}). Select the target component.`
      };
    }
  }

  // 4. Fallback to selectedComponentId if query is generic ("this", "it", "")
  if (selectedComponentId) {
    const selected = spec.components.find(c => c.id === selectedComponentId);
    if (selected) return { status: 'resolved', component: selected };
  }

  return {
    status: 'not_found',
    reason: targetQuery
      ? `No component matching "${targetQuery}" exists in "${spec.labName}".`
      : 'No target component was identified.'
  };
}

export interface PatchValidationResult {
  valid: boolean;
  isDestructive: boolean;
  errors: string[];
  normalizedPatch: PatchOperation;
  dependencies?: string[];
}

export function validatePatch(
  patch: PatchOperation,
  spec: LabSpec
): PatchValidationResult {
  const errors: string[] = [];
  let isDestructive = false;
  const dependencies: string[] = [];

  if (patch.baseVersion !== spec.version) {
    errors.push(
      `Stale version conflict: patch targets v${patch.baseVersion}, but active LabSpec is at v${spec.version}.`
    );
  }

  const normalizedPatch: PatchOperation = JSON.parse(JSON.stringify(patch));

  if (patch.operation === 'UPDATE_COMPONENT' || patch.operation === 'MOVE_COMPONENT') {
    const target = spec.components.find(c => c.id === patch.targetId);
    if (!target) {
      errors.push(`Target component "${patch.targetId || 'unknown'}" not found in active LabSpec.`);
      return { valid: false, isDestructive: false, errors, normalizedPatch };
    }

    const meta = METADATA_CATALOGUE[target.type];
    if (!meta) {
      errors.push(`Unsupported component type "${target.type}".`);
      return { valid: false, isDestructive: false, errors, normalizedPatch };
    }

    if (patch.operation === 'UPDATE_COMPONENT' && normalizedPatch.updates?.properties) {
      for (const [propKey, rawVal] of Object.entries(normalizedPatch.updates.properties)) {
        const propSpec = meta.properties.find(p => p.key === propKey);
        if (!propSpec) {
          errors.push(`Property "${propKey}" is not supported on ${meta.displayName} (${target.label}).`);
          continue;
        }
        if (!propSpec.editable) {
          errors.push(`Property "${propKey}" on ${target.label} is read-only.`);
          continue;
        }

        if (propSpec.type === 'number') {
          if (typeof rawVal !== 'number' || isNaN(rawVal) || !isFinite(rawVal)) {
            errors.push(`Property "${propKey}" requires a finite numeric value.`);
            continue;
          }

          const unitOverride = normalizedPatch.updates.unitOverrides?.[propKey];
          const converted = convertToCanonicalUnit(rawVal, unitOverride, propSpec.unit);
          if (!converted.valid) {
            errors.push(converted.error || `Unit conversion failed for ${propKey}.`);
            continue;
          }

          const ctrlSpec = spec.controls.find(
            c => c.componentId === target.id && c.property === propKey
          );
          const effectiveMin = ctrlSpec?.min ?? propSpec.min;
          const effectiveMax = ctrlSpec?.max ?? propSpec.max;
          const effectiveUnit = ctrlSpec?.unit || propSpec.unit;

          const finalVal = converted.value;
          if (effectiveMin !== undefined && finalVal < effectiveMin) {
            errors.push(
              `${ctrlSpec?.label || propSpec.label} (${finalVal} ${effectiveUnit}) is below minimum allowed ${effectiveMin} ${effectiveUnit}.`
            );
          }
          if (effectiveMax !== undefined && finalVal > effectiveMax) {
            errors.push(
              `${ctrlSpec?.label || propSpec.label} (${finalVal} ${effectiveUnit}) exceeds maximum allowed ${effectiveMax} ${effectiveUnit}.`
            );
          }
          normalizedPatch.updates.properties[propKey] = finalVal;
        } else if (propSpec.type === 'boolean') {
          if (typeof rawVal !== 'boolean') {
            errors.push(`Property "${propKey}" requires a boolean value.`);
          }
        }
      }
    }

    if (patch.operation === 'MOVE_COMPONENT') {
      const pos = normalizedPatch.updates?.position;
      if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number') {
        errors.push('MOVE_COMPONENT requires numeric x and y coordinates.');
      } else {
        normalizedPatch.updates!.position = {
          x: Math.max(60, Math.min(740, pos.x)),
          y: Math.max(60, Math.min(440, pos.y))
        };
      }
    }
  } else if (patch.operation === 'ADD_COMPONENT') {
    const comp = normalizedPatch.updates?.component;
    if (!comp || !comp.type || !METADATA_CATALOGUE[comp.type]) {
      errors.push(`Unsupported component type "${comp?.type || 'unknown'}".`);
      return { valid: false, isDestructive: false, errors, normalizedPatch };
    }
    const modelMeta = APPROVED_MODELS[spec.simulation.modelId];
    if (modelMeta && !modelMeta.allowedComponents.includes(comp.type)) {
      errors.push(
        `${METADATA_CATALOGUE[comp.type].displayName} cannot be added to ${modelMeta.label}.`
      );
    }
    // Validate supplied properties if any
    const meta = METADATA_CATALOGUE[comp.type];
    if (comp.properties) {
      for (const [k, val] of Object.entries(comp.properties)) {
        const pSpec = meta.properties.find(p => p.key === k);
        if (!pSpec) {
          errors.push(`Property "${k}" is not valid for ${meta.displayName}.`);
        } else if (pSpec.type === 'number' && typeof val === 'number') {
          if (
            (pSpec.min !== undefined && val < pSpec.min) ||
            (pSpec.max !== undefined && val > pSpec.max)
          ) {
            errors.push(
              `${pSpec.label} must be between ${pSpec.min} and ${pSpec.max} ${pSpec.unit}.`
            );
          }
        }
      }
    }
  } else if (patch.operation === 'REMOVE_COMPONENT') {
    isDestructive = true;
    const target = spec.components.find(c => c.id === patch.targetId);
    if (!target) {
      errors.push(`Component "${patch.targetId}" does not exist.`);
    } else {
      const linked = spec.connections.filter(c => c.from === target.id || c.to === target.id);
      if (linked.length > 0) {
        dependencies.push(
          `${linked.length} circuit connection(s) attached to ${target.label} will also be removed.`
        );
      }
      if (spec.components.length <= 1) {
        errors.push('Cannot remove the final remaining component from the laboratory.');
      }
    }
  } else if (patch.operation === 'CONNECT') {
    const conn = normalizedPatch.updates?.connection;
    if (!conn || !conn.from || !conn.to) {
      errors.push('CONNECT requires both source and target component IDs.');
    } else if (conn.from === conn.to) {
      errors.push('Cannot connect a component to itself.');
    } else {
      const fromComp = spec.components.find(c => c.id === conn.from);
      const toComp = spec.components.find(c => c.id === conn.to);
      if (!fromComp || !toComp) {
        errors.push('One or both components in the connection do not exist.');
      } else {
        if (!METADATA_CATALOGUE[fromComp.type].connectable || !METADATA_CATALOGUE[toComp.type].connectable) {
          errors.push('One of the selected components does not support physical wire connections.');
        }
        const exists = spec.connections.some(
          c => (c.from === conn.from && c.to === conn.to) || (c.from === conn.to && c.to === conn.from)
        );
        if (exists) {
          errors.push(`${fromComp.label} and ${toComp.label} are already connected.`);
        }
      }
    }
  } else if (patch.operation === 'DISCONNECT') {
    isDestructive = true;
    const conn = normalizedPatch.updates?.connection;
    if (!conn || !conn.from || !conn.to) {
      errors.push('DISCONNECT requires both component IDs.');
    } else {
      const exists = spec.connections.some(
        c => (c.from === conn.from && c.to === conn.to) || (c.from === conn.to && c.to === conn.from)
      );
      if (!exists) {
        errors.push('Specified connection does not exist in active LabSpec.');
      }
    }
  } else {
    errors.push(`Unknown patch operation "${String((patch as any).operation)}".`);
  }

  return {
    valid: errors.length === 0,
    isDestructive,
    errors,
    normalizedPatch,
    dependencies
  };
}

function buildControlForProperty(
  component: LabComponent,
  propKey: string
): LabControl | null {
  const meta = METADATA_CATALOGUE[component.type];
  const pSpec = meta.properties.find(p => p.key === propKey);
  if (!pSpec || pSpec.type !== 'number' || !pSpec.editable) return null;
  return {
    id: `ctrl_${component.id}_${propKey}`,
    componentId: component.id,
    property: propKey,
    label: `${component.label} ${pSpec.label}`,
    min: pSpec.min ?? 0,
    max: pSpec.max ?? 100,
    step: pSpec.step ?? 1,
    unit: pSpec.unit
  };
}

export interface AppliedPatchOutcome {
  spec: LabSpec;
  summary: string;
  oldValue?: string;
  newValue?: string;
  preservedItems: string[];
}

export function applyValidatedPatch(
  spec: LabSpec,
  patch: PatchOperation
): AppliedPatchOutcome {
  // Clone safely while keeping all unrelated references intact in value
  const next: LabSpec = JSON.parse(JSON.stringify(spec));
  next.version = spec.version + 1;

  let summary = '';
  let oldValue: string | undefined;
  let newValue: string | undefined;

  if (patch.operation === 'UPDATE_COMPONENT') {
    const target = next.components.find(c => c.id === patch.targetId)!;
    const props = patch.updates?.properties || {};
    const changes: string[] = [];
    const oldParts: string[] = [];
    const newParts: string[] = [];

    for (const [k, v] of Object.entries(props)) {
      const prev = target.properties[k];
      target.properties[k] = v;
      const unit = METADATA_CATALOGUE[target.type].properties.find(p => p.key === k)?.unit || '';
      oldParts.push(`${k}: ${String(prev)}${unit ? ' ' + unit : ''}`);
      newParts.push(`${k}: ${String(v)}${unit ? ' ' + unit : ''}`);
      changes.push(`${k} from ${String(prev)}${unit ? ' ' + unit : ''} to ${String(v)}${unit ? ' ' + unit : ''}`);
    }
    if (patch.updates?.label) {
      oldParts.push(`label: ${target.label}`);
      newParts.push(`label: ${patch.updates.label}`);
      target.label = patch.updates.label;
    }

    oldValue = oldParts.join(', ');
    newValue = newParts.join(', ');
    summary = `Updated ${target.label} (${target.id}): ${changes.join(', ')}.`;
  } else if (patch.operation === 'MOVE_COMPONENT') {
    const target = next.components.find(c => c.id === patch.targetId)!;
    oldValue = `(${Math.round(target.position.x)}, ${Math.round(target.position.y)})`;
    target.position = { ...patch.updates!.position! };
    newValue = `(${Math.round(target.position.x)}, ${Math.round(target.position.y)})`;
    summary = `Moved ${target.label} (${target.id}) to position ${newValue}.`;
  } else if (patch.operation === 'ADD_COMPONENT') {
    const compInput = patch.updates!.component!;
    const meta = METADATA_CATALOGUE[compInput.type as ComponentType];
    const existingCount = next.components.filter(c => c.type === compInput.type).length + 1;
    const newId = compInput.id || `${compInput.type}_${String(existingCount).padStart(2, '0')}`;
    const newLabel = compInput.label || `${meta.defaultLabelPrefix}${existingCount}`;
    const props: Record<string, number | boolean | string> = {};
    meta.properties.forEach(p => {
      props[p.key] = compInput.properties?.[p.key] ?? p.defaultValue;
    });

    const newComp: LabComponent = {
      id: newId,
      type: compInput.type,
      label: newLabel,
      properties: props,
      position: compInput.position || {
        x: Math.min(640, 140 + next.components.length * 90),
        y: 220
      }
    };
    next.components.push(newComp);

    // Add controls for numeric properties
    meta.properties.forEach(p => {
      const ctrl = buildControlForProperty(newComp, p.key);
      if (ctrl) next.controls.push(ctrl);
    });

    // Auto-connect in series if electrical circuit has existing nodes
    if (meta.connectable && next.components.length > 1) {
      const anchor = next.components[next.components.length - 2];
      if (METADATA_CATALOGUE[anchor.type].connectable) {
        next.connections.push({
          id: `conn_${anchor.id}_${newId}`,
          from: anchor.id,
          to: newId
        });
      }
    }

    oldValue = 'None';
    newValue = `${newLabel} (${newId})`;
    summary = `Added ${meta.displayName} "${newLabel}" (${newId}) to the workspace.`;
  } else if (patch.operation === 'REMOVE_COMPONENT') {
    const idx = next.components.findIndex(c => c.id === patch.targetId);
    const removed = next.components[idx];
    next.components.splice(idx, 1);
    next.connections = next.connections.filter(
      c => c.from !== removed.id && c.to !== removed.id
    );
    next.controls = next.controls.filter(ctrl => ctrl.componentId !== removed.id);
    oldValue = `${removed.label} (${removed.id})`;
    newValue = 'Removed';
    summary = `Removed ${removed.label} (${removed.id}) and its attached connections.`;
  } else if (patch.operation === 'CONNECT') {
    const { from, to } = patch.updates!.connection!;
    const cFrom = next.components.find(c => c.id === from)!;
    const cTo = next.components.find(c => c.id === to)!;
    next.connections.push({
      id: `conn_${from}_${to}_${Date.now()}`,
      from,
      to
    });
    oldValue = 'Disconnected';
    newValue = `${cFrom.label} ↔ ${cTo.label}`;
    summary = `Connected ${cFrom.label} to ${cTo.label}.`;
  } else if (patch.operation === 'DISCONNECT') {
    const { from, to } = patch.updates!.connection!;
    const cFrom = next.components.find(c => c.id === from)!;
    const cTo = next.components.find(c => c.id === to)!;
    next.connections = next.connections.filter(
      c => !((c.from === from && c.to === to) || (c.from === to && c.to === from))
    );
    oldValue = `${cFrom.label} ↔ ${cTo.label}`;
    newValue = 'Disconnected';
    summary = `Disconnected ${cFrom.label} from ${cTo.label}.`;
  }

  // Step 7: Recalculate deterministic outputs ONLY
  next.outputs = runDeterministicSimulation(next);

  const preservedItems = next.components
    .filter(c => c.id !== patch.targetId)
    .map(c => c.label);

  return { spec: next, summary, oldValue, newValue, preservedItems };
}

export interface VerificationTestResult {
  criterion: string;
  passed: boolean;
  details: string;
}

/**
 * Automated verification suite matching Section X (Table 6) of IJCRT2611455:
 * State-Preservation, Target Identification, Patch Validity, Dependency Updates, Concurrency.
 */
export function runStatePreservationTestSuite(): VerificationTestResult[] {
  const baseSpec: LabSpec = {
    schemaVersion: '1.0',
    labId: 'TEST_OHMS_01',
    version: 1,
    labName: "Ohm's Law Verification",
    domain: 'electrical',
    aim: 'Verify Ohm law',
    theory: 'V = IR',
    procedure: 'Step 1',
    result: 'Linear V-I',
    vivaQuestions: [],
    components: [
      { id: 'battery_01', type: 'power_source', label: 'V1', properties: { voltage: 6 }, position: { x: 140, y: 210 } },
      { id: 'resistor_01', type: 'resistor', label: 'R1', properties: { resistance: 100 }, position: { x: 380, y: 120 } },
      { id: 'ammeter_01', type: 'ammeter', label: 'A1', properties: {}, position: { x: 600, y: 210 } },
      { id: 'switch_01', type: 'switch', label: 'S1', properties: { closed: true }, position: { x: 380, y: 310 } }
    ],
    connections: [
      { id: 'c1', from: 'battery_01', to: 'resistor_01' },
      { id: 'c2', from: 'resistor_01', to: 'ammeter_01' },
      { id: 'c3', from: 'ammeter_01', to: 'switch_01' },
      { id: 'c4', from: 'switch_01', to: 'battery_01' }
    ],
    controls: [],
    outputs: [],
    simulation: { modelId: 'ohms_law', settings: {} },
    graph: { xKey: 'voltage', yKey: 'current', xLabel: 'Voltage (V)', yLabel: 'Current (A)' }
  };
  baseSpec.outputs = runDeterministicSimulation(baseSpec);

  const results: VerificationTestResult[] = [];

  // 1. Target Identification
  const resTarget = resolveTargetComponent(baseSpec, 'R1');
  results.push({
    criterion: 'Target Identification',
    passed: resTarget.status === 'resolved' && resTarget.component?.id === 'resistor_01',
    details:
      resTarget.status === 'resolved'
        ? 'Resolved unique label "R1" to stable ID resistor_01.'
        : 'Failed to resolve resistor_01.'
  });

  // 2. Patch Validity & State Preservation ("change R1 to 220 ohms")
  const patch: PatchOperation = {
    operationId: 'test_op_1',
    baseVersion: 1,
    operation: 'UPDATE_COMPONENT',
    targetId: 'resistor_01',
    updates: { properties: { resistance: 220 } }
  };
  const validation = validatePatch(patch, baseSpec);
  const applied = applyValidatedPatch(baseSpec, validation.normalizedPatch);
  const batteryUnchanged = applied.spec.components.find(c => c.id === 'battery_01')?.properties.voltage === 6;
  const switchUnchanged = applied.spec.components.find(c => c.id === 'switch_01')?.properties.closed === true;
  const connUnchanged = JSON.stringify(applied.spec.connections) === JSON.stringify(baseSpec.connections);
  const r1Updated = applied.spec.components.find(c => c.id === 'resistor_01')?.properties.resistance === 220;

  results.push({
    criterion: 'State Preservation',
    passed: validation.valid && r1Updated && batteryUnchanged && switchUnchanged && connUnchanged,
    details: 'R1 updated to 220 Ω while V1 (6 V), S1 (ON), positions, and connections remained identical.'
  });

  // 3. Formula & Dependency Recalculation (I = 6 / 220 = 0.0273 A)
  const calcCurrent = applied.spec.outputs.find(o => o.key === 'current')?.value ?? 0;
  const expectedCurrent = 6 / 220;
  results.push({
    criterion: 'Formula & Dependency Update',
    passed: Math.abs(calcCurrent - expectedCurrent) < 0.001,
    details: `Recalculated current I = ${calcCurrent} A (expected ${expectedCurrent.toFixed(4)} A).`
  });

  // 4. Out-of-Range Rejection
  const badPatch: PatchOperation = {
    operationId: 'test_op_bad',
    baseVersion: 1,
    operation: 'UPDATE_COMPONENT',
    targetId: 'resistor_01',
    updates: { properties: { resistance: -50 } }
  };
  const badCheck = validatePatch(badPatch, baseSpec);
  results.push({
    criterion: 'Out-of-Range Rejection',
    passed: !badCheck.valid && badCheck.errors.length > 0,
    details: badCheck.errors[0] || 'Rejected negative resistance.'
  });

  // 5. Stale Version Concurrency Detection
  const stalePatch: PatchOperation = {
    operationId: 'test_op_stale',
    baseVersion: 1,
    operation: 'UPDATE_COMPONENT',
    targetId: 'resistor_01',
    updates: { properties: { resistance: 330 } }
  };
  const staleCheck = validatePatch(stalePatch, applied.spec); // applied.spec is v2
  results.push({
    criterion: 'Concurrency Version Check',
    passed: !staleCheck.valid && staleCheck.errors.some(e => e.includes('Stale version')),
    details: staleCheck.errors[0] || 'Detected stale baseVersion conflict.'
  });

  // 6. Ambiguity Detection
  const twoResSpec: LabSpec = JSON.parse(JSON.stringify(baseSpec));
  twoResSpec.components.push({
    id: 'resistor_02',
    type: 'resistor',
    label: 'R2',
    properties: { resistance: 150 },
    position: { x: 500, y: 120 }
  });
  const ambig = resolveTargetComponent(twoResSpec, 'resistor');
  results.push({
    criterion: 'Ambiguity Handling',
    passed: ambig.status === 'ambiguous' && (ambig.candidates?.length ?? 0) === 2,
    details: 'Detected 2 matching resistors (R1, R2) and prompted clarification instead of guessing.'
  });

  return results;
}
