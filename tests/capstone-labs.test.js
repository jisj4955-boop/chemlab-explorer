import { describe, expect, it } from 'vitest';
import { CAPSTONE_LABS, getCapstoneLab } from '../src/data/capstones.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';

function act(state, lab, stageId, operationId, payload) {
  const next = capstoneReducer(state, { type: 'OPERATE', stageId, operationId, payload, time: '2026-12-09T00:00:00.000Z' }, lab);
  expect(next, `${lab.module}/${operationId} 应被接受`).not.toBe(state);
  return next;
}

function finish(state, lab, stageId) {
  const next = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId }, lab);
  expect(next.completedStages, `${lab.module}/${stageId} 应能完成`).toContain(stageId);
  return next;
}

function stateAtStage(lab, stageId, values) {
  const index = lab.stages.findIndex((stage) => stage.id === stageId);
  return {
    ...createCapstoneState(lab),
    values: values ?? createCapstoneState(lab).values,
    activeStage: index,
    completedStages: lab.stages.slice(0, index).map((stage) => stage.id),
  };
}

function runActions(lab, state, stageId, actions) {
  for (const [operationId, payload] of actions) state = act(state, lab, stageId, operationId, payload);
  return finish(state, lab, stageId);
}

function prepareClock(lab, state, stageId, prefix) {
  for (const reagent of ['iodide', 'persulfate', 'thiosulfate']) {
    state = act(state, lab, stageId, `${prefix}-measure-${reagent}`, { ml: 10 });
    state = act(state, lab, stageId, `${prefix}-add-${reagent}`, { ml: 10 });
  }
  return state;
}

function resetClock(lab, state, stageId, prefix) {
  return act(state, lab, stageId, `${prefix}-reset-tube`, { ml: 30 });
}

// 碘钟（07 章）的规范采集序列：6 组浓度对 + 4 个温度 + 催化对比 + 预测验证。
const CLOCK_ORDER_PAIRS = [
  ['0.040', '0.040'], ['0.080', '0.040'], ['0.160', '0.040'], ['0.320', '0.040'],
  ['0.080', '0.080'], ['0.080', '0.160'],
];
const CLOCK_TEMPERATURES = ['293', '303', '313', '323'];

// 原子结构（11 章）：焰色样品顺序与氢光谱四条谱线。
const ATOMIC_SAMPLE_IDS = ['nacl', 'kcl', 'licl', 'cucl2', 'cacl2', 'srcl2', 'bacl2'];
const ATOMIC_LINE_NS = [3, 4, 5, 6];

// 化学键（12 章）：五瓶白色粉末的正确答案。
const BONDING_BOTTLES = ['A', 'B', 'C', 'D', 'E'];
const BONDING_CORRECT_ID = { A: 'sucrose', B: 'nacl', C: 'stearic', D: 'caco3', E: 'nahco3' };
const BONDING_CORRECT_BOND = { A: 'molecular', B: 'ionic', C: 'molecular', D: 'ionic', E: 'ionic' };

function idealState(lab) {
  let state = createCapstoneState(lab);
  if (lab.module === 'gases') {
    state = runActions(lab, state, 'balance', [['tare'], ['weigh']]);
    state = runActions(lab, state, 'preparation', [
      ['check-airtight'], ['rinse'], ['fill-water', { ml: 180 }], ['connect'],
    ]);
    state = runActions(lab, state, 'reaction', [
      ['transfer-mg'], ['measure-acid', { ml: 25 }], ['add-acid', { ml: 25 }], ['react'], ['collect-gas'],
    ]);
    state = act(state, lab, 'readings', 'gas-temperature', 298.15);
    state = act(state, lab, 'readings', 'gas-pressure', 101.325);
    state = act(state, lab, 'readings', 'read-conditions');
    state = act(state, lab, 'readings', 'gas-first-volume', state.values.collectionVolume);
    for (const [operationId, payload] of [
      ['read-volume'], ['parallel-sample'], ['parallel-transfer'],
      ['parallel-measure-acid', { ml: 25 }], ['parallel-add-acid', { ml: 25 }],
      ['parallel-react'], ['parallel-collect'],
    ]) state = act(state, lab, 'readings', operationId, payload);
    state = act(state, lab, 'readings', 'gas-second-volume', state.values.actualParallelVolume);
    state = runActions(lab, state, 'readings', [['parallel-trial']]);
  } else if (lab.module === 'stoichiometry') {
    for (const [operationId, payload] of [
      ['ml-add', { type: 'tray' }], ['ml-add', { type: 'cylinder' }], ['ml-add', { type: 'dropper' }],
      ['ml-add', { type: 'bottle', reagent: 'stearic' }], ['ml-add', { type: 'bottle', reagent: 'water' }],
      ['ml-add', { type: 'waste' }],
    ]) state = act(state, lab, 'mono-calibrate', operationId, payload);
    const [trayId, cylinderId, dropperId, stearicId, waterId, wasteId] = state.values.mono.objects.map((item) => item.id);
    state = runActions(lab, state, 'mono-calibrate', [
      ['ml-pair', { source: stearicId, target: dropperId }], ['ml-pour', { ml: 2 }],
      ['ml-pair', { source: dropperId, target: cylinderId }], ['ml-drops', { count: 50 }],
      ['ml-calibrate', { id: cylinderId, reading: 1 }],
    ]);
    state = runActions(lab, state, 'mono-prepare', [
      ['ml-measure-diameter', { reading: 20 }],
      ['ml-pair', { source: waterId, target: trayId }], ['ml-pour', { ml: 250 }],
      ['ml-sprinkle', { targetId: trayId }],
    ]);
    const spreadFilm = (stageId) => {
      state = runActions(lab, state, stageId, [
        ['ml-pair', { source: stearicId, target: dropperId }], ['ml-pour', { ml: 2 }],
        ['ml-pair', { source: dropperId, target: trayId }], ['ml-drops', { count: 56 }], ['ml-record'],
      ]);
    };
    spreadFilm('mono-film');
    for (const [operationId, payload] of [
      ['ml-pair', { source: trayId, target: wasteId }], ['ml-pour', { ml: 250 }],
      ['ml-pair', { source: waterId, target: trayId }], ['ml-pour', { ml: 250 }],
      ['ml-sprinkle', { targetId: trayId }],
    ]) state = act(state, lab, 'mono-repeat', operationId, payload);
    spreadFilm('mono-repeat');
  } else if (lab.module === 'phase') {
    state = runActions(lab, state, 'phase-surface', [
      ['ph-measure-water', { ml: 25 }], ['ph-fill-water-cell'],
      ['ph-measure-ethanol', { ml: 25 }], ['ph-fill-ethanol-cell'], ['ph-clean-capillaries'],
      ['ph-insert-water-capillary'], ['ph-insert-ethanol-capillary'],
      ['ph-read-water-height'], ['ph-read-ethanol-height'], ['ph-calculate-surface'],
    ]);
    state = act(state, lab, 'phase-vapor', 'ph-measure-vapor-water', { ml: 30 });
    state = act(state, lab, 'phase-vapor', 'ph-fill-vapor-cell');
    state = act(state, lab, 'phase-vapor', 'ph-seal-vapor-cell');
    state = act(state, lab, 'phase-vapor', 'ph-connect-vapor-gauge');
    for (const temperature of [50, 60, 70, 80, 90]) {
      state = act(state, lab, 'phase-vapor', 'ph-select-vapor-temperature', temperature);
      state = act(state, lab, 'phase-vapor', 'ph-heat-vapor-cell');
      state = act(state, lab, 'phase-vapor', 'ph-read-vapor-pressure');
    }
    state = finish(state, lab, 'phase-vapor');
    state = act(state, lab, 'phase-boiling', 'ph-measure-boiling-water', { ml: 40 });
    state = act(state, lab, 'phase-boiling', 'ph-fill-boiling-cell');
    state = act(state, lab, 'phase-boiling', 'ph-fit-vapor-enthalpy');
    for (const pressure of [80, 50, 30]) {
      state = act(state, lab, 'phase-boiling', 'ph-select-boiling-pressure', pressure);
      state = act(state, lab, 'phase-boiling', 'ph-pump-to-pressure');
      state = act(state, lab, 'phase-boiling', 'ph-heat-reduced-boiling');
      state = act(state, lab, 'phase-boiling', 'ph-read-reduced-boiling');
    }
    state = finish(state, lab, 'phase-boiling');
    state = runActions(lab, state, 'phase-supercool', [
      ['ph-measure-freeze-water', { ml: 20 }], ['ph-fill-freeze-tube'],
      ['ph-place-freeze-bath'], ['ph-cool-supercooled-water'], ['ph-seed-ice-crystal'],
      ['ph-track-freezing-curve'], ['ph-select-freezing-reading', 'plateau'],
      ['ph-record-freezing-result'], ['ph-select-triple-point', 'phase-equilibrium'],
    ]);
  } else if (lab.module === 'solutions') {
    state = runActions(lab, state, 'sol-weigh', [
      ['check-level'], ['weigh-bottle'], ['pour-sample'], ['weigh-residual'],
    ]);
    state = act(state, lab, 'sol-flask', 'sol-rinse-choice', 'rinse');
    state = act(state, lab, 'sol-flask', 'sol-meniscus-mode', 'level');
    state = runActions(lab, state, 'sol-flask', [
      ['add-dissolve-water', { ml: 60 }], ['dissolve-sample'], ['transfer-to-flask', { ml: 60 }],
      ['rinse-beaker', { ml: 20 }], ['wash-beaker', { ml: 20 }],
      ['fill-to-near', { ml: 168.5 }], ['dropper-to-line', { ml: 1.5 }], ['invert-mix'],
    ]);
    state = act(state, lab, 'sol-freeze', 'sol-freeze-reading', 'plateau');
    state = runActions(lab, state, 'sol-freeze', [
      ['measure-freeze-water', { ml: 50 }], ['charge-water', { ml: 50 }], ['measure-pure-fp'],
      ['add-sample'], ['dissolve-freeze-sample'], ['measure-solution-fp'],
    ]);
    state = runActions(lab, state, 'sol-verify', [
      ['fill-pipette', { ml: 25 }], ['pipette-aliquot', { ml: 25 }],
      ['evaporate-sample'], ['evaporate-weigh'],
    ]);
  } else if (lab.module === 'thermo') {
    state = runActions(lab, state, 'thermo-calibration', [
      ['measure-calibration-water', { ml: 100 }], ['charge-calorimeter', { ml: 100 }], ['run-calibration'],
    ]);
    state = runActions(lab, state, 'thermo-reaction', [
      ['measure-x', { ml: 50 }], ['measure-y', { ml: 50 }],
      ['add-x', { ml: 50 }], ['add-y', { ml: 50 }], ['mix-reactants'], ['collect-thermogram'],
    ]);
    for (const [salt, mass] of [['cold', 21.8], ['hot', 15.8]]) {
      for (const [operationId, payload] of [
        ['thermo-pack-water', 'weighed'], ['add-pack-water', { ml: 100 }], ['weigh-pack-water'],
        ['thermo-pack-salt', salt], ['thermo-pack-mass', mass], ['weigh-pack-salt'],
        ['transfer-pack-salt'], ['dissolve-salt'], ['read-pack-temperature'],
      ]) state = act(state, lab, 'thermo-pack', operationId, payload);
      if (salt === 'cold') state = act(state, lab, 'thermo-pack', 'empty-pack-cup', { ml: 100 });
    }
    state = finish(state, lab, 'thermo-pack');
    state = runActions(lab, state, 'thermo-analysis', [['prepare-analysis']]);
  } else if (lab.module === 'equilibrium') {
    // FeSCN²⁺ 比色：标准色阶 0–3 号 → 298 K 平衡 → 三个温度 van't Hoff → NO₂ 冰火两重天。
    state = act(state, lab, 'eq-color', 'cuvette-care', 'rinsed');
    for (const index of ['0', '1', '2', '3']) {
      state = act(state, lab, 'eq-color', 'standard-index', index);
      state = act(state, lab, 'eq-color', 'load-standard', { ml: 3 });
      state = act(state, lab, 'eq-color', 'measure-standard');
      state = act(state, lab, 'eq-color', 'empty-cuvette', { ml: 3 });
    }
    state = finish(state, lab, 'eq-color');
    state = runActions(lab, state, 'eq-mix', [
      ['measure-fe', { ml: 5 }], ['measure-scn', { ml: 5 }],
      ['add-fe', { ml: 5 }], ['add-scn', { ml: 5 }],
      ['mix-solutions'], ['mix-wait', 'equilibrate'], ['read-mixture'],
    ]);
    for (const temperature of ['298', '318', '338']) {
      state = act(state, lab, 'eq-temp', 'eq-temp-select', temperature);
      state = act(state, lab, 'eq-temp', 'eq-hold', 'held');
      state = act(state, lab, 'eq-temp', 'equilibrate-sample');
      state = act(state, lab, 'eq-temp', 'read-temp');
    }
    state = finish(state, lab, 'eq-temp');
    state = act(state, lab, 'eq-no2', 'no2-setup-baths');
    state = act(state, lab, 'eq-no2', 'no2-observe-split');
    for (const change of ['heat', 'cool']) {
      state = act(state, lab, 'eq-no2', 'no2-whole', change);
      state = act(state, lab, 'eq-no2', 'no2-observe-whole');
    }
    state = finish(state, lab, 'eq-no2');
  } else if (lab.module === 'kinetics') {
    // 碘钟：级数测定 6 组、温度扫描 4 点、催化对比、预测验证。
    for (const [iodide, persulfate] of CLOCK_ORDER_PAIRS) {
      state = act(state, lab, 'kc-order', 'kc-iodide-select', iodide);
      state = act(state, lab, 'kc-order', 'kc-persulfate-select', persulfate);
      state = prepareClock(lab, state, 'kc-order', 'kc');
      state = act(state, lab, 'kc-order', 'kc-start-run');
      state = act(state, lab, 'kc-order', 'kc-collect-run');
      state = resetClock(lab, state, 'kc-order', 'kc');
    }
    state = finish(state, lab, 'kc-order');
    for (const temperature of CLOCK_TEMPERATURES) {
      state = act(state, lab, 'kc-temperature', 'kc-temperature-select', temperature);
      state = prepareClock(lab, state, 'kc-temperature', 'kc-temp');
      state = act(state, lab, 'kc-temperature', 'kc-start-temperature');
      state = act(state, lab, 'kc-temperature', 'kc-collect-temperature');
      state = resetClock(lab, state, 'kc-temperature', 'kc-temp');
    }
    state = finish(state, lab, 'kc-temperature');
    state = prepareClock(lab, state, 'kc-catalyst', 'kc-catalyst');
    state = act(state, lab, 'kc-catalyst', 'kc-start-control');
    state = act(state, lab, 'kc-catalyst', 'kc-measure-control');
    state = resetClock(lab, state, 'kc-catalyst', 'kc-catalyst');
    state = prepareClock(lab, state, 'kc-catalyst', 'kc-catalyst');
    state = runActions(lab, state, 'kc-catalyst', [
      ['kc-add-catalyst'], ['kc-start-catalyzed'], ['kc-measure-catalyzed'],
    ]);
    state = act(state, lab, 'kc-predict', 'kc-predicted-time', 11.0);
    state = prepareClock(lab, state, 'kc-predict', 'kc-predict');
    state = act(state, lab, 'kc-predict', 'kc-start-prediction');
    state = act(state, lab, 'kc-predict', 'kc-run-prediction');
    state = finish(state, lab, 'kc-predict');
  } else if (lab.module === 'acids') {
    state = runActions(lab, state, 'eq-titration', [
      ['eq-rinse-naoh'], ['eq-fill-buret'], ['eq-remove-bubble'], ['eq-read-initial'], ['eq-pipette-acid'],
      ['eq-add-indicator'], ['eq-titrate-endpoint'], ['eq-read-final'],
    ]);
    state = runActions(lab, state, 'eq-buffer', [
      ['eq-buffer-measure-acid', { ml: 25 }], ['eq-buffer-add-acid', { ml: 25 }],
      ['eq-buffer-measure-base', { ml: 10 }], ['eq-buffer-add-base', { ml: 10 }],
      ['eq-buffer-dilute'], ['eq-calibrate-ph'], ['eq-measure-buffer'],
    ]);
    state = runActions(lab, state, 'eq-sample', [
      ['eq-sample-measure-vinegar', { ml: 10 }], ['eq-sample-pipette-vinegar', { ml: 10 }],
      ['eq-sample-select-flask-view', 'level'], ['eq-sample-dilute'],
      ['eq-sample-fill-aliquot-pipette', { ml: 25 }], ['eq-sample-aliquot', { ml: 25 }],
      ['eq-sample-fill-buret', { ml: 50 }], ['eq-sample-select-endpoint', 'faint'],
      ['eq-sample-titrate', { ml: 20.83 }], ['eq-sample-calculate'],
    ]);
    for (const [operationId, payload] of [
      ['eq-vc-add-tablet'], ['eq-vc-grind'], ['eq-vc-add-water', { ml: 60 }], ['eq-vc-dissolve'],
      ['eq-vc-transfer', { ml: 60 }], ['eq-vc-rinse'], ['eq-vc-wash', { ml: 20 }],
      ['eq-vc-fill'], ['eq-vc-mix'], ['eq-vc-to-conical', { ml: 100 }], ['eq-vc-fill-buret', { ml: 50 }],
    ]) state = act(state, lab, 'eq-vc', operationId, payload);
    state = act(state, lab, 'eq-vc', 'eq-vc-add-starch');
    for (let step = 0; step < 22; step += 1) state = act(state, lab, 'eq-vc', 'eq-vc-add-i2-coarse', { ml: 0.5 });
    for (let drop = 0; drop < 8; drop += 1) state = act(state, lab, 'eq-vc', 'eq-vc-add-i2-drop', { ml: 0.05 });
    state = act(state, lab, 'eq-vc', 'eq-vc-add-i2-drop', { ml: 0.01 });
    state = act(state, lab, 'eq-vc', 'eq-vc-record');
    state = finish(state, lab, 'eq-vc');
  } else if (lab.module === 'precipitation') {
    state = runActions(lab, state, 'pp-ksp', [
      ['pp-charge-agno3', { ml: 20 }], ['pp-add-nacl-ksp', { ml: 0.3, drops: 3 }], ['pp-make-agcl'],
      ['pp-age'], ['pp-filter', { ml: 20 }], ['pp-measure-ag'],
    ]);
    state = runActions(lab, state, 'pp-chain', [
      ['pp-charge-chain-agno3', { ml: 10 }],
      ['pp-add-nacl', { ml: 0.3, drops: 3 }], ['pp-add-kbr', { ml: 0.3, drops: 3 }],
      ['pp-add-ki', { ml: 0.3, drops: 3 }], ['pp-add-na2s', { ml: 0.3, drops: 3 }], ['pp-record-chain'],
    ]);
    state = runActions(lab, state, 'pp-direction', [
      ['pp-calc-agcl-agbr'], ['pp-calc-agcl-agi'], ['pp-calc-agbr-agi'], ['pp-calc-reverse'],
      ['pp-judge-complete', 'cl-i'],
    ]);
    state = runActions(lab, state, 'pp-commonion', [
      ['pp-measure-nacl-stock', { ml: 10 }], ['pp-transfer-nacl-stock', { ml: 10 }],
      ['pp-setup-nacl'], ['pp-mix-nacl'], ['pp-add-agcl-commonion'], ['pp-load-commonion', { ml: 20 }],
      ['pp-measure-commonion'], ['pp-calc-solubility'], ['pp-dilute'],
    ]);
  } else if (lab.module === 'redox') {
    state = act(state, lab, 'rd-cell', 'rd-charge-zinc', { ml: 50 });
    state = act(state, lab, 'rd-cell', 'rd-select-copper', 1);
    state = act(state, lab, 'rd-cell', 'rd-charge-copper', { ml: 50 });
    state = runActions(lab, state, 'rd-cell', [
      ['rd-polish-electrodes'], ['rd-insert-electrodes'], ['rd-connect-bridge'], ['rd-connect-meter'],
      ['rd-read-cell'],
      ['rd-empty-copper-cell', { ml: 50 }], ['rd-select-copper', 0.1], ['rd-charge-copper', { ml: 50 }], ['rd-insert-electrodes'], ['rd-read-cell'],
      ['rd-empty-copper-cell', { ml: 50 }], ['rd-select-copper', 0.01], ['rd-charge-copper', { ml: 50 }], ['rd-insert-electrodes'], ['rd-read-cell'],
    ]);
    state = runActions(lab, state, 'rd-electrolysis', [
      ['rd-charge-electrolysis', { ml: 100 }],
      ['rd-polish-cathode'], ['rd-dry-cathode'], ['rd-weigh-initial'], ['rd-place-cathode'],
      ['rd-select-current', 'stable'],
      ['rd-run-electrolysis'], ['rd-wash-cathode'], ['rd-dry-final'], ['rd-weigh-final'],
    ]);
    state = act(state, lab, 'rd-na', 'rd-enter-na', 6.02);
    state = act(state, lab, 'rd-na', 'rd-submit-na');
    state = finish(state, lab, 'rd-na');
    state = runActions(lab, state, 'rd-vc', [
      ['rd-vc-add-tablet'], ['rd-vc-grind'], ['rd-vc-add-water', { ml: 60 }], ['rd-vc-dissolve'],
      ['rd-vc-transfer', { ml: 60 }], ['rd-vc-rinse', { ml: 20 }], ['rd-vc-wash', { ml: 20 }],
      ['rd-vc-fill'], ['rd-vc-mix'], ['rd-vc-to-conical', { ml: 100 }], ['rd-vc-fill-buret', { ml: 50 }],
      ['rd-vc-starch'],
      ...Array.from({ length: 22 }, () => ['rd-vc-add-050']),
      ...Array.from({ length: 7 }, () => ['rd-vc-add-drop']),
      ['rd-vc-add-drop', 0.01],
      ['rd-vc-record'],
    ]);
  } else if (lab.module === 'atomic-structure') {
    for (const id of ATOMIC_SAMPLE_IDS) {
      state = act(state, lab, 'at-flame', 'at-select-sample', id);
      if (id === 'kcl') state = act(state, lab, 'at-flame', 'at-select-view', 'cobalt');
      if (id === 'licl') state = act(state, lab, 'at-flame', 'at-select-view', 'direct');
      state = act(state, lab, 'at-flame', 'at-dip-acid');
      state = act(state, lab, 'at-flame', 'at-clean-wire');
      state = act(state, lab, 'at-flame', 'at-load-sample');
      state = act(state, lab, 'at-flame', 'at-burn-sample');
      state = act(state, lab, 'at-flame', 'at-observe-flame');
    }
    state = finish(state, lab, 'at-flame');
    state = act(state, lab, 'at-spectrum', 'at-calibrate-spectro');
    for (const n of ATOMIC_LINE_NS) {
      state = act(state, lab, 'at-spectrum', 'at-select-line', n);
      state = act(state, lab, 'at-spectrum', 'at-align-line');
      state = act(state, lab, 'at-spectrum', 'at-read-line');
    }
    state = finish(state, lab, 'at-spectrum');
    state = runActions(lab, state, 'at-rydberg', ATOMIC_LINE_NS.map((n) => [`at-calc-r${n}`]));
    state = runActions(lab, state, 'at-bohr', [
      ['at-answer-fingerprint', 'energy-gap'],
      ['at-answer-discrete', 'quantized'],
      ['at-answer-visible', 'final-n2'],
      ['at-answer-limit', 364.6],
    ]);
  } else if (lab.module === 'bonding') {
    for (const bottle of BONDING_BOTTLES) {
      state = act(state, lab, 'bd-solubility', 'bd-select-bottle', bottle);
      state = act(state, lab, 'bd-solubility', 'bd-load-sample');
      state = act(state, lab, 'bd-solubility', 'bd-add-water', { ml: 5 });
      state = act(state, lab, 'bd-solubility', 'bd-shake-sample');
    }
    state = finish(state, lab, 'bd-solubility');
    for (const bottle of BONDING_BOTTLES) {
      state = act(state, lab, 'bd-conductivity', 'bd-select-bottle', bottle);
      state = act(state, lab, 'bd-conductivity', 'bd-load-conductivity-sample');
      if (['A', 'B', 'E'].includes(bottle)) state = act(state, lab, 'bd-conductivity', 'bd-prepare-conductivity', { ml: 5 });
      state = act(state, lab, 'bd-conductivity', 'bd-test-conductivity');
    }
    state = finish(state, lab, 'bd-conductivity');
    for (const bottle of BONDING_BOTTLES) {
      state = act(state, lab, 'bd-thermal', 'bd-select-bottle', bottle);
      state = act(state, lab, 'bd-thermal', 'bd-load-thermal-sample');
      state = act(state, lab, 'bd-thermal', 'bd-heat-300');
    }
    for (const bottle of ['B', 'D']) {
      state = act(state, lab, 'bd-thermal', 'bd-select-bottle', bottle);
      state = act(state, lab, 'bd-thermal', 'bd-heat-800');
    }
    state = finish(state, lab, 'bd-thermal');
    for (const bottle of BONDING_BOTTLES) {
      state = act(state, lab, 'bd-acid-id', 'bd-select-bottle', bottle);
      state = act(state, lab, 'bd-acid-id', 'bd-load-acid-sample');
      state = act(state, lab, 'bd-acid-id', 'bd-add-acid', { ml: 2 });
    }
    for (const bottle of BONDING_BOTTLES) {
      state = act(state, lab, 'bd-acid-id', `bd-id-${bottle.toLowerCase()}`, BONDING_CORRECT_ID[bottle]);
      state = act(state, lab, 'bd-acid-id', `bd-bond-${bottle.toLowerCase()}`, BONDING_CORRECT_BOND[bottle]);
    }
    state = finish(state, lab, 'bd-acid-id');
  } else if (lab.module === 'crystals') {
    for (const [stageId, actions] of [
      ['isotope-ms', ['calibrate-ms', 'prepare-ms-sample', 'inject-ms', 'scan-ms', 'read-ms']],
      ['sodium-pes', ['calibrate-pes', 'load-pes-sample', 'load-pes', 'scan-pes', 'read-pes']],
      ['nacl-xrd', ['calibrate-xrd', 'load-xrd-sample', 'press-xrd', 'load-xrd', 'scan-xrd', 'read-xrd']],
      ['density-cell', ['weigh-density-empty', 'load-density-sample', 'weigh-density-loaded', 'measure-density-volume', 'measure-density', 'count-cell']],
    ]) state = runActions(lab, state, stageId, actions.map((id) => [id]));
  } else if (lab.module === 'coordination') {
    state = act(state, lab, 'co-ammonia', 'co-measure-cu', { ml: 2 });
    state = act(state, lab, 'co-ammonia', 'co-load-cu', { ml: 2 });
    for (let drop = 0; drop < 8; drop += 1) {
      state = act(state, lab, 'co-ammonia', 'co-ammonia-drop', { ml: 0.05, drops: 1 });
    }
    state = finish(state, lab, 'co-ammonia');
    for (const ratio of [1, 2, 3, 4, 5, 6, 8]) {
      state = act(state, lab, 'co-ratio', 'co-select-ratio', String(ratio));
      state = act(state, lab, 'co-ratio', 'co-ratio-measure-cu', { ml: 10 });
      state = act(state, lab, 'co-ratio', 'co-ratio-add-cu', { ml: 10 });
      state = act(state, lab, 'co-ratio', 'co-ratio-measure-ammonia', { ml: ratio });
      state = act(state, lab, 'co-ratio', 'co-ratio-add-ammonia', { ml: ratio });
      state = act(state, lab, 'co-ratio', 'co-ratio-mix');
      state = act(state, lab, 'co-ratio', 'co-ratio-fill-cuvette', { ml: 10 + ratio });
      state = act(state, lab, 'co-ratio', 'co-ratio-collect');
      state = act(state, lab, 'co-ratio', 'co-ratio-empty', { ml: 10 + ratio });
    }
    state = finish(state, lab, 'co-ratio');
    state = runActions(lab, state, 'co-silver', [
      ['co-load-agcl-silver', { ml: 5 }], ['co-load-agcl-chloride', { ml: 5 }], ['co-prepare-agcl'],
      ['co-add-ammonia-agcl', { ml: 0.3, drops: 3 }],
      ['co-load-agi-silver', { ml: 5 }], ['co-load-agi-iodide', { ml: 5 }], ['co-prepare-agi'],
      ['co-add-ammonia-agi', { ml: 0.3, drops: 3 }],
    ]);
    state = finish(state, lab, 'co-silver');
    state = act(state, lab, 'co-constant', 'co-select-edta', 'to-cuy');
    state = act(state, lab, 'co-constant', 'co-select-fixing', 'soluble');
    state = act(state, lab, 'co-constant', 'co-select-agi', 'k-too-small');
    state = act(state, lab, 'co-constant', 'co-calc-edta-k');
    state = act(state, lab, 'co-constant', 'co-calc-fixing-k');
    state = finish(state, lab, 'co-constant');
  } else if (lab.module === 'elements') {
    state = runActions(lab, state, 'el-s-block', [
      ['el-weigh-metal'], ['el-polish-metal'], ['el-add-water', { ml: 50 }], ['el-load-metal'],
      ['el-react-water'], ['el-collect-hydrogen'], ['el-test-hydrogen'],
      ['el-clean-wire'], ['el-load-flame-sample'], ['el-test-flame'],
    ]);
    state = runActions(lab, state, 'el-gases', [
      ['el-load-limewater', { ml: 10 }], ['el-connect-co2'], ['el-pass-co2'],
      ['el-load-ammonia-rod'], ['el-load-hcl-rod'], ['el-test-ammonia'],
      ['el-load-h2o2', { ml: 10 }], ['el-add-catalyst'], ['el-assemble-oxygen'],
      ['el-generate-oxygen'], ['el-collect-oxygen'], ['el-test-oxygen'],
    ]);
    state = runActions(lab, state, 'el-halogens', [
      ['el-load-halide', { ml: 10 }], ['el-measure-oxidant', { ml: 5 }], ['el-add-oxidant', { ml: 5 }],
      ['el-add-organic', { ml: 2 }], ['el-mix-halogens'], ['el-observe-halogen'],
    ]);
    state = runActions(lab, state, 'el-transition', [
      ['el-load-metal-solution', { ml: 5 }], ['el-measure-ligand', { ml: 1 }], ['el-add-ligand', { ml: 1 }],
      ['el-mix-complex'], ['el-observe-complex'], ['el-insert-electrodes'], ['el-record-redox'],
    ]);
  }
  return state;
}

function submitIdealReport(lab, state) {
  for (const field of lab.report) {
    const expected = typeof field.expected === 'function' ? field.expected(state.values) : field.expected;
    state = capstoneReducer(state, { type: 'SET_REPORT', fieldId: field.id, value: expected }, lab);
  }
  return capstoneReducer(state, { type: 'SUBMIT_REPORT', time: '2026-12-09T01:00:00.000Z' }, lab);
}

function expectFiniteInstrument(instrument) {
  const visit = (value) => {
    if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  visit(instrument);
}

describe('十四个章末综合实验的完整规范流程', () => {
  it.each(CAPSTONE_LABS.map((lab) => [lab.module, lab]))('%s：结构、仪器与报告契约完整', (_module, lab) => {
    expect(lab.id).toMatch(/capstone/);
    expect(lab.stages).toHaveLength(4);
    expect(lab.summary.connections.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.formulas.length).toBeGreaterThanOrEqual(3);
    expect(lab.materials.length).toBeGreaterThanOrEqual(3);
    expect(lab.safety.length).toBeGreaterThanOrEqual(3);
    expect(new Set(lab.stages.map((stage) => stage.id)).size).toBe(4);
    expect(lab.report.filter((field) => field.category === 'calculation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.filter((field) => field.category === 'interpretation').length).toBeGreaterThanOrEqual(2);
    expect(new Set(lab.report.map((field) => field.id)).size).toBe(lab.report.length);
    expectFiniteInstrument(lab.instrument(lab.initial, createCapstoneState(lab)));
  });

  it.each(CAPSTONE_LABS.map((lab) => [lab.module, lab]))('%s：规范操作可取得全部数据，报告按实际数据全部通过', (_module, lab) => {
    const state = idealState(lab);
    expect(state.completedStages).toHaveLength(4);
    expect(state.log.length).toBeGreaterThan(5);
    expectFiniteInstrument(lab.instrument(state.values, state));
    const submitted = submitIdealReport(lab, state);
    expect(submitted.attempts).toBe(1);
    expect(Object.values(submitted.reportResults.fields).every((field) => field.correct)).toBe(true);
    expect(submitted.reportResults.calculation).toBe(100);
    expect(submitted.reportResults.interpretation).toBe(100);
    expect(submitted.reportResults.operation).toBe(100);
    expect(submitted.reportResults.score).toBeGreaterThanOrEqual(90);
    expect(hydrateCapstoneState(lab, JSON.parse(JSON.stringify(submitted)))).toEqual(submitted);
  });
});

describe('不规范操作会进入原始数据与评分', () => {
  it('排水集气未查气密性时保留漏气损失', () => {
    const lab = getCapstoneLab('gases');
    let state = createCapstoneState(lab);
    state = runActions(lab, state, 'balance', [['tare'], ['weigh']]);
    state = runActions(lab, state, 'preparation', [['fill-water', { ml: 180 }], ['connect']]);
    state = runActions(lab, state, 'reaction', [
      ['transfer-mg'], ['measure-acid', { ml: 25 }], ['add-acid', { ml: 25 }], ['react'], ['collect-gas'],
    ]);
    expect(state.values.leaked).toBe(true);
    expect(state.values.collectedHydrogen).toBeLessThan(state.values.generatedHydrogen);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
  });

  it('XRD 未校准时峰位包含可追溯零点偏移', () => {
    const lab = getCapstoneLab('crystals');
    let state = stateAtStage(lab, 'nacl-xrd');
    state = act(state, lab, 'nacl-xrd', 'load-xrd-sample');
    state = act(state, lab, 'nacl-xrd', 'press-xrd');
    state = act(state, lab, 'nacl-xrd', 'load-xrd');
    state = act(state, lab, 'nacl-xrd', 'scan-xrd');
    expect(state.values.xrdOffsetApplied).not.toBe(0);
    expect(state.values.xrdPeaks.length).toBeGreaterThan(2);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
  });

  it('量热遗漏热损失修正会改变计算依据并扣减数据分', () => {
    const lab = getCapstoneLab('thermo');
    let state = createCapstoneState(lab);
    state = act(state, lab, 'thermo-calibration', 'thermo-calibration-correction', 'ignored');
    state = act(state, lab, 'thermo-calibration', 'measure-calibration-water', { ml: 100 });
    state = act(state, lab, 'thermo-calibration', 'charge-calorimeter', { ml: 100 });
    state = act(state, lab, 'thermo-calibration', 'run-calibration');
    expect(state.values.thermoCalibration.correction).toBe('ignored');
    expect(lab.scores.data(state.values)).toBeLessThan(100);
  });

  it('碘钟未恒温采集的变蓝时间带漂移标记，数据分不满', () => {
    const lab = getCapstoneLab('kinetics');
    let state = createCapstoneState(lab);
    state = act(state, lab, 'kc-order', 'kc-thermostat', 'drift');
    state = prepareClock(lab, state, 'kc-order', 'kc');
    state = act(state, lab, 'kc-order', 'kc-start-run');
    state = act(state, lab, 'kc-order', 'kc-collect-run');
    expect(state.values.clockOrderRuns['0.040|0.040'].quality).toBe('drift');
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
  });

  it('未润洗滴定与俯视定容都会留下实际后果，误差判定取第一处', () => {
    const lab = getCapstoneLab('acids');
    let state = createCapstoneState(lab);
    state = runActions(lab, state, 'eq-titration', [
      ['eq-fill-buret'], ['eq-read-initial'], ['eq-pipette-acid'], ['eq-add-indicator'],
      ['eq-select-titration-mode', 'rapid'], ['eq-titrate-endpoint'], ['eq-read-final'],
    ]);
    expect(state.values.eqBuretRinse).toBe('none');
    expect(state.values.eqBubbleErrorApplied).toBe(true);
    expect(state.values.eqDisplayedDeliveryMl).toBeGreaterThan(20.5);
    state = runActions(lab, state, 'eq-buffer', [
      ['eq-buffer-measure-acid', { ml: 25 }], ['eq-buffer-add-acid', { ml: 25 }],
      ['eq-buffer-measure-base', { ml: 10 }], ['eq-buffer-add-base', { ml: 10 }],
      ['eq-buffer-dilute'], ['eq-calibrate-ph'], ['eq-measure-buffer'],
    ]);
    state = { ...stateAtStage(lab, 'eq-sample', state.values), log: state.log };
    state = runActions(lab, state, 'eq-sample', [
      ['eq-sample-measure-vinegar', { ml: 10 }], ['eq-sample-pipette-vinegar', { ml: 10 }],
      ['eq-sample-select-flask-view', 'look-down'], ['eq-sample-dilute'],
      ['eq-sample-fill-aliquot-pipette', { ml: 25 }], ['eq-sample-aliquot', { ml: 25 }],
      ['eq-sample-fill-buret', { ml: 50 }], ['eq-sample-select-endpoint', 'faint'],
      ['eq-sample-titrate'], ['eq-sample-calculate'],
    ]);
    expect(state.values.eqSampleTotalAcidity).toBeGreaterThan(5);
    expect(state.values.eqSampleFlaskView).toBe('look-down');
    expect(lab.report.find((field) => field.id === 'eq-report-error').expected(state.values)).toBe('rinse');
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
  });

  it('数字形式的 select 选项可从 DOM 字符串安全恢复', () => {
    const lab = getCapstoneLab('redox');
    const state = stateAtStage(lab, 'rd-cell');
    const next = act(state, lab, 'rd-cell', 'rd-select-copper', '0.01');
    expect(next.values.rdCuConcentration).toBe(0.01);
  });

  it('金属表面未处理时实测氢气低于理论量', () => {
    const lab = getCapstoneLab('elements');
    let state = createCapstoneState(lab);
    state = act(state, lab, 'el-s-block', 'el-weigh-metal');
    state = act(state, lab, 'el-s-block', 'el-add-water', { ml: 50 });
    state = act(state, lab, 'el-s-block', 'el-load-metal');
    state = act(state, lab, 'el-s-block', 'el-react-water');
    state = act(state, lab, 'el-s-block', 'el-collect-hydrogen');
    expect(state.values.elH2Measured).toBeLessThan(state.values.elH2Theoretical);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
  });
});
