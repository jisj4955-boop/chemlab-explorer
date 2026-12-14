import { describe, expect, it } from 'vitest';
import { BONDING_CAPSTONE } from '../src/data/capstone-bonding.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';

const lab = BONDING_CAPSTONE;
const TIME = '2026-12-12T00:00:00.000Z';
const BOTTLES = ['A', 'B', 'C', 'D', 'E'];
const CORRECT_ID = { A: 'sucrose', B: 'nacl', C: 'stearic', D: 'caco3', E: 'nahco3' };
const CORRECT_BOND = { A: 'molecular', B: 'ionic', C: 'molecular', D: 'ionic', E: 'ionic' };

function act(state, stageId, operationId, payload) {
  const next = capstoneReducer(state, { type: 'OPERATE', stageId, operationId, payload, time: TIME }, lab);
  expect(next, `${stageId}/${operationId} 应被接受`).not.toBe(state);
  return next;
}

function finish(state, stageId, shouldSucceed = true) {
  const next = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId, time: TIME }, lab);
  if (shouldSucceed) expect(next.completedStages, `${stageId} 应能完成`).toContain(stageId);
  else expect(next).toBe(state);
  return next;
}

function pickBottle(state, stageId, bottle) {
  return act(state, stageId, 'bd-select-bottle', bottle);
}

function testSolubility(state, bottle) {
  state = pickBottle(state, 'bd-solubility', bottle);
  state = act(state, 'bd-solubility', 'bd-load-sample');
  state = act(state, 'bd-solubility', 'bd-add-water', { ml: 5 });
  return act(state, 'bd-solubility', 'bd-shake-sample');
}

function testConductivity(state, bottle) {
  state = pickBottle(state, 'bd-conductivity', bottle);
  state = act(state, 'bd-conductivity', 'bd-load-conductivity-sample');
  if (['A', 'B', 'E'].includes(bottle)) state = act(state, 'bd-conductivity', 'bd-prepare-conductivity', { ml: 5 });
  return act(state, 'bd-conductivity', 'bd-test-conductivity');
}

function loadThermal(state, bottle) {
  state = pickBottle(state, 'bd-thermal', bottle);
  return act(state, 'bd-thermal', 'bd-load-thermal-sample');
}

function testAcid(state, bottle) {
  state = pickBottle(state, 'bd-acid-id', bottle);
  state = act(state, 'bd-acid-id', 'bd-load-acid-sample');
  return act(state, 'bd-acid-id', 'bd-add-acid', { ml: 2 });
}

function expectFiniteInstrument(instrument) {
  const visit = (value) => {
    if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  visit(instrument);
}

// 完整规范流程：五瓶全测、全鉴定；identifyOverrides 可注入错误鉴定。
function runFullFlow(identifyOverrides = {}) {
  const identify = { ...CORRECT_ID, ...identifyOverrides };
  let state = createCapstoneState(lab);

  for (const bottle of BOTTLES) {
    state = testSolubility(state, bottle);
  }
  state = finish(state, 'bd-solubility');

  for (const bottle of BOTTLES) {
    state = testConductivity(state, bottle);
  }
  state = finish(state, 'bd-conductivity');

  for (const bottle of BOTTLES) {
    state = loadThermal(state, bottle);
    state = act(state, 'bd-thermal', 'bd-heat-300');
  }
  for (const bottle of ['B', 'D']) {
    state = loadThermal(state, bottle);
    state = act(state, 'bd-thermal', 'bd-heat-800');
  }
  state = finish(state, 'bd-thermal');

  for (const bottle of BOTTLES) {
    state = testAcid(state, bottle);
  }
  for (const bottle of BOTTLES) {
    state = act(state, 'bd-acid-id', `bd-id-${bottle.toLowerCase()}`, identify[bottle]);
    state = act(state, 'bd-acid-id', `bd-bond-${bottle.toLowerCase()}`, CORRECT_BOND[bottle]);
  }
  state = finish(state, 'bd-acid-id');
  return state;
}

const CORRECT_REPORT = {
  'bd-report-ionic-count': 3,
  'bd-report-gas-count': 2,
  'bd-report-a-id': 'sucrose-molecular',
  'bd-report-sucrose-conduct': 'molecular-no-ion',
  'bd-report-stearic-melt': 'weak-intermolecular',
  'bd-report-b-vs-e': 'thermal-acid',
};

function fillAndSubmit(state, reportAnswers = CORRECT_REPORT) {
  for (const [fieldId, value] of Object.entries(reportAnswers)) {
    state = capstoneReducer(state, { type: 'SET_REPORT', fieldId, value, time: TIME }, lab);
  }
  return capstoneReducer(state, { type: 'SUBMIT_REPORT', time: '2026-12-12T01:00:00.000Z' }, lab);
}

describe('bonding capstone 结构与契约', () => {
  it('恰好四阶段且 summary/materials/safety/report 满足下限', () => {
    expect(lab.id).toBe('bonding-capstone');
    expect(lab.module).toBe('bonding');
    expect(lab.stages.map((stage) => stage.id)).toEqual(['bd-solubility', 'bd-conductivity', 'bd-thermal', 'bd-acid-id']);
    expect(lab.summary.connections.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.formulas.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.checkpoints.length).toBeGreaterThanOrEqual(3);
    expect(lab.materials.length).toBeGreaterThanOrEqual(3);
    expect(lab.safety.length).toBeGreaterThanOrEqual(3);
    expect(lab.report.filter((field) => field.category === 'calculation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.filter((field) => field.category === 'interpretation').length).toBeGreaterThanOrEqual(2);
    expect(new Set(lab.report.map((field) => field.id)).size).toBe(lab.report.length);
  });

  it('instrument 初始与终态数字全部有限', () => {
    const initial = createCapstoneState(lab);
    expectFiniteInstrument(lab.instrument(initial.values, initial));
    const done = runFullFlow();
    expectFiniteInstrument(lab.instrument(done.values, done));
    for (let stage = 0; stage < 4; stage += 1) {
      expectFiniteInstrument(lab.instrument(initial.values, { activeStage: stage }));
      expectFiniteInstrument(lab.instrument(done.values, { activeStage: stage }));
    }
  });
});

describe('bonding capstone 完整规范流程', () => {
  it('五瓶全测全鉴定后提交报告，四项评分与总分达标', () => {
    const state = runFullFlow();
    expect(state.completedStages).toHaveLength(4);
    // 观测记录与真值一致
    expect(state.values.bdSolubility).toEqual({ A: 'dissolved', B: 'dissolved', C: 'insoluble', D: 'insoluble', E: 'dissolved' });
    expect(state.values.bdConductivity).toEqual({ A: 'off', B: 'bright', C: 'off', D: 'off', E: 'dim' });
    expect(state.values.bdThermal800.B).toBe('仍无变化');
    expect(state.values.bdThermal800.D).toContain('石灰水变浑');
    expect(state.values.bdThermal800.A).toBe('');

    const submitted = fillAndSubmit(state);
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

describe('bonding capstone 误差用例', () => {
  it('漏测 C 瓶导电性：阶段无法完成，规范操作分低于 100', () => {
    let state = createCapstoneState(lab);
    for (const bottle of BOTTLES) {
      state = testSolubility(state, bottle);
    }
    state = finish(state, 'bd-solubility');
    for (const bottle of ['A', 'B', 'D', 'E']) {
      state = testConductivity(state, bottle);
    }
    expect(state.values.bdConductivity.C).toBe('');
    finish(state, 'bd-conductivity', false);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);

    // 全流程数据里单独挖掉 C 瓶导电记录：恰好扣 4 分
    const full = runFullFlow();
    const valuesMissingC = { ...full.values, bdConductivity: { ...full.values.bdConductivity, C: '' } };
    expect(lab.scores.operation(full.values)).toBe(100);
    expect(lab.scores.operation(valuesMissingC)).toBe(96);
  });

  it('300 ℃ 已有变化的瓶不允许强热 800 ℃，不产生记录', () => {
    let state = {
      ...createCapstoneState(lab),
      activeStage: 2,
      completedStages: ['bd-solubility', 'bd-conductivity'],
    };
    state = loadThermal(state, 'C');
    state = act(state, 'bd-thermal', 'bd-heat-300');
    state = act(state, 'bd-thermal', 'bd-heat-800');
    expect(state.values.bdThermal300.C).toBe('熔化');
    expect(state.values.bdThermal800.C).toBe('');
    // 未测 300 ℃ 时也不能直接强热
    state = pickBottle(state, 'bd-thermal', 'A');
    state = act(state, 'bd-thermal', 'bd-heat-800');
    expect(state.values.bdThermal800.A).toBe('');
  });

  it('把 A 瓶鉴定成氯化钠：阶段 done 照样通过，报告层判错并扣分', () => {
    const state = runFullFlow({ A: 'nacl' });
    expect(state.completedStages).toHaveLength(4);
    expect(state.values.bdIdentifyA).toBe('nacl');

    const submitted = fillAndSubmit(state, { ...CORRECT_REPORT, 'bd-report-a-id': 'nacl-ionic' });
    expect(submitted.attempts).toBe(1);
    expect(submitted.reportResults.fields['bd-report-a-id'].correct).toBe(false);
    expect(submitted.reportResults.fields['bd-report-a-id'].expected).toBe('sucrose-molecular');
    expect(submitted.reportResults.interpretation).toBeLessThan(100);
    expect(submitted.reportResults.data).toBeLessThan(100);
    expect(submitted.reportResults.score).toBeLessThan(100);
    // 其余字段不受影响，说明系统只如实记录、评分在报告层
    expect(submitted.reportResults.fields['bd-report-ionic-count'].correct).toBe(true);
    expect(submitted.reportResults.calculation).toBe(100);
  });
});
