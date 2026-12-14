import { describe, expect, it } from 'vitest';
import { ATOMIC_CAPSTONE } from '../src/data/capstone-atomic.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';
import { LESSON_MAP } from '../src/data/curriculum.js';
import { getGesture, getStageApparatus } from '../src/data/labApparatus.js';

const lab = ATOMIC_CAPSTONE;
const LINE_NS = [3, 4, 5, 6];
const TRUE_LAMBDAS = { 3: 656.3, 4: 486.1, 5: 434.0, 6: 410.2 };
const SAMPLE_IDS = ['nacl', 'kcl', 'licl', 'cucl2', 'cacl2', 'srcl2', 'bacl2'];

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

function idealFlameStage(state) {
  const actions = [];
  for (const id of SAMPLE_IDS) {
    actions.push(['at-select-sample', id]);
    if (id === 'kcl') actions.push(['at-select-view', 'cobalt']);
    if (id === 'licl') actions.push(['at-select-view', 'direct']);
    actions.push(['at-dip-acid'], ['at-clean-wire'], ['at-load-sample'], ['at-burn-sample'], ['at-observe-flame']);
  }
  return runActions(state, 'at-flame', actions);
}

function idealSpectrumStage(state, { calibrate = true } = {}) {
  const actions = calibrate ? [['at-calibrate-spectro']] : [];
  for (const n of LINE_NS) actions.push(['at-select-line', n], ['at-align-line'], ['at-read-line']);
  return runActions(state, 'at-spectrum', actions);
}

function idealState() {
  let state = createCapstoneState(lab);
  state = idealFlameStage(state);
  state = idealSpectrumStage(state);
  state = runActions(state, 'at-rydberg', LINE_NS.map((n) => [`at-calc-r${n}`]));
  state = runActions(state, 'at-bohr', [
    ['at-answer-fingerprint', 'energy-gap'],
    ['at-answer-discrete', 'quantized'],
    ['at-answer-visible', 'final-n2'],
    ['at-answer-limit', 364.6],
  ]);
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

describe('atomic-structure 章末综合实验的契约与规范流程', () => {
  it('结构、汇总与安全契约完整，lessonIds 真实存在', () => {
    expect(lab.id).toBe('atomic-structure-capstone');
    expect(lab.module).toBe('atomic-structure');
    expect(lab.stages.map((stage) => stage.id)).toEqual(['at-flame', 'at-spectrum', 'at-rydberg', 'at-bohr']);
    expect(lab.summary.connections.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.formulas.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.checkpoints.length).toBeGreaterThan(0);
    expect(lab.materials.length).toBeGreaterThanOrEqual(3);
    expect(lab.safety.length).toBeGreaterThanOrEqual(3);
    expect(lab.report.filter((field) => field.category === 'calculation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.filter((field) => field.category === 'interpretation').length).toBeGreaterThanOrEqual(2);
    expect(new Set(lab.report.map((field) => field.id)).size).toBe(lab.report.length);
    for (const connection of lab.summary.connections) {
      expect(connection.lessonIds.length).toBeGreaterThan(0);
      for (const lessonId of connection.lessonIds) {
        const lesson = LESSON_MAP.get(lessonId);
        expect(lesson, `lessonId ${lessonId} 应真实存在`).toBeTruthy();
        expect(lesson.module).toBe('atomic-structure');
      }
    }
    const operationIds = lab.stages.flatMap((stage) => stage.operations.map((operation) => operation.id));
    expect(new Set(operationIds).size).toBe(operationIds.length);
    expect(['elements', 'micro'].includes(lab.instrument(lab.initial, createCapstoneState(lab)).visual)).toBe(true);
  });

  it('焰色操作拆成蘸酸、洗净、取样、灼烧和观察，器材归属与真实手势一一对应', () => {
    const stage = lab.stages[0];
    expect(stage.operations.map((operation) => operation.id)).toEqual([
      'at-select-sample', 'at-select-view', 'at-dip-acid', 'at-clean-wire',
      'at-load-sample', 'at-burn-sample', 'at-observe-flame',
    ]);
    const tools = getStageApparatus(lab, stage);
    const ids = tools.map((tool) => tool.id);
    for (const id of ['hcl', 'samples', 'loop', 'lamp', 'match', 'spatula', 'record']) expect(ids).toContain(id);
    expect(tools.find((tool) => tool.id === 'hcl')).toMatchObject({ kind: 'bottle', reagent: true });
    expect(tools.find((tool) => tool.id === 'samples')).toMatchObject({ kind: 'rack', reagent: true });
    expect(tools.find((tool) => tool.id === 'loop').name).not.toContain('酒精灯');
    const owners = stage.operations.map((operation) => tools.filter((tool) => tool.operations.includes(operation.id)));
    expect(owners.every((matches) => matches.length === 1)).toBe(true);
    expect(getGesture(lab, stage, 'at-dip-acid')).toEqual({ gesture: 'use', tool: 'loop', to: 'hcl' });
    expect(getGesture(lab, stage, 'at-load-sample')).toEqual({ gesture: 'scoop', tool: 'spatula', from: 'samples', to: 'loop', portions: 1 });
    expect(getGesture(lab, stage, 'at-clean-wire')).toMatchObject({ gesture: 'heat', to: 'loop' });
    expect(getGesture(lab, stage, 'at-burn-sample')).toMatchObject({ gesture: 'heat', to: 'loop' });
    expect(getGesture(lab, stage, 'at-observe-flame').gesture).toBe('record');
  });

  it('完整规范流程后提交报告：四项满分、attempts=1、hydrate 往返一致', () => {
    const state = idealState();
    expect(state.completedStages).toHaveLength(4);
    expect(state.log.length).toBeGreaterThan(5);
    expectFiniteInstrument(lab.instrument(state.values, state));

    expect(state.values.atObserved.kcl).toBe('紫色（透过蓝色钴玻璃）');
    expect(state.values.atObserved.nacl).toBe('黄色');
    expect(state.values.atWavelengths[3]).toBe(656.3);
    expect(state.values.atWavelengths[6]).toBe(410.2);
    for (const n of LINE_NS) expect(state.values.atRydberg[n].n).toBe(n);
    expect(lab.scores.operation(state.values)).toBe(100);
    expect(lab.scores.data(state.values)).toBe(100);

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

  it('R 平均值与线系极限波长符合 1/λ=R(1/4−1/n²)', () => {
    const state = idealState();
    const meanField = lab.report.find((field) => field.id === 'at-report-r-mean');
    const limitField = lab.report.find((field) => field.id === 'at-report-limit');
    const mean = meanField.expected(state.values);
    expect(mean).toBeGreaterThan(1.09);
    expect(mean).toBeLessThan(1.1);
    const limit = limitField.expected(state.values);
    expect(Math.abs(limit - 364.6)).toBeLessThan(0.5);
    const nField = lab.report.find((field) => field.id === 'at-report-n-434');
    expect(nField.expected(state.values)).toBe(5);
  });

  it('instrument 初始态与终态数字全部有限，且焰色阶段显示当前样品颜色文字', () => {
    const initial = createCapstoneState(lab);
    expectFiniteInstrument(lab.instrument(lab.initial, initial));
    for (let stage = 0; stage < 4; stage += 1) {
      expectFiniteInstrument(lab.instrument(initial.values, { ...initial, activeStage: stage }));
    }
    const state = idealState();
    for (let stage = 0; stage < 4; stage += 1) {
      expectFiniteInstrument(lab.instrument(state.values, { ...state, activeStage: stage }));
    }
    const flamePanel = lab.instrument(state.values, { ...state, activeStage: 0 });
    const colorMetric = flamePanel.metrics.find((metric) => metric.label === '当前样品焰色');
    expect(state.values.atSample).toBe('bacl2');
    expect(colorMetric.value).toBe('黄绿色');
  });
});

describe('不规范操作会留在原始数据与评分里', () => {
  it('空烧、空观察不能代替蘸盐酸、取样和灼烧，失败步骤不写入实验数据', () => {
    let state = createCapstoneState(lab);
    let before = state.values;
    state = act(state, 'at-flame', 'at-clean-wire');
    expect(state.values).toEqual(before);
    expect(state.values.atWireClean).toBe(false);

    state = act(state, 'at-flame', 'at-burn-sample');
    expect(state.values).toEqual(before);
    expect(state.values.atBurned).toBe(false);

    state = act(state, 'at-flame', 'at-observe-flame');
    expect(state.values).toEqual(before);
    expect(state.values.atObserved).toEqual({});

    state = act(state, 'at-flame', 'at-dip-acid');
    expect(state.values.atAcidDipped).toBe(true);
    expect(state.values.atWireClean).toBe(false);
    expect(state.values.atLoadedSample).toBeNull();
    expect(state.values.atBurned).toBe(false);

    before = state.values;
    state = act(state, 'at-flame', 'at-burn-sample');
    expect(state.values).toEqual(before);
    state = act(state, 'at-flame', 'at-clean-wire');
    expect(state.values.atWireClean).toBe(true);
    expect(state.values.atAcidDipped).toBe(false);

    before = state.values;
    state = act(state, 'at-flame', 'at-observe-flame');
    expect(state.values).toEqual(before);
    expect(state.values.atObserved).toEqual({});
  });

  it('select 换样与观察记录都会重置酸洗、洁净、蘸样和灼烧状态', () => {
    let state = createCapstoneState(lab);
    state = act(state, 'at-flame', 'at-select-sample', 'nacl');
    state = act(state, 'at-flame', 'at-dip-acid');
    state = act(state, 'at-flame', 'at-clean-wire');
    state = act(state, 'at-flame', 'at-load-sample');
    state = act(state, 'at-flame', 'at-burn-sample');
    expect(state.values.atWireClean).toBe(true);
    expect(state.values.atLoadedSample).toBe('nacl');
    expect(state.values.atBurned).toBe(true);

    state = act(state, 'at-flame', 'at-select-sample', 'kcl');
    expect(state.values.atSample).toBe('kcl');
    expect(state.values.atAcidDipped).toBe(false);
    expect(state.values.atWireClean).toBe(false);
    expect(state.values.atLoadedSample).toBeNull();
    expect(state.values.atBurned).toBe(false);
    expect(state.values.atObserved).toEqual({});

    state = act(state, 'at-flame', 'at-dip-acid');
    state = act(state, 'at-flame', 'at-clean-wire');
    state = act(state, 'at-flame', 'at-load-sample');
    state = act(state, 'at-flame', 'at-burn-sample');
    state = act(state, 'at-flame', 'at-observe-flame');
    expect(state.values.atObserved.kcl).toBe('黄色（混有钠杂质）');
    expect(state.values.atAcidDipped).toBe(false);
    expect(state.values.atWireClean).toBe(false);
    expect(state.values.atLoadedSample).toBeNull();
    expect(state.values.atBurned).toBe(false);
  });

  it('铂丝没洗净：可直接蘸样但会串色，operation 与 data 都扣分', () => {
    let state = createCapstoneState(lab);
    state = act(state, 'at-flame', 'at-select-sample', 'nacl');
    state = act(state, 'at-flame', 'at-load-sample');
    state = act(state, 'at-flame', 'at-burn-sample');
    state = act(state, 'at-flame', 'at-observe-flame');
    expect(state.values.atContaminated.nacl).toBe(true);
    expect(state.values.atObserved.nacl).toContain('杂色');
    expect(lab.scores.operation(state.values)).toBeLessThan(100);

    state = act(state, 'at-flame', 'at-select-sample', 'kcl');
    state = act(state, 'at-flame', 'at-select-view', 'cobalt');
    state = act(state, 'at-flame', 'at-dip-acid');
    state = act(state, 'at-flame', 'at-clean-wire');
    state = act(state, 'at-flame', 'at-load-sample');
    state = act(state, 'at-flame', 'at-burn-sample');
    state = act(state, 'at-flame', 'at-observe-flame');
    expect(state.values.atObserved.kcl).toBe('紫色（透过蓝色钴玻璃）');
    expect(state.values.atContaminated.kcl).toBeUndefined();
    expect(lab.scores.data(state.values)).toBeLessThan(100);
  });

  it('KCl 直接观察：读到钠杂质黄色并扣规范分', () => {
    let state = createCapstoneState(lab);
    state = act(state, 'at-flame', 'at-select-sample', 'kcl');
    state = act(state, 'at-flame', 'at-dip-acid');
    state = act(state, 'at-flame', 'at-clean-wire');
    state = act(state, 'at-flame', 'at-load-sample');
    state = act(state, 'at-flame', 'at-burn-sample');
    state = act(state, 'at-flame', 'at-observe-flame');
    expect(state.values.atObservedMode.kcl).toBe('direct');
    expect(state.values.atObserved.kcl).toBe('黄色（混有钠杂质）');
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
  });

  it('分光计没校准：波长整体 +0.5 nm，R 平均值偏低，scores.data<100', () => {
    let state = stateAtStage('at-spectrum');
    for (const n of LINE_NS) {
      state = act(state, 'at-spectrum', 'at-select-line', n);
      state = act(state, 'at-spectrum', 'at-align-line');
      state = act(state, 'at-spectrum', 'at-read-line');
    }
    for (const n of LINE_NS) {
      expect(state.values.atWavelengths[n]).toBeCloseTo(TRUE_LAMBDAS[n] + 0.5, 6);
    }
    expect(state.values.atReadWhileUncalibrated).toBe(true);
    state = finish(state, 'at-spectrum');

    for (const n of LINE_NS) state = act(state, 'at-rydberg', `at-calc-r${n}`);
    const meanField = lab.report.find((field) => field.id === 'at-report-r-mean');
    const cleanState = idealState();
    const biasedMean = meanField.expected(state.values);
    expect(biasedMean).toBeLessThan(meanField.expected(cleanState.values));
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
  });

  it('未对准刻度不能读数；缺波长时 R 计算不写入', () => {
    let state = stateAtStage('at-spectrum');
    state = act(state, 'at-spectrum', 'at-calibrate-spectro');
    state = act(state, 'at-spectrum', 'at-select-line', 4);
    state = act(state, 'at-spectrum', 'at-read-line');
    expect(Number.isFinite(state.values.atWavelengths[4])).toBe(false);

    const bare = act(stateAtStage('at-rydberg'), 'at-rydberg', 'at-calc-r4');
    expect(bare.values.atRydberg[4]).toBeUndefined();
  });

  it('报告误差选项随操作记录变化', () => {
    const errorField = lab.report.find((field) => field.id === 'at-report-error');
    expect(errorField.expected(idealState().values)).toBe('none');
    let dirty = createCapstoneState(lab);
    dirty = act(dirty, 'at-flame', 'at-select-sample', 'licl');
    dirty = act(dirty, 'at-flame', 'at-load-sample');
    dirty = act(dirty, 'at-flame', 'at-burn-sample');
    dirty = act(dirty, 'at-flame', 'at-observe-flame');
    expect(errorField.expected(dirty.values)).toBe('contamination');
  });
});
