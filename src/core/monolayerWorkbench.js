const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const clone = (value) => JSON.parse(JSON.stringify(value));
const round = (value, digits = 4) => Number(value.toFixed(digits));

/** 台面上已经站着别的东西时，把新器材顺次挪开，避免两件仪器叠在同一处。 */
function freeSpot(state, x, y) {
  let px = clamp(x, 3, 87);
  let py = clamp(y, 2, 76);
  let guard = 0;
  while (state.objects.some((item) => Math.abs(item.x - px) < 10 && Math.abs(item.y - py) < 9) && guard < 14) {
    px = clamp(px + 5, 3, 87);
    py = clamp(py + 4, 2, 76);
    guard += 1;
  }
  return { x: px, y: py };
}

/** 真实物理参数：仅后台铺膜模拟使用，学生拿到的是滴数、直径和溶液标签浓度。 */
export const DROP_ML = 0.020;
export const SOLUTION_CONCENTRATION = 6.0e-5;
export const ACID_DENSITY = 0.85;
export const MOLAR_MASS = 284.5;
export const MOLECULE_SECTION = 2.2e-15;
export const MOLECULE_LENGTH_CM = 2.5e-7;
export const TRAY_DIAMETER_CM = 20.0;
export const TRAY_MIN_WATER_ML = 250;

export const MONOLAYER_INSTRUMENTS = {
  tray: { name: '圆形水槽（内径约 20 cm）', short: '水槽', capacity: 400, defaultX: 46, defaultY: 42 },
  cylinder: { name: '10 mL 量筒', short: '量筒', capacity: 10, defaultX: 18, defaultY: 56 },
  beaker: { name: '150 mL 烧杯（中转液体用）', short: '烧杯', capacity: 150, defaultX: 64, defaultY: 62 },
  waste: { name: '1000 mL 废液缸', short: '废液缸', capacity: 1000, defaultX: 84, defaultY: 60 },
  dropper: { name: '胶头滴管', short: '滴管', capacity: 2, defaultX: 72, defaultY: 14 },
};

/** 试剂瓶：不进仪器架，由试剂架"整瓶搬上台"生成；瓶里的液体会越倒越少。 */
export const BOTTLE_INSTRUMENT = { name: '试剂瓶', short: '试剂瓶', capacity: 500, defaultX: 30, defaultY: 18 };

export const MONOLAYER_REAGENTS = {
  stearic: { name: '硬脂酸—酒精稀溶液 6.0×10⁻⁵ g/mL', short: '硬脂酸溶液', color: '#dce8c6' },
  water: { name: '蒸馏水', short: '蒸馏水', color: '#a8d4e4' },
  powder: { name: '滑石粉（显膜边界用）', short: '滑石粉', color: '#ece7db' },
};

/** 仪器/瓶子统一取名：瓶子按装的试剂叫"硬脂酸溶液瓶""蒸馏水瓶"。 */
export function instrumentDefinition(object) {
  if (!object) return BOTTLE_INSTRUMENT;
  if (object.type === 'bottle') {
    const reagent = MONOLAYER_REAGENTS[object.reagent] ?? MONOLAYER_REAGENTS.water;
    return { ...BOTTLE_INSTRUMENT, name: `${reagent.name}（整瓶）`, short: `${reagent.short}瓶` };
  }
  return MONOLAYER_INSTRUMENTS[object.type] ?? BOTTLE_INSTRUMENT;
}

const PER_DROP_COVERAGE = (DROP_ML * SOLUTION_CONCENTRATION / ACID_DENSITY)
  / (Math.PI * (TRAY_DIAMETER_CM / 2) ** 2 * MOLECULE_LENGTH_CM);

export function createMonolayerState() {
  return {
    objects: [], selectedId: null, nextId: 1, pair: null,
    diameterCm: null, diameterReadingError: false,
    calibDrops: 0, calibrationVolume: null, calibrationReadingError: false,
    dropVolume: null, calibrated: false,
    powderDoses: 0, powderBlock: false,
    totalDrops: 0, spreadDrops: 0, overshootDrops: 0, coverage: 0,
    lowWaterAttempts: 0, recorded: false, filmRuns: 0, filmHistory: [],
  };
}

function migrateObject(item) {
  const definition = item.type === 'bottle' ? BOTTLE_INSTRUMENT : MONOLAYER_INSTRUMENTS[item.type];
  const contents = item.contents ?? {};
  return {
    ...item,
    capacity: Number.isFinite(item.capacity) ? item.capacity : definition?.capacity ?? 100,
    x: Number.isFinite(item.x) ? item.x : definition?.defaultX ?? 50,
    y: Number.isFinite(item.y) ? item.y : definition?.defaultY ?? 50,
    contents: {
      ml: Number.isFinite(contents.ml) ? contents.ml : 0,
      ...(contents.reagent ?? item.reagent ? { reagent: contents.reagent ?? item.reagent } : {}),
    },
    rinse: item.rinse ?? 'none',
  };
}

function ensureState(values) {
  if (!(values.mono && Array.isArray(values.mono.objects))) return createMonolayerState();
  return { ...createMonolayerState(), ...values.mono, objects: values.mono.objects.map(migrateObject) };
}

/** 渲染前把旧存档里的器材补全，避免缺字段画出 NaN 坐标。 */
export function sanitizeMono(mono) {
  return ensureState({ mono });
}

function makeObject(type, id, x, y, reagent = null) {
  return {
    id, type, x, y,
    ...(reagent ? { reagent } : {}),
    capacity: type === 'bottle' ? BOTTLE_INSTRUMENT.capacity : MONOLAYER_INSTRUMENTS[type].capacity,
    contents: { ml: type === 'bottle' ? BOTTLE_INSTRUMENT.capacity : 0, ...(reagent ? { reagent } : {}) },
    rinse: 'none',
  };
}

function getObject(state, id) {
  return state.objects.find((item) => item.id === id);
}

function primaryObject(state, type) {
  return state.objects.find((item) => item.type === type);
}

function replaceObject(state, nextObject) {
  return { ...state, objects: state.objects.map((item) => item.id === nextObject.id ? nextObject : item) };
}

function clearPairFor(state, id) {
  if (!state.pair || (state.pair.source !== id && state.pair.target !== id)) return state;
  return { ...state, pair: null };
}

function outcome(values, mono, message) {
  return { values: { ...values, mono }, message };
}

function unchanged(values, message) {
  return { values, message };
}

export function trayAreaCm2(mono) {
  const diameter = mono?.diameterCm ?? TRAY_DIAMETER_CM;
  return Math.PI * (diameter / 2) ** 2;
}

/** 由学生实际取得的数据（滴数、校准滴体积、量得的直径）反推膜厚与 Nₐ。 */
export function monolayerResults(mono) {
  const state = mono && Number.isFinite(mono.coverage) ? mono : createMonolayerState();
  const dropVolume = state.calibrated ? state.dropVolume : null;
  const area = state.diameterCm ? trayAreaCm2(state) : null;
  if (!dropVolume || !area || state.totalDrops <= 0) {
    return { dropVolume, area, acidVolumeCm3: null, thicknessNm: null, avogadro: null };
  }
  const acidVolumeCm3 = state.totalDrops * dropVolume * SOLUTION_CONCENTRATION / ACID_DENSITY;
  const thicknessCm = acidVolumeCm3 / area;
  return {
    dropVolume, area, acidVolumeCm3,
    thicknessNm: thicknessCm * 1e7,
    avogadro: MOLAR_MASS / (ACID_DENSITY * MOLECULE_SECTION * thicknessCm),
  };
}

export function filmVisible(mono) {
  return mono.powderDoses >= 1;
}

export function monoPrimaryError(mono) {
  const state = mono ?? createMonolayerState();
  if (!state.calibrated) return 'uncalibrated';
  if (state.powderBlock) return 'powder-block';
  if (state.overshootDrops > 0) return 'overshoot';
  if (state.powderDoses === 0 && state.totalDrops > 0) return 'no-powder';
  if (state.diameterReadingError || state.calibrationReadingError) return 'reading-error';
  return 'none';
}

export function calibrationComplete(mono) {
  const state = ensureState({ mono });
  return Boolean(state.calibrated && Number.isFinite(state.dropVolume));
}

export function prepareComplete(mono) {
  const state = ensureState({ mono });
  const tray = state.objects.find((item) => item.type === 'tray');
  return Boolean(Number.isFinite(state.diameterCm) && tray && tray.contents.ml >= TRAY_MIN_WATER_ML && state.powderDoses >= 1);
}

export function filmComplete(mono) {
  const state = ensureState({ mono });
  return Boolean(state.recorded && state.totalDrops > 0 && Number.isFinite(state.diameterCm));
}

export function repeatComplete(mono) {
  const state = ensureState({ mono });
  return Boolean(state.filmRuns >= 2 && state.recorded);
}

export function applyMonolayerOperation(values, operationId, payload = {}) {
  const current = ensureState(values);
  let state = clone(current);
  const id = payload.id ?? payload.targetId ?? state.selectedId;
  const object = getObject(state, id);

  if (operationId === 'ml-select') {
    if (!object) return unchanged(values, '先点选实验台上的仪器。');
    state.selectedId = id;
    return outcome(values, state, `已选中${instrumentDefinition(object).name}。`);
  }

  if (operationId === 'ml-add') {
    const type = payload.type;
    if (type === 'bottle') {
      const reagent = ['stearic', 'water'].includes(payload.reagent) ? payload.reagent : null;
      if (!reagent) return unchanged(values, '只有硬脂酸溶液和蒸馏水是整瓶取用的。');
      const spot = freeSpot(state, Number(payload.x) || BOTTLE_INSTRUMENT.defaultX, Number(payload.y) || BOTTLE_INSTRUMENT.defaultY);
      const objectId = `bottle-${state.nextId}`;
      state.nextId += 1;
      state.objects.push(makeObject('bottle', objectId, spot.x, spot.y, reagent));
      state.selectedId = objectId;
      return outcome(values, state, `把整瓶${MONOLAYER_REAGENTS[reagent].name}搬上了实验台。瓶里的液体会越倒越少。`);
    }
    const definition = MONOLAYER_INSTRUMENTS[type];
    if (!definition) return unchanged(values, '这件仪器不在本实验仪器架上。');
    if (state.objects.some((item) => item.type === type)) {
      return unchanged(values, `台面上已经有${definition.short}了，同一件器材只放一件，先用它再做别的。`);
    }
    const objectId = `${type}-${state.nextId}`;
    state.nextId += 1;
    const spot = freeSpot(state, Number(payload.x) || definition.defaultX, Number(payload.y) || definition.defaultY);
    state.objects.push(makeObject(type, objectId, spot.x, spot.y));
    state.selectedId = objectId;
    return outcome(values, state, `从仪器架取下${definition.name}，已放到实验台。`);
  }

  if (operationId === 'ml-move') {
    if (!object) return unchanged(values, '没有找到要移动的仪器。');
    state = replaceObject(state, { ...object, x: clamp(Number(payload.x) || object.x, 3, 87), y: clamp(Number(payload.y) || object.y, 2, 76) });
    state.selectedId = id;
    return outcome(values, state, `已移动${instrumentDefinition(object).short}。`);
  }

  if (operationId === 'ml-remove') {
    if (!object) return unchanged(values, '没有找到要收回的仪器。');
    state.objects = state.objects.filter((item) => item.id !== id);
    state.selectedId = null;
    state = clearPairFor(state, id);
    return outcome(values, state, `已把${instrumentDefinition(object).short}收回仪器架。`);
  }

  if (operationId === 'ml-pair') {
    const source = payload.source ?? null;
    const target = payload.target ?? null;
    if (source === null || source === 'clear') {
      state.pair = null;
      return outcome(values, state, '已放下手中的试剂／取消配对。');
    }
    if (source === 'powder') return unchanged(values, '滑石粉不用配对：把粉盒拖到水槽上薄撒。');
    if (!getObject(state, source)) return unchanged(values, '先把试剂瓶或容器搬上台，再选作倾倒来源。');
    if (target !== null && !getObject(state, target)) return unchanged(values, '目标容器不在实验台上。');
    if (target !== null && target === source) return unchanged(values, '不能倒回它自己。');
    state.pair = { source, target };
    const sourceName = MONOLAYER_REAGENTS[source]?.short ?? instrumentDefinition(getObject(state, source))?.short ?? source;
    if (target === null) return outcome(values, state, `拿起${sourceName}；点一下台面上的目标容器完成配对。`);
    const targetName = instrumentDefinition(getObject(state, target)).short;
    return outcome(values, state, `配对：${sourceName} → ${targetName}。在右侧按住倾倒或逐滴滴加。`);
  }

  if (operationId === 'ml-pour') {
    const pair = state.pair;
    const sourceKey = payload.source ?? pair?.source;
    const targetId = payload.targetId ?? pair?.target;
    const target = getObject(state, targetId);
    if (!sourceKey || !target) return unchanged(values, '先配好"从哪倒到哪"，再倒液。');
    const sourceObject = getObject(state, sourceKey);
    if (!sourceObject) return unchanged(values, '试剂不能凭空倒出来：先把整瓶试剂或源容器搬上台。');
    if (sourceObject.type === 'dropper') return unchanged(values, '滴管里的液体要一滴一滴数着加：配对后用"逐滴滴加"，不要整管倒。');
    if (target.type === 'tray' && state.recorded) {
      return unchanged(values, '这一槽水已经记过数据了：先把水槽里的水倒进废液缸，再重新加水，否则新的一组会挂在旧记录上。');
    }
    const requested = clamp(Number(payload.ml) || 0.2, 0.01, 400);
    const reagentTag = sourceObject.contents.reagent ?? sourceObject.reagent ?? null;
    const targetReagent = target.contents.reagent ?? null;
    if (reagentTag && targetReagent && target.contents.ml > 0.01 && reagentTag !== targetReagent) {
      return unchanged(values, `${instrumentDefinition(target).short}里还有${MONOLAYER_REAGENTS[targetReagent]?.short ?? '别的液体'}，先把里面倒空再用，别把两种液体混在一起。`);
    }
    const room = target.capacity - target.contents.ml;
    const available = sourceObject.contents.ml;
    const delivered = Math.min(requested, room, available);
    if (delivered <= 0) {
      if (room <= 0) return unchanged(values, `${instrumentDefinition(target).short}已经装满到 ${target.capacity} mL。`);
      return unchanged(values, `${instrumentDefinition(sourceObject).short}倒空了，里面没有液体了。`);
    }
    const filled = { ...target, contents: { ml: round(target.contents.ml + delivered, 2), ...(reagentTag ? { reagent: reagentTag } : {}) } };
    state = replaceObject(state, filled);
    if (sourceObject) {
      const drained = { ...sourceObject, contents: { ...sourceObject.contents, ml: round(sourceObject.contents.ml - delivered, 2) } };
      state = replaceObject(state, drained);
      if (sourceObject.type === 'tray' && target.type === 'waste' && drained.contents.ml <= 0.01) {
        state.powderDoses = 0;
        state.powderBlock = false;
        state.totalDrops = 0;
        state.spreadDrops = 0;
        state.overshootDrops = 0;
        state.coverage = 0;
        state.recorded = false;
      }
    }
    const note = target.type === 'tray'
      ? (filled.contents.ml < TRAY_MIN_WATER_ML ? `水面还没过槽底刻度线（需约 ${TRAY_MIN_WATER_ML} mL），膜铺不开。` : '水面已足够铺膜。')
      : '';
    const wasteNote = sourceObject.type === 'tray' && target.type === 'waste'
      ? (sourceObject.contents.ml - delivered > 0.01
        ? `水槽里还剩 ${(sourceObject.contents.ml - delivered).toFixed(0)} mL，没倒净就还算同一组：倒空后再加水。`
        : '水槽已倒空，可以重新加水做下一组。')
      : '';
    const leftNote = `${instrumentDefinition(sourceObject).short}里还剩 ${Math.max(0, sourceObject.contents.ml - delivered).toFixed(0)} mL。`;
    return outcome(values, state, `倒入 ${round(delivered, 2)} mL；${instrumentDefinition(target).short}内现 ${filled.contents.ml.toFixed(target.type === 'cylinder' ? 1 : 0)} mL。${leftNote}${note}${wasteNote}`);
  }

  if (operationId === 'ml-drops') {
    const pair = state.pair;
    const dropper = getObject(state, pair?.source);
    const target = getObject(state, pair?.target ?? payload.targetId);
    if (!dropper || dropper.type !== 'dropper') return unchanged(values, '先把滴管配对到量筒或水槽上，再逐滴滴加。');
    if (!target || !['cylinder', 'tray'].includes(target.type)) return unchanged(values, '滴管要对着量筒（校准）或水槽（铺膜）滴。');
    if (dropper.contents.ml < DROP_ML - 1e-9) return unchanged(values, '滴管空了：把它和硬脂酸溶液配对，按住吸液。');
    const dropperReagent = dropper.contents.reagent ?? null;
    if (dropperReagent !== 'stearic') {
      return unchanged(values, dropperReagent === 'water'
        ? '滴管里装的是蒸馏水。往水面上滴清水铺不出膜——换成硬脂酸溶液重新吸液。'
        : '滴管里不是硬脂酸溶液。先把它和硬脂酸溶液瓶配对、按住吸液，再逐滴滴加。');
    }
    const requested = clamp(Math.round(Number(payload.count) || 1), 1, 400);
    const available = Math.floor((dropper.contents.ml + 1e-9) / DROP_ML);
    const count = Math.min(requested, available);
    if (target.type === 'cylinder') {
      const volume = round(count * DROP_ML, 3);
      const nextMl = round(Math.min(target.capacity, target.contents.ml + volume), 3);
      state = replaceObject(state, { ...target, contents: { ml: nextMl } });
      state = replaceObject(state, { ...dropper, contents: { ...dropper.contents, ml: round(dropper.contents.ml - volume, 3) } });
      state.calibDrops += count;
      return outcome(values, state, `向量筒滴入 ${count} 滴（${volume.toFixed(2)} mL），累计 ${state.calibDrops} 滴、量筒 ${nextMl.toFixed(2)} mL。凑够约 1 mL 就可以做校准。`);
    }
    const tray = target;
    if (tray.contents.ml < TRAY_MIN_WATER_ML) {
      state.lowWaterAttempts += 1;
      return outcome(values, state, '水槽里的水不够，液滴落在槽底铺不成膜。先加水到约 250 mL 以上。');
    }
    const efficiency = state.powderBlock ? 0.88 : 1;
    let spread = 0;
    let over = 0;
    let coverage = state.coverage;
    for (let index = 0; index < count; index += 1) {
      if (coverage < 1) {
        coverage = Math.min(1, coverage + PER_DROP_COVERAGE * efficiency);
        spread += 1;
      } else {
        over += 1;
      }
    }
    state = replaceObject(state, { ...dropper, contents: { ...dropper.contents, ml: round(dropper.contents.ml - count * DROP_ML, 3) } });
    state.totalDrops += count;
    state.spreadDrops += spread;
    state.overshootDrops += over;
    state.coverage = coverage;
    const visible = filmVisible(state);
    let message = `向水面滴入 ${count} 滴，累计 ${state.totalDrops} 滴。`;
    if (over > 0) message += `膜已铺满，多出的 ${over} 滴缩成透镜状油滴浮在膜上——它们不该计入铺膜滴数。`;
    else if (coverage >= 1) message += visible ? '膜恰好铺满整个水面：立即停止并记录滴数。' : '水面看起来没有明显变化，但你已经滴了不少——没有滑石粉就看不到膜边界。';
    else message += visible ? `膜铺到水面的 ${(coverage * 100).toFixed(1)}%。` : '没有滑石粉，看不出膜铺到了哪里。';
    return outcome(values, state, message);
  }

  if (operationId === 'ml-sprinkle') {
    const tray = getObject(state, payload.targetId ?? state.selectedId) ?? primaryObject(state, 'tray');
    if (!tray || tray.type !== 'tray') return unchanged(values, '滑石粉要撒在水槽的水面上。');
    if (tray.contents.ml < TRAY_MIN_WATER_ML) return unchanged(values, `水槽里只有 ${Math.round(tray.contents.ml)} mL 水，粉撒下去只贴在槽底。先加水到 ${TRAY_MIN_WATER_ML} mL 以上。`);
    state.powderDoses += 1;
    state = replaceObject(state, tray);
    if (state.powderDoses === 1) return outcome(values, state, '轻轻撒上一层滑石粉：膜推开粉末的边界清晰可见。');
    state.powderBlock = true;
    return outcome(values, state, `又撒了第 ${state.powderDoses} 次粉：粉层太厚会阻碍膜铺展，铺满需要的滴数会偏多。`);
  }

  if (operationId === 'ml-measure-diameter') {
    const tray = object?.type === 'tray' ? object : primaryObject(state, 'tray');
    if (!tray) return unchanged(values, '先把水槽放到实验台上。');
    const reading = Number(payload.reading);
    if (!Number.isFinite(reading) || reading < 10 || reading > 30) return unchanged(values, '先沿水槽直径放好直尺，再填写你读到的内径（10–30 cm）。');
    state.diameterCm = round(reading, 2);
    state.diameterReadingError = Math.abs(reading - TRAY_DIAMETER_CM) > 0.1;
    return outcome(values, state, `你记录了水槽内径 ${reading.toFixed(1)} cm，水面面积 A = πr² ≈ ${trayAreaCm2(state).toFixed(1)} cm²。${state.diameterReadingError ? '这个读数与水槽直尺刻度不一致，后续结果会照实保留偏差。' : ''}`);
  }

  if (operationId === 'ml-calibrate') {
    const cylinder = primaryObject(state, 'cylinder');
    if (!cylinder || state.calibDrops <= 0) return unchanged(values, '先向量筒里数着滴入溶液，再做校准。');
    if (state.calibDrops < 20) return unchanged(values, `才滴了 ${state.calibDrops} 滴，体积太小读数不可靠。继续滴到量筒约 1 mL。`);
    const reading = Number(payload.reading);
    if (!Number.isFinite(reading) || reading <= 0 || reading > cylinder.capacity) return unchanged(values, '平视量筒弯月面，填写这组滴液的实际体积读数。');
    state.calibrationVolume = round(reading, 3);
    state.calibrationReadingError = Math.abs(reading - cylinder.contents.ml) > 0.05;
    state.dropVolume = round(reading / state.calibDrops, 5);
    state.calibrated = true;
    const reliable = reading >= 0.8 ? '' : '（校准体积偏小，滴体积的可靠度打了折扣）';
    return outcome(values, state, `校准完成：你记录 ${state.calibDrops} 滴共 ${reading.toFixed(2)} mL，每滴 ${(state.dropVolume * 1000).toFixed(1)} μL（${state.dropVolume.toFixed(4)} mL）${reliable}。${state.calibrationReadingError ? '读数与量筒液面不一致，这个偏差会进入 Nₐ。' : ''}`);
  }

  if (operationId === 'ml-record') {
    if (state.totalDrops <= 0) return unchanged(values, '还没有向水面滴加溶液。');
    if (state.recorded) return unchanged(values, '这一槽已经记录过了；倒入废液缸换水后再做下一组。');
    if (state.coverage < 1) {
      return unchanged(values, `膜还没铺满（当前 ${(state.coverage * 100).toFixed(1)}%）。这时记下的滴数偏小、算出的 Nₐ 会偏大，继续滴到粉圈不再扩大再记录。`);
    }
    state.recorded = true;
    state.filmRuns += 1;
    state.filmHistory = [...state.filmHistory, {
      totalDrops: state.totalDrops,
      spreadDrops: state.spreadDrops,
      overshootDrops: state.overshootDrops,
      diameterCm: state.diameterCm,
      dropVolume: state.dropVolume,
    }];
    const results = monolayerResults(state);
    const detail = results.avogadro
      ? `按你的数据：膜厚 ${results.thicknessNm.toFixed(3)} nm，Nₐ ≈ ${(results.avogadro / 1e23).toFixed(3)}×10²³ mol⁻¹。`
      : '还缺校准滴体积或水槽直径，先在阶段 1 补齐。';
    return outcome(values, state, `记录铺膜数据：共 ${state.totalDrops} 滴，其中 ${state.spreadDrops} 滴铺展、${state.overshootDrops} 滴在铺满后多加。${detail}`);
  }

  if (operationId === 'ml-empty') {
    const waste = object?.type === 'waste' ? object : primaryObject(state, 'waste');
    if (!waste) return unchanged(values, '实验台上还没有废液缸，先把废液缸放上台面。');
    if (waste.contents.ml < 0.01) return unchanged(values, '废液缸是空的，不用倒。');
    const dumped = waste.contents.ml;
    state = replaceObject(state, { ...waste, contents: { ...waste.contents, ml: 0 } });
    state.selectedId = waste.id;
    return outcome(values, state, `把废液缸里的 ${dumped.toFixed(0)} mL 废液倒进回收桶，缸已清空，可以继续接下一组。`);
  }

  return unchanged(values, '这个实验台操作尚未定义。');
}
