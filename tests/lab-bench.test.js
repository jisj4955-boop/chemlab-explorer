import { beforeEach, describe, expect, it } from 'vitest';
import { ATOMIC_CAPSTONE } from '../src/data/capstone-atomic.js';
import { COORD_CAPSTONE } from '../src/data/capstone-coordination.js';
import { SOLUTIONS_CAPSTONE } from '../src/data/capstone-solutions.js';
import { EQUILIBRIUM_CAPSTONE } from '../src/data/capstone-equilibrium-elements.js';
import { INTRO_CAPSTONE } from '../src/data/capstone-intro.js';
import { CAPSTONE_LABS } from '../src/data/capstones.js';
import { getGesture, getStageApparatus } from '../src/data/labApparatus.js';
import { createCapstoneState } from '../src/core/capstoneMachine.js';
import { benchFor } from '../src/ui/capstone.js';
import { labBenchGraphic } from '../src/ui/labGraphics.js';
import {
  connectLabPour,
  dropLabGesture,
  ensureLabBench,
  gestureRunState,
  labAttached,
  labDetach,
  labLiquid,
  labMotionTarget,
  labPhysicalDrop,
  labPhysicsActive,
  placeLabTool,
  releaseLabGesture,
  removeLabTool,
  renderLabBench,
  resetLabBench,
  resetLabStageGestures,
  rubLabMotion,
  selectLabTool,
  shakeLabMotion,
  snapshotLabBench,
  shakeLabOp,
  startLabMeasure,
  stirLabMotion,
  tareLab,
  tickLabGesture,
  tickLabPhysics,
} from '../src/ui/labBench.js';

const moduleOf = (lab, title, index) => ({ id: lab.module, title, index, accent: '#5c8f85' });

describe('通用综合实验台', () => {
  const lab = ATOMIC_CAPSTONE;
  const module = moduleOf(lab, '原子结构', 11);
  const stage = lab.stages[0];
  const baseState = createCapstoneState(lab);
  const instrument = lab.instrument(baseState.values, baseState);
  const render = (state = baseState) => renderLabBench(lab, module, stage, state, instrument);

  beforeEach(() => resetLabBench(lab.module));

  it('每一章都分到实验台：专属台之外一律用通用台', () => {
    expect(benchFor(EQUILIBRIUM_CAPSTONE, { activeStage: 0 })).toBe('titration');
    expect(benchFor(EQUILIBRIUM_CAPSTONE, { activeStage: 1 })).toBe('lab');
    expect(benchFor(INTRO_CAPSTONE, { activeStage: 2 })).toBe('monolayer');
    for (let index = 0; index < SOLUTIONS_CAPSTONE.stages.length; index += 1) {
      expect(benchFor(SOLUTIONS_CAPSTONE, { activeStage: index })).toBe('lab');
    }
  });

  it('默认空台面：器材在架上，没有一键完成也没有长按完成', () => {
    const html = render();
    expect(html).toContain('实验台还是空的');
    for (const tool of getStageApparatus(lab, stage)) {
      const onShelf = html.includes(`data-lab-tool="${tool.id}"`) || html.includes(`data-lab-reagent="${tool.id}"`);
      expect(onShelf, tool.id).toBe(true);
    }
    placeLabTool(lab, stage, 'loop');
    const placed = render();
    expect(placed).toContain('data-lab-object="loop"');
    expect(placed).toContain('data-lab-readout="at-clean-wire"');
    expect(placed).not.toContain('data-lab-hold="at-clean-wire"');
    expect(placed).not.toContain('data-capstone-operation="at-clean-wire"');
  });

  it('操作日志里做过的器材会在重进阶段时回到台面', () => {
    const state = {
      ...baseState,
      log: [{ time: '2026-12-13T00:00:00.000Z', stageId: stage.id, operationId: 'at-clean-wire', label: '洗净铂丝', message: 'ok' }],
    };
    const html = render(state);
    expect(html).toContain('data-lab-object="loop"');
    expect(html).toContain('is-done');
  });

  it('ensureLabBench 把已做器材记进摆放表，后续加点不会丢', () => {
    const state = {
      ...baseState,
      log: [{ time: '2026-12-13T00:00:00.000Z', stageId: stage.id, operationId: 'at-clean-wire', label: '洗净铂丝', message: 'ok' }],
    };
    ensureLabBench(lab, stage, state);
    placeLabTool(lab, stage, 'samples');
    resetLabBench(lab.module);
    ensureLabBench(lab, stage, state);
    expect(render(state)).toContain('data-lab-object="loop"');
  });

  it('收回器材后选中与台面一起清掉', () => {
    placeLabTool(lab, stage, 'loop');
    selectLabTool(lab, stage.id, 'loop');
    removeLabTool(lab, stage.id, 'loop');
    const html = render();
    expect(html).not.toContain('data-lab-object="loop"');
    expect(html).toContain('台面上还没选器材');
  });
});

describe('手动手势：连接、按住倾倒、定容与逐滴', () => {
  const lab = SOLUTIONS_CAPSTONE;
  const module = moduleOf(lab, '溶液', 4);
  const stage = lab.stages.find((item) => item.id === 'sol-flask');
  const baseState = createCapstoneState(lab);
  const instrument = lab.instrument(baseState.values, baseState);
  const render = () => renderLabBench(lab, module, stage, baseState, instrument);

  beforeEach(() => resetLabBench(lab.module));

  it('倾倒必须先建立连接：未连接时按住件禁用', () => {
    placeLabTool(lab, stage, 'beaker');
    placeLabTool(lab, stage, 'flask');
    const owner = getStageApparatus(lab, stage).find((tool) => tool.operations.includes('transfer-to-flask')).id;
    selectLabTool(lab, stage.id, owner);
    expect(render()).toContain('未连接：把空烧杯拖到空容量瓶上');
    expect(connectLabPour(lab, stage, 'beaker', 'flask')).toBe('transfer-to-flask');
    const html = render();
    expect(html).toContain('已建立连接');
    expect(html).toContain('data-lab-hold="transfer-to-flask"');
  });

  it('按住倒空才算完成，中途松手不算', () => {
    placeLabTool(lab, stage, 'beaker');
    placeLabTool(lab, stage, 'flask');
    tickLabGesture(lab, stage, 'add-dissolve-water', 4);
    releaseLabGesture(lab, stage, 'add-dissolve-water');
    connectLabPour(lab, stage, 'beaker', 'flask');
    tickLabGesture(lab, stage, 'transfer-to-flask', 0.5);
    expect(releaseLabGesture(lab, stage, 'transfer-to-flask')).toBe('short');
    for (let index = 0; index < 40; index += 1) tickLabGesture(lab, stage, 'transfer-to-flask', 0.08);
    expect(releaseLabGesture(lab, stage, 'transfer-to-flask')).toBe('ok');
  });

  it('同一对容器完成转移后，再配对会连接下一项洗涤操作', () => {
    placeLabTool(lab, stage, 'beaker');
    placeLabTool(lab, stage, 'flask');
    expect(connectLabPour(lab, stage, 'beaker', 'flask')).toBe('transfer-to-flask');
    for (let index = 0; index < 40; index += 1) tickLabGesture(lab, stage, 'transfer-to-flask', 0.08);
    expect(gestureRunState(lab, stage.id, 'transfer-to-flask').done).toBe(true);
    expect(connectLabPour(lab, stage, 'beaker', 'flask')).toBe('wash-beaker');
  });

  it('近刻度加水由你松手，最后用胶头滴管逐滴到刻度', () => {
    placeLabTool(lab, stage, 'flask');
    placeLabTool(lab, stage, 'dropper');
    tickLabGesture(lab, stage, 'fill-to-near', 1);
    expect(releaseLabGesture(lab, stage, 'fill-to-near')).toBe('ok');
    expect(gestureRunState(lab, stage.id, 'fill-to-near').transferred).toBeCloseTo(10);
    tickLabGesture(lab, stage, 'fill-to-near', 23.8);
    expect(releaseLabGesture(lab, stage, 'fill-to-near')).toBe('ok');
    let guard = 0;
    while (!dropLabGesture(lab, stage, 'dropper-to-line').done && guard < 600) guard += 1;
    expect(guard).toBeLessThan(600);
    selectLabTool(lab, stage.id, 'dropper');
    expect(render()).toContain('249.90 mL');
  });

  it('量取前容器保持为空，倒空体积等于实际量取体积', () => {
    const acidLab = CAPSTONE_LABS.find((item) => item.module === 'acids');
    const bufferStage = acidLab.stages.find((item) => item.id === 'eq-buffer');
    resetLabBench(acidLab.module);
    for (const tool of ['acid', 'pipette', 'naoh', 'buret', 'flask']) placeLabTool(acidLab, bufferStage, tool);
    expect(labLiquid(acidLab, bufferStage.id, 'pipette')).toBe(0);
    expect(labLiquid(acidLab, bufferStage.id, 'buret')).toBe(0);
    expect(labLiquid(acidLab, bufferStage.id, 'flask')).toBe(0);
    connectLabPour(acidLab, bufferStage, 'acid', 'pipette');
    for (let index = 0; index < 27; index += 1) tickLabGesture(acidLab, bufferStage, 'eq-buffer-measure-acid', 0.08);
    expect(releaseLabGesture(acidLab, bufferStage, 'eq-buffer-measure-acid')).toBe('ok');
    const measured = labLiquid(acidLab, bufferStage.id, 'pipette');
    expect(measured).toBeCloseTo(21.6);
    connectLabPour(acidLab, bufferStage, 'pipette', 'flask');
    let guard = 0;
    while (!gestureRunState(acidLab, bufferStage.id, 'eq-buffer-add-acid').done && guard < 40) {
      tickLabGesture(acidLab, bufferStage, 'eq-buffer-add-acid', 0.08);
      guard += 1;
    }
    expect(gestureRunState(acidLab, bufferStage.id, 'eq-buffer-add-acid').transferred).toBeCloseTo(measured);
    expect(labLiquid(acidLab, bufferStage.id, 'pipette')).toBe(0);
    expect(labLiquid(acidLab, bufferStage.id, 'flask')).toBeCloseTo(measured);
  });
  it('白醋容量瓶从空瓶开始，10 mL 原醋定容后只能移出 25 mL', () => {
    const acidLab = CAPSTONE_LABS.find((item) => item.module === 'acids');
    const sampleStage = acidLab.stages.find((item) => item.id === 'eq-sample');
    resetLabBench(acidLab.module);
    for (const tool of ['vinegar', 'pipette', 'flask', 'aliquot-pipette', 'conical', 'naoh', 'buret']) placeLabTool(acidLab, sampleStage, tool);
    expect(labLiquid(acidLab, sampleStage.id, 'flask')).toBe(0);
    connectLabPour(acidLab, sampleStage, 'vinegar', 'pipette');
    for (let index = 0; index < 21; index += 1) tickLabGesture(acidLab, sampleStage, 'eq-sample-measure-vinegar', 0.08);
    expect(releaseLabGesture(acidLab, sampleStage, 'eq-sample-measure-vinegar')).toBe('ok');
    expect(labLiquid(acidLab, sampleStage.id, 'pipette')).toBeCloseTo(10);
    connectLabPour(acidLab, sampleStage, 'pipette', 'flask');
    for (let index = 0; index < 21; index += 1) tickLabGesture(acidLab, sampleStage, 'eq-sample-pipette-vinegar', 0.08);
    expect(releaseLabGesture(acidLab, sampleStage, 'eq-sample-pipette-vinegar')).toBe('ok');
    expect(labLiquid(acidLab, sampleStage.id, 'flask')).toBeCloseTo(10);
    tickLabGesture(acidLab, sampleStage, 'eq-sample-dilute', 4.5);
    expect(releaseLabGesture(acidLab, sampleStage, 'eq-sample-dilute')).toBe('ok');
    expect(labLiquid(acidLab, sampleStage.id, 'flask')).toBeCloseTo(100);
    connectLabPour(acidLab, sampleStage, 'flask', 'aliquot-pipette');
    for (let index = 0; index < 27; index += 1) tickLabGesture(acidLab, sampleStage, 'eq-sample-fill-aliquot-pipette', 0.08);
    expect(releaseLabGesture(acidLab, sampleStage, 'eq-sample-fill-aliquot-pipette')).toBe('ok');
    connectLabPour(acidLab, sampleStage, 'aliquot-pipette', 'conical');
    for (let index = 0; index < 27; index += 1) tickLabGesture(acidLab, sampleStage, 'eq-sample-aliquot', 0.08);
    expect(releaseLabGesture(acidLab, sampleStage, 'eq-sample-aliquot')).toBe('ok');
    expect(labLiquid(acidLab, sampleStage.id, 'flask')).toBeCloseTo(75);
    expect(labLiquid(acidLab, sampleStage.id, 'conical')).toBeCloseTo(25);
    expect(getGesture(acidLab, sampleStage, 'eq-sample-titrate')).toMatchObject({ tintAt: 20.75, overAt: 21.25 });
  });
});

describe('物理手势：取药、搅拌、加热、摇匀、称量都要亲手做', () => {
  const lab = SOLUTIONS_CAPSTONE;
  const weighStage = lab.stages.find((item) => item.id === 'sol-weigh');
  const flaskStage = lab.stages.find((item) => item.id === 'sol-flask');
  const verifyStage = lab.stages.find((item) => item.id === 'sol-verify');

  beforeEach(() => resetLabBench(lab.module));

  it('称量先放称量纸才能归零', () => {
    expect(tareLab(lab, weighStage, 'check-level')).toBe(false);
    const placed = labPhysicalDrop(lab, weighStage, 'paper', 'balance');
    expect(placed.message).toContain('称量纸');
    expect(labAttached(lab, weighStage.id, 'paper')).toBe('balance');
    expect(tareLab(lab, weighStage, 'check-level')).toBe(true);
  });

  it('药匙空着不能放样，取一勺放一勺，三匙才算完', () => {
    const empty = labPhysicalDrop(lab, weighStage, 'spatula', 'beaker');
    expect(empty.opId).toBeUndefined();
    expect(empty.message).toContain('空的');
    labPhysicalDrop(lab, weighStage, 'spatula', 'bottle');
    expect(labPhysicalDrop(lab, weighStage, 'spatula', 'beaker').message).toContain('第 1 匙');
    labPhysicalDrop(lab, weighStage, 'spatula', 'bottle');
    labPhysicalDrop(lab, weighStage, 'spatula', 'beaker');
    labPhysicalDrop(lab, weighStage, 'spatula', 'bottle');
    const third = labPhysicalDrop(lab, weighStage, 'spatula', 'beaker');
    expect(third.opId).toBe('pour-sample');
  });

  it('把称量瓶放上天平，读数稳定才算称量完成', () => {
    const result = labPhysicalDrop(lab, weighStage, 'bottle', 'balance');
    expect(result.started).toBe(true);
    expect(labPhysicsActive(lab, weighStage)).toBe(true);
    tickLabPhysics(lab, weighStage, 1);
    expect(tickLabPhysics(lab, weighStage, 2)).toEqual(['weigh-bottle']);
    expect(labPhysicsActive(lab, weighStage)).toBe(false);
  });

  it('玻璃棒伸进烧杯后画圈，搅满圈数才完成；拿走玻璃棒就回到未就位', () => {
    labPhysicalDrop(lab, flaskStage, 'rod', 'beaker');
    expect(labMotionTarget(lab, flaskStage, 'beaker')).toEqual({ opId: 'dissolve-sample', kind: 'stir' });
    stirLabMotion(lab, flaskStage, 'dissolve-sample', Math.PI);
    expect(labMotionTarget(lab, flaskStage, 'beaker')).not.toBeNull();
    for (let index = 0; index < 9; index += 1) stirLabMotion(lab, flaskStage, 'dissolve-sample', Math.PI);
    expect(labMotionTarget(lab, flaskStage, 'beaker')).toBeNull();
    labDetach(lab, flaskStage.id, 'rod');
    expect(labAttached(lab, flaskStage.id, 'rod')).toBeNull();
  });

  it('换样品或参数后可以重新做同一物理动作', () => {
    labPhysicalDrop(lab, flaskStage, 'rod', 'beaker');
    for (let index = 0; index < 10; index += 1) stirLabMotion(lab, flaskStage, 'dissolve-sample', Math.PI);
    expect(labMotionTarget(lab, flaskStage, 'beaker')).toBeNull();
    resetLabStageGestures(lab, flaskStage);
    expect(gestureRunState(lab, flaskStage.id, 'dissolve-sample')).toMatchObject({ done: false, transferred: 0, held: 0, drops: 0 });
    expect(labMotionTarget(lab, flaskStage, 'beaker')).toEqual({ opId: 'dissolve-sample', kind: 'stir' });
  });

  it('修改参数保留已完成的重复工序，后续烘干不会重做初次烘干', () => {
    const redox = CAPSTONE_LABS.find((item) => item.module === 'redox');
    const stage = redox.stages.find((item) => item.id === 'rd-electrolysis');
    resetLabBench(redox.module);
    expect(labPhysicalDrop(redox, stage, 'cathode', 'oven').opId).toBe('rd-dry-cathode');
    resetLabStageGestures(redox, stage, 'rd-select-current');
    expect(gestureRunState(redox, stage.id, 'rd-dry-cathode').done).toBe(true);
    expect(labPhysicalDrop(redox, stage, 'cathode', 'oven').opId).toBe('rd-dry-final');
  });

  it('更换样品会重置其后的灼烧步骤，允许七种样品依次实测', () => {
    const stage = ATOMIC_CAPSTONE.stages.find((item) => item.id === 'at-flame');
    resetLabBench(ATOMIC_CAPSTONE.module);
    labPhysicalDrop(ATOMIC_CAPSTONE, stage, 'match', 'lamp');
    expect(labPhysicalDrop(ATOMIC_CAPSTONE, stage, 'lamp', 'loop').started).toBe(true);
    tickLabPhysics(ATOMIC_CAPSTONE, stage, 4);
    resetLabStageGestures(ATOMIC_CAPSTONE, stage, 'at-select-sample');
    expect(gestureRunState(ATOMIC_CAPSTONE, stage.id, 'at-clean-wire').done).toBe(false);
    expect(labPhysicalDrop(ATOMIC_CAPSTONE, stage, 'lamp', 'loop').started).toBe(true);
  });

  it('多瓶依次加液按本轮体积判断，不把前几瓶累计成过量', () => {
    const bonding = CAPSTONE_LABS.find((item) => item.module === 'bonding');
    const stage = bonding.stages.find((item) => item.id === 'bd-solubility');
    resetLabBench(bonding.module);
    for (let bottle = 0; bottle < 2; bottle += 1) {
      resetLabStageGestures(bonding, stage, 'bd-select-bottle');
      for (let index = 0; index < 15; index += 1) tickLabGesture(bonding, stage, 'bd-add-water', 0.08);
      expect(releaseLabGesture(bonding, stage, 'bd-add-water')).toBe('ok');
      expect(gestureRunState(bonding, stage.id, 'bd-add-water').over).toBe(false);
    }
  });

  it('没点火不能加热；火柴点灯、灯到位后随时间完成', () => {
    expect(labPhysicalDrop(lab, verifyStage, 'lamp', 'dish').started).toBeUndefined();
    labPhysicalDrop(lab, verifyStage, 'match', 'lamp');
    const result = labPhysicalDrop(lab, verifyStage, 'lamp', 'dish');
    expect(result.started).toBe(true);
    const done = tickLabPhysics(lab, verifyStage, 7);
    expect(done).toEqual(['evaporate-sample']);
  });

  it('摇匀靠一下一下颠倒，数满才算', () => {
    expect(shakeLabOp(lab, flaskStage, 'flask')).toBe('invert-mix');
    for (let index = 0; index < 9; index += 1) expect(shakeLabMotion(lab, flaskStage, 'invert-mix').done).toBe(false);
    expect(shakeLabMotion(lab, flaskStage, 'invert-mix').done).toBe(true);
    expect(shakeLabOp(lab, flaskStage, 'flask')).toBeNull();
  });

  it('砂纸按住来回擦，擦满下数才完成', () => {
    const redox = CAPSTONE_LABS.find((item) => item.module === 'redox');
    const stage = redox.stages.find((item) => item.id === 'rd-cell');
    resetLabBench(redox.module);
    labPhysicalDrop(redox, stage, 'sand', 'electrodes');
    expect(labMotionTarget(redox, stage, 'electrodes')).toEqual({ opId: 'rd-polish-electrodes', kind: 'rub' });
    for (let index = 0; index < 6; index += 1) rubLabMotion(redox, stage, 'rd-polish-electrodes', 70);
    expect(labMotionTarget(redox, stage, 'electrodes')).toBeNull();
  });

  it('仪器扫描点了开始自己走，走完才记录', () => {
    const stage = ATOMIC_CAPSTONE.stages.find((item) => item.id === 'at-spectrum');
    resetLabBench(ATOMIC_CAPSTONE.module);
    expect(startLabMeasure(ATOMIC_CAPSTONE, stage, 'at-calibrate-spectro')).toBe(true);
    expect(tickLabPhysics(ATOMIC_CAPSTONE, stage, 3)).toEqual(['at-calibrate-spectro']);
  });
});

describe('动态器材与台面存档', () => {
  const lab = SOLUTIONS_CAPSTONE;
  const module = moduleOf(lab, '溶液', 4);
  const stage = lab.stages.find((item) => item.id === 'sol-flask');
  const state = createCapstoneState(lab);
  const instrument = lab.instrument(state.values, state);

  beforeEach(() => resetLabBench(lab.module));

  it('半次倾倒后的摆放、选中、连接、液量和进度都能从 values 恢复', () => {
    placeLabTool(lab, stage, 'beaker');
    placeLabTool(lab, stage, 'flask');
    tickLabGesture(lab, stage, 'add-dissolve-water', 4);
    releaseLabGesture(lab, stage, 'add-dissolve-water');
    selectLabTool(lab, stage.id, 'beaker');
    connectLabPour(lab, stage, 'beaker', 'flask');
    tickLabGesture(lab, stage, 'transfer-to-flask', 1.2);
    state.values.labBenches = { [stage.id]: snapshotLabBench(lab, stage) };
    resetLabBench(lab.module);
    ensureLabBench(lab, stage, state);
    const restored = snapshotLabBench(lab, stage);
    expect(restored.selectedId).toBe('beaker');
    expect(restored.connections).toContain('transfer-to-flask');
    expect(restored.liquids.beaker).toBeLessThan(40);
    expect(restored.liquids.beaker).toBeGreaterThan(0);
    expect(restored.runs['transfer-to-flask'].transferred).toBeCloseTo(48);
    expect(renderLabBench(lab, module, stage, state, instrument)).toContain('data-lab-object="flask"');
  });

  it('器材按余量画液面，可倾倒器材都标出真实瓶口', () => {
    for (const kind of ['beaker', 'flask', 'volumetric', 'cylinder', 'buret', 'dropper', 'pipette', 'tube', 'bottle']) {
      const empty = labBenchGraphic(kind, {}, { ml: 0, capacity: 100 });
      const filled = labBenchGraphic(kind, {}, { ml: 50, capacity: 100, color: '#7ec8c0' });
      expect(empty).toContain('pour-spout');
      expect(filled).not.toBe(empty);
      expect(filled).toContain('#7ec8c0');
    }
  });

  it('需要定容加水的阶段，器材架自动有洗瓶', () => {
    const redox = CAPSTONE_LABS.find((item) => item.module === 'redox');
    const fillStage = redox.stages.find((item) => item.id === 'rd-vc');
    const tools = getStageApparatus(redox, fillStage);
    expect(tools.some((tool) => tool.id === 'wash')).toBe(true);
  });
});

describe('可重复逐滴操作', () => {
  beforeEach(() => resetLabBench(COORD_CAPSTONE.module));

  it('每一滴单独结算后仍能继续滴加，并保留真实累计液量', () => {
    const lab = COORD_CAPSTONE;
    const stage = lab.stages[0];
    const first = dropLabGesture(lab, stage, 'co-ammonia-drop');
    expect(first.done).toBe(true);
    expect(first.drops).toBe(1);
    const second = dropLabGesture(lab, stage, 'co-ammonia-drop');
    expect(second.done).toBe(true);
    expect(second.drops).toBe(1);
    expect(second.transferred).toBeCloseTo(0.05);
    expect(labLiquid(lab, stage.id, 'tube')).toBeCloseTo(0.1);
    expect(labLiquid(lab, stage.id, 'ammonia')).toBeCloseTo(99.9);
    const state = createCapstoneState(lab);
    const module = moduleOf(lab, '配位化合物', 14);
    placeLabTool(lab, stage, 'ammonia');
    selectLabTool(lab, stage.id, 'ammonia');
    const html = renderLabBench(lab, module, stage, state, lab.instrument(state.values, state));
    expect(html).toContain('data-lab-drop="co-ammonia-drop"');
    expect(html).not.toContain('data-lab-drop="co-ammonia-drop" disabled');
  });
});

describe('器材与手势覆盖', () => {
  it('每个通用台阶段都有真实器材表，每个操作只归属一件器材，且动作都有手势和所需工具', () => {
    const kinds = ['pour', 'fill', 'drop', 'record', 'tare', 'stir', 'rub', 'shake', 'scoop', 'heat', 'measure', 'use'];
    for (const lab of CAPSTONE_LABS) {
      lab.stages.forEach((stage, index) => {
        if (benchFor(lab, { activeStage: index }) !== 'lab') return;
        const tools = getStageApparatus(lab, stage);
        expect(tools.every((tool) => tool.id !== 'bench'), `${lab.module}/${stage.id} 缺器材表`).toBe(true);
        expect(new Set(tools.map((tool) => tool.id)).size).toBe(tools.length);
        const owned = tools.flatMap((tool) => tool.operations);
        for (const operation of stage.operations) {
          expect(owned.filter((id) => id === operation.id).length, `${lab.module}/${stage.id}/${operation.id}`).toBe(1);
        }
        const ids = new Set(tools.map((tool) => tool.id));
        for (const operation of stage.operations.filter((item) => item.type === 'action')) {
          const spec = getGesture(lab, stage, operation.id);
          expect(kinds, `${lab.module}/${stage.id}/${operation.id}`).toContain(spec.gesture);
          if (spec.tool) expect(ids.has(spec.tool), `${operation.id} tool ${spec.tool}`).toBe(true);
          if (spec.from) expect(ids.has(spec.from), `${operation.id} from`).toBe(true);
          if (spec.to) expect(ids.has(spec.to), `${operation.id} to`).toBe(true);
          if (spec.gesture === 'heat') {
            expect(ids.has('lamp'), `${operation.id} lamp`).toBe(true);
            expect(ids.has('match'), `${operation.id} match`).toBe(true);
          }
          if (spec.gesture === 'tare') expect(ids.has('paper'), `${operation.id} paper`).toBe(true);
        }
      });
    }
  });
});
