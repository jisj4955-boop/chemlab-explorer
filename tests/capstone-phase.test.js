import { describe, expect, it } from 'vitest';
import { PHASE_CAPSTONE } from '../src/data/capstone-phase.js';
import { CAPSTONE_LABS, getCapstoneLab } from '../src/data/capstones.js';
import { COURSE_MODULES } from '../src/data/extended-lessons.js';
import { getGesture, getStageApparatus, hasStageApparatus } from '../src/data/labApparatus.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';

const lab = PHASE_CAPSTONE;
const VAPOR_TEMPERATURES = [50, 60, 70, 80, 90];
const BOILING_PRESSURES = [80, 50, 30];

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
  return state;
}

function runFullFlow(options = {}) {
  const {
    clean = true, freezingReading = 'plateau', triplePoint = 'phase-equilibrium',
    waterMl = 25, ethanolMl = 25, vaporMl = 30, boilingMl = 40, freezingMl = 20,
  } = options;
  let state = createCapstoneState(lab);
  state = runActions(state, 'phase-surface', [
    ['ph-measure-water', { ml: waterMl }], ['ph-fill-water-cell'],
    ['ph-measure-ethanol', { ml: ethanolMl }], ['ph-fill-ethanol-cell'],
    ...(clean ? [['ph-clean-capillaries']] : []),
    ['ph-insert-water-capillary'], ['ph-insert-ethanol-capillary'],
    ['ph-read-water-height'], ['ph-read-ethanol-height'], ['ph-calculate-surface'],
  ]);
  state = finish(state, 'phase-surface');
  state = runActions(state, 'phase-vapor', [
    ['ph-measure-vapor-water', { ml: vaporMl }], ['ph-fill-vapor-cell'],
    ['ph-seal-vapor-cell'], ['ph-connect-vapor-gauge'],
  ]);
  for (const temperature of VAPOR_TEMPERATURES) {
    state = runActions(state, 'phase-vapor', [
      ['ph-select-vapor-temperature', temperature], ['ph-heat-vapor-cell'], ['ph-read-vapor-pressure'],
    ]);
  }
  state = finish(state, 'phase-vapor');
  state = runActions(state, 'phase-boiling', [
    ['ph-measure-boiling-water', { ml: boilingMl }], ['ph-fill-boiling-cell'],
    ['ph-fit-vapor-enthalpy'],
  ]);
  for (const pressure of BOILING_PRESSURES) {
    state = runActions(state, 'phase-boiling', [
      ['ph-select-boiling-pressure', pressure], ['ph-pump-to-pressure'],
      ['ph-heat-reduced-boiling'], ['ph-read-reduced-boiling'],
    ]);
  }
  state = finish(state, 'phase-boiling');
  state = runActions(state, 'phase-supercool', [
    ['ph-measure-freeze-water', { ml: freezingMl }], ['ph-fill-freeze-tube'],
    ['ph-place-freeze-bath'], ['ph-cool-supercooled-water'],
    ['ph-seed-ice-crystal'], ['ph-track-freezing-curve'],
    ['ph-select-freezing-reading', freezingReading], ['ph-record-freezing-result'],
    ['ph-select-triple-point', triplePoint],
  ]);
  return finish(state, 'phase-supercool');
}

function submitIdealReport(state) {
  for (const field of lab.report) {
    const expected = typeof field.expected === 'function' ? field.expected(state.values) : field.expected;
    expect(Number.isNaN(expected), `${field.id} 的 expected 不应为 NaN`).toBe(false);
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

function antoineKpa(temperature) {
  return 10 ** (8.07131 - 1730.63 / (233.426 + temperature)) * 0.133322368;
}

function antoineBoiling(pressure) {
  return 1730.63 / (8.07131 - Math.log10(pressure / 0.133322368)) - 233.426;
}

describe('phase capstone：注册、结构与真实手势', () => {
  it('按教材顺序位于 gases 与 solutions 之间', () => {
    expect(lab.id).toBe('phase-capstone');
    expect(lab.module).toBe('phase');
    expect(getCapstoneLab('phase')).toBe(lab);
    const modules = COURSE_MODULES.map((module) => module.id);
    expect(modules.indexOf('phase')).toBe(modules.indexOf('gases') + 1);
    expect(modules.indexOf('solutions')).toBe(modules.indexOf('phase') + 1);
    expect(COURSE_MODULES.find((module) => module.id === 'phase')).toMatchObject({ index: '03', title: '相变·液态', lab: 'phase' });
    const labs = CAPSTONE_LABS.map((entry) => entry.module);
    expect(labs.indexOf('phase')).toBe(labs.indexOf('gases') + 1);
    expect(labs.indexOf('solutions')).toBe(labs.indexOf('phase') + 1);
    expect(lab.stages).toHaveLength(4);
    expect(lab.report).toHaveLength(8);
  });

  it('每阶段器材、operation.id 与手势一致，不把整章做成自动按钮', () => {
    const intentionalRecords = new Set(['ph-calculate-surface', 'ph-fit-vapor-enthalpy', 'ph-record-freezing-result']);
    const gestures = new Set();
    for (const stage of lab.stages) {
      expect(hasStageApparatus('phase', stage.id)).toBe(true);
      const tools = getStageApparatus(lab, stage);
      const toolIds = new Set(tools.map((tool) => tool.id));
      for (const operation of stage.operations) {
        expect(tools.some((tool) => tool.operations.includes(operation.id)), `${operation.id} 应归属于器材`).toBe(true);
        if (operation.type !== 'action') continue;
        const spec = getGesture(lab, stage, operation.id);
        gestures.add(spec.gesture);
        if (spec.gesture === 'record') expect(intentionalRecords.has(operation.id)).toBe(true);
        for (const id of [spec.tool, spec.from, spec.to]) if (id) expect(toolIds.has(id), `${operation.id} 的手势工具 ${id} 应可取放`).toBe(true);
      }
    }
    for (const gesture of ['pour', 'fill', 'use', 'measure', 'heat', 'scoop', 'record']) expect(gestures.has(gesture)).toBe(true);
  });

  it('初始及全流程仪器数据均为有限数字', () => {
    const initial = createCapstoneState(lab);
    for (let activeStage = 0; activeStage < 4; activeStage += 1) {
      expectFiniteInstrument(lab.instrument(lab.initial, { ...initial, activeStage }));
    }
    const state = runFullFlow();
    for (let activeStage = 0; activeStage < 4; activeStage += 1) {
      expectFiniteInstrument(lab.instrument(state.values, { ...state, activeStage }));
    }
  });
});

describe('phase capstone：reducer 流程与原始数据', () => {
  it('空白状态不能提前完成、跳阶段操作或提交报告', () => {
    const state = createCapstoneState(lab);
    expect(capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'phase-surface' }, lab)).toBe(state);
    expect(capstoneReducer(state, { type: 'OPERATE', stageId: 'phase-vapor', operationId: 'ph-fill-vapor-cell' }, lab)).toBe(state);
    expect(capstoneReducer(state, { type: 'SUBMIT_REPORT' }, lab)).toBe(state);
    const incomplete = capstoneReducer(state, {
      type: 'OPERATE', stageId: 'phase-surface', operationId: 'ph-fill-water-cell',
    }, lab);
    expect(incomplete.values, '空量筒不能把水凭空转进样管').toEqual(state.values);
    expect(incomplete.log.at(-1).message).toContain('空样品管');
    expect(capstoneReducer(incomplete, { type: 'COMPLETE_STAGE', stageId: 'phase-surface' }, lab)).toBe(incomplete);
  });

  it('四阶段按 OPERATE／COMPLETE_STAGE 规范通关，报告满分', () => {
    const state = runFullFlow();
    expect(state.completedStages).toEqual(lab.stages.map((stage) => stage.id));
    expect(state.activeStage).toBe(3);
    expect(state.log.length).toBeGreaterThan(35);
    expect(lab.scores.operation(state.values)).toBe(100);
    expect(lab.scores.data(state.values)).toBe(100);
    const submitted = submitIdealReport(state);
    expect(submitted.attempts).toBe(1);
    expect(submitted.reportResults).toMatchObject({ operation: 100, data: 100, calculation: 100, interpretation: 100, score: 100 });
    expect(Object.values(submitted.reportResults.fields).every((field) => field.correct)).toBe(true);
  });

  it('实际倒出的体积原样保留，偏差会扣分而不会自动补成目标值', () => {
    const state = runFullFlow({
      waterMl: 27.3, ethanolMl: 24.2, vaporMl: 32.4, boilingMl: 38.6, freezingMl: 21.7,
    });
    expect(state.values).toMatchObject({
      phWaterMeasuredMl: 27.3, phWaterVolume: 27.3,
      phEthanolMeasuredMl: 24.2, phEthanolVolume: 24.2,
      phVaporMeasuredMl: 32.4, phVaporVolume: 32.4,
      phBoilingMeasuredMl: 38.6, phBoilingVolume: 38.6,
      phFreezeMeasuredMl: 21.7, phFreezeVolume: 21.7,
    });
    expect(lab.scores.operation(state.values)).toBeLessThan(100);
    expect(lab.scores.data(state.values)).toBeLessThan(100);
  });

  it('毛细高度按 r=0.300 mm、cosθ≈1 换算，未清洁的偏低数据会保留', () => {
    const state = runFullFlow();
    expect(state.values.phSurfaceHeights).toEqual({ water: 49.2, ethanol: 19.0 });
    expect(state.values.phSurfaceData.water).toBeCloseTo(72.243, 3);
    expect(state.values.phSurfaceData.ethanol).toBeCloseTo(22.060, 3);
    expect(state.values.phSurfaceData.ratio).toBeCloseTo(3.2746, 3);

    const dirty = runFullFlow({ clean: false });
    expect(dirty.values.phSurfaceHeights.water).toBeCloseTo(46.7, 1);
    expect(dirty.values.phSurfaceHeights.ethanol).toBeCloseTo(18.1, 1);
    expect(dirty.values.phSurfaceData.water).toBeLessThan(69);
    expect(dirty.values.phSurfaceData.ethanol).toBeLessThan(22);
    expect(dirty.values.phSurfaceData.quality).toBe('unclean');
    expect(lab.scores.operation(dirty.values)).toBeLessThan(100);
    expect(lab.scores.data(dirty.values)).toBeLessThan(100);
  });

  it('五个温度档均符合 Antoine 读数，拟合 ΔHvap 在有限温区合理范围', () => {
    const state = runFullFlow();
    expect(state.values.phVaporData).toHaveLength(5);
    for (const entry of state.values.phVaporData) {
      expect(entry.pressure).toBeCloseTo(antoineKpa(entry.temperature), 1);
      expect(Math.abs(entry.pressure - antoineKpa(entry.temperature))).toBeLessThanOrEqual(0.031);
    }
    expect(state.values.phVaporFit.count).toBe(5);
    expect(state.values.phVaporFit.enthalpy).toBeGreaterThan(40);
    expect(state.values.phVaporFit.enthalpy).toBeLessThan(44);
    expect(state.values.phVaporFit.enthalpy).toBeCloseTo(42.373, 3);
    expect(state.values.phVaporFit.r2).toBeGreaterThan(0.9999);
    const vaporInstrument = lab.instrument(state.values, { ...state, activeStage: 1 });
    expect(vaporInstrument.table.rows).toHaveLength(5);
    expect(vaporInstrument.curve.series[0].points).toHaveLength(5);
  });

  it('空沸腾瓶或装水不足都不能靠抽气、加热生成数据', () => {
    let state = createCapstoneState(lab);
    state = runActions(state, 'phase-surface', [
      ['ph-measure-water', { ml: 25 }], ['ph-fill-water-cell'],
      ['ph-measure-ethanol', { ml: 25 }], ['ph-fill-ethanol-cell'], ['ph-clean-capillaries'],
      ['ph-insert-water-capillary'], ['ph-insert-ethanol-capillary'],
      ['ph-read-water-height'], ['ph-read-ethanol-height'], ['ph-calculate-surface'],
    ]);
    state = finish(state, 'phase-surface');
    state = runActions(state, 'phase-vapor', [
      ['ph-measure-vapor-water', { ml: 30 }], ['ph-fill-vapor-cell'],
      ['ph-seal-vapor-cell'], ['ph-connect-vapor-gauge'],
    ]);
    for (const temperature of VAPOR_TEMPERATURES) {
      state = runActions(state, 'phase-vapor', [
        ['ph-select-vapor-temperature', temperature], ['ph-heat-vapor-cell'], ['ph-read-vapor-pressure'],
      ]);
    }
    state = finish(state, 'phase-vapor');
    const emptyPump = capstoneReducer(state, {
      type: 'OPERATE', stageId: 'phase-boiling', operationId: 'ph-pump-to-pressure',
    }, lab);
    expect(emptyPump.values).toEqual(state.values);
    expect(emptyPump.values.phBoilingData).toEqual([]);
    state = runActions(state, 'phase-boiling', [
      ['ph-measure-boiling-water', { ml: 8 }], ['ph-fill-boiling-cell'],
    ]);
    expect(state.values.phBoilingFilled).toBe(false);
    const insufficientPump = capstoneReducer(state, {
      type: 'OPERATE', stageId: 'phase-boiling', operationId: 'ph-pump-to-pressure',
    }, lab);
    expect(insufficientPump.values).toEqual(state.values);
    expect(state.values.phBoilingData).toEqual([]);
  });

  it('减压沸点由实际抽到的压力产生，并随压力降低而降低', () => {
    const state = runFullFlow();
    expect(state.values.phBoilingData.map((entry) => entry.pressure)).toEqual([80, 50, 30]);
    const readingOffsets = { 80: 0.08, 50: -0.06, 30: 0.04 };
    for (const entry of state.values.phBoilingData) {
      expect(entry.temperature).toBeCloseTo(antoineBoiling(entry.pressure) + readingOffsets[entry.pressure], 2);
      expect(entry.temperature).toBeLessThan(100);
    }
    expect(state.values.phBoilingData.find((entry) => entry.pressure === 50).temperature).toBeCloseTo(81.33, 2);
    expect(state.values.phBoilingData[0].temperature).toBeGreaterThan(state.values.phBoilingData[1].temperature);
    expect(state.values.phBoilingData[1].temperature).toBeGreaterThan(state.values.phBoilingData[2].temperature);
    expect(lab.report.find((field) => field.id === 'ph-report-boiling-50').expected(state.values)).toBeCloseTo(81.33, 2);
  });

  it('过冷最低点与 0 ℃ 平台分开保存，误读最低点会扣分且报告仍要求读平台', () => {
    const state = runFullFlow();
    expect(state.values.phFreezeData).toMatchObject({ minimum: -4.2, plateau: 0, recorded: 0, quality: 'plateau' });
    expect(state.values.phFreezeCurve.find((point) => point.time === 240).temperature).toBe(-4.2);
    expect(state.values.phFreezeCurve.filter((point) => point.temperature === 0 && point.time >= 280)).toHaveLength(3);
    expect(state.values.phFreezeCurve.some((point) => point.time > 240 && point.temperature > -4.2)).toBe(true);

    const wrong = runFullFlow({ freezingReading: 'minimum' });
    expect(wrong.values.phFreezeData).toMatchObject({ minimum: -4.2, plateau: 0, recorded: -4.2, quality: 'minimum' });
    expect(lab.scores.operation(wrong.values)).toBeLessThan(100);
    expect(lab.scores.data(wrong.values)).toBeLessThan(100);
    const freezingReport = lab.report.find((field) => field.id === 'ph-report-freezing-plateau');
    expect(freezingReport.expected(wrong.values)).toBe(0);
    expect(freezingReport.expected(wrong.values)).not.toBe(wrong.values.phFreezeData.recorded);
  });

  it('错误报告会降低对应维度，操作与数据评分仍独立保留', () => {
    let state = runFullFlow();
    for (const field of lab.report) {
      let answer = typeof field.expected === 'function' ? field.expected(state.values) : field.expected;
      if (field.id === 'ph-report-delta-h') answer += 1;
      if (field.id === 'ph-report-triple-point') answer = 'any-ice-water';
      state = capstoneReducer(state, { type: 'SET_REPORT', fieldId: field.id, value: answer }, lab);
    }
    state = capstoneReducer(state, { type: 'SUBMIT_REPORT' }, lab);
    expect(state.reportResults.fields['ph-report-delta-h'].correct).toBe(false);
    expect(state.reportResults.fields['ph-report-triple-point'].correct).toBe(false);
    expect(state.reportResults.calculation).toBeLessThan(100);
    expect(state.reportResults.interpretation).toBeLessThan(100);
    expect(state.reportResults.operation).toBe(100);
    expect(state.reportResults.data).toBe(100);
    expect(state.reportResults.score).toBeLessThan(100);
  });

  it('中途存档和已提交报告均可 JSON 序列化后恢复', () => {
    let state = createCapstoneState(lab);
    state = runActions(state, 'phase-surface', [
      ['ph-measure-water', { ml: 25 }], ['ph-fill-water-cell'],
      ['ph-measure-ethanol', { ml: 25 }], ['ph-fill-ethanol-cell'], ['ph-clean-capillaries'],
      ['ph-insert-water-capillary'], ['ph-insert-ethanol-capillary'],
      ['ph-read-water-height'], ['ph-read-ethanol-height'], ['ph-calculate-surface'],
    ]);
    state = finish(state, 'phase-surface');
    const restored = hydrateCapstoneState(lab, JSON.parse(JSON.stringify(state)));
    expect(restored).toEqual(state);
    const continued = runActions(restored, 'phase-vapor', [
      ['ph-measure-vapor-water', { ml: 30 }], ['ph-fill-vapor-cell'],
    ]);
    expect(continued.values.phVaporFilled).toBe(true);
    expect(continued.completedStages).toEqual(['phase-surface']);

    const submitted = submitIdealReport(runFullFlow());
    expect(hydrateCapstoneState(lab, JSON.parse(JSON.stringify(submitted)))).toEqual(submitted);
    expect(hydrateCapstoneState(lab, { moduleId: 'other', values: {} })).toEqual(createCapstoneState(lab));
  });
});
