import { describe, expect, it } from 'vitest';
import {
  applyMonolayerOperation,
  calibrationComplete,
  createMonolayerState,
  filmComplete,
  filmVisible,
  monoPrimaryError,
  monolayerResults,
} from '../src/core/monolayerWorkbench.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';
import { getCapstoneLab } from '../src/data/capstones.js';

function run(values, operationId, payload = {}) {
  return applyMonolayerOperation(values, operationId, payload).values;
}

function setup() {
  let values = { mono: createMonolayerState() };
  values = run(values, 'ml-add', { type: 'tray', x: 46, y: 42 });
  const trayId = values.mono.selectedId;
  values = run(values, 'ml-add', { type: 'cylinder' });
  const cylinderId = values.mono.selectedId;
  values = run(values, 'ml-add', { type: 'dropper' });
  const dropperId = values.mono.selectedId;
  values = run(values, 'ml-add', { type: 'bottle', reagent: 'stearic' });
  values = run(values, 'ml-add', { type: 'bottle', reagent: 'water' });
  values = run(values, 'ml-add', { type: 'waste' });
  const wasteId = values.mono.selectedId;
  return { values, trayId, cylinderId, dropperId, wasteId };
}

function fillDropper(values, dropperId) {
  const source = values.mono.objects.find((item) => item.type === 'bottle' && item.reagent === 'stearic').id;
  values = run(values, 'ml-pair', { source, target: dropperId });
  return run(values, 'ml-pour', { ml: 2 });
}

function pairWater(values, trayId) {
  const source = values.mono.objects.find((item) => item.type === 'bottle' && item.reagent === 'water' && item.contents.ml > 0).id;
  return run(values, 'ml-pair', { source, target: trayId });
}

function calibrate(values, cylinderId, dropperId) {
  values = fillDropper(values, dropperId);
  values = run(values, 'ml-pair', { source: dropperId, target: cylinderId });
  values = run(values, 'ml-drops', { count: 50 });
  values = run(values, 'ml-calibrate', { id: cylinderId, reading: 1 });
  return run(values, 'ml-measure-diameter', { reading: 20 });
}

describe('单分子膜实验台的校准与铺膜', () => {
  it('50 滴接满 1.00 mL，校准出每滴 0.020 mL 并完成尺寸测量', () => {
    let { values, cylinderId, dropperId } = setup();
    values = calibrate(values, cylinderId, dropperId);
    const cylinder = values.mono.objects.find((item) => item.id === cylinderId);
    expect(cylinder.contents.ml).toBeCloseTo(1);
    expect(values.mono.calibDrops).toBe(50);
    expect(values.mono.dropVolume).toBeCloseTo(0.02);
    expect(values.mono.diameterCm).toBe(20);
    expect(calibrationComplete(values.mono)).toBe(true);
  });

  it('规范铺膜：加水、撒粉、56 滴恰好铺满，Nₐ 落在 6.0×10²³ 附近', () => {
    let { values, trayId, cylinderId, dropperId } = setup();
    values = calibrate(values, cylinderId, dropperId);
    values = pairWater(values, trayId);
    values = run(values, 'ml-pour', { ml: 250 });
    values = run(values, 'ml-sprinkle', { targetId: trayId });
    values = fillDropper(values, dropperId);
    values = run(values, 'ml-pair', { source: dropperId, target: trayId });
    values = run(values, 'ml-drops', { count: 56 });
    expect(values.mono.coverage).toBe(1);
    expect(values.mono.overshootDrops).toBe(0);
    expect(filmVisible(values.mono)).toBe(true);
    values = run(values, 'ml-record');
    expect(filmComplete(values.mono)).toBe(true);
    const results = monolayerResults(values.mono);
    expect(results.thicknessNm).toBeCloseTo(2.52, 1);
    expect(results.avogadro / 1e23).toBeCloseTo(6.05, 1);
    expect(monoPrimaryError(values.mono)).toBe('none');
  });

  it('铺满后多滴的油珠照实计入滴数，Nₐ 偏小并留下误差标记', () => {
    let { values, trayId, cylinderId, dropperId } = setup();
    values = calibrate(values, cylinderId, dropperId);
    values = pairWater(values, trayId);
    values = run(values, 'ml-pour', { ml: 250 });
    values = run(values, 'ml-sprinkle', { targetId: trayId });
    values = fillDropper(values, dropperId);
    values = run(values, 'ml-pair', { source: dropperId, target: trayId });
    values = run(values, 'ml-drops', { count: 56 });
    values = run(values, 'ml-drops', { count: 3 });
    expect(values.mono.totalDrops).toBe(59);
    expect(values.mono.overshootDrops).toBe(3);
    expect(values.mono.coverage).toBe(1);
    const results = monolayerResults(values.mono);
    expect(results.avogadro / 1e23).toBeLessThan(5.8);
    expect(monoPrimaryError(values.mono)).toBe('overshoot');
  });

  it('水量不足时液滴落槽底，不铺膜也不计滴数', () => {
    let { values, trayId, cylinderId, dropperId } = setup();
    values = calibrate(values, cylinderId, dropperId);
    values = pairWater(values, trayId);
    values = run(values, 'ml-pour', { ml: 100 });
    values = fillDropper(values, dropperId);
    values = run(values, 'ml-pair', { source: dropperId, target: trayId });
    values = run(values, 'ml-drops', { count: 10 });
    expect(values.mono.totalDrops).toBe(0);
    expect(values.mono.lowWaterAttempts).toBe(1);
  });

  it('不撒滑石粉照样铺膜但看不到边界；撒两次粉会阻碍铺展', () => {
    let blind = setup();
    blind.values = calibrate(blind.values, blind.cylinderId, blind.dropperId);
    blind.values = pairWater(blind.values, blind.trayId);
    blind.values = run(blind.values, 'ml-pour', { ml: 250 });
    blind.values = fillDropper(blind.values, blind.dropperId);
    blind.values = run(blind.values, 'ml-pair', { source: blind.dropperId, target: blind.trayId });
    blind.values = run(blind.values, 'ml-drops', { count: 30 });
    expect(blind.values.mono.coverage).toBeGreaterThan(0);
    expect(filmVisible(blind.values.mono)).toBe(false);
    expect(monoPrimaryError(blind.values.mono)).toBe('no-powder');

    let blocked = setup();
    blocked.values = calibrate(blocked.values, blocked.cylinderId, blocked.dropperId);
    blocked.values = pairWater(blocked.values, blocked.trayId);
    blocked.values = run(blocked.values, 'ml-pour', { ml: 250 });
    blocked.values = run(blocked.values, 'ml-sprinkle', { targetId: blocked.trayId });
    blocked.values = run(blocked.values, 'ml-sprinkle', { targetId: blocked.trayId });
    expect(blocked.values.mono.powderBlock).toBe(true);
    blocked.values = fillDropper(blocked.values, blocked.dropperId);
    blocked.values = run(blocked.values, 'ml-pair', { source: blocked.dropperId, target: blocked.trayId });
    blocked.values = run(blocked.values, 'ml-drops', { count: 56 });
    expect(blocked.values.mono.coverage).toBeLessThan(1);
    blocked.values = run(blocked.values, 'ml-drops', { count: 8 });
    expect(blocked.values.mono.coverage).toBe(1);
    expect(monoPrimaryError(blocked.values.mono)).toBe('powder-block');
  });

  it('滴管里的溶液只能数着滴，不能整管倒', () => {
    let { values, cylinderId, dropperId } = setup();
    values = fillDropper(values, dropperId);
    values = run(values, 'ml-pair', { source: dropperId, target: cylinderId });
    const before = values.mono.objects.find((item) => item.id === cylinderId).contents.ml;
    values = run(values, 'ml-pour', { ml: 0.5 });
    expect(values.mono.objects.find((item) => item.id === cylinderId).contents.ml).toBe(before);
  });

  it('整瓶试剂搬上台：倒出多少瓶里就少多少，量筒倒空后不能无限倒', () => {
    let { values, trayId, cylinderId } = setup();
    values = run(values, 'ml-add', { type: 'bottle', reagent: 'water', x: 20, y: 10 });
    const bottleId = values.mono.selectedId;
    expect(values.mono.objects.find((item) => item.id === bottleId).contents.ml).toBe(500);
    values = run(values, 'ml-pair', { source: bottleId, target: cylinderId });
    values = run(values, 'ml-pour', { ml: 10 });
    expect(values.mono.objects.find((item) => item.id === cylinderId).contents.ml).toBeCloseTo(10);
    expect(values.mono.objects.find((item) => item.id === bottleId).contents.ml).toBeCloseTo(490);
    values = run(values, 'ml-pair', { source: cylinderId, target: trayId });
    values = run(values, 'ml-pour', { ml: 50 });
    expect(values.mono.objects.find((item) => item.id === trayId).contents.ml).toBeCloseTo(10);
    expect(values.mono.objects.find((item) => item.id === cylinderId).contents.ml).toBeCloseTo(0);
    const stalled = run(values, 'ml-pour', { ml: 50 });
    expect(stalled.mono.objects.find((item) => item.id === trayId).contents.ml).toBeCloseTo(10);
  });

  it('瓶→烧杯→量筒中转：每一步源容器都扣液，滑石粉不能装瓶', () => {
    let { values, cylinderId } = setup();
    values = run(values, 'ml-add', { type: 'beaker', x: 40, y: 60 });
    const beakerId = values.mono.selectedId;
    values = run(values, 'ml-add', { type: 'bottle', reagent: 'stearic' });
    const bottleId = values.mono.selectedId;
    values = run(values, 'ml-pair', { source: bottleId, target: beakerId });
    values = run(values, 'ml-pour', { ml: 30 });
    expect(values.mono.objects.find((item) => item.id === beakerId).contents.ml).toBeCloseTo(30);
    expect(values.mono.objects.find((item) => item.id === bottleId).contents.ml).toBeCloseTo(470);
    values = run(values, 'ml-pair', { source: beakerId, target: cylinderId });
    values = run(values, 'ml-pour', { ml: 5 });
    expect(values.mono.objects.find((item) => item.id === cylinderId).contents.ml).toBeCloseTo(5);
    expect(values.mono.objects.find((item) => item.id === beakerId).contents.ml).toBeCloseTo(25);
    const rejected = run(values, 'ml-add', { type: 'bottle', reagent: 'powder' });
    expect(rejected.mono.objects.filter((item) => item.type === 'bottle')).toHaveLength(3);
  });

  it('ml-* 操作通过 capstoneReducer 写入实际数据并完成四个阶段', () => {
    const lab = getCapstoneLab('stoichiometry');
    let state = createCapstoneState(lab);
    const operate = (stageId, operationId, payload) => {
      state = capstoneReducer(state, { type: 'OPERATE', stageId, operationId, payload }, lab);
    };
    const complete = (stageId) => {
      state = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId }, lab);
      expect(state.completedStages).toContain(stageId);
    };
    operate('mono-calibrate', 'ml-add', { type: 'tray' });
    const trayId = state.values.mono.selectedId;
    operate('mono-calibrate', 'ml-add', { type: 'cylinder' });
    const cylinderId = state.values.mono.selectedId;
    operate('mono-calibrate', 'ml-add', { type: 'dropper' });
    const dropperId = state.values.mono.selectedId;
    operate('mono-calibrate', 'ml-add', { type: 'bottle', reagent: 'stearic' });
    const stearicId = state.values.mono.selectedId;
    operate('mono-calibrate', 'ml-add', { type: 'bottle', reagent: 'water' });
    const waterId = state.values.mono.selectedId;
    operate('mono-calibrate', 'ml-add', { type: 'waste' });
    const wasteId = state.values.mono.selectedId;
    operate('mono-calibrate', 'ml-pair', { source: stearicId, target: dropperId });
    operate('mono-calibrate', 'ml-pour', { ml: 2 });
    operate('mono-calibrate', 'ml-pair', { source: dropperId, target: cylinderId });
    operate('mono-calibrate', 'ml-drops', { count: 50 });
    operate('mono-calibrate', 'ml-calibrate', { id: cylinderId, reading: 1 });
    complete('mono-calibrate');
    operate('mono-prepare', 'ml-measure-diameter', { reading: 20 });
    operate('mono-prepare', 'ml-pair', { source: waterId, target: trayId });
    operate('mono-prepare', 'ml-pour', { ml: 250 });
    operate('mono-prepare', 'ml-sprinkle', { targetId: trayId });
    complete('mono-prepare');
    const spreadFilm = (stageId) => {
      operate(stageId, 'ml-pair', { source: stearicId, target: dropperId });
      operate(stageId, 'ml-pour', { ml: 2 });
      operate(stageId, 'ml-pair', { source: dropperId, target: trayId });
      operate(stageId, 'ml-drops', { count: 56 });
      operate(stageId, 'ml-record');
    };
    spreadFilm('mono-film');
    complete('mono-film');
    operate('mono-repeat', 'ml-pair', { source: trayId, target: wasteId });
    operate('mono-repeat', 'ml-pour', { ml: 250 });
    operate('mono-repeat', 'ml-pair', { source: waterId, target: trayId });
    operate('mono-repeat', 'ml-pour', { ml: 250 });
    operate('mono-repeat', 'ml-sprinkle', { targetId: trayId });
    spreadFilm('mono-repeat');
    complete('mono-repeat');
    expect(state.values.mono.totalDrops).toBe(56);
    expect(state.values.mono.filmRuns).toBe(2);
    expect(hydrateCapstoneState(lab, JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it('没有搬出试剂瓶就不能凭空吸液，读数必须由学生填写', () => {
    let { values, cylinderId, dropperId } = setup();
    values = run(values, 'ml-remove', { id: values.mono.objects.find((item) => item.reagent === 'stearic').id });
    values = run(values, 'ml-pair', { source: 'stearic', target: dropperId });
    values = run(values, 'ml-pour', { ml: 2 });
    expect(values.mono.objects.find((item) => item.id === dropperId).contents.ml).toBe(0);
    values = run(values, 'ml-add', { type: 'bottle', reagent: 'stearic' });
    values = fillDropper(values, dropperId);
    values = run(values, 'ml-pair', { source: dropperId, target: cylinderId });
    values = run(values, 'ml-drops', { count: 50 });
    values = run(values, 'ml-calibrate', { id: cylinderId });
    expect(values.mono.calibrated).toBe(false);
    values = run(values, 'ml-calibrate', { id: cylinderId, reading: 1.1 });
    expect(values.mono.calibrationReadingError).toBe(true);
    expect(values.mono.dropVolume).toBeCloseTo(0.022);
  });

  it('旧存档没有 mono 字段时保留空实验台并能重新开始', () => {
    const lab = getCapstoneLab('stoichiometry');
    const initial = createCapstoneState(lab);
    const legacy = { ...initial, values: { ...initial.values } };
    delete legacy.values.mono;
    const restored = hydrateCapstoneState(lab, legacy);
    expect(restored.values.mono).toEqual(createMonolayerState());
    const next = capstoneReducer(restored, {
      type: 'OPERATE', stageId: 'mono-calibrate', operationId: 'ml-add', payload: { type: 'tray' },
    }, lab);
    expect(next.values.mono.objects).toHaveLength(1);
  });

  it('滴管里是蒸馏水时滴不出膜，也不计滴数', () => {
    let { values, trayId, dropperId } = setup();
    const waterId = values.mono.objects.find((item) => item.type === 'bottle' && item.reagent === 'water').id;
    values = run(values, 'ml-pair', { source: waterId, target: dropperId });
    values = run(values, 'ml-pour', { ml: 2 });
    values = pairWater(values, trayId);
    values = run(values, 'ml-pour', { ml: 250 });
    values = run(values, 'ml-sprinkle', { targetId: trayId });
    values = run(values, 'ml-pair', { source: dropperId, target: trayId });
    const rejected = applyMonolayerOperation(values, 'ml-drops', { count: 5 });
    expect(rejected.message).toContain('蒸馏水');
    expect(rejected.values.mono.totalDrops).toBe(0);
    expect(rejected.values.mono.coverage).toBe(0);
  });

  it('膜没铺满不允许记录，避免几滴就凑出一组平行数据', () => {
    let { values, trayId, cylinderId, dropperId } = setup();
    values = calibrate(values, cylinderId, dropperId);
    values = pairWater(values, trayId);
    values = run(values, 'ml-pour', { ml: 250 });
    values = run(values, 'ml-sprinkle', { targetId: trayId });
    values = fillDropper(values, dropperId);
    values = run(values, 'ml-pair', { source: dropperId, target: trayId });
    values = run(values, 'ml-drops', { count: 10 });
    const rejected = applyMonolayerOperation(values, 'ml-record');
    expect(rejected.message).toContain('还没铺满');
    expect(rejected.values.mono.recorded).toBe(false);
    expect(rejected.values.mono.filmRuns).toBe(0);
  });

  it('水量不足时撒粉会被拒绝，先加水再加粉', () => {
    let { values, trayId } = setup();
    values = pairWater(values, trayId);
    values = run(values, 'ml-pour', { ml: 100 });
    const rejected = applyMonolayerOperation(values, 'ml-sprinkle', { targetId: trayId });
    expect(rejected.message).toContain('加水');
    expect(rejected.values.mono.powderDoses).toBe(0);
  });

  it('废液缸装满后可以倒空回收，接着接下一组废液', () => {
    let { values, trayId, wasteId } = setup();
    values = pairWater(values, trayId);
    values = run(values, 'ml-pour', { ml: 400 });
    values = run(values, 'ml-pair', { source: trayId, target: wasteId });
    values = run(values, 'ml-pour', { ml: 500 });
    const waste = values.mono.objects.find((item) => item.id === wasteId);
    expect(waste.contents.ml).toBeCloseTo(400);
    values = run(values, 'ml-empty', { id: wasteId });
    expect(values.mono.objects.find((item) => item.id === wasteId).contents.ml).toBe(0);
    values = run(values, 'ml-add', { type: 'bottle', reagent: 'water' });
    const nextWaterId = values.mono.selectedId;
    values = run(values, 'ml-pair', { source: nextWaterId, target: trayId });
    values = run(values, 'ml-pour', { ml: 400 });
    values = run(values, 'ml-pair', { source: trayId, target: wasteId });
    values = run(values, 'ml-pour', { ml: 500 });
    expect(values.mono.objects.find((item) => item.id === wasteId).contents.ml).toBeCloseTo(400);
  });
});
