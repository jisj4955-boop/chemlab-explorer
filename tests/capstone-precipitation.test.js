import { describe, expect, it } from 'vitest';
import { PRECIP_CAPSTONE as lab } from '../src/data/capstone-precipitation.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';
import { LESSON_MAP } from '../src/data/curriculum.js';

function act(state, stageId, operationId, payload) {
  const next = capstoneReducer(state, { type: 'OPERATE', stageId, operationId, payload, time: '2026-12-09T00:00:00.000Z' }, lab);
  expect(next, `${stageId}/${operationId} 应被接受`).not.toBe(state);
  return next;
}

function finish(state, stageId) {
  const next = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId }, lab);
  expect(next.completedStages, `${stageId} 应能完成`).toContain(stageId);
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

const drops = { ml: 0.3, drops: 3 };

function prepareAgcl(state) {
  state = act(state, 'pp-ksp', 'pp-charge-agno3', { ml: 20 });
  state = act(state, 'pp-ksp', 'pp-add-nacl-ksp', drops);
  return act(state, 'pp-ksp', 'pp-make-agcl');
}

function prepareCommonIon(state) {
  state = act(state, 'pp-commonion', 'pp-measure-nacl-stock', { ml: 10 });
  state = act(state, 'pp-commonion', 'pp-transfer-nacl-stock', { ml: 10 });
  state = act(state, 'pp-commonion', 'pp-setup-nacl');
  state = act(state, 'pp-commonion', 'pp-mix-nacl');
  state = act(state, 'pp-commonion', 'pp-add-agcl-commonion');
  return act(state, 'pp-commonion', 'pp-load-commonion', { ml: 20 });
}

function idealState() {
  let state = createCapstoneState(lab);
  state = prepareAgcl(state);
  state = runActions(state, 'pp-ksp', [['pp-age'], ['pp-filter', { ml: 20 }], ['pp-measure-ag']]);
  state = runActions(state, 'pp-chain', [
    ['pp-charge-chain-agno3', { ml: 10 }],
    ['pp-add-nacl', drops], ['pp-add-kbr', drops], ['pp-add-ki', drops], ['pp-add-na2s', drops], ['pp-record-chain'],
  ]);
  state = runActions(state, 'pp-direction', [
    ['pp-calc-agcl-agbr'], ['pp-calc-agcl-agi'], ['pp-calc-agbr-agi'], ['pp-calc-reverse'],
    ['pp-judge-complete', 'cl-i'],
  ]);
  state = prepareCommonIon(state);
  state = runActions(state, 'pp-commonion', [['pp-measure-commonion'], ['pp-calc-solubility'], ['pp-dilute']]);
  return state;
}

function submitIdealReport(state) {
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

describe('沉淀溶解平衡章末综合实验：结构与契约', () => {
  it('id、module 与四阶段结构完整', () => {
    expect(lab.id).toBe('precipitation-capstone');
    expect(lab.module).toBe('precipitation');
    expect(lab.stages).toHaveLength(4);
    expect(lab.stages.map((stage) => stage.id)).toEqual(['pp-ksp', 'pp-chain', 'pp-direction', 'pp-commonion']);
    expect(lab.summary.connections.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.formulas.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.checkpoints.length).toBeGreaterThan(0);
    expect(lab.materials.length).toBeGreaterThanOrEqual(3);
    expect(lab.safety.length).toBeGreaterThanOrEqual(3);
    expect(lab.report.filter((field) => field.category === 'calculation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.filter((field) => field.category === 'interpretation').length).toBeGreaterThanOrEqual(2);
    expect(new Set(lab.report.map((field) => field.id)).size).toBe(lab.report.length);
  });

  it('connections 的 lessonIds 都是真实课程', () => {
    for (const connection of lab.summary.connections) {
      expect(connection.lessonIds.length).toBeGreaterThan(0);
      for (const id of connection.lessonIds) expect(LESSON_MAP.has(id), `课程 ${id} 应存在`).toBe(true);
    }
  });

  it('四个阶段的仪器面板数字全部有限（初始态与终态）', () => {
    const initial = createCapstoneState(lab);
    for (let stage = 0; stage < 4; stage += 1) {
      expectFiniteInstrument(lab.instrument(initial.values, { ...initial, activeStage: stage }));
    }
    const done = idealState();
    for (let stage = 0; stage < 4; stage += 1) {
      expectFiniteInstrument(lab.instrument(done.values, { ...done, activeStage: stage }));
    }
  });
});

describe('沉淀溶解平衡章末综合实验：规范流程满分', () => {
  it('规范操作后提交报告，一次通过且四项均衡', () => {
    const state = idealState();
    expect(state.completedStages).toHaveLength(4);
    expect(state.values.ppChainSequence).toBe('白色 → 淡黄色 → 黄色 → 黑色');
    expect(state.values.ppChainSkipped).toBe(false);
    expect(state.values.ppAgReading).toBeCloseTo(1.34e-5, 20);
    expect(state.values.ppKspMeasured).toBeCloseTo(1.7956e-10, 22);
    expect(state.values.ppKClBr).toBeCloseTo(333.33, 1);
    expect(state.values.ppKClI).toBeCloseTo(2.12e6, -4);
    expect(state.values.ppKBrI).toBeCloseTo(6353, -1);
    expect(state.values.ppKReverse).toBeCloseTo(4.72e-7, 9);
    expect(Math.round(state.values.ppSolubilityRatio)).toBe(745);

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

describe('沉淀溶解平衡章末综合实验：不规范操作留下后果', () => {
  it('未陈化直接测量时 [Ag⁺] 偏高，Ksp 偏大并被扣分', () => {
    let state = createCapstoneState(lab);
    state = prepareAgcl(state);
    state = act(state, 'pp-ksp', 'pp-filter', { ml: 20 });
    state = act(state, 'pp-ksp', 'pp-measure-ag');
    expect(state.values.ppAged).toBe(false);
    expect(state.values.ppAgReading).toBeGreaterThan(1.34e-5);
    expect(state.values.ppKspMeasured).toBeGreaterThan(1.8e-10);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
  });

  it('未过滤直接测量时读数偏差更大', () => {
    let state = createCapstoneState(lab);
    state = prepareAgcl(state);
    state = act(state, 'pp-ksp', 'pp-age');
    state = act(state, 'pp-ksp', 'pp-measure-ag');
    expect(state.values.ppFiltered).toBe(false);
    expect(state.values.ppAgReading).toBeGreaterThan(1.34e-5 * 1.5);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
  });

  it('转化链跳过 KBr 直接加 KI 时序列缺中间色并被标记扣分', () => {
    let state = stateAtStage('pp-chain');
    state = act(state, 'pp-chain', 'pp-charge-chain-agno3', { ml: 10 });
    state = act(state, 'pp-chain', 'pp-add-nacl', drops);
    state = act(state, 'pp-chain', 'pp-add-ki', drops);
    expect(state.values.ppChainSkipped).toBe(true);
    expect(state.values.ppChainColors).toEqual(['白色', '黄色']);
    expect(state.values.ppChainColors).not.toContain('淡黄色');
    state = act(state, 'pp-chain', 'pp-add-na2s', drops);
    state = act(state, 'pp-chain', 'pp-record-chain');
    expect(state.values.ppChainSequence).toBe('白色 → 黄色 → 黑色');
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
  });

  it('顺序操作前不能测量，缺前置时相关操作不写入数据', () => {
    let state = createCapstoneState(lab);
    const before = state;
    state = act(state, 'pp-ksp', 'pp-measure-ag');
    expect(state.values.ppAgReading).toBeNull();
    state = stateAtStage('pp-commonion');
    state = act(state, 'pp-commonion', 'pp-measure-commonion');
    expect(state.values.ppAgCommonIon).toBeNull();
    expect(before.values.ppAgReading).toBeNull();
  });
});
