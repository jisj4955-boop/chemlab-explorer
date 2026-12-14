import { describe, expect, it } from 'vitest';
import { getCapstoneLab } from '../src/data/capstones.js';
import { capstoneReducer, createCapstoneState } from '../src/core/capstoneMachine.js';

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

function runActions(lab, state, stageId, actions) {
  for (const [operationId, payload] of actions) state = act(state, lab, stageId, operationId, payload);
  return finish(state, lab, stageId);
}

// 与 tests/capstone-labs.test.js 中 idealState 的 gases 分支保持一致的规范脚本
function idealGasesState(lab) {
  let state = createCapstoneState(lab);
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
  return state;
}

// 与 tests/capstone-labs.test.js 中 idealState 的 crystals 分支保持一致的规范脚本
function idealCrystalsState(lab) {
  let state = createCapstoneState(lab);
  for (const [stageId, actions] of [
    ['isotope-ms', ['calibrate-ms', 'prepare-ms-sample', 'inject-ms', 'scan-ms', 'read-ms']],
    ['sodium-pes', ['calibrate-pes', 'load-pes-sample', 'load-pes', 'scan-pes', 'read-pes']],
    ['nacl-xrd', ['calibrate-xrd', 'load-xrd-sample', 'press-xrd', 'load-xrd', 'scan-xrd', 'read-xrd']],
    ['density-cell', ['weigh-density-empty', 'load-density-sample', 'weigh-density-loaded', 'measure-density-volume', 'measure-density', 'count-cell']],
  ]) state = runActions(lab, state, stageId, actions.map((id) => [id]));
  return state;
}

function submitIdealReport(lab, state) {
  for (const field of lab.report) {
    const expected = typeof field.expected === 'function' ? field.expected(state.values) : field.expected;
    state = capstoneReducer(state, { type: 'SET_REPORT', fieldId: field.id, value: expected }, lab);
  }
  return capstoneReducer(state, { type: 'SUBMIT_REPORT', time: '2026-12-09T01:00:00.000Z' }, lab);
}

describe('gases 章末实验：新增气体常数 R 报告字段', () => {
  const lab = getCapstoneLab('gases');
  const state = idealGasesState(lab);
  const submitted = submitIdealReport(lab, state);

  it('规范流程下新字段 measured-gas-constant 判定为正确', () => {
    const field = lab.report.find((item) => item.id === 'measured-gas-constant');
    expect(field).toBeTruthy();
    expect(field.category).toBe('calculation');
    expect(submitted.reportResults.fields['measured-gas-constant'].correct).toBe(true);
  });

  it('expected 由实测量算出且落在 8.31 J/(mol·K) 的 3% 以内', () => {
    const expected = submitted.reportResults.fields['measured-gas-constant'].expected;
    expect(Number.isFinite(expected)).toBe(true);
    expect(Math.abs(expected - 8.31) / 8.31).toBeLessThan(0.03);
  });

  it('新增字段后 calculation 仍为 100、总分不低于 90，全部字段正确', () => {
    expect(Object.values(submitted.reportResults.fields).every((field) => field.correct)).toBe(true);
    expect(submitted.reportResults.calculation).toBe(100);
    expect(submitted.reportResults.interpretation).toBe(100);
    expect(submitted.reportResults.score).toBeGreaterThanOrEqual(90);
  });
});

describe('crystals 章末实验：新增 Nₐ（X 射线-密度法）输出', () => {
  const lab = getCapstoneLab('crystals');
  const state = idealCrystalsState(lab);
  const submitted = submitIdealReport(lab, state);

  it('终态 density-cell 仪器 metrics 含 Nₐ 条目且数值有限', () => {
    const instrument = lab.instrument(submitted.values, submitted);
    const metric = instrument.metrics.find((item) => item.label.includes('Nₐ'));
    expect(metric, '应存在 Nₐ（X 射线-密度法）metric').toBeTruthy();
    const parsed = Number.parseFloat(metric.value);
    expect(Number.isFinite(parsed)).toBe(true);
    expect(parsed).toBeGreaterThan(5.9);
    expect(parsed).toBeLessThan(6.1);
  });

  it('未测密度或缺少 XRD 时 Nₐ metric 显示 —', () => {
    const instrument = lab.instrument({ ...lab.initial }, { activeStage: 3 });
    const metric = instrument.metrics.find((item) => item.label.includes('Nₐ'));
    expect(metric).toBeTruthy();
    expect(metric.value).toBe('—');
  });

  it('规范流程下新字段 avogadro-xrd-density 判定为正确', () => {
    const field = lab.report.find((item) => item.id === 'avogadro-xrd-density');
    expect(field).toBeTruthy();
    expect(field.category).toBe('calculation');
    expect(submitted.reportResults.fields['avogadro-xrd-density'].correct).toBe(true);
    const expected = submitted.reportResults.fields['avogadro-xrd-density'].expected;
    expect(Number.isFinite(expected)).toBe(true);
    expect(Math.abs(expected - 6.022) / 6.022).toBeLessThan(0.02);
  });

  it('新增字段后 calculation 仍为 100、总分不低于 90，全部字段正确', () => {
    expect(Object.values(submitted.reportResults.fields).every((field) => field.correct)).toBe(true);
    expect(submitted.reportResults.calculation).toBe(100);
    expect(submitted.reportResults.interpretation).toBe(100);
    expect(submitted.reportResults.score).toBeGreaterThanOrEqual(90);
  });
});
