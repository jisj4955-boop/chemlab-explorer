import { describe, expect, it } from 'vitest';
import { SOLUTIONS_CAPSTONE } from '../src/data/capstone-solutions.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';

const lab = SOLUTIONS_CAPSTONE;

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

// 规范全流程；overrides 允许在中途注入误差 select。
function runFullFlow(options = {}) {
  const { rinse = 'rinse', meniscus = 'level', freezeReading = 'plateau' } = options;
  let state = createCapstoneState(lab);
  state = runActions(state, 'sol-weigh', [
    ['check-level'], ['weigh-bottle'], ['pour-sample'], ['weigh-residual'],
  ]);
  state = act(state, 'sol-flask', 'sol-rinse-choice', rinse);
  state = act(state, 'sol-flask', 'sol-meniscus-mode', meniscus);
  const flaskActions = [
    ['add-dissolve-water', { ml: 60 }], ['dissolve-sample'], ['transfer-to-flask', { ml: 60 }],
  ];
  if (rinse === 'rinse') flaskActions.push(['rinse-beaker', { ml: 20 }], ['wash-beaker', { ml: 20 }]);
  else flaskActions.push(['wash-beaker']);
  flaskActions.push(
    ['fill-to-near', { ml: rinse === 'rinse' ? 168.5 : 188.5 }],
    ['dropper-to-line', { ml: 1.5 }],
    ['invert-mix'],
  );
  state = runActions(state, 'sol-flask', flaskActions);
  state = act(state, 'sol-freeze', 'sol-freeze-reading', freezeReading);
  state = runActions(state, 'sol-freeze', [
    ['measure-freeze-water', { ml: 50 }], ['charge-water', { ml: 50 }], ['measure-pure-fp'],
    ['add-sample'], ['dissolve-freeze-sample'], ['measure-solution-fp'],
  ]);
  state = runActions(state, 'sol-verify', [
    ['fill-pipette', { ml: 25 }], ['pipette-aliquot', { ml: 25 }],
    ['evaporate-sample'], ['evaporate-weigh'],
  ]);
  return state;
}

function submitIdealReport(state) {
  for (const field of lab.report) {
    const expected = typeof field.expected === 'function' ? field.expected(state.values) : field.expected;
    expect(Number.isNaN(expected), `字段 ${field.id} 的 expected 不应为 NaN`).toBe(false);
    state = capstoneReducer(state, { type: 'SET_REPORT', fieldId: field.id, value: expected }, lab);
  }
  return capstoneReducer(state, { type: 'SUBMIT_REPORT', time: '2026-12-09T01:00:00.000Z' }, lab);
}

function expectFiniteInstrument(instrument) {
  const visit = (value) => {
    if (typeof value === 'number') expect(Number.isFinite(value), `仪器输出含非有限数字：${value}`).toBe(true);
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  visit(instrument);
}

describe('solutions capstone：结构契约', () => {
  it('四个阶段、报告分组与素材数量满足契约', () => {
    expect(lab.id).toBe('solutions-capstone');
    expect(lab.module).toBe('solutions');
    expect(lab.stages.map((stage) => stage.id)).toEqual(['sol-weigh', 'sol-flask', 'sol-freeze', 'sol-verify']);
    expect(new Set(lab.stages.map((stage) => stage.id)).size).toBe(4);
    for (const stage of lab.stages) {
      expect(stage.title).toMatch(/^阶段 \d｜/);
      expect(typeof stage.brief).toBe('string');
      expect(typeof stage.help).toBe('string');
      expect(stage.operations.length).toBeGreaterThan(0);
      expect(typeof stage.done).toBe('function');
    }
    expect(lab.summary.connections.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.formulas.length).toBeGreaterThanOrEqual(3);
    expect(lab.summary.checkpoints.length).toBeGreaterThanOrEqual(3);
    expect(lab.materials.length).toBeGreaterThanOrEqual(3);
    expect(lab.safety.length).toBeGreaterThanOrEqual(3);
    expect(typeof lab.estimatedMinutes).toBe('number');
    expect(lab.report.filter((field) => field.category === 'calculation').length).toBeGreaterThanOrEqual(2);
    expect(lab.report.filter((field) => field.category === 'interpretation').length).toBeGreaterThanOrEqual(2);
    expect(new Set(lab.report.map((field) => field.id)).size).toBe(lab.report.length);
    for (const field of lab.report) expect(typeof field.explanation).toBe('string');
  });

  it('connections 引用的 lessonIds 都真实存在', async () => {
    const { COURSE_MODULES, EXTENDED_LESSONS } = await import('../src/data/extended-lessons.js');
    const { LESSONS } = await import('../src/data/curriculum.js');
    const lessonIds = new Set([...EXTENDED_LESSONS, ...LESSONS].map((lesson) => lesson.id));
    expect(lessonIds.size).toBeGreaterThan(0);
    for (const connection of lab.summary.connections) {
      expect(connection.lessonIds.length).toBeGreaterThan(0);
      for (const id of connection.lessonIds) expect(lessonIds.has(id), `lessonId ${id} 应存在`).toBe(true);
    }
    expect(COURSE_MODULES.some((module) => module.id === 'solutions')).toBe(true);
  });

  it('instrument 只用已有 visual 值', () => {
    const allowed = ['gas', 'micro', 'thermo', 'kinetics', 'equilibrium', 'elements'];
    const state = createCapstoneState(lab);
    for (let activeStage = 0; activeStage < 4; activeStage += 1) {
      expect(allowed).toContain(lab.instrument(lab.initial, { ...state, activeStage }).visual);
    }
  });

  it('初始 values 下 instrument 全部数字有限', () => {
    const state = createCapstoneState(lab);
    expectFiniteInstrument(lab.instrument(lab.initial, state));
    for (let activeStage = 0; activeStage < 4; activeStage += 1) {
      expectFiniteInstrument(lab.instrument(lab.initial, { ...state, activeStage }));
    }
  });
});

describe('solutions capstone：规范全流程', () => {
  it('取得全部数据，报告一次通过且四项满分', () => {
    const state = runFullFlow();
    expect(state.completedStages).toHaveLength(4);
    expect(state.values.solSampleMass).toBeCloseTo(3.4237, 4);
    expect(state.values.solFreezeData.deltaTf).toBeCloseTo(0.372, 3);
    expect(state.values.solFreezeData.molarMass).toBeCloseTo(342.4, 0);
    expect(state.values.solResidue).toBeCloseTo(0.3424, 3);
    expectFiniteInstrument(lab.instrument(state.values, state));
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

  it('未完成的阶段不能提前 COMPLETE_STAGE，未解锁阶段不能操作', () => {
    let state = createCapstoneState(lab);
    const blocked = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'sol-weigh' }, lab);
    expect(blocked.completedStages).not.toContain('sol-weigh');
    const locked = capstoneReducer(state, { type: 'OPERATE', stageId: 'sol-freeze', operationId: 'charge-water', time: '2026-12-09T00:00:00.000Z' }, lab);
    expect(locked).toBe(state);
  });
});

describe('solutions capstone：误差用例', () => {
  it('跳过洗涤：蒸干残渣只剩 0.3252 g，操作与数据都被扣分', () => {
    const state = runFullFlow({ rinse: 'skip' });
    expect(state.values.solWashed).toBe(false);
    expect(state.values.solResidue).toBeCloseTo(0.3252, 3);
    expect(state.values.solSampleMass).toBeCloseTo(3.4237, 4);
    // 凝固点路线用的是称好的样品本身，不受容量瓶洗涤影响
    expect(state.values.solFreezeData.molarMass).toBeCloseTo(342.4, 0);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    expectFiniteInstrument(lab.instrument(state.values, state));
  });

  it('把过冷最低点当凝固点：ΔTf 偏大，M 偏小', () => {
    const state = runFullFlow({ freezeReading: 'supercool' });
    expect(state.values.solFreezeData.quality).toBe('supercooled');
    expect(state.values.solFreezeData.deltaTf).toBeCloseTo(0.512, 3);
    expect(state.values.solFreezeData.molarMass).toBeLessThan(300);
    expect(state.values.solFreezeData.molarMass).toBeCloseTo(248.8, 0);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
    expectFiniteInstrument(lab.instrument(state.values, state));
  });

  it('俯视定容：实际体积偏小，残渣偏高但不到 5%', () => {
    const state = runFullFlow({ meniscus: 'above' });
    expect(state.values.solResidue).toBeGreaterThan(0.3424);
    expect(state.values.solResidue).toBeCloseTo(0.3494, 2);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
  });

  it('跳过天平调零仍可取得数据，但操作分被扣', () => {
    let state = createCapstoneState(lab);
    state = act(state, 'sol-weigh', 'weigh-bottle');
    state = act(state, 'sol-weigh', 'pour-sample');
    state = act(state, 'sol-weigh', 'weigh-residual');
    expect(state.values.solBalanceChecked).toBe(false);
    expect(state.values.solSampleMass).toBeCloseTo(3.4237, 4);
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
  });
});
