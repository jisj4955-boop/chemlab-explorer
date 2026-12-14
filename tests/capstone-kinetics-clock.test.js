import { describe, expect, it } from 'vitest';
import { CLOCK_CAPSTONE } from '../src/data/capstone-kinetics-clock.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';

const lab = CLOCK_CAPSTONE;

const ORDER_PAIRS = [
  ['0.040', '0.040'], ['0.080', '0.040'], ['0.160', '0.040'], ['0.320', '0.040'],
  ['0.080', '0.080'], ['0.080', '0.160'],
];
const TEMPERATURES = ['293', '303', '313', '323'];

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

const CLOCK_PREFIX = {
  'kc-order': 'kc',
  'kc-temperature': 'kc-temp',
  'kc-catalyst': 'kc-catalyst',
  'kc-predict': 'kc-predict',
};

function prepareClock(state, stageId) {
  const prefix = CLOCK_PREFIX[stageId];
  for (const reagent of ['iodide', 'persulfate', 'thiosulfate']) {
    state = act(state, stageId, `${prefix}-measure-${reagent}`, { ml: 10 });
    state = act(state, stageId, `${prefix}-add-${reagent}`, { ml: 10 });
  }
  return state;
}

function resetClock(state, stageId) {
  return act(state, stageId, `${CLOCK_PREFIX[stageId]}-reset-tube`, { ml: 30 });
}

function idealState() {
  let state = createCapstoneState(lab);
  for (const [iodide, persulfate] of ORDER_PAIRS) {
    state = act(state, 'kc-order', 'kc-iodide-select', iodide);
    state = act(state, 'kc-order', 'kc-persulfate-select', persulfate);
    state = prepareClock(state, 'kc-order');
    state = act(state, 'kc-order', 'kc-start-run');
    state = act(state, 'kc-order', 'kc-collect-run');
    state = resetClock(state, 'kc-order');
  }
  state = finish(state, 'kc-order');
  for (const temperature of TEMPERATURES) {
    state = act(state, 'kc-temperature', 'kc-temperature-select', temperature);
    state = prepareClock(state, 'kc-temperature');
    state = act(state, 'kc-temperature', 'kc-start-temperature');
    state = act(state, 'kc-temperature', 'kc-collect-temperature');
    state = resetClock(state, 'kc-temperature');
  }
  state = finish(state, 'kc-temperature');
  state = prepareClock(state, 'kc-catalyst');
  state = act(state, 'kc-catalyst', 'kc-start-control');
  state = act(state, 'kc-catalyst', 'kc-measure-control');
  state = resetClock(state, 'kc-catalyst');
  state = prepareClock(state, 'kc-catalyst');
  state = act(state, 'kc-catalyst', 'kc-add-catalyst');
  state = act(state, 'kc-catalyst', 'kc-start-catalyzed');
  state = act(state, 'kc-catalyst', 'kc-measure-catalyzed');
  state = finish(state, 'kc-catalyst');
  state = act(state, 'kc-predict', 'kc-predicted-time', 11.0);
  state = prepareClock(state, 'kc-predict');
  state = act(state, 'kc-predict', 'kc-start-prediction');
  state = act(state, 'kc-predict', 'kc-run-prediction');
  return finish(state, 'kc-predict');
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

describe('碘钟章末综合实验的结构契约', () => {
  it('恰好四个阶段且 id 唯一，摘要、材料与安全项齐全', () => {
    expect(lab.id).toBe('kinetics-capstone');
    expect(lab.module).toBe('kinetics');
    expect(lab.stages).toHaveLength(4);
    expect(new Set(lab.stages.map((stage) => stage.id))).toEqual(new Set(['kc-order', 'kc-temperature', 'kc-catalyst', 'kc-predict']));
    expect(lab.summary.question).toBeTruthy();
    expect(lab.summary.connections.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.formulas.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.checkpoints.length).toBeGreaterThanOrEqual(3);
    expect(lab.materials.length).toBeGreaterThanOrEqual(3);
    expect(lab.safety.length).toBeGreaterThanOrEqual(3);
    expect(lab.report.filter((field) => field.category === 'calculation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.filter((field) => field.category === 'interpretation').length).toBeGreaterThanOrEqual(2);
    expect(new Set(lab.report.map((field) => field.id)).size).toBe(lab.report.length);
  });

  it('connections 只引用真实存在的 kinetics lessonIds', () => {
    const real = new Set(['reaction-rate', 'catalysis', 'dynamic-equilibrium']);
    for (const connection of lab.summary.connections) {
      expect(connection.lessonIds.length).toBeGreaterThan(0);
      for (const lessonId of connection.lessonIds) expect(real.has(lessonId)).toBe(true);
    }
  });

  it('仪器初始态与终态的数字全部有限', () => {
    expectFiniteInstrument(lab.instrument(lab.initial, createCapstoneState(lab)));
    for (let index = 0; index < lab.stages.length; index += 1) {
      expectFiniteInstrument(lab.instrument(lab.initial, { activeStage: index }));
    }
    const state = idealState();
    expectFiniteInstrument(lab.instrument(state.values, state));
    for (let index = 0; index < lab.stages.length; index += 1) {
      expectFiniteInstrument(lab.instrument(state.values, { activeStage: index }));
    }
  });
});

describe('碘钟实验的完整规范流程', () => {
  it('规范操作取得全部数据，报告一次提交全对且满分', () => {
    const state = idealState();
    expect(state.completedStages).toHaveLength(4);
    expect(state.log.length).toBeGreaterThan(5);

    // 数据本身：级数实验 6 组、温度扫描 4 组、催化对照与预测记录齐全
    expect(Object.keys(state.values.clockOrderRuns)).toHaveLength(6);
    expect(state.values.clockOrderRuns['0.080|0.040'].time).toBeCloseTo(44.0, 6);
    expect(Object.keys(state.values.clockTemperatureRuns)).toHaveLength(4);
    expect(state.values.clockTemperatureRuns['293'].time).toBeCloseTo(120.0, 6);
    expect(state.values.clockCatalystControl.time).toBeCloseTo(120.0, 6);
    expect(state.values.clockCatalyzed.time).toBeCloseTo(25.0, 6);
    expect(state.values.clockPrediction.measured).toBeCloseTo(11.1, 6);
    expect(state.values.clockPrediction.deviation).toBeLessThanOrEqual(0.2);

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

  it('k 与 Ea 的期望值来自实际记录的数据', () => {
    const state = idealState();
    const kField = lab.report.find((field) => field.id === 'kc-rate-constant');
    const eaField = lab.report.find((field) => field.id === 'kc-activation-energy');
    expect(kField.expected(state.values)).toBeCloseTo(7.1e-3, 4);
    expect(eaField.expected(state.values)).toBeGreaterThan(44);
    expect(eaField.expected(state.values)).toBeLessThan(60);
    expect(eaField.tolerance(state.values)).toBeCloseTo(eaField.expected(state.values) * 0.15, 6);
  });
});

describe('不规范操作会留下质量标记与扣分', () => {
  it('未恒温采集的变蓝时间带漂移标记，数据分不满', () => {
    let state = createCapstoneState(lab);
    state = act(state, 'kc-order', 'kc-start-run');
    expect(state.values.clockPrep['kc-order'].startKind).toBeNull();
    state = act(state, 'kc-order', 'kc-thermostat', 'drift');
    state = prepareClock(state, 'kc-order');
    state = act(state, 'kc-order', 'kc-start-run');
    state = act(state, 'kc-order', 'kc-collect-run');
    expect(state.values.clockOrderRuns['0.040|0.040'].quality).toBe('drift');
    expect(state.values.clockOrderRuns['0.040|0.040'].time).not.toBeCloseTo(88.0, 6);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
  });

  it('预测偏差超过 20% 时记录偏差并扣数据分', () => {
    const predicted = 30; // 误用了 293 K 温度扫描里的 k
    let state = stateAtStage('kc-predict');
    state = act(state, 'kc-predict', 'kc-predicted-time', predicted);
    state = prepareClock(state, 'kc-predict');
    state = act(state, 'kc-predict', 'kc-start-prediction');
    state = act(state, 'kc-predict', 'kc-run-prediction');
    const prediction = state.values.clockPrediction;
    expect(prediction.measured).toBeCloseTo(11.1, 6);
    expect(prediction.deviation).toBeGreaterThan(0.2);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    const reading = lab.report.find((field) => field.id === 'kc-predict-reading');
    expect(reading.expected(state.values)).toBe('deviated');
  });

  it('未填预测时间不能采集验证数据，先催化后对照会被标记', () => {
    let state = stateAtStage('kc-predict');
    state = prepareClock(state, 'kc-predict');
    state = act(state, 'kc-predict', 'kc-start-prediction');
    const refused = capstoneReducer(state, { type: 'OPERATE', stageId: 'kc-predict', operationId: 'kc-run-prediction', time: '2026-12-09T00:00:00.000Z' }, lab);
    expect(refused.values.clockPrediction).toBeNull();

    let catalyst = stateAtStage('kc-catalyst');
    catalyst = prepareClock(catalyst, 'kc-catalyst');
    catalyst = act(catalyst, 'kc-catalyst', 'kc-add-catalyst');
    catalyst = act(catalyst, 'kc-catalyst', 'kc-start-catalyzed');
    catalyst = act(catalyst, 'kc-catalyst', 'kc-measure-catalyzed');
    expect(catalyst.values.clockCatalyzed.controlFirst).toBe(false);
    catalyst = resetClock(catalyst, 'kc-catalyst');
    catalyst = prepareClock(catalyst, 'kc-catalyst');
    catalyst = act(catalyst, 'kc-catalyst', 'kc-start-control');
    catalyst = act(catalyst, 'kc-catalyst', 'kc-measure-control');
    expect(lab.scores.operation(catalyst.values)).toBeLessThan(100);
    expect(lab.scores.data(catalyst.values)).toBeLessThan(100);
  });
});
