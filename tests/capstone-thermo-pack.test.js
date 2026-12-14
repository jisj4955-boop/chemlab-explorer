import { describe, expect, it } from 'vitest';
import { getCapstoneLab } from '../src/data/capstones.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';
import { LESSONS } from '../src/data/curriculum.js';

const lab = getCapstoneLab('thermo');
const TIME = '2026-12-09T00:00:00.000Z';

function act(state, stageId, operationId, payload) {
  const next = capstoneReducer(state, { type: 'OPERATE', stageId, operationId, payload, time: TIME }, lab);
  expect(next, `thermo/${operationId} 应被接受`).not.toBe(state);
  return next;
}

function finish(state, stageId) {
  const next = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId }, lab);
  expect(next.completedStages, `thermo/${stageId} 应能完成`).toContain(stageId);
  return next;
}

function runActions(state, stageId, actions) {
  for (const [operationId, payload] of actions) state = act(state, stageId, operationId, payload);
  return finish(state, stageId);
}

// 阶段 1、2 的脚本与 tests/capstone-labs.test.js 的 thermo 规范路径完全一致（这两个阶段没有改动）。
function calorimetryStages(state) {
  state = runActions(state, 'thermo-calibration', [
    ['measure-calibration-water', { ml: 100 }], ['charge-calorimeter', { ml: 100 }], ['run-calibration'],
  ]);
  return runActions(state, 'thermo-reaction', [
    ['measure-x', { ml: 50 }], ['measure-y', { ml: 50 }],
    ['add-x', { ml: 50 }], ['add-y', { ml: 50 }], ['mix-reactants'], ['collect-thermogram'],
  ]);
}

function preparePack(state, salt, mass, method = 'weighed') {
  state = act(state, 'thermo-pack', 'thermo-pack-water', method);
  if (method === 'weighed') {
    state = act(state, 'thermo-pack', 'add-pack-water', { ml: 100 });
    state = act(state, 'thermo-pack', 'weigh-pack-water');
  } else {
    state = act(state, 'thermo-pack', 'measure-pack-water', { ml: 100 });
    state = act(state, 'thermo-pack', 'charge-pack-water', { ml: 106 });
  }
  state = act(state, 'thermo-pack', 'thermo-pack-salt', salt);
  state = act(state, 'thermo-pack', 'thermo-pack-mass', mass);
  state = act(state, 'thermo-pack', 'weigh-pack-salt');
  state = act(state, 'thermo-pack', 'transfer-pack-salt');
  state = act(state, 'thermo-pack', 'dissolve-salt');
  return act(state, 'thermo-pack', 'read-pack-temperature');
}

function emptyPack(state, ml = 100) {
  return act(state, 'thermo-pack', 'empty-pack-cup', { ml });
}

function idealState() {
  let state = calorimetryStages(createCapstoneState(lab));
  state = preparePack(state, 'cold', 21.8);
  state = emptyPack(state);
  state = preparePack(state, 'hot', 15.8);
  state = finish(state, 'thermo-pack');
  return runActions(state, 'thermo-analysis', [['prepare-analysis']]);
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

describe('第 05 章综合实验：阶段 3 换成自制冷敷袋与热敷袋', () => {
  it('阶段结构：仍是 4 个阶段，第 3 个是 thermo-pack，平衡阶段整体移除', () => {
    expect(lab.stages).toHaveLength(4);
    expect(lab.stages.map((stage) => stage.id)).toEqual(['thermo-calibration', 'thermo-reaction', 'thermo-pack', 'thermo-analysis']);
    const pack = lab.stages[2];
    expect(pack.operations.map((operation) => operation.id)).toEqual([
      'thermo-pack-water', 'thermo-pack-salt', 'thermo-pack-mass',
      'add-pack-water', 'weigh-pack-water', 'measure-pack-water', 'charge-pack-water',
      'weigh-pack-salt', 'transfer-pack-salt', 'dissolve-salt', 'read-pack-temperature', 'empty-pack-cup',
    ]);
    expect(pack.operations.filter((operation) => operation.type === 'action').length).toBe(9);
    expect(JSON.stringify(lab.initial)).not.toContain('thermoEquilibrium');
    expect(JSON.stringify(lab.report.map((field) => field.id))).not.toContain('vant-hoff');
    expect(lab.report.filter((field) => field.category === 'calculation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.filter((field) => field.category === 'interpretation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.filter((field) => field.id === 'calorimetry-delta-h')).toHaveLength(1);
    for (const connection of lab.summary.connections) {
      for (const id of connection.lessonIds) expect(LESSONS.some((lesson) => lesson.id === id), id).toBe(true);
    }
  });

  it('规范流程一次达标，报告按实际数据全部通过', () => {
    const state = idealState();
    expect(state.completedStages).toEqual(['thermo-calibration', 'thermo-reaction', 'thermo-pack', 'thermo-analysis']);
    const cold = state.values.thermoPackRuns.cold;
    const hot = state.values.thermoPackRuns.hot;
    expect(cold.formula).toBe('NH₄NO₃');
    expect(cold.massReading).toBe(21.8);
    expect(cold.waterMass).toBe(100);
    expect(cold.heatCapacity).toBeCloseTo(460, 0);
    expect(cold.deltaT).toBeCloseTo(-15.22, 1);
    expect(cold.finalTemperature).toBeCloseTo(4.78, 1);
    expect(cold.targetMet).toBe(true);
    expect(cold.overshoot).toBe(false);
    expect(hot.formula).toBe('CaCl₂');
    expect(hot.massReading).toBe(15.8);
    expect(hot.finalTemperature).toBeCloseTo(45.16, 1);
    expect(hot.targetMet).toBe(true);
    expect(hot.overshoot).toBe(false);
    expect(state.values.thermoPackAttempts).toEqual({ cold: 1, hot: 1 });

    const submitted = submitIdealReport(state);
    expect(submitted.attempts).toBe(1);
    expect(Object.values(submitted.reportResults.fields).every((field) => field.correct)).toBe(true);
    expect(submitted.reportResults.calculation).toBe(100);
    expect(submitted.reportResults.interpretation).toBe(100);
    expect(submitted.reportResults.operation).toBe(100);
    expect(submitted.reportResults.data).toBe(100);
    expect(submitted.reportResults.score).toBeGreaterThanOrEqual(90);
    expect(submitted.reportResults.fields['pack-delta-h-sol'].expected).toBeCloseTo(25.7, 1);
    expect(hydrateCapstoneState(lab, JSON.parse(JSON.stringify(submitted)))).toEqual(submitted);
  });

  it('仪器面板在初始态、敷袋阶段与终态都只给出有限数字', () => {
    expectFiniteInstrument(lab.instrument(lab.initial, createCapstoneState(lab)));

    const beforePack = calorimetryStages(createCapstoneState(lab));
    expectFiniteInstrument(lab.instrument(beforePack.values, { ...beforePack, activeStage: 2 }));

    const state = idealState();
    const instrument = lab.instrument(state.values, state);
    expectFiniteInstrument(instrument);
    expect(instrument.table.headers).toHaveLength(10);
    expect(instrument.table.rows).toHaveLength(2);
    expect(instrument.curve.series).toHaveLength(2);
    expect(instrument.status).toContain('都达到目标温度');
    expect(instrument.metrics.some((metric) => metric.label === '当前盐种')).toBe(true);
    expect(instrument.metrics.some((metric) => metric.label.includes('实测末温'))).toBe(true);
  });

  it('水量只用量筒粗量：热容变大后两只敷袋都不达标，加分盐量才追回来', () => {
    let state = calorimetryStages(createCapstoneState(lab));
    state = preparePack(state, 'cold', 21.8, 'volume');
    state = emptyPack(state, 106);
    state = preparePack(state, 'hot', 15.8, 'volume');

    const { cold, hot } = state.values.thermoPackRuns;
    expect(cold.waterMethod).toBe('volume');
    expect(cold.waterMass).toBe(106);
    expect(cold.targetMet).toBe(false);
    expect(cold.finalTemperature).toBeCloseTo(5.57, 1);
    expect(cold.quality).toBe('missed');
    expect(hot.targetMet).toBe(false);
    expect(hot.finalTemperature).toBeCloseTo(43.86, 1);
    expect(lab.scores.data(state.values)).toBeLessThan(70);
    expect(lab.scores.operation(state.values)).toBeLessThan(90);

    // 数据都留下了，阶段仍可完成，但必须加盐重做才能达标。
    state = finish(state, 'thermo-pack');
    state = emptyPack(state, 106);
    state = preparePack(state, 'cold', 25, 'volume');
    expect(state.values.thermoPackAttempts.cold).toBe(2);
    expect(state.values.thermoPackRuns.cold.targetMet).toBe(true);
    expect(state.values.thermoPackRuns.cold.finalTemperature).toBeCloseTo(3.45, 1);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
  });

  it('冷敷盐量不足：记录实际温度与未达标，重做次数进 values 并扣操作分', () => {
    let state = calorimetryStages(createCapstoneState(lab));
    state = preparePack(state, 'cold', 15);
    const first = state.values.thermoPackRuns.cold;
    expect(first.targetMet).toBe(false);
    expect(first.quality).toBe('missed');
    expect(first.finalTemperature).toBeCloseTo(9.53, 1);
    expect(first.attempt).toBe(1);
    expect(state.values.thermoPackAttempts).toEqual({ cold: 1, hot: 0 });
    expect(lab.scores.data(state.values)).toBeLessThan(100);

    state = emptyPack(state);
    state = preparePack(state, 'cold', 21.8);
    state = emptyPack(state);
    state = preparePack(state, 'hot', 15.8);
    expect(state.values.thermoPackAttempts).toEqual({ cold: 2, hot: 1 });
    expect(state.values.thermoPackRuns.cold.targetMet).toBe(true);
    expect(state.values.thermoPackRuns.cold.attempt).toBe(2);
    // 重试一次扣 5 分，数据本身合格仍是 100。
    expect(lab.scores.operation(state.values)).toBe(95);
    expect(lab.scores.data(state.values)).toBe(100);
  });

  it('热敷一次倒太多盐：达标但记为过冲，数据分下降', () => {
    let state = calorimetryStages(createCapstoneState(lab));
    state = preparePack(state, 'hot', 30);
    const hot = state.values.thermoPackRuns.hot;
    expect(hot.targetMet).toBe(true);
    expect(hot.overshoot).toBe(true);
    expect(hot.quality).toBe('overshoot');
    expect(hot.finalTemperature).toBeCloseTo(67.8, 0);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    expect(lab.stages[2].done(state.values)).toBe(false);
  });

  it('还没称盐就搅拌不会留下记录，阶段也完不成', () => {
    let state = calorimetryStages(createCapstoneState(lab));
    state = act(state, 'thermo-pack', 'dissolve-salt');
    expect(state.values.thermoPackRuns).toEqual({});
    expect(state.values.thermoPackAttempts).toEqual({ cold: 0, hot: 0 });
    expect(lab.stages[2].done(state.values)).toBe(false);
    expect(capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'thermo-pack' }, lab).completedStages)
      .toEqual(['thermo-calibration', 'thermo-reaction']);
  });

  it('阶段 1、2 的行为没有被改动：遗漏热损失修正照样扣数据分', () => {
    let state = createCapstoneState(lab);
    state = act(state, 'thermo-calibration', 'thermo-calibration-correction', 'ignored');
    state = act(state, 'thermo-calibration', 'measure-calibration-water', { ml: 100 });
    state = act(state, 'thermo-calibration', 'charge-calorimeter', { ml: 100 });
    state = act(state, 'thermo-calibration', 'run-calibration');
    expect(state.values.thermoCalibration.correction).toBe('ignored');
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    state = finish(state, 'thermo-calibration');
    state = act(state, 'thermo-reaction', 'measure-x', { ml: 50 });
    state = act(state, 'thermo-reaction', 'measure-y', { ml: 50 });
    state = act(state, 'thermo-reaction', 'add-x', { ml: 50 });
    state = act(state, 'thermo-reaction', 'add-y', { ml: 50 });
    state = act(state, 'thermo-reaction', 'mix-reactants');
    state = act(state, 'thermo-reaction', 'collect-thermogram');
    expect(state.values.thermoReactionData.samples).toHaveLength(8);
    expect(state.values.thermoReactionData.deltaT).toBeCloseTo(2.043, 2);
  });
});
