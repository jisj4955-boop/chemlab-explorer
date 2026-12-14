import { describe, expect, it } from 'vitest';
import { REDOX_CAPSTONE } from '../src/data/capstone-redox.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';
import { LESSONS } from '../src/data/curriculum.js';
import { vcEquivalenceMl, vcMassMg, vcOvershootMl, vcTrueMassMg } from '../src/core/vcTitration.js';

const lab = REDOX_CAPSTONE;

function act(state, stageId, operationId, payload) {
  const next = capstoneReducer(state, { type: 'OPERATE', stageId, operationId, payload, time: '2026-12-07T00:00:00.000Z' }, lab);
  expect(next, `redox/${operationId} 应被接受`).not.toBe(state);
  return next;
}

function finish(state, stageId) {
  const next = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId }, lab);
  expect(next.completedStages, `redox/${stageId} 应能完成`).toContain(stageId);
  return next;
}

function runActions(state, stageId, actions) {
  for (const [operationId, payload] of actions) state = act(state, stageId, operationId, payload);
  return finish(state, stageId);
}

function stateAtStage(stageId, values) {
  const index = lab.stages.findIndex((stage) => stage.id === stageId);
  return {
    ...createCapstoneState(lab),
    values: values ?? createCapstoneState(lab).values,
    activeStage: index,
    completedStages: lab.stages.slice(0, index).map((stage) => stage.id),
  };
}

function prepareCell(state, cu = 1) {
  state = act(state, 'rd-cell', 'rd-charge-zinc', { ml: 50 });
  state = act(state, 'rd-cell', 'rd-select-copper', cu);
  return act(state, 'rd-cell', 'rd-charge-copper', { ml: 50 });
}

function prepareVc(state) {
  return runActionsWithoutFinish(state, 'rd-vc', [
    ['rd-vc-add-tablet'], ['rd-vc-grind'], ['rd-vc-add-water', { ml: 60 }], ['rd-vc-dissolve'],
    ['rd-vc-transfer', { ml: 60 }], ['rd-vc-rinse', { ml: 20 }], ['rd-vc-wash', { ml: 20 }],
    ['rd-vc-fill'], ['rd-vc-mix'], ['rd-vc-to-conical', { ml: 100 }], ['rd-vc-fill-buret', { ml: 50 }],
  ]);
}

function runActionsWithoutFinish(state, stageId, actions) {
  for (const [operationId, payload] of actions) state = act(state, stageId, operationId, payload);
  return state;
}

/** 规范全流程。维 C 滴定精确序列：0.50 mL×22（=11.00）+ 0.05 mL×7（=11.35）+ 0.01 mL×1（=11.36，恰为等当点）。 */
function idealState() {
  let state = createCapstoneState(lab);
  state = prepareCell(state, 1);
  state = runActionsWithoutFinish(state, 'rd-cell', [
    ['rd-polish-electrodes'], ['rd-insert-electrodes'], ['rd-connect-bridge'], ['rd-connect-meter'], ['rd-read-cell'],
  ]);
  for (const cu of [0.1, 0.01]) {
    state = runActionsWithoutFinish(state, 'rd-cell', [
      ['rd-empty-copper-cell', { ml: 50 }], ['rd-select-copper', cu], ['rd-charge-copper', { ml: 50 }],
      ['rd-insert-electrodes'], ['rd-read-cell'],
    ]);
  }
  state = finish(state, 'rd-cell');
  state = runActions(state, 'rd-electrolysis', [
    ['rd-charge-electrolysis', { ml: 100 }],
    ['rd-polish-cathode'], ['rd-dry-cathode'], ['rd-weigh-initial'], ['rd-place-cathode'],
    ['rd-select-current', 'stable'],
    ['rd-run-electrolysis'], ['rd-wash-cathode'], ['rd-dry-final'], ['rd-weigh-final'],
  ]);
  state = act(state, 'rd-na', 'rd-enter-na', 6.02);
  state = act(state, 'rd-na', 'rd-submit-na');
  state = finish(state, 'rd-na');
  state = prepareVc(state);
  state = runActions(state, 'rd-vc', [
    ['rd-vc-starch'],
    ...Array.from({ length: 22 }, () => ['rd-vc-add-050']),
    ...Array.from({ length: 7 }, () => ['rd-vc-add-drop']),
    ['rd-vc-add-drop', 0.01],
    ['rd-vc-record'],
  ]);
  return state;
}

function submitIdealReport(state) {
  for (const field of lab.report) {
    const expected = typeof field.expected === 'function' ? field.expected(state.values) : field.expected;
    state = capstoneReducer(state, { type: 'SET_REPORT', fieldId: field.id, value: expected }, lab);
  }
  return capstoneReducer(state, { type: 'SUBMIT_REPORT', time: '2026-12-07T01:00:00.000Z' }, lab);
}

function expectFiniteInstrument(instrument) {
  const visit = (value) => {
    if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  visit(instrument);
}

describe('redox-capstone 契约', () => {
  it('id、module、四阶段与摘要结构完整', () => {
    expect(lab.id).toBe('redox-capstone');
    expect(lab.module).toBe('redox');
    expect(lab.stages.map((stage) => stage.id)).toEqual(['rd-cell', 'rd-electrolysis', 'rd-na', 'rd-vc']);
    expect(lab.summary.question).toBeTruthy();
    expect(lab.summary.connections.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.formulas.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.checkpoints.length).toBeGreaterThan(0);
    expect(lab.materials.length).toBeGreaterThanOrEqual(3);
    expect(lab.safety.length).toBeGreaterThanOrEqual(3);
    expect(lab.report.filter((field) => field.category === 'calculation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.filter((field) => field.category === 'interpretation').length).toBeGreaterThanOrEqual(2);
    expect(new Set(lab.report.map((field) => field.id)).size).toBe(lab.report.length);
    expect(lab.report.every((field) => typeof field.expected === 'function')).toBe(true);
  });

  it('connections 的 lessonIds 都对应真实课时', () => {
    const known = new Set(LESSONS.map((lesson) => lesson.id));
    for (const connection of lab.summary.connections) {
      expect(connection.lessonIds.length).toBeGreaterThan(0);
      for (const lessonId of connection.lessonIds) expect(known.has(lessonId), `${lessonId} 应是真实课时`).toBe(true);
    }
  });

  it('instrument 初始态与终态数字全部有限', () => {
    expectFiniteInstrument(lab.instrument(lab.initial, createCapstoneState(lab)));
    const state = idealState();
    for (let index = 0; index < lab.stages.length; index += 1) {
      expectFiniteInstrument(lab.instrument(state.values, { ...state, activeStage: index }));
    }
  });
});

describe('redox-capstone 规范全流程与报告', () => {
  it('Nernst 三档读数与理论值一致', () => {
    const state = idealState();
    const readings = Object.fromEntries(state.values.rdCellReadings.map((item) => [item.cu, item.reading]));
    expect(readings[1]).toBe(1.1);
    expect(readings[0.1]).toBe(1.07);
    expect(readings[0.01]).toBe(1.041);
  });

  it('电解数据给出 Δm=0.2964 g 与 F≈96485，Nₐ≈6.02×10²³', () => {
    const state = idealState();
    expect(state.values.rdM1).toBe(12.5);
    expect(state.values.rdM2).toBe(12.7964);
    expect(state.values.rdDeltaM).toBe(0.2964);
    expect(state.values.rdFExperimental).toBeCloseTo(96485, -1);
    expect(state.values.rdNaComputed23).toBeCloseTo(6.022, 2);
  });

  it('维 C 滴定恰在等当点 11.36 mL 记录，含量 100.0 mg', () => {
    const state = idealState();
    const titration = state.values.vc;
    expect(vcEquivalenceMl(titration)).toBe(11.36);
    expect(titration.addedMl).toBe(11.36);
    expect(titration.recorded).toBe(true);
    expect(titration.recordMl).toBe(11.36);
    expect(vcOvershootMl(titration)).toBe(0);
    expect(vcMassMg(titration)).toBe(vcTrueMassMg(titration));
    expect(vcMassMg(titration)).toBe(100);
  });

  it('规范流程提交报告：attempts=1、全对、四项满分、hydrate 往返一致', () => {
    const state = idealState();
    expect(state.completedStages).toEqual(['rd-cell', 'rd-electrolysis', 'rd-na', 'rd-vc']);
    const submitted = submitIdealReport(state);
    expect(submitted.attempts).toBe(1);
    expect(Object.values(submitted.reportResults.fields).every((field) => field.correct)).toBe(true);
    expect(submitted.reportResults.calculation).toBe(100);
    expect(submitted.reportResults.interpretation).toBe(100);
    expect(submitted.reportResults.operation).toBe(100);
    expect(submitted.reportResults.data).toBe(100);
    expect(submitted.reportResults.score).toBeGreaterThanOrEqual(90);
    expect(hydrateCapstoneState(lab, JSON.parse(JSON.stringify(submitted)))).toEqual(submitted);
  });
});

describe('redox-capstone 手动滴加累计量', () => {
  it('一整轮 22 次大步加液按 11 mL 入账，不被单次上限截断', () => {
    let state = stateAtStage('rd-vc');
    state = prepareVc(state);
    state = act(state, 'rd-vc', 'rd-vc-starch');
    state = act(state, 'rd-vc', 'rd-vc-add-050', { ml: 11, drops: 22 });
    state = act(state, 'rd-vc', 'rd-vc-add-drop', { ml: 0.4, drops: 8 });
    expect(state.values.vc.addedMl).toBeCloseTo(11.4);
  });
});

describe('redox-capstone 误差用例', () => {
  it('忘连盐桥：三档读数全为 0，操作与数据分被扣', () => {
    let state = stateAtStage('rd-cell');
    state = prepareCell(state);
    state = act(state, 'rd-cell', 'rd-insert-electrodes');
    state = act(state, 'rd-cell', 'rd-connect-meter');
    for (const cu of [1, 0.1, 0.01]) {
      if (cu !== 1) {
        state = act(state, 'rd-cell', 'rd-empty-copper-cell', { ml: 50 });
        state = act(state, 'rd-cell', 'rd-select-copper', cu);
        state = act(state, 'rd-cell', 'rd-charge-copper', { ml: 50 });
        state = act(state, 'rd-cell', 'rd-insert-electrodes');
      }
      state = act(state, 'rd-cell', 'rd-read-cell');
    }
    expect(state.values.rdBridgeConnected).toBe(false);
    expect(state.values.rdCellReadings).toHaveLength(3);
    expect(state.values.rdCellReadings.every((item) => item.reading === 0)).toBe(true);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    expectFiniteInstrument(lab.instrument(state.values, state));
  });

  it('电极未打磨：读数比理论值偏低', () => {
    let state = stateAtStage('rd-cell');
    state = prepareCell(state);
    state = act(state, 'rd-cell', 'rd-insert-electrodes');
    state = act(state, 'rd-cell', 'rd-connect-bridge');
    state = act(state, 'rd-cell', 'rd-connect-meter');
    state = act(state, 'rd-cell', 'rd-read-cell');
    expect(state.values.rdPolished).toBe(false);
    expect(state.values.rdCellReading).toBeLessThan(1.1);
    expect(state.values.rdCellReading).toBeCloseTo(1.075, 3);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
  });

  it('未烘干就复称：Δm 偏大，F 偏小', () => {
    let state = stateAtStage('rd-electrolysis');
    state = act(state, 'rd-electrolysis', 'rd-charge-electrolysis', { ml: 100 });
    state = runActions(state, 'rd-electrolysis', [
      ['rd-polish-cathode'], ['rd-dry-cathode'], ['rd-weigh-initial'], ['rd-place-cathode'],
      ['rd-run-electrolysis'], ['rd-wash-cathode'], ['rd-weigh-final'],
    ]);
    expect(state.values.rdDriedFinal).toBe(false);
    expect(state.values.rdDeltaM).toBe(0.3164);
    expect(state.values.rdDeltaM).toBeGreaterThan(0.2964);
    expect(state.values.rdFExperimental).toBeLessThan(96485);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    expectFiniteInstrument(lab.instrument(state.values, state));
  });

  it('电流不稳：沉积量偏离，F 与数据分受损', () => {
    let state = stateAtStage('rd-electrolysis');
    state = act(state, 'rd-electrolysis', 'rd-charge-electrolysis', { ml: 100 });
    state = act(state, 'rd-electrolysis', 'rd-select-current', 'unstable');
    state = runActions(state, 'rd-electrolysis', [
      ['rd-polish-cathode'], ['rd-dry-cathode'], ['rd-weigh-initial'], ['rd-place-cathode'],
      ['rd-run-electrolysis'], ['rd-wash-cathode'], ['rd-dry-final'], ['rd-weigh-final'],
    ]);
    expect(state.values.rdCurrentMode).toBe('unstable');
    expect(state.values.rdDeltaM).toBeLessThan(0.2964);
    expect(Math.abs(state.values.rdFExperimental - 96485)).toBeGreaterThan(1000);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
  });

  it('维 C 滴过头再记录：含量偏大并被扣分，过量体积进入 overshoot', () => {
    let state = stateAtStage('rd-vc');
    state = prepareVc(state);
    state = act(state, 'rd-vc', 'rd-vc-starch');
    for (let i = 0; i < 22; i += 1) state = act(state, 'rd-vc', 'rd-vc-add-050');
    for (let i = 0; i < 8; i += 1) state = act(state, 'rd-vc', 'rd-vc-add-drop');
    expect(state.values.vc.addedMl).toBe(11.4);
    state = act(state, 'rd-vc', 'rd-vc-record');
    const titration = state.values.vc;
    expect(vcOvershootMl(titration)).toBeCloseTo(0.04, 3);
    expect(vcMassMg(titration)).toBeGreaterThan(vcTrueMassMg(titration));
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    expectFiniteInstrument(lab.instrument(state.values, state));
  });

  it('不加淀粉：只能靠浅黄猜终点，操作分被扣', () => {
    let state = stateAtStage('rd-vc');
    state = prepareVc(state);
    state = act(state, 'rd-vc', 'rd-vc-add-050', 5);
    state = act(state, 'rd-vc', 'rd-vc-add-050', 5);
    state = act(state, 'rd-vc', 'rd-vc-add-050');
    state = act(state, 'rd-vc', 'rd-vc-add-050');
    state = act(state, 'rd-vc', 'rd-vc-add-050');
    state = act(state, 'rd-vc', 'rd-vc-record');
    expect(state.values.vc.addedMl).toBe(11.5);
    expect(state.values.rdStarchAdded).toBe(false);
    expect(state.values.vc.starch).toBe(false);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
  });
});
