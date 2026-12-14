import { describe, expect, it } from 'vitest';
import { getCapstoneLab } from '../src/data/capstones.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';
import {
  createVcTitration, vcAppearance, vcEquivalenceMl, vcMassMg, vcOvershootMl, vcTrueMassMg,
} from '../src/core/vcTitration.js';

const lab = getCapstoneLab('acids');
const TIME = '2026-12-09T00:00:00.000Z';

// 规范加液序列：22 次大步 0.50 mL = 11.00 mL，再 8 滴 0.05 mL = 11.40 mL。
// 等当点是 11.36 mL，0.05 mL 的滴加粒度打不到这个数，最后停在 11.40 mL：
// 过量 0.04 mL 不到一滴，属于正常终点判断，报告里的含量按记录体积算，2% 容差吸收这点差别。
const COARSE_STEPS = 22;
const FINE_DROPS = 8;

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

function runActions(state, stageId, actions) {
  for (const [operationId, payload] of actions) state = act(state, stageId, operationId, payload);
  return finish(state, stageId);
}

function stateAtStage(stageId) {
  const index = lab.stages.findIndex((stage) => stage.id === stageId);
  return {
    ...createCapstoneState(lab),
    activeStage: index,
    completedStages: lab.stages.slice(0, index).map((stage) => stage.id),
  };
}

function titrationAndBuffer(state) {
  state = runActions(state, 'eq-titration', [
    ['eq-rinse-naoh'], ['eq-fill-buret'], ['eq-remove-bubble'], ['eq-read-initial'], ['eq-pipette-acid'],
    ['eq-add-indicator'], ['eq-titrate-endpoint'], ['eq-read-final'],
  ]);
  return runActions(state, 'eq-buffer', [
    ['eq-buffer-measure-acid', { ml: 25 }], ['eq-buffer-add-acid', { ml: 25 }],
    ['eq-buffer-measure-base', { ml: 10 }], ['eq-buffer-add-base', { ml: 10 }],
    ['eq-buffer-dilute'], ['eq-calibrate-ph'], ['eq-measure-buffer'],
  ]);
}

function sampleScript(flaskView, endpointStyle) {
  return [
    ['eq-sample-measure-vinegar', { ml: 10 }],
    ['eq-sample-pipette-vinegar', { ml: 10 }],
    ['eq-sample-select-flask-view', flaskView],
    ['eq-sample-dilute'],
    ['eq-sample-fill-aliquot-pipette', { ml: 25 }],
    ['eq-sample-aliquot', { ml: 25 }],
    ['eq-sample-fill-buret', { ml: 50 }],
    ['eq-sample-select-endpoint', endpointStyle],
    ['eq-sample-titrate'],
    ['eq-sample-calculate'],
  ];
}

function runSample(state, flaskView = 'level', endpointStyle = 'faint') {
  return runActions(state, 'eq-sample', sampleScript(flaskView, endpointStyle));
}

const VC_PREPARATION = [
  ['eq-vc-add-tablet'], ['eq-vc-grind'], ['eq-vc-add-water', { ml: 60 }], ['eq-vc-dissolve'],
  ['eq-vc-transfer', { ml: 60 }], ['eq-vc-rinse'], ['eq-vc-wash', { ml: 20 }],
  ['eq-vc-fill'], ['eq-vc-mix'], ['eq-vc-to-conical', { ml: 100 }], ['eq-vc-fill-buret', { ml: 50 }],
];

function vcScript({ starch, drops }) {
  return [
    ...VC_PREPARATION,
    ...(starch ? [['eq-vc-add-starch']] : []),
    ...Array.from({ length: COARSE_STEPS }, () => ['eq-vc-add-i2-coarse', { ml: 0.5 }]),
    ...Array.from({ length: drops }, () => ['eq-vc-add-i2-drop', { ml: 0.05 }]),
    ['eq-vc-record'],
  ];
}

function runVc(state, { starch = true, drops = FINE_DROPS } = {}) {
  return runActions(state, 'eq-vc', vcScript({ starch, drops }));
}

function idealState() {
  let state = titrationAndBuffer(createCapstoneState(lab));
  state = runSample(state);
  return runVc(state);
}

function submitIdealReport(state) {
  for (const field of lab.report) {
    const expected = typeof field.expected === 'function' ? field.expected(state.values) : field.expected;
    state = capstoneReducer(state, { type: 'SET_REPORT', fieldId: field.id, value: expected }, lab);
  }
  return capstoneReducer(state, { type: 'SUBMIT_REPORT', time: TIME }, lab);
}

function expectFiniteInstrument(instrument) {
  const visit = (value) => {
    if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  visit(instrument);
}

describe('08 章综合实验改版后的结构', () => {
  it('四个阶段换成 eq-sample 与 eq-vc，前两阶段保持原样', () => {
    expect(lab.stages.map((stage) => stage.id)).toEqual(['eq-titration', 'eq-buffer', 'eq-sample', 'eq-vc']);
    const titration = lab.stages[0].operations.map((operation) => operation.id);
    expect(titration).toContain('wb-dispense');
    expect(titration).toContain('eq-rinse-naoh');
    expect(titration).toContain('eq-read-final');
    expect(lab.stages[1].operations.map((operation) => operation.id)).toEqual([
      'eq-buffer-acid-volume', 'eq-buffer-measure-acid', 'eq-buffer-add-acid',
      'eq-buffer-base-volume', 'eq-buffer-measure-base', 'eq-buffer-add-base',
      'eq-buffer-dilute', 'eq-calibrate-ph', 'eq-measure-buffer',
    ]);
    expect(lab.stages[2].operations.map((operation) => operation.id)).toEqual([
      'eq-sample-measure-vinegar', 'eq-sample-pipette-vinegar', 'eq-sample-select-flask-view',
      'eq-sample-dilute', 'eq-sample-fill-aliquot-pipette', 'eq-sample-aliquot', 'eq-sample-fill-buret',
      'eq-sample-select-endpoint', 'eq-sample-titrate', 'eq-sample-calculate',
    ]);
    expect(lab.stages[3].operations.map((operation) => operation.id)).toEqual([
      ...VC_PREPARATION.map(([id]) => id),
      'eq-vc-add-starch', 'eq-vc-add-i2-coarse', 'eq-vc-add-i2-drop', 'eq-vc-record',
    ]);
  });

  it('配位与电化学的 values 键已删除，样品和 VC 的键已加入', () => {
    for (const key of ['eqAgPrepared', 'eqWorkingPh', 'eqAmmoniaTotalMmol', 'eqCouplingRecorded', 'eqAgObservation',
      'eqZnConcentration', 'eqCuConcentration', 'eqElectrodesInserted', 'eqSaltBridge', 'eqMeterPolarity',
      'eqMeterConnected', 'eqCellMeasured', 'eqCellReading']) {
      expect(key in lab.initial, `${key} 不该再出现`).toBe(false);
    }
    expect(lab.initial.vc).toEqual(createVcTitration(0.568));
    expect(vcEquivalenceMl(lab.initial.vc)).toBe(11.36);
    expect(vcTrueMassMg(lab.initial.vc)).toBe(100);
    for (const key of ['eqSampleTransferred', 'eqSampleFlaskView', 'eqSampleDiluted', 'eqSampleAliquotTaken',
      'eqSampleEndpointStyle', 'eqSampleTitrationEnded', 'eqSampleEndpointMl', 'eqSampleTotalAcidity', 'eqSampleCalculated']) {
      expect(key in lab.initial, `${key} 应存在`).toBe(true);
    }
    expect(lab.report.filter((field) => field.category === 'calculation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.filter((field) => field.category === 'interpretation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.some((field) => /银氨|原电池|AgCl|Zn\/Cu/.test(field.label))).toBe(false);
    expect(lab.summary.connections.every((connection) => connection.lessonIds.every((id) => ['titration', 'weak-acid', 'buffer'].includes(id)))).toBe(true);
  });
});

describe('改版后的完整规范流程', () => {
  it('白醋阶段给出确定的终点体积与总酸度', () => {
    let state = titrationAndBuffer(createCapstoneState(lab));
    state = runSample(state);
    expect(state.values.eqSampleEndpointMl).toBe(20.83);
    expect(state.values.eqSampleTotalAcidity).toBeCloseTo(5.0, 2);
    expect(state.completedStages).toContain('eq-sample');
  });

  it('白醋终点采用台面实际滴定体积，不再替换成理想值', () => {
    const before = titrationAndBuffer(createCapstoneState(lab));
    const state = runActions(before, 'eq-sample', sampleScript('level', 'faint').map(([id, payload]) =>
      id === 'eq-sample-titrate' ? [id, { ml: 20.88 }] : [id, payload]));
    expect(state.values.eqSampleEndpointMl).toBe(20.88);
  });

  it('实际终点严重偏晚时，即使选择浅粉也必须报告过量', () => {
    const before = titrationAndBuffer(createCapstoneState(lab));
    const state = runActions(before, 'eq-sample', sampleScript('level', 'faint').map(([id, payload]) =>
      id === 'eq-sample-titrate' ? [id, { ml: 50 }] : [id, payload]));
    const errorField = lab.report.find((field) => field.id === 'eq-report-error');
    expect(state.values.eqSampleEndpointMl).toBe(50);
    expect(errorField.expected(state.values)).toBe('sample-endpoint');
    expect(state.log.find((entry) => entry.operationId === 'eq-sample-titrate').message).toContain('已明显晚于本次等当点');
  });

  it('手动大步与逐滴加液按每轮累计体积记入账本', () => {
    const before = titrationAndBuffer(createCapstoneState(lab));
    const sample = runSample(before);
    const state = runActions(sample, 'eq-vc', [
      ...VC_PREPARATION,
      ['eq-vc-add-starch'],
      ['eq-vc-add-i2-coarse', { ml: 11, drops: 22 }],
      ['eq-vc-add-i2-drop', { ml: 0.4, drops: 8 }],
      ['eq-vc-record'],
    ]);
    expect(state.values.vc.addedMl).toBeCloseTo(11.4);
    expect(state.values.vc.recordMl).toBeCloseTo(11.4);
  });

  it('VC 阶段按精确加液序列走到 11.40 mL，过量不足一滴', () => {
    const state = idealState();
    const vc = state.values.vc;
    expect(vc.starch).toBe(true);
    expect(vc.addedMl).toBe(11.4);
    expect(vc.recordMl).toBe(11.4);
    expect(vcOvershootMl(vc)).toBeCloseTo(0.04, 3);
    expect(vcOvershootMl(vc)).toBeLessThanOrEqual(0.05);
    expect(vcAppearance(vc)).toContain('蓝黑');
    expect(vcMassMg(vc)).toBe(100.4);
    expect(vcTrueMassMg(vc)).toBe(100);
  });

  it('报告按实际数据全部通过，四项分数达标且存档可还原', () => {
    const state = idealState();
    expect(state.completedStages).toHaveLength(4);
    const submitted = submitIdealReport(state);
    expect(submitted.attempts).toBe(1);
    expect(Object.values(submitted.reportResults.fields).every((field) => field.correct)).toBe(true);
    expect(submitted.reportResults.calculation).toBe(100);
    expect(submitted.reportResults.interpretation).toBe(100);
    expect(submitted.reportResults.operation).toBe(100);
    expect(submitted.reportResults.score).toBeGreaterThanOrEqual(90);
    expect(submitted.reportResults.fields['eq-report-error'].answer).toBe('none');
    expect(hydrateCapstoneState(lab, JSON.parse(JSON.stringify(submitted)))).toEqual(submitted);
  });

  it('四个阶段的仪器面板数字全部有限', () => {
    const initial = createCapstoneState(lab);
    expectFiniteInstrument(lab.instrument(lab.initial, initial));
    const state = idealState();
    lab.stages.forEach((stage, index) => {
      expectFiniteInstrument(lab.instrument(state.values, { ...state, activeStage: index, stageId: stage.id }));
    });
    expectFiniteInstrument(lab.instrument(stateAtStage('eq-sample').values, stateAtStage('eq-sample')));
    expectFiniteInstrument(lab.instrument(stateAtStage('eq-vc').values, stateAtStage('eq-vc')));
  });
});

describe('改版后的误差线进入数据与评分', () => {
  it('容量瓶俯视定容让稀释液偏浓，总酸度偏高并扣分', () => {
    const before = titrationAndBuffer(createCapstoneState(lab));
    const level = runSample(stateAtStageFrom(before, 'eq-sample'), 'level');
    const lookDown = runSample(stateAtStageFrom(before, 'eq-sample'), 'look-down');
    expect(level.values.eqSampleEndpointMl).toBe(20.83);
    expect(lookDown.values.eqSampleEndpointMl).toBeGreaterThan(level.values.eqSampleEndpointMl);
    expect(lookDown.values.eqSampleTotalAcidity).toBeGreaterThan(level.values.eqSampleTotalAcidity);
    expect(lookDown.values.eqSampleTotalAcidity).toBeGreaterThan(5);
    expect(lab.scores.operation(lookDown.values)).toBeLessThan(lab.scores.operation(level.values));
    expect(lab.scores.data(lookDown.values)).toBeLessThan(lab.scores.data(level.values));
    const errorField = lab.report.find((field) => field.id === 'eq-report-error');
    expect(errorField.expected(lookDown.values)).toBe('flask-view');
  });

  it('白醋滴到红色很深才停，多耗 NaOH 使总酸度偏高', () => {
    const before = titrationAndBuffer(createCapstoneState(lab));
    const faint = runSample(stateAtStageFrom(before, 'eq-sample'), 'level', 'faint');
    const deep = runSample(stateAtStageFrom(before, 'eq-sample'), 'level', 'deep');
    expect(deep.values.eqSampleEndpointMl).toBeCloseTo(21.25, 2);
    expect(deep.values.eqSampleTotalAcidity).toBeGreaterThan(faint.values.eqSampleTotalAcidity);
    expect(lab.scores.operation(deep.values)).toBeLessThan(lab.scores.operation(faint.values));
    expect(lab.report.find((field) => field.id === 'eq-report-error').expected(deep.values)).toBe('sample-endpoint');
  });

  it('VC 不加淀粉滴过头，含量偏大并且操作、数据分都下降', () => {
    const start = stateAtStageFrom(runSample(titrationAndBuffer(createCapstoneState(lab))), 'eq-vc');
    const baseline = runVc(start, { starch: true, drops: FINE_DROPS });
    const sloppy = runVc(start, { starch: false, drops: FINE_DROPS + 4 });
    expect(sloppy.values.vc.starch).toBe(false);
    expect(vcOvershootMl(sloppy.values.vc)).toBeGreaterThan(0);
    expect(vcOvershootMl(sloppy.values.vc)).toBeGreaterThan(vcOvershootMl(baseline.values.vc));
    expect(vcAppearance(sloppy.values.vc)).toContain('浅黄');
    expect(vcMassMg(sloppy.values.vc)).toBeGreaterThan(vcMassMg(baseline.values.vc));
    expect(vcMassMg(sloppy.values.vc)).toBeGreaterThan(vcTrueMassMg(sloppy.values.vc));
    expect(lab.scores.operation(sloppy.values)).toBeLessThan(lab.scores.operation(baseline.values));
    expect(lab.scores.data(sloppy.values)).toBeLessThan(lab.scores.data(baseline.values));
    expect(lab.report.find((field) => field.id === 'eq-report-vc-overshoot').expected).toBe('high');
    expect(lab.report.find((field) => field.id === 'eq-report-error').expected(sloppy.values)).toBe('starch');
  });

  it('加了淀粉但滴过头超过一滴，同样进入误差判断', () => {
    const start = stateAtStageFrom(runSample(titrationAndBuffer(createCapstoneState(lab))), 'eq-vc');
    const baseline = runVc(start, { starch: true, drops: FINE_DROPS });
    const overshoot = runVc(start, { starch: true, drops: FINE_DROPS + 4 });
    expect(vcOvershootMl(overshoot.values.vc)).toBeGreaterThan(0.05);
    expect(vcMassMg(overshoot.values.vc)).toBeGreaterThan(vcTrueMassMg(overshoot.values.vc));
    expect(lab.scores.operation(overshoot.values)).toBeLessThan(lab.scores.operation(baseline.values));
    expect(lab.report.find((field) => field.id === 'eq-report-error').expected(overshoot.values)).toBe('iodine-overshoot');
    expect(lab.report.find((field) => field.id === 'eq-report-error').expected(baseline.values)).toBe('none');
  });

  it('继续加碘液会让原记录作废，必须重新记录终点', () => {
    let state = stateAtStage('eq-vc');
    for (const [operationId, payload] of VC_PREPARATION) state = act(state, 'eq-vc', operationId, payload);
    state = act(state, 'eq-vc', 'eq-vc-add-starch');
    state = act(state, 'eq-vc', 'eq-vc-add-i2-coarse', { ml: 0.5 });
    state = act(state, 'eq-vc', 'eq-vc-record');
    expect(state.values.vc.recordMl).toBe(0.5);
    state = act(state, 'eq-vc', 'eq-vc-add-i2-drop', { ml: 0.05 });
    expect(state.values.vc.recorded).toBe(false);
    expect(state.values.vc.recordMl).toBeNull();
    expect(state.values.vc.addedMl).toBe(0.55);
  });
});

function stateAtStageFrom(state, stageId) {
  const index = lab.stages.findIndex((stage) => stage.id === stageId);
  return { ...state, activeStage: index, completedStages: lab.stages.slice(0, index).map((stage) => stage.id) };
}
