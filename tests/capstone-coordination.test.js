import { describe, expect, it } from 'vitest';
import { COORD_CAPSTONE } from '../src/data/capstone-coordination.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';
import { LESSON_MAP } from '../src/data/curriculum.js';

const lab = COORD_CAPSTONE;

function act(state, operationId, stageId, payload) {
  const next = capstoneReducer(state, { type: 'OPERATE', stageId, operationId, payload, time: '2026-12-09T00:00:00.000Z' }, lab);
  expect(next, `${operationId} 应被接受`).not.toBe(state);
  return next;
}

function finish(state, stageId) {
  const next = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId }, lab);
  expect(next.completedStages, `${stageId} 应能完成`).toContain(stageId);
  return next;
}

function stateAtStage(stageId) {
  const index = lab.stages.findIndex((stage) => stage.id === stageId);
  return {
    ...createCapstoneState(lab),
    activeStage: index,
    completedStages: lab.stages.slice(0, index).map((stage) => stage.id),
  };
}

function prepareCopper(state) {
  state = act(state, 'co-measure-cu', 'co-ammonia', { ml: 2 });
  return act(state, 'co-load-cu', 'co-ammonia', { ml: 2 });
}

function addCopperDrop(state) {
  return act(state, 'co-ammonia-drop', 'co-ammonia', { ml: 0.05, drops: 1 });
}

function collectRatio(state, ratio) {
  state = act(state, 'co-select-ratio', 'co-ratio', String(ratio));
  state = act(state, 'co-ratio-measure-cu', 'co-ratio', { ml: 10 });
  state = act(state, 'co-ratio-add-cu', 'co-ratio', { ml: 10 });
  state = act(state, 'co-ratio-measure-ammonia', 'co-ratio', { ml: ratio });
  state = act(state, 'co-ratio-add-ammonia', 'co-ratio', { ml: ratio });
  state = act(state, 'co-ratio-mix', 'co-ratio');
  state = act(state, 'co-ratio-fill-cuvette', 'co-ratio', { ml: 10 + ratio });
  state = act(state, 'co-ratio-collect', 'co-ratio');
  return act(state, 'co-ratio-empty', 'co-ratio', { ml: 10 + ratio });
}

function prepareAgCl(state) {
  state = act(state, 'co-load-agcl-silver', 'co-silver', { ml: 5 });
  state = act(state, 'co-load-agcl-chloride', 'co-silver', { ml: 5 });
  return act(state, 'co-prepare-agcl', 'co-silver');
}

function prepareAgI(state) {
  state = act(state, 'co-load-agi-silver', 'co-silver', { ml: 5 });
  state = act(state, 'co-load-agi-iodide', 'co-silver', { ml: 5 });
  return act(state, 'co-prepare-agi', 'co-silver');
}

function addAmmonia(state, operationId) {
  return act(state, operationId, 'co-silver', { ml: 0.3, drops: 3 });
}

function expectFiniteInstrument(instrument) {
  const visit = (value) => {
    if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  visit(instrument);
}

function idealState() {
  let state = createCapstoneState(lab);
  // 阶段 1：先量取并转移铜液，再逐滴加氨水直到深蓝色
  state = prepareCopper(state);
  for (let drop = 0; drop < 8; drop += 1) state = addCopperDrop(state);
  state = finish(state, 'co-ammonia');
  // 阶段 2：每份都重新量取两种母液、混匀、装比色皿、测量并倒掉
  for (const ratio of [1, 2, 3, 4, 5, 6, 8]) state = collectRatio(state, ratio);
  state = finish(state, 'co-ratio');
  // 阶段 3：两种沉淀都从空管和独立试剂制备，直接用浓氨水做规范流程
  state = prepareAgCl(state);
  state = addAmmonia(state, 'co-add-ammonia-agcl');
  state = prepareAgI(state);
  state = addAmmonia(state, 'co-add-ammonia-agi');
  state = finish(state, 'co-silver');
  // 阶段 4：三个方向判断 + 两个转化 K
  state = act(state, 'co-select-edta', 'co-constant', 'to-cuy');
  state = act(state, 'co-select-fixing', 'co-constant', 'soluble');
  state = act(state, 'co-select-agi', 'co-constant', 'k-too-small');
  state = act(state, 'co-calc-edta-k', 'co-constant');
  state = act(state, 'co-calc-fixing-k', 'co-constant');
  return finish(state, 'co-constant');
}

function submitIdealReport(state) {
  for (const field of lab.report) {
    const expected = typeof field.expected === 'function' ? field.expected(state.values) : field.expected;
    state = capstoneReducer(state, { type: 'SET_REPORT', fieldId: field.id, value: expected }, lab);
  }
  return capstoneReducer(state, { type: 'SUBMIT_REPORT', time: '2026-12-09T01:00:00.000Z' }, lab);
}

describe('coordination 章末综合实验的结构契约', () => {
  it('id、模块与四阶段结构符合要求', () => {
    expect(lab.id).toBe('coordination-capstone');
    expect(lab.module).toBe('coordination');
    expect(lab.stages).toHaveLength(4);
    expect(lab.stages.map((stage) => stage.id)).toEqual(['co-ammonia', 'co-ratio', 'co-silver', 'co-constant']);
    expect(lab.report.filter((field) => field.category === 'calculation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.filter((field) => field.category === 'interpretation').length).toBeGreaterThanOrEqual(2);
    expect(new Set(lab.report.map((field) => field.id)).size).toBe(lab.report.length);
    expect(lab.summary.connections.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.formulas.length).toBeGreaterThanOrEqual(3);
    expect(lab.materials.length).toBeGreaterThanOrEqual(3);
    expect(lab.safety.length).toBeGreaterThanOrEqual(3);
  });

  it('connections 引用真实课程 id', () => {
    for (const connection of lab.summary.connections) {
      expect(connection.lessonIds.length).toBeGreaterThan(0);
      for (const lessonId of connection.lessonIds) {
        expect(LESSON_MAP.has(lessonId), `课程 ${lessonId} 应存在`).toBe(true);
      }
    }
  });

  it('初始态仪器面板数字全部有限', () => {
    const state = createCapstoneState(lab);
    for (let stage = 0; stage < 4; stage += 1) {
      expectFiniteInstrument(lab.instrument(state.values, { ...state, activeStage: stage }));
    }
  });
});

describe('coordination 规范流程与报告', () => {
  it('规范操作完成四阶段，报告全对且四项满分，hydrate 往返一致', () => {
    const state = idealState();
    expect(state.completedStages).toHaveLength(4);
    expect(state.values.coDeepBlue).toBe(true);
    expect(state.values.coDrops).toBe(8);
    expect(state.values.coRatioData).toHaveLength(7);
    expect(state.values.coAgClDissolved).toBe(true);
    expect(state.values.coAgiTested).toBe(true);
    expect(state.values.coDiluteAttempted).toBe(false);
    for (let stage = 0; stage < 4; stage += 1) {
      expectFiniteInstrument(lab.instrument(state.values, { ...state, activeStage: stage }));
    }
    expectFiniteInstrument(lab.instrument(state.values, state));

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

describe('coordination 误差用例进入数据与评分', () => {
  it('摩尔比只测到 3 就停：阶段无法完成且数据分被扣', () => {
    let state = createCapstoneState(lab);
    state = prepareCopper(state);
    for (let drop = 0; drop < 8; drop += 1) state = addCopperDrop(state);
    state = finish(state, 'co-ammonia');
    for (const ratio of [1, 2, 3]) state = collectRatio(state, ratio);
    expect(lab.stages[1].done(state.values)).toBe(false);
    const blocked = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'co-ratio' }, lab);
    expect(blocked.completedStages).not.toContain('co-ratio');
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    // 拐点判断反映不完整数据：平台段缺失
    expect(state.values.coRatioData.every((point) => point.ratio < 5)).toBe(true);
  });

  it('滴加不足就停：卡在沉淀阶段，看不到深蓝色', () => {
    let state = createCapstoneState(lab);
    state = prepareCopper(state);
    for (let drop = 0; drop < 3; drop += 1) state = addCopperDrop(state);
    expect(state.values.coPrecipitate).toBeGreaterThan(0);
    expect(state.values.coDeepBlue).toBe(false);
    expect(state.values.coObservation).toContain('沉淀');
    expect(lab.stages[0].done(state.values)).toBe(false);
    const blocked = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'co-ammonia' }, lab);
    expect(blocked.completedStages).not.toContain('co-ammonia');
  });

  it('先用稀氨水溶 AgCl：不溶现象被记录，操作与数据分被扣，换浓氨水后可完成', () => {
    let state = stateAtStage('co-silver');
    state = prepareAgCl(state);
    state = addAmmonia(state, 'co-add-dilute-agcl');
    expect(state.values.coDiluteAttempted).toBe(true);
    expect(state.values.coAgClDissolved).toBe(false);
    expect(state.values.coAgClObservation).toContain('基本不变');
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    // 换独立浓氨水瓶后溶解，阶段可完成，但稀氨水尝试仍留在数据里
    state = addAmmonia(state, 'co-add-ammonia-agcl');
    expect(state.values.coAgClDissolved).toBe(true);
    expect(lab.stages[2].done(state.values)).toBe(true);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
  });
});
