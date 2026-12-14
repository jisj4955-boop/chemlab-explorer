const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const clone = (value) => JSON.parse(JSON.stringify(value));
const round = (value, digits = 4) => Number(value.toFixed(digits));
const PKA = 4.76;
const KA = 10 ** -PKA;
const ACID_CONCENTRATION = 0.0800;
const NOMINAL_BASE_CONCENTRATION = 0.1000;
const PIPETTE_MARK = 25;

export const TITRATION_INSTRUMENTS = {
  buret: { name: '50 mL 滴定管', short: '滴定管', capacity: 50, defaultX: 50, defaultY: 4 },
  pipette: { name: '25.00 mL 移液管', short: '移液管', capacity: 30, defaultX: 18, defaultY: 14 },
  cylinder: { name: '50 mL 量筒', short: '量筒', capacity: 50, defaultX: 32, defaultY: 58 },
  flask: { name: '250 mL 锥形瓶', short: '锥形瓶', capacity: 250, defaultX: 52, defaultY: 65 },
  beaker: { name: '100 mL 烧杯', short: '烧杯', capacity: 100, defaultX: 76, defaultY: 62 },
  dropper: { name: '胶头滴管', short: '滴管', capacity: 1, defaultX: 66, defaultY: 16 },
  bottle: { name: '试剂瓶', short: '试剂瓶', capacity: 200, defaultX: 24, defaultY: 12 },
};

export const TITRATION_REAGENTS = {
  naoh: { name: '0.1000 mol/L NaOH', short: 'NaOH', color: '#76bdb7' },
  acid: { name: '未知醋酸', short: '未知酸', color: '#b9dcd4' },
  water: { name: '蒸馏水', short: '蒸馏水', color: '#a8d4e4' },
  phenolphthalein: { name: '酚酞', short: '酚酞', color: '#dc7ea6' },
  'methyl-orange': { name: '甲基橙', short: '甲基橙', color: '#e6a15d' },
};

const INDICATORS = ['phenolphthalein', 'methyl-orange'];

/** 架上下来的仪器默认"刚洗过"：内壁挂水膜；量筒和滴管按干燥发放。润洗液膜略多于水膜，体现润洗换手液。 */
const SHELF_FILM = { buret: 2, pipette: 0.5, cylinder: 0, flask: 1, beaker: 1, dropper: 0 };
const RINSE_FILM = { buret: 2, pipette: 0.5, cylinder: 0.5, flask: 1, beaker: 1, dropper: 0.2 };

function emptyContents() {
  return { ml: 0, acidMmol: 0, baseMmol: 0, indicator: null };
}

function waterFilm(type) {
  return { ...emptyContents(), ml: SHELF_FILM[type] ?? 0 };
}

function rinseContents(type, solution) {
  const film = RINSE_FILM[type] ?? 0.5;
  return {
    ml: film,
    acidMmol: solution === 'acid' ? film * ACID_CONCENTRATION : 0,
    baseMmol: solution === 'naoh' ? film * NOMINAL_BASE_CONCENTRATION : 0,
    indicator: null,
  };
}

function makeObject(type, id, x, y, reagent = null) {
  return {
    id, type, x, y, capacity: TITRATION_INSTRUMENTS[type].capacity,
    ...(reagent ? { reagent } : {}),
    contents: type === 'bottle' ? stockContents(reagent, TITRATION_INSTRUMENTS[type].capacity) : waterFilm(type),
    rinse: type === 'bottle' || type === 'cylinder' || type === 'dropper' ? 'none' : 'water',
    adjusted: false, bubble: type === 'buret', bubbleRemoved: false, bubbleLoss: 0,
    measuredAcidMl: 0,
  };
}

export function createTitrationState() {
  return { objects: [], selectedId: null, nextId: 1, initialReading: null, finalReading: null, dispenses: [], pair: null };
}

function migrateObject(item) {
  const definition = TITRATION_INSTRUMENTS[item.type];
  const contents = item.contents ?? {};
  const volume = Number.isFinite(contents.ml) ? contents.ml : Number(item.volume) || 0;
  return {
    ...item,
    capacity: Number.isFinite(item.capacity) ? item.capacity : definition?.capacity ?? 100,
    x: Number.isFinite(item.x) ? item.x : definition?.defaultX ?? 50,
    y: Number.isFinite(item.y) ? item.y : definition?.defaultY ?? 50,
    contents: {
      ml: volume,
      acidMmol: Number(contents.acidMmol) || (Number(contents.acidMl) || 0) * ACID_CONCENTRATION,
      baseMmol: Number(contents.baseMmol) || 0,
      indicator: contents.indicator ?? null,
    },
    adjusted: Boolean(item.adjusted),
    rinse: item.rinse ?? (item.type === 'cylinder' || item.type === 'dropper' ? 'none' : 'water'),
    bubble: Boolean(item.bubble) && !item.bubbleRemoved,
    bubbleRemoved: Boolean(item.bubbleRemoved),
    bubbleLoss: Number(item.bubbleLoss) || 0,
    measuredAcidMl: Number(item.measuredAcidMl) || 0,
  };
}

function ensureState(values) {
  if (!(values.titration && Array.isArray(values.titration.objects))) return createTitrationState();
  const saved = values.titration;
  return {
    ...createTitrationState(),
    ...saved,
    pair: saved.pair ?? null,
    objects: saved.objects.map(migrateObject),
  };
}

/** 渲染前把旧存档里的器材补全，避免缺字段画出 NaN 坐标。 */
export function sanitizeTitration(titration) {
  return ensureState({ titration });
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

function resetReadings(state) {
  return { ...state, initialReading: null, finalReading: null };
}

function clearPairFor(state, id) {
  if (!state.pair || (state.pair.source !== id && state.pair.target !== id)) return state;
  return { ...state, pair: null };
}

function readingFor(buret) {
  return round(Math.max(0, buret.capacity - buret.contents.ml), 2);
}

function concentrationOf(contents) {
  if (contents.ml <= 0) return { acid: 0, base: 0 };
  return { acid: contents.acidMmol / contents.ml, base: contents.baseMmol / contents.ml };
}

export function flaskPH(flask) {
  if (!flask || flask.contents.ml <= 0) return null;
  const acid = flask.contents.acidMmol;
  const base = flask.contents.baseMmol;
  const volume = flask.contents.ml;
  if (acid <= 1e-10 && base <= 1e-10) return 7;
  if (base <= 1e-10) {
    const concentration = acid / volume;
    const hydrogen = (-KA + Math.sqrt(KA ** 2 + 4 * KA * concentration)) / 2;
    return clamp(-Math.log10(Math.max(hydrogen, 1e-14)), 0, 14);
  }
  if (base < acid * 0.9999) return clamp(PKA + Math.log10(base / Math.max(acid - base, 1e-12)), 0, 14);
  if (Math.abs(base - acid) <= acid * 0.0001) {
    const acetate = acid / volume;
    const hydroxide = Math.sqrt((1e-14 / KA) * acetate);
    return clamp(14 + Math.log10(Math.max(hydroxide, 1e-14)), 0, 14);
  }
  return clamp(14 + Math.log10(Math.max((base - acid) / volume, 1e-14)), 0, 14);
}

export function flaskAppearance(flask) {
  const ph = flaskPH(flask);
  if (!flask || !flask.contents.indicator || ph === null) return { color: '#b9dcd4', label: flask?.contents.ml ? '无色溶液' : '空锥形瓶' };
  if (flask.contents.indicator === 'phenolphthalein') {
    if (ph < 8.2) return { color: '#b9dcd4', label: '无色，尚未到酚酞变色区' };
    if (ph < 9.2) return { color: '#edc4d3', label: '浅粉色，接近滴定终点' };
    return { color: '#d779a4', label: '粉色较深，可能已经超过终点' };
  }
  if (ph < 3.1) return { color: '#e89b91', label: '甲基橙呈红色' };
  if (ph < 4.4) return { color: '#e8b27b', label: '甲基橙呈橙色，已提前变色' };
  return { color: '#e7d795', label: '甲基橙呈黄色' };
}

export function titrationComplete(titration) {
  const state = ensureState({ titration });
  const buret = primaryObject(state, 'buret');
  const flask = primaryObject(state, 'flask');
  return Boolean(
    buret && flask && flask.contents.acidMmol > 0 && flask.contents.indicator
    && Number.isFinite(state.initialReading) && Number.isFinite(state.finalReading)
    && state.finalReading > state.initialReading,
  );
}

function syncValues(values, titration) {
  const next = { ...values, titration };
  const buret = primaryObject(titration, 'buret');
  const pipette = primaryObject(titration, 'pipette');
  const cylinder = primaryObject(titration, 'cylinder');
  const flask = primaryObject(titration, 'flask');
  next.eqBuretRinse = buret?.rinse === 'naoh' ? 'naoh' : buret?.rinse === 'water' ? 'water' : 'none';
  next.eqBuretFilled = Boolean(buret && (buret.contents.ml > 0 || Number.isFinite(titration.initialReading)));
  next.eqBubbleRemoved = Boolean(buret?.bubbleRemoved);
  next.eqBubbleErrorApplied = Boolean(buret && buret.bubbleLoss > 0);
  next.eqInitialBuretReading = titration.initialReading;
  next.eqFinalBuretReading = titration.finalReading;
  next.eqDisplayedDeliveryMl = Number.isFinite(titration.initialReading) && Number.isFinite(titration.finalReading)
    ? round(titration.finalReading - titration.initialReading, 2) : null;
  next.eqPipetteRinsed = pipette?.rinse === 'acid';
  next.eqPipetteAdjusted = Boolean(pipette?.adjusted);
  next.eqCylinderRinsedError = cylinder?.rinse === 'acid';
  next.eqFlaskRinsedError = flask?.rinse === 'acid';
  next.eqAcidTransferred = Boolean(flask && flask.contents.acidMmol > 0);
  next.eqAcidAliquotMl = flask?.measuredAcidMl || round(flask?.contents.acidMmol / ACID_CONCENTRATION, 2) || 0;
  next.eqAcidMeasuredByPipette = Boolean(flask && flask.measuredAcidMl >= 24.99 && flask.measuredAcidMl <= 25.01);
  next.eqIndicator = flask?.contents.indicator ?? 'phenolphthalein';
  next.eqIndicatorAdded = Boolean(flask?.contents.indicator);
  next.eqTitrationMode = titration.dispenses.some((amount) => amount > 0.30) ? 'rapid' : 'dropwise';
  next.eqTitrationEnded = Number.isFinite(titration.finalReading);
  return next;
}

function outcome(values, titration, message) {
  return { values: syncValues(values, titration), message };
}

function unchanged(values, message) {
  return { values, message };
}

function stockContents(reagent, ml) {
  return {
    ml,
    acidMmol: reagent === 'acid' ? ml * ACID_CONCENTRATION : 0,
    baseMmol: reagent === 'naoh' ? ml * NOMINAL_BASE_CONCENTRATION : 0,
  };
}

/** 从 source contents 取出 ml 毫升（按比例带走物质的量），返回 [取出的内容, 剩余内容]。 */
function drawFrom(contents, ml) {
  const taken = Math.min(ml, contents.ml);
  if (taken <= 0) return [emptyContents(), { ...contents }];
  const fraction = taken / contents.ml;
  const drawn = {
    ml: taken,
    acidMmol: contents.acidMmol * fraction,
    baseMmol: contents.baseMmol * fraction,
    indicator: null,
  };
  const left = {
    ...contents,
    ml: contents.ml - taken,
    acidMmol: contents.acidMmol - drawn.acidMmol,
    baseMmol: contents.baseMmol - drawn.baseMmol,
  };
  return [drawn, left];
}

function mergeInto(contents, drawn) {
  return {
    ml: contents.ml + drawn.ml,
    acidMmol: contents.acidMmol + drawn.acidMmol,
    baseMmol: contents.baseMmol + drawn.baseMmol,
    indicator: contents.indicator,
  };
}

export function applyTitrationOperation(values, operationId, payload = {}) {
  const current = ensureState(values);
  let state = clone(current);
  const id = payload.id ?? payload.targetId ?? state.selectedId;
  const object = getObject(state, id);

  if (operationId === 'wb-select') {
    if (!object) return unchanged(values, '先点选实验台上的仪器。');
    state.selectedId = id;
    return outcome(values, state, `已选中${TITRATION_INSTRUMENTS[object.type].name}。`);
  }

  if (operationId === 'wb-add') {
    const type = payload.type;
    const definition = TITRATION_INSTRUMENTS[type];
    if (!definition) return unchanged(values, '这件仪器不在本实验仪器架上。');
    if (type === 'bottle' && !TITRATION_REAGENTS[payload.reagent]) return unchanged(values, '试剂瓶缺少试剂名称。');
    if (type === 'bottle'
      ? state.objects.some((item) => item.type === 'bottle' && item.contents.reagent === payload.reagent)
      : state.objects.some((item) => item.type === type)) {
      return unchanged(values, `台面上已经有${definition.short}了，同一件器材只放一件。`);
    }
    const objectId = `${type}-${state.nextId}`;
    state.nextId += 1;
    const added = makeObject(
      type, objectId,
      clamp(Number(payload.x) || definition.defaultX, 3, 87),
      clamp(Number(payload.y) || definition.defaultY, 2, 76),
      type === 'bottle' ? payload.reagent : null,
    );
    state.objects.push(added);
    state.selectedId = objectId;
    const filmNote = added.contents.ml > 0 ? '内壁挂着洗后水膜，装待测液前先润洗。' : '保持干燥发放。';
    return outcome(values, state, `从仪器架取下${definition.name}，已放到实验台。${filmNote}`);
  }

  if (operationId === 'wb-move') {
    if (!object) return unchanged(values, '没有找到要移动的仪器。');
    const moved = { ...object, x: clamp(Number(payload.x) || object.x, 3, 87), y: clamp(Number(payload.y) || object.y, 2, 76) };
    state = replaceObject(state, moved);
    state.selectedId = id;
    return outcome(values, state, `已移动${TITRATION_INSTRUMENTS[object.type].short}。`);
  }

  if (operationId === 'wb-remove') {
    if (!object) return unchanged(values, '没有找到要收回的仪器。');
    state.objects = state.objects.filter((item) => item.id !== id);
    state.selectedId = null;
    state = resetReadings(clearPairFor(state, id));
    return outcome(values, state, `已把${TITRATION_INSTRUMENTS[object.type].short}收回仪器架，相关读数已失效。`);
  }

  if (operationId === 'wb-rinse') {
    if (!object) return unchanged(values, '先在实验台上点选要润洗的仪器。');
    const kind = payload.kind === 'water' ? 'water' : 'solution';
    const solution = object.type === 'buret' ? 'naoh' : 'acid';
    const rinsed = {
      ...object,
      rinse: kind === 'water' ? 'water' : solution,
      contents: kind === 'water' ? { ...emptyContents(), ml: RINSE_FILM[object.type] ?? 0.5 } : rinseContents(object.type, solution),
      adjusted: false,
    };
    state = replaceObject(state, rinsed);
    if (object.type === 'buret') state = resetReadings(state);
    if (kind === 'solution' && object.type === 'cylinder') {
      return outcome(values, state, '量筒用待量液润洗了：内壁酸膜会额外带进物质的量，本次量取结果将偏高。量筒按规定不润洗。');
    }
    if (kind === 'solution' && object.type === 'flask') {
      return outcome(values, state, '锥形瓶被待测液润洗了：瓶内酸膜使待中和的酸凭空变多，结果将偏高。锥形瓶只能用水洗、不能润洗。');
    }
    if (kind === 'water') {
      return outcome(values, state, `用水润洗${TITRATION_INSTRUMENTS[object.type].short}：内壁水膜会稀释随后装入的溶液。`);
    }
    return outcome(values, state, `用${solution === 'naoh' ? ' NaOH ' : '待取酸'}润洗${TITRATION_INSTRUMENTS[object.type].short}两次，内壁液膜与待装液一致，不再稀释。`);
  }

  if (operationId === 'wb-pair') {
    const source = payload.source ?? null;
    const target = payload.target ?? null;
    if (source === null || source === 'clear') {
      state.pair = null;
      return outcome(values, state, '已放下手中的试剂／取消倾倒配对。');
    }
    if (!TITRATION_REAGENTS[source] && !getObject(state, source)) return unchanged(values, '先选择要倾倒的来源。');
    if (target !== null && !getObject(state, target)) return unchanged(values, '目标容器不在实验台上。');
    if (target !== null && target === source) return unchanged(values, '不能把液体倒回它自己。');
    state.pair = { source, target };
    const sourceName = TITRATION_REAGENTS[source]?.short ?? TITRATION_INSTRUMENTS[getObject(state, source)?.type]?.short ?? source;
    if (target === null) return outcome(values, state, `拿起${sourceName}；点一下台面上的目标容器完成配对，再在右侧按住倾倒。`);
    const targetName = TITRATION_INSTRUMENTS[getObject(state, target).type].short;
    return outcome(values, state, `倾倒配对：${sourceName} → ${targetName}。右侧"倾倒控制"里按住倒液，或点"+1 mL / 1 滴"微调。`);
  }

  if (operationId === 'wb-indicator') {
    const reagent = payload.reagent;
    if (!INDICATORS.includes(reagent)) return unchanged(values, '指示剂只有酚酞和甲基橙两种。');
    if (!object || object.type !== 'flask') return unchanged(values, '指示剂应加入待滴定的锥形瓶。');
    const updated = { ...object, contents: { ...object.contents, indicator: reagent } };
    state = replaceObject(state, updated);
    return outcome(values, state, `向锥形瓶加入 2 滴${TITRATION_REAGENTS[reagent].short}。`);
  }

  if (operationId === 'wb-pour') {
    const pair = state.pair;
    const sourceKey = payload.source ?? pair?.source;
    const targetId = payload.targetId ?? pair?.target;
    const target = getObject(state, targetId);
    if (!sourceKey || !target) return unchanged(values, '先在右侧配好"从哪倒到哪"，再倒液。');
    const sourceObject = getObject(state, sourceKey);
    if (!sourceObject && !TITRATION_REAGENTS[sourceKey]) return unchanged(values, '倾倒来源不在台上。');
    if (sourceObject && sourceObject.id === target.id) return unchanged(values, '不能把液体倒回它自己。');
    const requested = clamp(Number(payload.ml) || 0.05, 0.01, 50);
    const room = target.capacity - target.contents.ml;
    const available = sourceObject ? sourceObject.contents.ml : Infinity;
    const delivered = Math.min(requested, room, available);
    if (delivered <= 0) {
      if (room <= 0) return unchanged(values, `${TITRATION_INSTRUMENTS[target.type].short}已经装满到 ${target.capacity} mL。`);
      return unchanged(values, '来源容器是空的，先给它装液。');
    }
    const drawn = sourceObject
      ? drawFrom(sourceObject.contents, delivered)[0]
      : stockContents(sourceKey, delivered);
    let nextState = state;
    if (sourceObject) {
      const left = drawFrom(sourceObject.contents, delivered)[1];
      nextState = replaceObject(nextState, { ...sourceObject, contents: left, adjusted: false });
    }
    const filled = { ...target, contents: mergeInto(target.contents, drawn), adjusted: false };
    if (target.type === 'buret') nextState = resetReadings(nextState);
    nextState = replaceObject(nextState, filled);
    const digits = target.type === 'cylinder' ? 1 : 2;
    return outcome(values, nextState, `倒入 ${round(delivered, 2)} mL；${TITRATION_INSTRUMENTS[target.type].short}内现 ${filled.contents.ml.toFixed(digits)} mL${target.type === 'pipette' ? '（刻度 25.00，到标线后调液面）' : ''}。`);
  }

  if (operationId === 'wb-adjust-mark') {
    if (!object || object.type !== 'pipette') return unchanged(values, '只有移液管需要调液面到标线。');
    if (object.contents.ml <= 0) return unchanged(values, '移液管是空的，先吸取未知酸。');
    if (object.contents.ml < PIPETTE_MARK - 0.02) {
      return unchanged(values, `液面还在标线下方（${object.contents.ml.toFixed(2)} mL），继续吸液或用滴管补加。`);
    }
    if (object.contents.ml <= PIPETTE_MARK + 0.02) {
      state = replaceObject(state, { ...object, adjusted: true });
      return outcome(values, state, '液面已在 25.00 mL 标线，视线相平确认后即可放液。');
    }
    const excess = object.contents.ml - PIPETTE_MARK;
    const [, left] = drawFrom(object.contents, excess);
    state = replaceObject(state, { ...object, contents: left, adjusted: true });
    return outcome(values, state, `放出标线以上多余的 ${excess.toFixed(2)} mL，凹液面调到 25.00 mL。`);
  }

  if (operationId === 'wb-transfer') {
    const source = getObject(state, payload.sourceId);
    const target = getObject(state, payload.targetId);
    if (!source || !target || !['pipette', 'cylinder', 'beaker'].includes(source.type) || !['flask', 'beaker'].includes(target.type)) {
      return unchanged(values, '把装好液体的移液管／量筒拖到锥形瓶或烧杯上放液。');
    }
    if (source.contents.ml <= 0) return unchanged(values, '它是空的，先量取液体。');
    if (source.id === target.id) return unchanged(values, '不能倒回自己。');
    const drawn = drawFrom(source.contents, source.contents.ml)[0];
    const emptied = { ...source, contents: emptyContents() };
    const filled = { ...target, contents: mergeInto(target.contents, drawn) };
    let note = '';
    if (source.type === 'pipette') {
      const recorded = source.adjusted ? PIPETTE_MARK : round(source.contents.ml, 2);
      filled.measuredAcidMl = target.measuredAcidMl + recorded;
      note = source.adjusted
        ? '按 25.00 mL 准确放液。'
        : `移液管没有调液面到标线，本次实际放出 ${recorded.toFixed(2)} mL，不能记作 25.00 mL。`;
    } else {
      note = `${TITRATION_INSTRUMENTS[source.type].short}是近似量器，倒入体积只作粗略估计。`;
    }
    state = replaceObject(state, emptied);
    state = replaceObject(state, filled);
    state.selectedId = target.id;
    return outcome(values, state, `${TITRATION_INSTRUMENTS[source.type].short}中的 ${drawn.ml.toFixed(2)} mL 液体已放入${TITRATION_INSTRUMENTS[target.type].short}。${note}`);
  }

  if (operationId === 'wb-remove-bubble') {
    if (!object || object.type !== 'buret') return unchanged(values, '点选滴定管后处理尖端气泡。');
    if (object.contents.ml <= 0) return unchanged(values, '先向滴定管中加入 NaOH，再检查尖端。');
    const updated = { ...object, bubble: false, bubbleRemoved: true };
    state = replaceObject(state, updated);
    return outcome(values, state, '打开旋塞排出尖端气泡，并将前端补满液体。');
  }

  if (operationId === 'wb-read-initial') {
    if (!object || object.type !== 'buret' || object.contents.ml <= 0) return unchanged(values, '滴定管装液后才能读取初始体积。');
    state.initialReading = readingFor(object);
    state.finalReading = null;
    return outcome(values, state, `视线与凹液面最低处相平，初始读数 ${state.initialReading.toFixed(2)} mL。`);
  }

  if (operationId === 'wb-dispense') {
    const buret = getObject(state, payload.id);
    if (!buret || buret.type !== 'buret' || buret.contents.ml <= 0) return unchanged(values, '滴定管中没有可滴加的 NaOH。');
    const flasks = state.objects.filter((item) => item.type === 'flask');
    const flask = getObject(state, payload.targetId) ?? flasks.find((item) => Math.abs(item.x - buret.x) < 22 && item.contents.ml > 0 && item.y > buret.y) ?? (flasks.length === 1 ? flasks[0] : null);
    if (!flask || Math.abs(flask.x - buret.x) >= 22 || flask.y <= buret.y) return unchanged(values, '把锥形瓶放在滴定管尖端正下方，再打开旋塞。');
    const requested = clamp(Number(payload.ml) || 0.05, 0.01, 50);
    const delivered = Math.min(requested, buret.contents.ml);
    const bubbleLoss = buret.bubble ? Math.min(0.35, delivered) : 0;
    const enteringFlask = delivered - bubbleLoss;
    const [drawnAll, left] = drawFrom(buret.contents, delivered);
    const share = delivered > 0 ? enteringFlask / delivered : 0;
    const toFlask = { ml: enteringFlask, acidMmol: drawnAll.acidMmol * share, baseMmol: drawnAll.baseMmol * share, indicator: null };
    const updatedBuret = {
      ...buret, contents: left, bubble: false,
      bubbleLoss: buret.bubbleLoss + bubbleLoss,
    };
    const updatedFlask = { ...flask, contents: mergeInto(flask.contents, toFlask) };
    state = replaceObject(state, updatedBuret);
    state = replaceObject(state, updatedFlask);
    state.finalReading = null;
    state.dispenses.push(delivered);
    return outcome(values, state, `旋塞放出 ${delivered.toFixed(2)} mL；${bubbleLoss > 0 ? `其中 ${bubbleLoss.toFixed(2)} mL 用于填补原尖端气泡，未进入锥形瓶。` : `实际有 ${enteringFlask.toFixed(2)} mL 进入锥形瓶。`}`);
  }

  if (operationId === 'wb-read-final') {
    if (!object || object.type !== 'buret' || !Number.isFinite(state.initialReading)) return unchanged(values, '先记录本次滴定的初始读数。');
    const flask = primaryObject(state, 'flask');
    if (!flask || flask.contents.acidMmol <= 0 || !flask.contents.indicator) return unchanged(values, '锥形瓶中需要有已量取的未知酸和指示剂。');
    state.finalReading = readingFor(object);
    return outcome(values, state, `终点读数 ${state.finalReading.toFixed(2)} mL，表观耗碱 ${(state.finalReading - state.initialReading).toFixed(2)} mL。是否过量由你的实际操作决定。`);
  }

  return unchanged(values, '这个实验台操作尚未定义。');
}
