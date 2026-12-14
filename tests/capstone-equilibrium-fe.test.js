import { describe, expect, it } from 'vitest';
import { FESCN_CAPSTONE } from '../src/data/capstone-equilibrium-fe.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';

const lab = FESCN_CAPSTONE;
const TIME = '2026-12-09T00:00:00.000Z';

function act(state, stageId, operationId, payload) {
  const next = capstoneReducer(state, { type: 'OPERATE', stageId, operationId, payload, time: TIME }, lab);
  expect(next, `${stageId}/${operationId} 应被接受`).not.toBe(state);
  return next;
}

function finish(state, stageId) {
  const next = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId }, lab);
  expect(next.completedStages, `${stageId} 应能完成`).toContain(stageId);
  return next;
}

function canonicalFlow(overrides = {}) {
  let state = createCapstoneState(lab);
  // 阶段 1：标准色系列与校准
  state = act(state, 'eq-color', 'cuvette-care', overrides.cuvetteCare ?? 'rinsed');
  for (const index of ['0', '1', '2', '3']) {
    state = act(state, 'eq-color', 'standard-index', index);
    state = act(state, 'eq-color', 'load-standard', { ml: 3 });
    state = act(state, 'eq-color', 'measure-standard');
    state = act(state, 'eq-color', 'empty-cuvette', { ml: 3 });
  }
  state = finish(state, 'eq-color');
  // 阶段 2：两种试剂分别量取、加入空混合管，再测 298 K 平衡常数
  state = act(state, 'eq-mix', 'measure-fe', { ml: 5 });
  state = act(state, 'eq-mix', 'measure-scn', { ml: 5 });
  state = act(state, 'eq-mix', 'add-fe', { ml: 5 });
  state = act(state, 'eq-mix', 'add-scn', { ml: 5 });
  state = act(state, 'eq-mix', 'mix-solutions');
  state = act(state, 'eq-mix', 'mix-wait', overrides.mixWait ?? 'equilibrate');
  state = act(state, 'eq-mix', 'read-mixture');
  state = finish(state, 'eq-mix');
  // 阶段 3：三个温度的 van't Hoff 数据
  for (const temperature of ['298', '318', '338']) {
    state = act(state, 'eq-temp', 'eq-temp-select', temperature);
    state = act(state, 'eq-temp', 'eq-hold', overrides.eqHold ?? 'held');
    state = act(state, 'eq-temp', 'equilibrate-sample');
    state = act(state, 'eq-temp', 'read-temp');
  }
  state = finish(state, 'eq-temp');
  // 阶段 4：NO₂ 冰火两重天
  state = act(state, 'eq-no2', 'no2-setup-baths');
  state = act(state, 'eq-no2', 'no2-observe-split');
  for (const change of ['heat', 'cool']) {
    state = act(state, 'eq-no2', 'no2-whole', change);
    state = act(state, 'eq-no2', 'no2-observe-whole');
  }
  state = finish(state, 'eq-no2');
  return state;
}

function fillAndSubmit(state) {
  for (const field of lab.report) {
    const expected = typeof field.expected === 'function' ? field.expected(state.values) : field.expected;
    state = capstoneReducer(state, { type: 'SET_REPORT', fieldId: field.id, value: expected, time: TIME }, lab);
    expect(state.reports[field.id], `${field.id} 应已填写`).not.toBeUndefined();
  }
  const submitted = capstoneReducer(state, { type: 'SUBMIT_REPORT', time: TIME }, lab);
  expect(submitted.reportResults, '报告应可提交').not.toBeNull();
  return submitted;
}

function assertNumbersFinite(node, path = 'instrument') {
  if (typeof node === 'number') {
    expect(Number.isFinite(node), `${path} 应为有限数字，实际 ${node}`).toBe(true);
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item, index) => assertNumbersFinite(item, `${path}[${index}]`));
    return;
  }
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) assertNumbersFinite(value, `${path}.${key}`);
  }
}

describe('FESCN_CAPSTONE 结构契约', () => {
  it('id、module 与四个阶段固定', () => {
    expect(lab.id).toBe('equilibrium-capstone');
    expect(lab.module).toBe('equilibrium');
    expect(lab.stages.map((stage) => stage.id)).toEqual(['eq-color', 'eq-mix', 'eq-temp', 'eq-no2']);
  });

  it('summary/materials/safety/report 满足硬约束', () => {
    expect(lab.summary.connections.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.connections.every((connection) => Array.isArray(connection.lessonIds) && connection.lessonIds.length > 0)).toBe(true);
    expect(lab.summary.formulas.length).toBeGreaterThanOrEqual(3);
    expect(Array.isArray(lab.summary.checkpoints) && lab.summary.checkpoints.length > 0).toBe(true);
    expect(typeof lab.summary.question).toBe('string');
    expect(lab.materials.length).toBeGreaterThanOrEqual(3);
    expect(lab.safety.length).toBeGreaterThanOrEqual(3);
    expect(lab.report.filter((field) => field.category === 'calculation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.filter((field) => field.category === 'interpretation').length).toBeGreaterThanOrEqual(2);
  });
});

describe('规范全流程', () => {
  it('完整规范操作后提交报告：一次通过、全对、满分', () => {
    const state = canonicalFlow();
    expect(state.completedStages).toEqual(['eq-color', 'eq-mix', 'eq-temp', 'eq-no2']);
    const submitted = fillAndSubmit(state);
    const results = submitted.reportResults;
    expect(submitted.attempts).toBe(1);
    expect(Object.values(results.fields).every((field) => field.correct)).toBe(true);
    expect(results.calculation).toBe(100);
    expect(results.interpretation).toBe(100);
    expect(results.operation).toBe(100);
    expect(results.data).toBe(100);
    expect(results.score).toBeGreaterThanOrEqual(90);
  });

  it('规范数据落在设计值上：k=4700、Kc≈200、ΔH≈−8.0 kJ/mol', () => {
    const { values } = canonicalFlow();
    expect(values.calibration.slope).toBeCloseTo(4700, 0);
    expect(values.mixResult.absorbance).toBeCloseTo(0.686, 6);
    expect(values.mixResult.feScn).toBeCloseTo(1.46e-4, 6);
    expect(values.mixResult.Kc).toBeCloseTo(200, 0);
    expect(values.tempReadings['318'].K).toBeCloseTo(163.3, 0);
    expect(values.tempReadings['338'].K).toBeCloseTo(136.5, 0);
    const points = Object.values(values.tempReadings).map((reading) => ({ x: reading.inverseTemperature, y: reading.lnK }));
    const meanX = points.reduce((sum, point) => sum + point.x, 0) / 3;
    const meanY = points.reduce((sum, point) => sum + point.y, 0) / 3;
    const slope = points.reduce((sum, point) => sum + (point.x - meanX) * (point.y - meanY), 0)
      / points.reduce((sum, point) => sum + (point.x - meanX) ** 2, 0);
    expect(-slope * 8.314462618 / 1000).toBeCloseTo(-8.0, 1);
  });

  it('hydrate JSON 往返保持一致', () => {
    const submitted = fillAndSubmit(canonicalFlow());
    const saved = JSON.parse(JSON.stringify(submitted));
    const restored = hydrateCapstoneState(lab, saved);
    expect(restored).toEqual(submitted);
  });
});

describe('instrument 数字有限性', () => {
  it('初始态四个阶段视图全部数字有限', () => {
    for (const activeStage of [0, 1, 2, 3]) {
      const state = createCapstoneState(lab);
      const view = lab.instrument(JSON.parse(JSON.stringify(lab.initial)), { ...state, activeStage });
      expect(view.visual).toBe('equilibrium');
      expect(typeof view.title).toBe('string');
      expect(typeof view.status).toBe('string');
      expect(typeof view.note).toBe('string');
      assertNumbersFinite(view, `instrument@stage${activeStage}`);
    }
  });

  it('终态四个阶段视图全部数字有限', () => {
    const submitted = fillAndSubmit(canonicalFlow());
    for (const activeStage of [0, 1, 2, 3]) {
      const view = lab.instrument(submitted.values, { ...submitted, activeStage });
      assertNumbersFinite(view, `final-instrument@stage${activeStage}`);
    }
  });
});

describe('误差用例', () => {
  it('脏比色皿：标准与样品 A 偏高，Kc 偏大，data 分数低于 100', () => {
    const clean = canonicalFlow();
    const dirty = canonicalFlow({ cuvetteCare: 'dirty' });
    expect(dirty.values.standardPoints['0'].absorbance).toBeCloseTo(0.094 * 1.05, 6);
    expect(dirty.values.calibration.slope).toBeCloseTo(4700 * 1.05, 0);
    expect(dirty.values.mixResult.absorbance).toBeCloseTo(0.686 * 1.10, 6);
    expect(dirty.values.mixResult.Kc).toBeGreaterThan(clean.values.mixResult.Kc);
    expect(lab.scores.data(dirty.values)).toBeLessThan(100);
    expect(lab.scores.operation(dirty.values)).toBeLessThan(100);
  });

  it('混合后立即读数：A 偏低，Kc 偏小，data 分数低于 100', () => {
    const clean = canonicalFlow();
    const rushed = canonicalFlow({ mixWait: 'immediate' });
    expect(rushed.values.mixResult.absorbance).toBeCloseTo(0.686 * 0.90, 6);
    expect(rushed.values.mixResult.Kc).toBeLessThan(clean.values.mixResult.Kc);
    expect(rushed.values.mixResult.Kc).toBeLessThan(190);
    expect(rushed.values.mixResult.waitQuality).toBe('rushed');
    expect(lab.scores.data(rushed.values)).toBeLessThan(100);
    expect(lab.scores.operation(rushed.values)).toBeLessThan(100);
  });

  it('温度阶段不恒温：三个表观 K 均偏低且被标记', () => {
    const rushed = canonicalFlow({ eqHold: 'rushed' });
    expect(rushed.values.tempReadings['298'].K).toBeLessThan(200);
    expect(rushed.values.tempReadings['318'].K).toBeLessThan(163.3);
    expect(rushed.values.tempReadings['338'].K).toBeLessThan(136.5);
    expect(Object.values(rushed.values.tempReadings).every((reading) => reading.quality === 'rushed')).toBe(true);
    expect(lab.scores.data(rushed.values)).toBeLessThan(100);
  });
});

describe('状态机白名单与顺序', () => {
  it('未解锁阶段的操作被拒绝，完成需 done 条件', () => {
    const state = createCapstoneState(lab);
    const blocked = capstoneReducer(state, { type: 'OPERATE', stageId: 'eq-mix', operationId: 'mix-solutions', time: TIME }, lab);
    expect(blocked).toBe(state);
    const premature = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'eq-color' }, lab);
    expect(premature.completedStages).toEqual([]);
    expect(capstoneReducer(state, { type: 'SUBMIT_REPORT', time: TIME }, lab).reportResults).toBeNull();
  });
});
