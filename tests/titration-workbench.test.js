import { describe, expect, it } from 'vitest';
import {
  applyTitrationOperation,
  createTitrationState,
  flaskAppearance,
  flaskPH,
  titrationComplete,
} from '../src/core/titrationWorkbench.js';
import { capstoneReducer, createCapstoneState, hydrateCapstoneState } from '../src/core/capstoneMachine.js';
import { getCapstoneLab } from '../src/data/capstones.js';

function run(values, operationId, payload = {}) {
  return applyTitrationOperation(values, operationId, payload).values;
}

function prepareGlassware() {
  let values = { titration: createTitrationState() };
  values = run(values, 'wb-add', { type: 'buret', x: 50, y: 4 });
  const buretId = values.titration.selectedId;
  values = run(values, 'wb-add', { type: 'pipette', x: 15, y: 12 });
  const pipetteId = values.titration.selectedId;
  values = run(values, 'wb-add', { type: 'flask', x: 50, y: 48 });
  const flaskId = values.titration.selectedId;
  return { values, buretId, pipetteId, flaskId };
}

function fillAndRead(values, buretId, rinse = 'naoh', removeBubble = true) {
  values = run(values, 'wb-rinse', { id: buretId, kind: rinse === 'naoh' ? 'solution' : 'water' });
  values = run(values, 'wb-pair', { source: 'naoh', target: buretId });
  values = run(values, 'wb-pour', { ml: 50 });
  if (removeBubble) values = run(values, 'wb-remove-bubble', { id: buretId });
  values = run(values, 'wb-read-initial', { id: buretId });
  return values;
}

function addAcidAndIndicator(values, pipetteId, flaskId, { indicator = 'phenolphthalein', adjust = true, drawMl = 25.4 } = {}) {
  values = run(values, 'wb-rinse', { id: pipetteId, kind: 'solution' });
  values = run(values, 'wb-pair', { source: 'acid', target: pipetteId });
  values = run(values, 'wb-pour', { ml: drawMl });
  if (adjust) values = run(values, 'wb-adjust-mark', { id: pipetteId });
  values = run(values, 'wb-transfer', { sourceId: pipetteId, targetId: flaskId });
  return run(values, 'wb-indicator', { reagent: indicator, targetId: flaskId });
}

describe('自由滴定台的仪器与液体状态', () => {
  it('规范实操取得 25.00 mL 酸和 20.00 mL 表观耗碱，并同步旧报告字段', () => {
    let { values, buretId, pipetteId, flaskId } = prepareGlassware();
    values = fillAndRead(values, buretId);
    values = addAcidAndIndicator(values, pipetteId, flaskId);
    expect(values.titration.initialReading).toBe(0);
    values = run(values, 'wb-dispense', { id: buretId, targetId: flaskId, ml: 20 });
    values = run(values, 'wb-read-final', { id: buretId });
    const flask = values.titration.objects.find((item) => item.id === flaskId);
    expect(flask.measuredAcidMl).toBe(25);
    expect(flask.contents.acidMmol).toBeCloseTo(2);
    expect(flask.contents.baseMmol).toBeCloseTo(2);
    expect(values.titration.finalReading).toBe(20);
    expect(values.eqDisplayedDeliveryMl).toBe(20);
    expect(values.eqAcidMeasuredByPipette).toBe(true);
    expect(values.eqPipetteRinsed).toBe(true);
    expect(values.eqPipetteAdjusted).toBe(true);
    expect(values.eqBubbleErrorApplied).toBe(false);
    expect(titrationComplete(values.titration)).toBe(true);
    expect(flaskAppearance(flask).label).toContain('浅粉色');
  });

  it('未排气泡时 0.35 mL 只增加读数，没有进入锥形瓶', () => {
    let { values, buretId, pipetteId, flaskId } = prepareGlassware();
    values = fillAndRead(values, buretId, 'naoh', false);
    values = addAcidAndIndicator(values, pipetteId, flaskId);
    values = run(values, 'wb-dispense', { id: buretId, targetId: flaskId, ml: 20 });
    const buret = values.titration.objects.find((item) => item.id === buretId);
    const flask = values.titration.objects.find((item) => item.id === flaskId);
    expect(buret.bubbleLoss).toBe(0.35);
    expect(flask.contents.ml).toBeCloseTo(45.65);
    expect(flask.contents.baseMmol).toBeCloseTo(1.965);
    expect(values.eqBubbleErrorApplied).toBe(true);
  });

  it('只用水润洗会稀释滴定剂，20.00 mL 时尚未到酚酞终点', () => {
    let { values, buretId, pipetteId, flaskId } = prepareGlassware();
    values = fillAndRead(values, buretId, 'water');
    values = addAcidAndIndicator(values, pipetteId, flaskId);
    values = run(values, 'wb-dispense', { id: buretId, targetId: flaskId, ml: 20 });
    const buret = values.titration.objects.find((item) => item.id === buretId);
    const flask = values.titration.objects.find((item) => item.id === flaskId);
    expect(buret.contents.baseMmol / buret.contents.ml).toBeCloseTo(0.096);
    expect(flask.contents.baseMmol).toBeCloseTo(1.92);
    expect(flaskPH(flask)).toBeLessThan(8.2);
    expect(flaskAppearance(flask).label).toContain('无色');
  });

  it('移液管不调液面就放液，不能记作 25.00 mL', () => {
    let { values, pipetteId, flaskId } = prepareGlassware();
    values = addAcidAndIndicator(values, pipetteId, flaskId, { adjust: false, drawMl: 26 });
    const flask = values.titration.objects.find((item) => item.id === flaskId);
    expect(flask.measuredAcidMl).toBe(26.5);
    expect(flask.contents.acidMmol).toBeCloseTo(26.5 * 0.08);
    expect(values.eqAcidMeasuredByPipette).toBe(false);
    expect(values.eqPipetteAdjusted).toBe(false);
  });

  it('量筒和锥形瓶误用待测液润洗会留下偏高标记', () => {
    let values = { titration: createTitrationState() };
    values = run(values, 'wb-add', { type: 'cylinder', x: 30, y: 60 });
    const cylinderId = values.titration.selectedId;
    values = run(values, 'wb-add', { type: 'flask', x: 55, y: 60 });
    const flaskId = values.titration.selectedId;
    values = run(values, 'wb-rinse', { id: cylinderId, kind: 'solution' });
    values = run(values, 'wb-pair', { source: 'acid', target: cylinderId });
    values = run(values, 'wb-pour', { ml: 25 });
    const cylinder = values.titration.objects.find((item) => item.id === cylinderId);
    expect(cylinder.contents.acidMmol).toBeCloseTo(25.5 * 0.08);
    expect(values.eqCylinderRinsedError).toBe(true);
    values = run(values, 'wb-rinse', { id: flaskId, kind: 'solution' });
    expect(values.eqFlaskRinsedError).toBe(true);
  });

  it('滴管可以从烧杯吸液再逐滴补加到量筒', () => {
    let values = { titration: createTitrationState() };
    values = run(values, 'wb-add', { type: 'beaker', x: 70, y: 60 });
    const beakerId = values.titration.selectedId;
    values = run(values, 'wb-add', { type: 'dropper', x: 60, y: 20 });
    const dropperId = values.titration.selectedId;
    values = run(values, 'wb-add', { type: 'cylinder', x: 30, y: 60 });
    const cylinderId = values.titration.selectedId;
    values = run(values, 'wb-pair', { source: 'acid', target: beakerId });
    values = run(values, 'wb-pour', { ml: 40 });
    values = run(values, 'wb-pair', { source: beakerId, target: dropperId });
    values = run(values, 'wb-pour', { ml: 1 });
    const dropper = values.titration.objects.find((item) => item.id === dropperId);
    expect(dropper.contents.ml).toBeCloseTo(1);
    values = run(values, 'wb-pair', { source: dropperId, target: cylinderId });
    for (let index = 0; index < 4; index += 1) values = run(values, 'wb-pour', { ml: 0.05 });
    const cylinder = values.titration.objects.find((item) => item.id === cylinderId);
    expect(cylinder.contents.ml).toBeCloseTo(0.2);
  });

  it('甲基橙会提前变黄，继续加碱则会真实滴过终点', () => {
    let early = prepareGlassware();
    early.values = fillAndRead(early.values, early.buretId);
    early.values = addAcidAndIndicator(early.values, early.pipetteId, early.flaskId, { indicator: 'methyl-orange' });
    early.values = run(early.values, 'wb-dispense', { id: early.buretId, targetId: early.flaskId, ml: 7 });
    const earlyFlask = early.values.titration.objects.find((item) => item.id === early.flaskId);
    expect(flaskAppearance(earlyFlask).label).toContain('黄色');
    expect(flaskAppearance(earlyFlask).label).not.toContain('无色');

    let over = prepareGlassware();
    over.values = fillAndRead(over.values, over.buretId);
    over.values = addAcidAndIndicator(over.values, over.pipetteId, over.flaskId);
    over.values = run(over.values, 'wb-dispense', { id: over.buretId, targetId: over.flaskId, ml: 22 });
    const overFlask = over.values.titration.objects.find((item) => item.id === over.flaskId);
    expect(flaskAppearance(overFlask).label).toContain('超过终点');
  });

  it('试剂整瓶上台，倾倒后瓶里余量同步减少', () => {
    let values = { titration: createTitrationState() };
    values = run(values, 'wb-add', { type: 'beaker', x: 70, y: 60 });
    const beakerId = values.titration.selectedId;
    values = run(values, 'wb-add', { type: 'bottle', reagent: 'naoh', x: 30, y: 10 });
    const bottleId = values.titration.selectedId;
    values = run(values, 'wb-pair', { source: bottleId, target: beakerId });
    values = run(values, 'wb-pour', { ml: 40 });
    const bottle = values.titration.objects.find((item) => item.id === bottleId);
    const beaker = values.titration.objects.find((item) => item.id === beakerId);
    expect(bottle.contents.ml).toBe(160);
    expect(beaker.contents.ml).toBe(41);
    expect(beaker.contents.baseMmol).toBeCloseTo(4);
  });

  it('没有配对就不能倒液，锥形瓶不在管下不能隔空滴加', () => {
    let { values, buretId, flaskId } = prepareGlassware();
    const before = values.titration.objects.find((item) => item.id === flaskId).contents.ml;
    expect(run(values, 'wb-pour', { ml: 5 }).titration.objects.find((item) => item.id === flaskId).contents.ml).toBe(before);
    values = fillAndRead(values, buretId);
    const volumeBefore = values.titration.objects.find((item) => item.id === flaskId).contents.ml;
    values = run(values, 'wb-move', { id: flaskId, x: 10, y: 60 });
    values = run(values, 'wb-dispense', { id: buretId, targetId: flaskId, ml: 1 });
    expect(values.titration.objects.find((item) => item.id === flaskId).contents.ml).toBe(volumeBefore);
  });
});

describe('自由滴定与综合实验状态、存档的连接', () => {
  it('wb-* 操作通过 capstoneReducer 写入实际数据并完成阶段', () => {
    const lab = getCapstoneLab('acids');
    let state = createCapstoneState(lab);
    const operate = (operationId, payload) => {
      state = capstoneReducer(state, {
        type: 'OPERATE', stageId: 'eq-titration', operationId, payload,
      }, lab);
    };
    operate('wb-add', { type: 'buret', x: 50, y: 4 });
    const buretId = state.values.titration.selectedId;
    operate('wb-add', { type: 'pipette', x: 15, y: 12 });
    const pipetteId = state.values.titration.selectedId;
    operate('wb-add', { type: 'flask', x: 50, y: 48 });
    const flaskId = state.values.titration.selectedId;
    operate('wb-rinse', { id: buretId, kind: 'solution' });
    operate('wb-pair', { source: 'naoh', target: buretId });
    operate('wb-pour', { ml: 50 });
    operate('wb-remove-bubble', { id: buretId });
    operate('wb-read-initial', { id: buretId });
    operate('wb-rinse', { id: pipetteId, kind: 'solution' });
    operate('wb-pair', { source: 'acid', target: pipetteId });
    operate('wb-pour', { ml: 25.4 });
    operate('wb-adjust-mark', { id: pipetteId });
    operate('wb-transfer', { sourceId: pipetteId, targetId: flaskId });
    operate('wb-indicator', { reagent: 'phenolphthalein', targetId: flaskId });
    operate('wb-dispense', { id: buretId, targetId: flaskId, ml: 20 });
    operate('wb-read-final', { id: buretId });
    state = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'eq-titration' }, lab);
    expect(state.completedStages).toContain('eq-titration');
    expect(state.values.eqDisplayedDeliveryMl).toBe(20);
    expect(hydrateCapstoneState(lab, JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it('旧存档没有 titration 字段时保留空实验台并能重新开始', () => {
    const lab = getCapstoneLab('acids');
    const initial = createCapstoneState(lab);
    const legacy = { ...initial, values: { ...initial.values, titration: undefined } };
    delete legacy.values.titration;
    const restored = hydrateCapstoneState(lab, legacy);
    expect(restored.values.titration).toEqual(createTitrationState());
    const next = capstoneReducer(restored, {
      type: 'OPERATE', stageId: 'eq-titration', operationId: 'wb-add', payload: { type: 'flask' },
    }, lab);
    expect(next.values.titration.objects).toHaveLength(1);
  });
});
