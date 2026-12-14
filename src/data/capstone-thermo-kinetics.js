const R = 8.314462618;
const clampScore = (value) => Math.max(0, Math.min(100, Math.round(value)));
const fixed = (value, digits = 3) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const scientific = (value, digits = 3) => Number.isFinite(value) ? value.toExponential(digits) : '—';
const finitePoints = (points) => points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
const replaceBy = (items, key, record) => {
  const exists = items.some((item) => item[key] === record[key]);
  return exists ? items.map((item) => item[key] === record[key] ? record : item) : [...items, record];
};

// X(aq) ⇌ Y(aq) is a virtual, self-consistent thermodynamic system.
const THERMO_TRUE_H = -40000;
const THERMO_WATER_MASS = 100;
const THERMO_WATER_C = 4.18;
const THERMO_CALORIMETER_C = 42;
const THERMO_TOTAL_C = THERMO_WATER_MASS * THERMO_WATER_C + THERMO_CALORIMETER_C;
const THERMO_REACTION_N = 0.025;
const THERMO_HEAT_LOSS = 60;

// 阶段 3 的敷袋：溶解热决定水温往哪边跑，冷敷要降到 5.0 ℃ 以下，热敷要升到 45.0 ℃ 以上。
const PACK_INITIAL_TEMPERATURE = 20;
const PACK_SALT_KEYS = ['cold', 'hot'];
const PACK_SALTS = {
  cold: { formula: 'NH₄NO₃', name: '硝酸铵', molarMass: 80.04, deltaHSol: 25.7, direction: 'down', targetTemperature: 5, overshootTemperature: 2, referenceMass: 21.8 },
  hot: { formula: 'CaCl₂', name: '无水氯化钙', molarMass: 110.98, deltaHSol: -81.3, direction: 'up', targetTemperature: 45, overshootTemperature: 50, referenceMass: 15.8 },
};
// 用量筒粗量 100 mL 时水实际偏多，热容变大，同样的盐量就推不到目标温度。
const PACK_WATER_MASS = { weighed: THERMO_WATER_MASS, volume: 106 };

function thermoCalibrationCapacity(values) {
  const calibration = values.thermoCalibration;
  if (!calibration) return THERMO_WATER_MASS * THERMO_WATER_C;
  const energy = calibration.energyInput - (calibration.correction === 'corrected' ? calibration.heatLoss : 0);
  return energy / calibration.deltaT;
}

function thermoEnthalpy(values) {
  const reaction = values.thermoReactionData;
  if (!reaction) return THERMO_TRUE_H / 1000;
  const absorbed = thermoCalibrationCapacity(values) * reaction.deltaT
    + (reaction.correction === 'corrected' ? reaction.heatLoss : 0);
  return -absorbed / THERMO_REACTION_N / 1000;
}

// 装置热容沿用阶段 1 的校准结果（校准给出的是 m水c水 + C量热计 的总热容）。
// 没有校准时只能忽略量热计本身的热容，温变会被算得偏大，这一点在报告里要说明。
function packHeatCapacity(values, waterMass) {
  if (!values.thermoCalibration) return waterMass * THERMO_WATER_C;
  const device = thermoCalibrationCapacity(values) - THERMO_WATER_MASS * THERMO_WATER_C;
  return waterMass * THERMO_WATER_C + device;
}

// ΔT = −n·ΔH_sol /(m水c水 + C量热计)：吸热溶解 ΔH_sol>0，水温下降。
function packSolve(values, saltKey, mass) {
  const salt = PACK_SALTS[saltKey];
  const waterMethod = values.thermoPackWaterMethod === 'volume' ? 'volume' : 'weighed';
  const waterMass = PACK_WATER_MASS[waterMethod];
  const heatCapacity = packHeatCapacity(values, waterMass);
  const massReading = Math.round(Math.max(0, Math.min(40, Number(mass) || 0)) * 10) / 10;
  const moles = massReading / salt.molarMass;
  const deltaT = -moles * salt.deltaHSol * 1000 / heatCapacity;
  const finalTemperature = PACK_INITIAL_TEMPERATURE + deltaT;
  return {
    salt: saltKey,
    formula: salt.formula,
    name: salt.name,
    molarMass: salt.molarMass,
    deltaHSol: salt.deltaHSol,
    massReading,
    moles,
    waterMethod,
    waterMass,
    heatCapacity,
    initialTemperature: PACK_INITIAL_TEMPERATURE,
    deltaT,
    finalTemperature,
    targetTemperature: salt.targetTemperature,
    targetMet: salt.direction === 'down'
      ? finalTemperature <= salt.targetTemperature
      : finalTemperature >= salt.targetTemperature,
    overshoot: salt.direction === 'down'
      ? finalTemperature < salt.overshootTemperature
      : finalTemperature > salt.overshootTemperature,
  };
}

// 报告字段用：没有实测记录时退回参考用量，期望值始终是有限数。
function packRecord(values, saltKey) {
  const run = values.thermoPackRuns?.[saltKey];
  if (run && Number.isFinite(run.finalTemperature)) return run;
  return packSolve(values, saltKey, PACK_SALTS[saltKey].referenceMass);
}

// 由冷敷实验的 ΔT 反算摩尔溶解焓：Q = C总·|ΔT|，再除以 n。
function packApparentDeltaHSol(values) {
  const run = packRecord(values, 'cold');
  if (!run.moles) return PACK_SALTS.cold.deltaHSol;
  return -run.deltaT * run.heatCapacity / run.moles / 1000;
}

function packPenalties(values) {
  const runs = values.thermoPackRuns || {};
  const attempts = values.thermoPackAttempts || {};
  let operation = 0;
  let data = 0;
  for (const saltKey of PACK_SALT_KEYS) {
    operation += Math.min(Math.max(0, (attempts[saltKey] ?? 0) - 1), 3) * 5;
    const run = runs[saltKey];
    if (!run) {
      operation += 15;
      data += 20;
      continue;
    }
    if (!run.targetMet) { operation += 6; data += 12; }
    if (run.overshoot) { operation += 4; data += 6; }
    if (run.waterMethod === 'volume') { operation += 4; data += 10; }
  }
  return { operation, data };
}

const transferredMl = (payload) => {
  const volume = Number(payload?.ml);
  return Number.isFinite(volume) && volume > 0 ? volume : 0;
};

function thermoOperate(values, stageId, operation, payload) {
  if (stageId === 'thermo-calibration' && operation.id === 'measure-calibration-water') {
    const volume = transferredMl(payload);
    if (!volume) return { values: { ...values }, message: '空量筒里还没有实际量入校准用水。' };
    return { values: { ...values, thermoCalibrationWaterMeasured: volume }, message: `已量取 ${volume.toFixed(1)} mL 蒸馏水，准备装入空量热计。` };
  }
  if (stageId === 'thermo-calibration' && operation.id === 'charge-calorimeter') {
    const volume = transferredMl(payload);
    if (!values.thermoCalibrationWaterMeasured || !volume) return { values: { ...values }, message: '先把量筒内的校准水真实倒入空量热计。' };
    return { values: { ...values, thermoCalorimeterCharged: true, thermoCalibrationWaterMass: volume }, message: `量热计已装入 ${volume.toFixed(1)} g 水，可以通电校准。` };
  }
  if (stageId === 'thermo-calibration' && operation.id === 'run-calibration') {
    if (!values.thermoCalorimeterCharged) return { values: { ...values }, message: '空量热计不能校准，先量水并实际装入。' };
    const energyInput = 5 * 2 * 120;
    const deltaT = (energyInput - THERMO_HEAT_LOSS) / THERMO_TOTAL_C;
    return {
      values: {
        ...values,
        thermoCalibration: {
          voltage: 5,
          current: 2,
          duration: 120,
          energyInput,
          heatLoss: THERMO_HEAT_LOSS,
          initialTemperature: 298,
          finalTemperature: 298 + deltaT,
          deltaT,
          correction: values.thermoCalibrationCorrection,
        },
      },
      message: values.thermoCalibrationCorrection === 'corrected'
        ? '校准完成：已登记电能、温升及 60 J 热损失修正。'
        : '校准完成：保留原始温升；本次处理未计入热损失修正。',
    };
  }

  if (stageId === 'thermo-reaction' && ['measure-x', 'measure-y'].includes(operation.id)) {
    const volume = transferredMl(payload);
    const reagent = operation.id === 'measure-x' ? 'X' : 'Y';
    if (!volume) return { values: { ...values }, message: `${reagent} 的空量筒里还没有实际量入溶液。` };
    return { values: { ...values, [operation.id === 'measure-x' ? 'thermoXMeasured' : 'thermoYMeasured']: volume }, message: `已单独量取 ${volume.toFixed(1)} mL ${reagent} 溶液。` };
  }
  if (stageId === 'thermo-reaction' && ['add-x', 'add-y'].includes(operation.id)) {
    const volume = transferredMl(payload);
    const isX = operation.id === 'add-x';
    if (!values[isX ? 'thermoXMeasured' : 'thermoYMeasured'] || !volume) return { values: { ...values }, message: '对应量筒里的溶液还没有实际倒入量热计。' };
    return { values: { ...values, [isX ? 'thermoXAdded' : 'thermoYAdded']: volume, thermoMixed: false, thermoReactionData: null }, message: `${isX ? 'X' : 'Y'} 量筒已倒空，${volume.toFixed(1)} mL 溶液进入量热计。` };
  }
  if (stageId === 'thermo-reaction' && operation.id === 'mix-reactants') {
    if (!values.thermoXAdded || !values.thermoYAdded) return { values: { ...values }, message: 'X 与 Y 必须分别量取并都倒入量热计，才能搅拌开始反应。' };
    return {
      values: { ...values, thermoMixed: true, thermoReactionData: null },
      message: '已快速混合等体积 X、Y 溶液，并开始计时；重新混合会清除上一次温度记录。',
    };
  }

  if (stageId === 'thermo-reaction' && operation.id === 'collect-thermogram') {
    if (!values.thermoMixed) {
      return { values: { ...values }, message: '尚未混合反应液，温度记录器没有有效反应数据。' };
    }
    const deltaT = (-THERMO_TRUE_H * THERMO_REACTION_N - THERMO_HEAT_LOSS) / THERMO_TOTAL_C;
    const fractions = [0, 0.45, 0.82, 1, 0.995, 0.97, 0.93, 0.85];
    const times = [0, 15, 30, 45, 60, 90, 120, 180];
    return {
      values: {
        ...values,
        thermoReactionData: {
          samples: times.map((time, index) => ({ time, temperature: 298 + deltaT * fractions[index] })),
          initialTemperature: 298,
          maximumTemperature: 298 + deltaT,
          deltaT,
          heatLoss: THERMO_HEAT_LOSS,
          reactionMoles: THERMO_REACTION_N,
          correction: values.thermoReactionCorrection,
          calibrated: Boolean(values.thermoCalibration),
        },
      },
      message: '已采集 0–180 s 温度—时间数据；请用原始温升和所选热损失处理方式计算。',
    };
  }

  if (stageId === 'thermo-pack' && ['add-pack-water', 'measure-pack-water'].includes(operation.id)) {
    const volume = transferredMl(payload);
    if (values.thermoPackWaterReady) return { values: { ...values }, message: '量热杯已经有一组用水；读完温度并倒空旧液后再重新取水。' };
    if (!volume) return { values: { ...values }, message: '还没有实际加入蒸馏水。' };
    if (operation.id === 'add-pack-water') {
      return { values: { ...values, thermoPackWaterAdded: volume }, message: `已向空量热杯加入 ${volume.toFixed(1)} mL 水，接着把杯子放到天平上称量。` };
    }
    return { values: { ...values, thermoPackWaterMeasured: volume }, message: `量筒中已有 ${volume.toFixed(1)} mL 水，下一步倒空到量热杯。` };
  }
  if (stageId === 'thermo-pack' && operation.id === 'weigh-pack-water') {
    if (!values.thermoPackWaterAdded || values.thermoPackWaterMethod !== 'weighed') return { values: { ...values }, message: '称水法需要先把水加入空杯，再真实放到天平上。' };
    return { values: { ...values, thermoPackWaterReady: true, thermoPackWaterMass: values.thermoPackWaterAdded }, message: `称水量热杯已准备好，水质量 ${values.thermoPackWaterAdded.toFixed(1)} g。` };
  }
  if (stageId === 'thermo-pack' && operation.id === 'charge-pack-water') {
    const volume = transferredMl(payload);
    if (values.thermoPackWaterMethod !== 'volume' || !values.thermoPackWaterMeasured || !volume) return { values: { ...values }, message: '量筒取水法要先量水，再真实倒空进量热杯。' };
    return { values: { ...values, thermoPackWaterReady: true, thermoPackWaterMass: volume }, message: `量筒已倒空，杯内为粗量的 ${volume.toFixed(1)} mL 水。` };
  }
  if (stageId === 'thermo-pack' && operation.id === 'weigh-pack-salt') {
    if (!values.thermoPackWaterReady) return { values: { ...values }, message: '先准备好这一杯的水，再取盐称量。' };
    if (!(values.thermoPackMass > 0)) return { values: { ...values }, message: '先输入这次准备称取的盐质量，再用药匙取样。' };
    return { values: { ...values, thermoPackSaltWeighed: values.thermoPackSalt, thermoPackSaltTransferred: null }, message: `已用三药匙取 ${values.thermoPackMass.toFixed(1)} g 盐并在台秤上称量，尚未倒入水杯。` };
  }
  if (stageId === 'thermo-pack' && operation.id === 'transfer-pack-salt') {
    if (values.thermoPackSaltWeighed !== values.thermoPackSalt) return { values: { ...values }, message: '当前盐种还没有重新称取，不能转移。' };
    if (values.thermoPackCurrentRead) return { values: { ...values }, message: '杯里还是上一组已测溶液，先倒到废液杯再配下一组。' };
    return { values: { ...values, thermoPackSaltTransferred: values.thermoPackSalt, thermoPackDissolved: false }, message: '称好的盐已用三药匙全部转入量热杯，等待玻璃棒搅拌。' };
  }
  if (stageId === 'thermo-pack' && operation.id === 'dissolve-salt') {
    const saltKey = values.thermoPackSalt === 'hot' ? 'hot' : 'cold';
    if (!values.thermoPackWaterReady || values.thermoPackSaltTransferred !== saltKey) {
      return { values: { ...values }, message: '先实际准备水、称盐并把盐转入杯中，才能搅拌。' };
    }
    return { values: { ...values, thermoPackDissolved: true, thermoPackCurrentRead: false }, message: '玻璃棒搅拌后盐已溶解；还没有读取末温，请把温度探头放入杯中。' };
  }
  if (stageId === 'thermo-pack' && operation.id === 'read-pack-temperature') {
    if (!values.thermoPackDissolved) return { values: { ...values }, message: '盐尚未实际加入并搅拌，温度计没有本组溶解数据。' };
    const saltKey = values.thermoPackSalt === 'hot' ? 'hot' : 'cold';
    const salt = PACK_SALTS[saltKey];
    const solved = packSolve(values, saltKey, values.thermoPackMass);
    const attempt = (values.thermoPackAttempts?.[saltKey] ?? 0) + 1;
    const quality = !solved.targetMet ? 'missed'
      : solved.overshoot ? 'overshoot'
        : solved.waterMethod === 'volume' ? 'coarse-water' : 'ok';
    const record = { ...solved, attempt, quality };
    const targetText = salt.direction === 'down' ? `≤${salt.targetTemperature.toFixed(1)} ℃` : `≥${salt.targetTemperature.toFixed(1)} ℃`;
    let message = `${solved.massReading.toFixed(1)} g ${salt.formula} 溶入 ${solved.waterMass.toFixed(1)} g 水，水温从 20.0 ℃ `
      + `${salt.direction === 'down' ? '降' : '升'}到 ${solved.finalTemperature.toFixed(2)} ℃（ΔT = ${solved.deltaT.toFixed(2)} K）。`;
    if (quality === 'ok') message += `已达到${saltKey === 'cold' ? '冷敷' : '热敷'}目标 ${targetText}。`;
    else if (quality === 'missed') message += `没有达到目标 ${targetText}：倒空后调整盐量或取水方式再试。`;
    else if (quality === 'overshoot') message += `目标 ${targetText} 达到了，但冲过头，多称的盐只是白白拉大了热容。`;
    else message += `目标 ${targetText} 达到了，但水是量筒粗量的，热容和后面的计算都带偏差。`;
    if (attempt > 1) message = `第 ${attempt} 次重做。${message}`;
    return {
      values: {
        ...values,
        thermoPackRuns: { ...values.thermoPackRuns, [saltKey]: record },
        thermoPackAttempts: { ...values.thermoPackAttempts, [saltKey]: attempt },
        thermoPackCurrentRead: true,
      },
      message,
    };
  }
  if (stageId === 'thermo-pack' && operation.id === 'empty-pack-cup') {
    if (!transferredMl(payload)) return { values: { ...values }, message: '量热杯里的旧溶液还没有实际倒入废液杯。' };
    return {
      values: {
        ...values,
        thermoPackWaterAdded: 0,
        thermoPackWaterMeasured: 0,
        thermoPackWaterMass: 0,
        thermoPackWaterReady: false,
        thermoPackSaltWeighed: null,
        thermoPackSaltTransferred: null,
        thermoPackDissolved: false,
        thermoPackCurrentRead: false,
      },
      message: '旧溶液已倒空到废液杯，量热杯可以重新取水配下一组。',
    };
  }

  if (stageId === 'thermo-analysis' && operation.id === 'prepare-analysis') {
    return {
      values: { ...values },
      message: '已把反应量热与两次敷袋溶解的原始读数整理成表：称量、物质的量、体系热容、初温、末温与 ΔT 都在上面。',
    };
  }

  return { values: { ...values }, message: '当前操作没有产生新的实验数据。' };
}

function thermoInstrument(values, state) {
  const activeStage = state?.activeStage ?? 0;
  const calibration = values.thermoCalibration;
  const reaction = values.thermoReactionData;
  const packRuns = PACK_SALT_KEYS.map((saltKey) => values.thermoPackRuns?.[saltKey]).filter(Boolean);
  const metrics = calibration
    ? [
        { label: '校准电能输入', value: `${fixed(calibration.energyInput, 0)} J` },
        { label: '校准原始温升', value: `${fixed(calibration.deltaT, 3)} K` },
        { label: '热损失处理', value: calibration.correction === 'corrected' ? '已修正' : '未修正', tone: calibration.correction === 'corrected' ? 'good' : 'warn' },
      ]
    : [
        { label: '量热计状态', value: '尚未校准', tone: 'warn' },
        { label: '水溶液质量', value: `${fixed(THERMO_WATER_MASS, 0)} g` },
      ];

  if (reaction) {
    metrics.push(
      { label: '反应初温', value: `${fixed(reaction.initialTemperature, 2)} K` },
      { label: '反应最高温', value: `${fixed(reaction.maximumTemperature, 3)} K` },
      { label: '反应原始温升', value: `${fixed(reaction.deltaT, 3)} K` },
    );
  }

  if (activeStage >= 2) {
    metrics.push(
      { label: '当前盐种', value: values.thermoPackSalt === 'hot' ? 'CaCl₂（热敷）' : 'NH₄NO₃（冷敷）' },
      { label: '称取质量', value: `${fixed(values.thermoPackMass, 1)} g` },
      { label: '量热杯用水', value: values.thermoPackWaterMethod === 'volume' ? '量筒粗量 100 mL' : '天平称取 100.0 g', tone: values.thermoPackWaterMethod === 'volume' ? 'warn' : 'good' },
      { label: '敷袋实验记录', value: `${packRuns.length} / 2 只` },
    );
    for (const run of packRuns) {
      metrics.push({
        label: `${run.formula} 实测末温`,
        value: `${fixed(run.finalTemperature, 2)} ℃（目标 ${fixed(run.targetTemperature, 1)} ℃，${run.targetMet ? '已达到' : '未达到'}）`,
        tone: run.targetMet ? 'good' : 'warn',
      });
    }
  }

  let table = null;
  let curve = null;
  if (activeStage === 0 && calibration) {
    table = {
      headers: ['电压 / V', '电流 / A', '时间 / s', '初温 / K', '末温 / K', '热损失估计 / J'],
      rows: [[
        fixed(calibration.voltage, 1), fixed(calibration.current, 1), fixed(calibration.duration, 0),
        fixed(calibration.initialTemperature, 2), fixed(calibration.finalTemperature, 3), fixed(calibration.heatLoss, 0),
      ]],
    };
  } else if (activeStage === 1 && reaction) {
    table = {
      headers: ['时间 / s', '温度 / K'],
      rows: reaction.samples.map((sample) => [fixed(sample.time, 0), fixed(sample.temperature, 3)]),
    };
    curve = {
      title: '反应温度—时间原始记录',
      xLabel: '时间 / s',
      yLabel: '温度 / K',
      series: [{
        name: '量热体系温度',
        color: '#ef8354',
        points: finitePoints(reaction.samples.map((sample) => ({ x: sample.time, y: sample.temperature }))),
      }],
      markers: [],
    };
  } else if (activeStage >= 2 && packRuns.length) {
    const qualityText = (run) => {
      if (!run.targetMet) return `未达目标（第 ${run.attempt} 次）`;
      if (run.overshoot) return `达标但过冲（第 ${run.attempt} 次）`;
      if (run.waterMethod === 'volume') return `达标，水量为粗量（第 ${run.attempt} 次）`;
      return `达标（第 ${run.attempt} 次）`;
    };
    table = {
      headers: ['敷袋', '称量读数 / g', 'n / mol', '水质量 / g', '体系热容 / (J·K⁻¹)', '初温 / ℃', '末温 / ℃', 'ΔT / K', '目标 / ℃', '状态'],
      rows: packRuns.map((run) => [
        run.salt === 'cold' ? `冷敷 ${run.formula}` : `热敷 ${run.formula}`,
        fixed(run.massReading, 1), fixed(run.moles, 4), fixed(run.waterMass, 1), fixed(run.heatCapacity, 1),
        fixed(run.initialTemperature, 1), fixed(run.finalTemperature, 2), fixed(run.deltaT, 2),
        fixed(run.targetTemperature, 1), qualityText(run),
      ]),
    };
    curve = {
      title: '两只敷袋的实测水温',
      xLabel: '实验（0=冷敷 NH₄NO₃，1=热敷 CaCl₂）',
      yLabel: '温度 / ℃',
      series: [
        { name: '实测末温', color: '#4f8fba', points: finitePoints(packRuns.map((run) => ({ x: run.salt === 'cold' ? 0 : 1, y: run.finalTemperature }))) },
        { name: '目标温度', color: '#ef8354', points: finitePoints(packRuns.map((run) => ({ x: run.salt === 'cold' ? 0 : 1, y: run.targetTemperature }))) },
      ],
      markers: packRuns.map((run) => ({ x: run.salt === 'cold' ? 0 : 1, y: run.finalTemperature, label: `${run.formula} 第 ${run.attempt} 次：${run.finalTemperature.toFixed(2)} ℃` })),
    };
  }

  const packDone = packRuns.filter((run) => run.targetMet).length;
  return {
    title: '量热与溶解热工作站',
    status: packRuns.length === 2
      ? packDone === 2 ? '冷敷与热敷都达到目标温度' : `两只敷袋都已记录，其中 ${packDone} 只达到目标温度`
      : packRuns.length === 1 ? `已记录 ${packRuns[0].salt === 'cold' ? '冷敷' : '热敷'}溶解实验`
        : reaction ? '反应温度记录已保存' : calibration ? '校准记录已保存' : '等待校准',
    visual: 'thermo',
    metrics,
    table,
    curve,
    note: '仪器只给出质量、温度、热容这些原始读数；反应焓、溶解焓和 ΔG 要在报告里自己算。',
  };
}

export const THERMO_CAPSTONE = {
  id: 'thermo-capstone',
  module: 'thermo',
  title: '反应焓测量与溶解热的应用',
  subtitle: '从一杯溶液的温升到一只自制敷袋',
  english: 'Reaction Enthalpy and Heat of Solution in Action',
  task: '校准量热计，测量虚拟放热反应 X(aq) ⇌ Y(aq) 的温升，再用 NH₄NO₃ 与 CaCl₂ 的溶解热做出达标的冷敷袋和热敷袋。',
  estimatedMinutes: 35,
  summary: {
    question: '同一套量热数据，能不能既给出反应焓，又解释吸热的溶解为什么还能自发进行？',
    connections: [
      { title: '热量与焓', text: '先用校准得到体系热容，再把温度变化换算成热量、摩尔反应焓和摩尔溶解焓。', lessonIds: ['enthalpy'] },
      { title: '熵与自由能', text: '硝酸铵吸热却能自己溶进水里，靠的是离子分散带来的熵增；ΔG = ΔH − TΔS 把两项放在同一温度下比较。', lessonIds: ['gibbs-energy'] },
      { title: '溶解与水合离子', text: '敷袋里发生的不是新反应，而是晶格拆散和离子水合两笔热量的净结果，所以盐量、水量都直接影响末温。', lessonIds: ['solution-electrolyte'] },
    ],
    formulas: [
      { expression: 'C总 = m水c水 + C量热计；Q校准 = UIt', condition: '稀水溶液近似；校准时计入已知热损失' },
      { expression: 'ΔH ≈ −(C总ΔT + Q损失修正)/n', condition: '恒压、完全反应且以 limiting reagent 的 0.0250 mol 计' },
      { expression: 'ΔT = −n·ΔH_sol /(m水c水 + C量热计)，n = m/M', condition: '盐全部溶解、量热杯近似绝热；ΔH_sol>0 时水温下降' },
      { expression: 'ΔG = ΔH − TΔS', condition: '吸热溶解要自发，必须 ΔS>0 且 TΔS 大过 ΔH' },
    ],
    checkpoints: [
      '区分电能输入、溶液吸热、装置吸热和热损失。',
      '由最大温度与初温取得原始温升，而不是直接读取焓变。',
      '做敷袋先把质量换成物质的量 n = m/M，再和体系总热容一起算温变。',
      '判断吸热溶解能不能自发要看 ΔG 的符号，不能只看 ΔH。',
    ],
  },
  materials: [
    { name: '虚拟 X、Y 溶液', detail: '等体积混合，总液体的水当量质量按 100.0 g 计；X 完全转化为 Y 时反应进度为 0.0250 mol。' },
    { name: '电加热校准量热计', detail: '5.00 V、2.00 A 加热 120 s；水的比热容取 4.18 J/(g·K)，装置热容由校准求得。' },
    { name: '温度—时间记录器', detail: '记录 0–180 s 温度；校准和反应过程的热损失估计均为 60 J。' },
    { name: '敷袋用盐', detail: 'NH₄NO₃：ΔH_sol = +25.7 kJ/mol、M = 80.04 g/mol（冷敷）；CaCl₂：ΔH_sol = −81.3 kJ/mol、M = 110.98 g/mol（热敷）。' },
    { name: '敷袋量热杯、天平与量筒', detail: '杯中放 100.0 g 水（c = 4.18 J/(g·K)），初温 20.0 ℃；量热计热容沿用阶段 1 的校准值，称盐读数精确到 0.1 g，天平最大称量 40.0 g。' },
  ],
  safety: [
    '加热前检查虚拟电路和液位，避免干烧；校准后先断开加热电源。',
    '混合反应液时盖合量热计并轻柔搅拌，避免飞溅和额外散热。',
    '热敷袋末温可超过 45 ℃、冷敷袋可低到 5 ℃ 以下，都不要直接贴皮肤，先隔一层布；测温要等读数稳定。',
    '硝酸铵是氧化剂，远离热源和可燃物；氯化钙溶解放热明显，分次加入并搅拌，避免局部过热溅出。',
  ],
  initial: {
    thermoCalibrationCorrection: 'corrected',
    thermoReactionCorrection: 'corrected',
    thermoCalibration: null,
    thermoCalibrationWaterMeasured: 0,
    thermoCalorimeterCharged: false,
    thermoCalibrationWaterMass: 0,
    thermoXMeasured: 0,
    thermoYMeasured: 0,
    thermoXAdded: 0,
    thermoYAdded: 0,
    thermoMixed: false,
    thermoReactionData: null,
    thermoPackWaterMethod: 'weighed',
    thermoPackSalt: 'cold',
    thermoPackMass: 0,
    thermoPackRuns: {},
    thermoPackAttempts: { cold: 0, hot: 0 },
    thermoPackWaterAdded: 0,
    thermoPackWaterMeasured: 0,
    thermoPackWaterMass: 0,
    thermoPackWaterReady: false,
    thermoPackSaltWeighed: null,
    thermoPackSaltTransferred: null,
    thermoPackDissolved: false,
    thermoPackCurrentRead: false,
  },
  stages: [
    {
      id: 'thermo-calibration',
      title: '阶段 1：量热计热容校准',
      brief: '输入已知电能，利用原始温升求量热体系总热容，再扣除水溶液热容得到装置热容。',
      help: '选择是否加入 60 J 热损失修正后运行校准。遗漏修正会把热容处理成有偏值。',
      operations: [
        { id: 'thermo-calibration-correction', type: 'select', key: 'thermoCalibrationCorrection', label: '校准热损失处理', options: [
          { value: 'corrected', label: '加入 60 J 热损失修正' },
          { value: 'ignored', label: '忽略热损失' },
        ] },
        { id: 'measure-calibration-water', type: 'action', label: '蒸馏水量入空量筒', detail: '独立水瓶 → 空量筒，松手记录体积。' },
        { id: 'charge-calorimeter', type: 'action', label: '量筒水倒入空量热计', detail: '真实倒空量筒后才能通电。' },
        { id: 'run-calibration', type: 'action', label: '通电加热并采集校准温升', detail: '记录 U、I、t、初温与末温。' },
      ],
      done: (values) => Boolean(values.thermoCalibration && Number.isFinite(values.thermoCalibration.deltaT)),
    },
    {
      id: 'thermo-reaction',
      title: '阶段 2：反应温度—时间记录',
      brief: '混合 X、Y 溶液，采集完整升温与回落曲线，以原始最大温升计算量热法反应焓。',
      help: '可不校准直接采集，但此时计算只能把装置热容误作零；反应热损失处理也会改变结果。',
      operations: [
        { id: 'thermo-reaction-correction', type: 'select', key: 'thermoReactionCorrection', label: '反应热损失处理', options: [
          { value: 'corrected', label: '加入 60 J 热损失修正' },
          { value: 'ignored', label: '只使用 C总ΔT' },
        ] },
        { id: 'measure-x', type: 'action', label: 'X 溶液量入专用空量筒', detail: 'X 试剂瓶 → X 量筒。' },
        { id: 'measure-y', type: 'action', label: 'Y 溶液量入另一支空量筒', detail: 'Y 试剂瓶 → Y 量筒。' },
        { id: 'add-x', type: 'action', label: 'X 量筒倒空进量热计', detail: '记录真实转移体积。' },
        { id: 'add-y', type: 'action', label: 'Y 量筒倒空进量热计', detail: '两种溶液都加入后再搅拌。' },
        { id: 'mix-reactants', type: 'action', label: '玻璃棒搅拌并开始反应', detail: '只有 X、Y 都真实加入才能启动。' },
        { id: 'collect-thermogram', type: 'action', label: '采集温度—时间数据', detail: '保存 8 个原始温度点。' },
      ],
      done: (values) => Boolean(values.thermoReactionData?.samples?.length >= 8),
    },
    {
      id: 'thermo-pack',
      title: '阶段 3：自制冷敷袋与热敷袋',
      brief: '在 100.0 g、20.0 ℃ 的水里溶解定量的 NH₄NO₃ 或 CaCl₂，用溶解热把水温推到冷敷 ≤5.0 ℃、热敷 ≥45.0 ℃。',
      help: '先决定怎么取水，再选盐、称质量、溶解测温。用量筒粗量会把水取多，热容变大后同样的盐量就不够；一次倒太多盐会过冲；算错了就换一杯水重做，重试次数会记进数据。',
      operations: [
        { id: 'thermo-pack-water', type: 'select', key: 'thermoPackWaterMethod', label: '量热杯取水方式', options: [
          { value: 'weighed', label: '用天平称取 100.0 g 水' },
          { value: 'volume', label: '用量筒粗量 100 mL 水（不称重）' },
        ] },
        { id: 'thermo-pack-salt', type: 'select', key: 'thermoPackSalt', label: '盐种', options: [
          { value: 'cold', label: '冷敷：NH₄NO₃，ΔH_sol = +25.7 kJ/mol' },
          { value: 'hot', label: '热敷：CaCl₂，ΔH_sol = −81.3 kJ/mol' },
        ] },
        { id: 'thermo-pack-mass', type: 'number', key: 'thermoPackMass', label: '准备称取盐的质量', detail: '天平读数精确到 0.1 g；输入目标后仍需三药匙取样和称量。', min: 0, max: 40, step: 0.1, unit: 'g' },
        { id: 'add-pack-water', type: 'action', label: '称水法：水加入空量热杯', detail: '松手记录加入量，再把杯子放到天平上。' },
        { id: 'weigh-pack-water', type: 'action', label: '称水法：量热杯放天平', detail: '等待稳定称量读数，水才算准备好。' },
        { id: 'measure-pack-water', type: 'action', label: '量水法：水量入空量筒', detail: '量筒粗量会带来实际水量偏差。' },
        { id: 'charge-pack-water', type: 'action', label: '量水法：量筒倒空进水杯', detail: '真实转移后准备称盐。' },
        { id: 'weigh-pack-salt', type: 'action', label: '三药匙取盐并称量', detail: '盐样品瓶 → 台秤，不使用一键加样。' },
        { id: 'transfer-pack-salt', type: 'action', label: '称好的盐转入量热杯', detail: '上一组旧液未倒空时不能转移。' },
        { id: 'dissolve-salt', type: 'action', label: '玻璃棒搅拌溶解', detail: '搅拌只完成溶解，不代替测温。' },
        { id: 'read-pack-temperature', type: 'action', label: '温度探头读取末温', detail: '等待稳定读数，保存本组温度与质量数据。' },
        { id: 'empty-pack-cup', type: 'action', label: '旧溶液倒入废液杯', detail: '读完本组后真实倒空，才能配下一组。' },
      ],
      done: (values) => PACK_SALT_KEYS.every((saltKey) => Number.isFinite(values.thermoPackRuns?.[saltKey]?.finalTemperature)),
    },
    {
      id: 'thermo-analysis',
      title: '阶段 4：量热与溶解热数据整理',
      brief: '把反应量热和两只敷袋的溶解实验放在一起，用 C总、n 与 ΔT 复核反应焓和摩尔溶解焓。',
      help: '本阶段不产生新读数；核对上一阶段的表、图和单位，再完成章末报告。',
      operations: [
        { id: 'prepare-analysis', type: 'action', label: '整理量热与溶解热数据表', detail: '检查称量、物质的量、热容与 ΔT 是否齐全。' },
      ],
      done: (values) => PACK_SALT_KEYS.every((saltKey) => Number.isFinite(values.thermoPackRuns?.[saltKey]?.finalTemperature)),
    },
  ],
  report: [
    {
      id: 'calorimetry-delta-h', label: '量热原始数据给出的反应焓 ΔH', type: 'number', unit: 'kJ/mol', min: -80, max: 0, step: 0.01,
      expected: (values) => thermoEnthalpy(values), tolerance: 0.12, category: 'calculation',
      explanation: '按所保存的校准状态计算 C总，再用 −(C总ΔT+所选热损失修正)/0.0250 mol；因此遗漏校准或修正会得到不同的有偏结果。',
    },
    {
      id: 'pack-cold-delta-t', label: '冷敷袋溶解过程的实测温度变化 ΔT（吸热为负）', type: 'number', unit: 'K', min: -40, max: 0, step: 0.01,
      expected: (values) => packRecord(values, 'cold').deltaT, tolerance: 0.2, category: 'calculation',
      explanation: 'ΔT = 末温 − 20.0 ℃；也可以用 ΔT = −n·ΔH_sol /(m水c水 + C量热计) 复核，NH₄NO₃ 吸热所以 ΔT 为负。',
    },
    {
      id: 'pack-hot-final-temperature', label: '热敷袋溶解结束时的实测水温', type: 'number', unit: '℃', min: 0, max: 100, step: 0.01,
      expected: (values) => packRecord(values, 'hot').finalTemperature, tolerance: 0.3, category: 'calculation',
      explanation: '初温 20.0 ℃ 加上 CaCl₂ 放热带来的温升；水量取多、盐量称少都会直接改这个末温。',
    },
    {
      id: 'pack-delta-h-sol', label: '由本次冷敷数据反算 NH₄NO₃ 的摩尔溶解焓 ΔH_sol', type: 'number', unit: 'kJ/mol', min: 0, max: 60, step: 0.01,
      expected: (values) => packApparentDeltaHSol(values), tolerance: 0.3, category: 'calculation',
      explanation: '水放出的热量 Q = (m水c水 + C量热计)·|ΔT| 被盐吸收，除以 n = m/M 就是摩尔溶解焓；吸热溶解记正值。',
    },
    {
      id: 'pack-spontaneous', label: 'NH₄NO₃ 溶解吸热（ΔH_sol>0）却能自发进行，最主要的解释是', type: 'select', category: 'interpretation',
      options: [
        { value: 'entropy-driven', label: '晶体拆成自由移动的水合离子，ΔS_sol>0，TΔS 一项压过了吸热的 ΔH' },
        { value: 'actually-exothermic', label: '其实溶解是放热的，只是温度计读数偏低' },
        { value: 'catalyzed', label: '水起催化作用，把溶解的活化能降下来了' },
      ],
      expected: 'entropy-driven',
      explanation: '自发与否看 ΔG = ΔH − TΔS。吸热过程要自发，就得靠熵增驱动；活化能和催化剂只影响快慢，不决定能不能自发。',
    },
    {
      id: 'pack-heat-leak', label: '冷敷袋刚配好立即测温常比目标偏高，放置一会儿再测更低，主要原因是', type: 'select', category: 'interpretation',
      options: [
        { value: 'heat-inflow', label: '量热杯不是绝热体系，环境热量持续流入，水温慢慢回升' },
        { value: 'salt-volatile', label: '硝酸铵挥发带走了热量' },
        { value: 'water-shrink', label: '水体积缩小导致温度计读数漂移' },
      ],
      expected: 'heat-inflow',
      explanation: 'ΔT = −n·ΔH_sol /(m水c水 + C量热计) 默认绝热。真实量热总有热漏，搅拌和手温也会送热进来，所以要在报告里把这类偏差说明白。',
    },
    {
      id: 'pack-mass-compare', label: '达到相近的温变幅度，热敷只要约 16 g CaCl₂，冷敷却要约 22 g NH₄NO₃，主要因为', type: 'select', category: 'interpretation',
      options: [
        { value: 'per-gram-enthalpy', label: '每克 CaCl₂ 放热约 733 J，比每克 NH₄NO₃ 吸热约 321 J 大一倍多' },
        { value: 'molar-mass', label: 'CaCl₂ 的摩尔质量比 NH₄NO₃ 小' },
        { value: 'solubility', label: 'CaCl₂ 溶解度更大，溶得快所以热得多' },
      ],
      expected: 'per-gram-enthalpy',
      explanation: '决定用量的是 |ΔH_sol|/M：81.3/110.98 ≈ 0.733 kJ/g，25.7/80.04 ≈ 0.321 kJ/g。摩尔质量其实反过来，溶解度只影响能不能全溶。',
    },
  ],
  operate: thermoOperate,
  instrument: thermoInstrument,
  scores: {
    operation: (values) => clampScore(100
      - (values.thermoCalibration ? 0 : 20)
      - (values.thermoCalibration?.correction === 'ignored' ? 10 : 0)
      - (values.thermoReactionData?.correction === 'ignored' ? 10 : 0)
      - packPenalties(values).operation),
    data: (values) => clampScore(100
      - (values.thermoReactionData?.calibrated ? 0 : 25)
      - (values.thermoCalibration?.correction === 'ignored' ? 15 : 0)
      - (values.thermoReactionData?.correction === 'ignored' ? 15 : 0)
      - packPenalties(values).data),
  },
};

// A ⇌ B uses an empirical second-order forward rate and r-=k-[A][B].
// Thus K=k+/k-=[B]/[A]=4 while A+B remains constant.
const KINETICS_TRUE_ORDER = 2;
const KINETICS_EA = 50000;
const KINETICS_CATALYZED_EA = 35000;
const KINETICS_K298 = 0.025;
const KINETICS_PREFACTOR = KINETICS_K298 * Math.exp(KINETICS_EA / (R * 298));
const KINETICS_EQUILIBRIUM_K = 4;
const KINETICS_CONCENTRATIONS = ['0.10', '0.20', '0.40', '0.80'];
const KINETICS_TEMPERATURES = ['298', '308', '318', '328'];
const kineticRateConstant = (temperature, catalyzed = false) => KINETICS_PREFACTOR
  * Math.exp(-(catalyzed ? KINETICS_CATALYZED_EA : KINETICS_EA) / (R * temperature));
const catalystRatio298 = Math.exp((KINETICS_EA - KINETICS_CATALYZED_EA) / (R * 298));

function integrateEquilibrium(rateConstant, equilibriumK, duration) {
  const output = [];
  const segmentSteps = 40;
  const segments = 12;
  const dt = duration / (segments * segmentSteps);
  let a = 1;
  let time = 0;
  const derivative = (concentration) => -rateConstant * concentration ** 2
    + rateConstant / equilibriumK * concentration * (1 - concentration);
  const sample = () => ({
    time,
    A: Math.max(0, Math.min(1, a)),
    B: Math.max(0, Math.min(1, 1 - a)),
    forwardRate: rateConstant * a ** 2,
    reverseRate: rateConstant / equilibriumK * a * (1 - a),
  });
  output.push(sample());
  for (let segment = 0; segment < segments; segment += 1) {
    for (let step = 0; step < segmentSteps; step += 1) {
      const k1 = derivative(a);
      const k2 = derivative(a + dt * k1 / 2);
      const k3 = derivative(a + dt * k2 / 2);
      const k4 = derivative(a + dt * k3);
      a += dt * (k1 + 2 * k2 + 2 * k3 + k4) / 6;
      time += dt;
    }
    output.push(sample());
  }
  return output;
}

function kineticsOperate(values, stageId, operation) {
  const stable = values.kineticsThermostat === 'stable';

  if (stageId === 'kinetics-order' && (operation.id === 'collect-initial-rate' || operation.id === 'replicate-initial-rate')) {
    const replicate = operation.id === 'replicate-initial-rate';
    const concentration = Number(values.kineticsConcentration);
    const runs = replicate ? values.kineticsReplicateRuns : values.kineticsInitialRuns;
    const index = runs.length;
    const actualTemperature = stable ? 298 : 301 + index * 1.5;
    const noise = stable ? (replicate ? 1.01 : 1) : 1 + ((index % 3) - 1) * 0.08;
    const rate = kineticRateConstant(actualTemperature) * concentration ** KINETICS_TRUE_ORDER * noise;
    const record = {
      concentration,
      targetTemperature: 298,
      actualTemperature,
      rate,
      kind: replicate ? 'replicate' : 'main',
      quality: stable ? 'stable' : 'drift',
    };
    return {
      values: {
        ...values,
        [replicate ? 'kineticsReplicateRuns' : 'kineticsInitialRuns']: [...runs, record],
      },
      message: stable
        ? `${concentration.toFixed(2)} mol/L 样品${replicate ? '平行' : ''}初速已记录。`
        : '初速已记录，但反应温度发生漂移，该读数不能当作 298 K 标准数据。',
    };
  }

  if (stageId === 'kinetics-temperature' && operation.id === 'collect-temperature-rate') {
    const targetTemperature = Number(values.kineticsTemperature);
    const actualTemperature = stable ? targetTemperature : targetTemperature + 4;
    const index = values.kineticsTemperatureRuns.length;
    const noise = stable ? 1 : 1 + ((index % 3) - 1) * 0.1;
    const rateConstant = kineticRateConstant(actualTemperature) * noise;
    const record = {
      targetTemperature,
      actualTemperature,
      concentration: 0.2,
      rate: rateConstant * 0.2 ** KINETICS_TRUE_ORDER,
      rateConstant,
      lnK: Math.log(rateConstant),
      inverseTemperature: 1 / actualTemperature,
      quality: stable ? 'stable' : 'drift',
    };
    return {
      values: { ...values, kineticsTemperatureRuns: replaceBy(values.kineticsTemperatureRuns, 'targetTemperature', record) },
      message: stable
        ? `${targetTemperature} K 初速与速率常数已记录。`
        : `${targetTemperature} K 扫描点已记录，但实际温度漂移且读数含额外误差。`,
    };
  }

  if (stageId === 'kinetics-catalyst' && operation.id === 'measure-control') {
    const actualTemperature = stable ? 298 : 302;
    const rateConstant = kineticRateConstant(actualTemperature, false);
    return {
      values: {
        ...values,
        kineticsCatalystAdded: false,
        kineticsControl: {
          actualTemperature,
          concentration: 0.2,
          rateConstant,
          rate: rateConstant * 0.04,
          quality: stable ? 'stable' : 'drift',
        },
      },
      message: '无催化剂对照已测量；催化实验必须与此对照使用相同浓度和温度程序。',
    };
  }

  if (stageId === 'kinetics-catalyst' && operation.id === 'add-catalyst') {
    return {
      values: { ...values, kineticsCatalystAdded: true },
      message: '已加入催化剂；新路径只改变正、逆过程的能垒，不改变热力学平衡常数。',
    };
  }

  if (stageId === 'kinetics-catalyst' && operation.id === 'measure-catalyzed') {
    if (!values.kineticsCatalystAdded) {
      return { values: { ...values }, message: '尚未加入催化剂，无法取得催化实验读数。' };
    }
    const actualTemperature = stable ? 298 : 295;
    const rateConstant = kineticRateConstant(actualTemperature, true);
    return {
      values: {
        ...values,
        kineticsCatalyzed: {
          actualTemperature,
          concentration: 0.2,
          rateConstant,
          rate: rateConstant * 0.04,
          quality: stable ? 'stable' : 'drift',
        },
      },
      message: stable ? '催化样品初速已记录，可与同温对照求速率比。' : '催化读数已记录，但其温度与对照不一致，不能作为标准同温速率比。',
    };
  }

  if (stageId === 'kinetics-equilibrium' && operation.id === 'read-equilibrium') {
    const catalyzed = values.kineticsEquilibriumPath === 'catalyzed';
    const rateConstant = kineticRateConstant(298, catalyzed);
    const apparentK = stable ? KINETICS_EQUILIBRIUM_K : 4.2;
    const duration = catalyzed ? 4 : 1200;
    const samples = integrateEquilibrium(rateConstant, apparentK, duration);
    const final = samples[samples.length - 1];
    const equilibriumA = 1 / (1 + apparentK);
    const settled = samples.find((sample) => sample.time > 0 && Math.abs(sample.A - equilibriumA) / equilibriumA <= 0.01) || final;
    const record = {
      path: values.kineticsEquilibriumPath,
      rateConstant,
      K: apparentK,
      duration,
      samples,
      finalA: final.A,
      finalB: final.B,
      forwardRate: final.forwardRate,
      reverseRate: final.reverseRate,
      timeToEquilibrium: settled.time,
      quality: stable ? 'stable' : 'drift',
    };
    return {
      values: {
        ...values,
        kineticsEquilibriumRuns: { ...values.kineticsEquilibriumRuns, [record.path]: record },
      },
      message: `${catalyzed ? '催化' : '无催化'}路径的组成—时间记录已保存，最终表观组成来自同一条正逆速率曲线。`,
    };
  }

  return { values: { ...values }, message: '当前操作没有产生新的实验数据。' };
}

function kineticsInstrument(values, state) {
  const activeStage = state?.activeStage ?? 0;
  const initialRuns = values.kineticsInitialRuns || [];
  const replicateRuns = values.kineticsReplicateRuns || [];
  const temperatureRuns = [...(values.kineticsTemperatureRuns || [])].sort((a, b) => a.targetTemperature - b.targetTemperature);
  const equilibriumRuns = values.kineticsEquilibriumRuns || {};
  const metrics = [
    { label: '恒温状态', value: values.kineticsThermostat === 'stable' ? '稳定' : '存在漂移', tone: values.kineticsThermostat === 'stable' ? 'good' : 'warn' },
    { label: '初速主实验点', value: `${initialRuns.length} 组` },
    { label: '平行实验点', value: `${replicateRuns.length} 组` },
  ];
  let table = null;
  let curve = null;

  if (activeStage === 0 && initialRuns.length) {
    const allRuns = [...initialRuns, ...replicateRuns];
    table = {
      headers: ['实验', '[A]₀ / (mol·L⁻¹)', '目标温度 / K', '实际温度 / K', '初速 / (mol·L⁻¹·s⁻¹)', '质量'],
      rows: allRuns.map((run) => [
        run.kind === 'main' ? '主实验' : '平行', fixed(run.concentration, 2), fixed(run.targetTemperature, 0),
        fixed(run.actualTemperature, 1), scientific(run.rate, 4), run.quality === 'stable' ? '恒温' : '漂移',
      ]),
    };
    curve = {
      title: '初始速率与初始浓度',
      xLabel: '[A]₀ / (mol·L⁻¹)',
      yLabel: '初速 / (mol·L⁻¹·s⁻¹)',
      series: [
        { name: '主实验', color: '#4f8fba', points: finitePoints(initialRuns.map((run) => ({ x: run.concentration, y: run.rate }))) },
        { name: '平行实验', color: '#ef8354', points: finitePoints(replicateRuns.map((run) => ({ x: run.concentration, y: run.rate }))) },
      ],
      markers: [],
    };
  } else if (activeStage === 1 && temperatureRuns.length) {
    metrics.push({ label: '温度扫描点', value: `${temperatureRuns.length} 组` });
    table = {
      headers: ['目标温度 / K', '实际温度 / K', '[A]₀ / (mol·L⁻¹)', '初速 / (mol·L⁻¹·s⁻¹)', 'k', 'ln k', '1/T / K⁻¹'],
      rows: temperatureRuns.map((run) => [
        fixed(run.targetTemperature, 0), fixed(run.actualTemperature, 1), fixed(run.concentration, 2),
        scientific(run.rate, 4), scientific(run.rateConstant, 4), fixed(run.lnK, 4), scientific(run.inverseTemperature, 4),
      ]),
    };
    curve = {
      title: 'Arrhenius 原始数据图',
      xLabel: '1/T实际 / K⁻¹',
      yLabel: 'ln k',
      series: [{ name: '温度扫描', color: '#6c5ce7', points: finitePoints(temperatureRuns.map((run) => ({ x: run.inverseTemperature, y: run.lnK }))) }],
      markers: [],
    };
  } else if (activeStage === 2 && (values.kineticsControl || values.kineticsCatalyzed)) {
    const comparison = [
      values.kineticsControl ? { name: '无催化对照', ...values.kineticsControl, x: 0 } : null,
      values.kineticsCatalyzed ? { name: '加入催化剂', ...values.kineticsCatalyzed, x: 1 } : null,
    ].filter(Boolean);
    table = {
      headers: ['实验', '实际温度 / K', '[A]₀ / (mol·L⁻¹)', '初速 / (mol·L⁻¹·s⁻¹)', 'k', '质量'],
      rows: comparison.map((run) => [
        run.name, fixed(run.actualTemperature, 1), fixed(run.concentration, 2), scientific(run.rate, 4),
        scientific(run.rateConstant, 4), run.quality === 'stable' ? '同温对照有效' : '温度不一致',
      ]),
    };
    curve = {
      title: '催化剂对照初速',
      xLabel: '实验（0=无催化，1=催化）',
      yLabel: '初速 / (mol·L⁻¹·s⁻¹)',
      series: [{ name: '初速', color: '#00a878', points: finitePoints(comparison.map((run) => ({ x: run.x, y: run.rate }))) }],
      markers: [],
    };
  } else if (activeStage === 3 && Object.keys(equilibriumRuns).length) {
    const selectedPath = equilibriumRuns[values.kineticsEquilibriumPath] ? values.kineticsEquilibriumPath : Object.keys(equilibriumRuns)[0];
    const selected = equilibriumRuns[selectedPath];
    metrics.push(
      { label: '当前路径', value: selected.path === 'catalyzed' ? '催化' : '无催化' },
      { label: '判稳时间', value: `${fixed(selected.timeToEquilibrium, 2)} s` },
      { label: '末点表观 K', value: fixed(selected.K, 3) },
    );
    table = {
      headers: ['时间 / s', '[A] / (mol·L⁻¹)', '[B] / (mol·L⁻¹)', '正速率', '逆速率'],
      rows: selected.samples.map((sample) => [
        fixed(sample.time, 3), fixed(sample.A, 6), fixed(sample.B, 6), scientific(sample.forwardRate, 3), scientific(sample.reverseRate, 3),
      ]),
    };
    curve = {
      title: `${selected.path === 'catalyzed' ? '催化' : '无催化'}路径的动态平衡`,
      xLabel: '时间 / s',
      yLabel: '浓度 / (mol·L⁻¹)',
      series: [
        { name: '[A]', color: '#4f8fba', points: finitePoints(selected.samples.map((sample) => ({ x: sample.time, y: sample.A }))) },
        { name: '[B]', color: '#ef8354', points: finitePoints(selected.samples.map((sample) => ({ x: sample.time, y: sample.B }))) },
      ],
      markers: [],
    };
  }

  return {
    title: '速率—平衡联用分析仪',
    status: Object.keys(equilibriumRuns).length === 2 ? '两条平衡路径均已记录' : values.kineticsCatalyzed ? '催化对照数据已保存' : temperatureRuns.length ? '温度扫描进行中' : '初速实验进行中',
    visual: 'kinetics',
    metrics,
    table,
    curve,
    note: '初速用于求级数和 Arrhenius 参数；平衡组成由正、逆过程共同决定，速率快慢与平衡位置必须分开分析。',
  };
}

export const KINETICS_CAPSTONE = {
  id: 'kinetics-capstone',
  module: 'kinetics',
  title: '浓度、温度、催化剂与动态平衡',
  subtitle: '让速率规律和平衡位置各自回答自己的问题',
  english: 'Rates, Activation Energy, Catalysis, and Equilibrium',
  task: '研究虚拟可逆体系 A ⇌ B：由初速求反应级数和活化能，设置无催化对照，再比较两条路径达到同一动态平衡的快慢。',
  estimatedMinutes: 35,
  summary: {
    question: '浓度和温度怎样改变速率，催化剂为什么能缩短达到平衡的时间却不移动平衡？',
    connections: [
      { title: '初速与级数', text: '恒温下改变初始浓度，用初速倍数确定经验速率方程的指数。', lessonIds: ['reaction-rate'] },
      { title: 'Arrhenius 与催化', text: '温度扫描给出表观活化能；同温对照显示降低能垒带来的加速。', lessonIds: ['reaction-rate', 'catalysis'] },
      { title: '动态平衡', text: '正、逆速率最终相等且不为零；催化剂同时加速两方向，不改变同温 K。', lessonIds: ['dynamic-equilibrium', 'catalysis'] },
    ],
    formulas: [
      { expression: 'r₀ = k[A]₀ᵐ', condition: '初速阶段逆反应可忽略；求级数时必须恒温' },
      { expression: 'k = A·e^(−Eₐ/RT)', condition: '对照与催化模型采用相同指前因子' },
      { expression: 'ln k = −Eₐ/(RT) + ln A', condition: '用 ln k 对 1/T 的斜率求 Eₐ' },
      { expression: 'r₊ = k₊[A]²，r₋ = k₋[A][B]，K = k₊/k₋ = 4', condition: '298 K 标准动态平衡模型；催化正逆过程按相同倍数加速' },
    ],
    checkpoints: [
      '至少用四种初始浓度，并做平行测定检查重复性。',
      '每个温度点都先恒温再采集初速，由 k=r₀/[A]₀² 取得 k。',
      '催化实验必须有无催化、同温、同浓度对照。',
      '分别比较达到平衡的时间和最终组成，不把“更快”写成“更多产物”。',
    ],
  },
  materials: [
    { name: '虚拟 A、B 溶液', detail: 'A+B 分析总浓度保持 1.000 mol/L；初速实验使用新鲜 A 溶液。' },
    { name: '四浓度初速套件', detail: '[A]₀=0.10、0.20、0.40、0.80 mol/L，支持主实验和平行测定。' },
    { name: '恒温与温度扫描装置', detail: '标准扫描点为 298、308、318、328 K；关闭稳定恒温会产生温度漂移和附加读数误差。' },
    { name: '催化剂与动态平衡记录器', detail: '催化路径的 Eₐ 为 35 kJ/mol，无催化路径为 50 kJ/mol；标准平衡 K=4。' },
  ],
  safety: [
    '更换浓度或温度前清洁虚拟反应池，防止残留催化剂污染对照。',
    '催化剂应单独取用；对照实验不得接触催化剂。',
    '温度扫描后等待读数稳定，报告使用实际温度并保留初速有效数字。',
  ],
  initial: {
    kineticsConcentration: '0.10',
    kineticsTemperature: '298',
    kineticsThermostat: 'stable',
    kineticsEquilibriumPath: 'uncatalyzed',
    kineticsInitialRuns: [],
    kineticsReplicateRuns: [],
    kineticsTemperatureRuns: [],
    kineticsCatalystAdded: false,
    kineticsControl: null,
    kineticsCatalyzed: null,
    kineticsEquilibriumRuns: {},
  },
  stages: [
    {
      id: 'kinetics-order',
      title: '阶段 1：初始速率求级数',
      brief: '在 298 K 测量四种初始浓度的初速，并至少进行一次平行测定。',
      help: '主实验提供求级数的数据，平行实验用于评价重复性；未恒温的数据带有非标准温度和误差标记。',
      operations: [
        { id: 'kinetics-concentration', type: 'select', key: 'kineticsConcentration', label: '初始浓度 [A]₀', options: [
          { value: '0.10', label: '0.10 mol/L' }, { value: '0.20', label: '0.20 mol/L' },
          { value: '0.40', label: '0.40 mol/L' }, { value: '0.80', label: '0.80 mol/L' },
        ] },
        { id: 'kinetics-thermostat', type: 'select', key: 'kineticsThermostat', label: '恒温控制', options: [
          { value: 'stable', label: '开启稳定恒温' }, { value: 'drift', label: '关闭稳定恒温（允许漂移）' },
        ] },
        { id: 'collect-initial-rate', type: 'action', label: '采集当前浓度初速', detail: '保存一条主实验数据。' },
        { id: 'replicate-initial-rate', type: 'action', label: '进行平行初速测定', detail: '在当前条件下增加一条重复性数据。' },
      ],
      done: (values) => KINETICS_CONCENTRATIONS.every((concentration) => values.kineticsInitialRuns.some((run) => run.concentration === Number(concentration) && Number.isFinite(run.rate))),
    },
    {
      id: 'kinetics-temperature',
      title: '阶段 2：不同温度求活化能',
      brief: '固定 [A]₀=0.20 mol/L，完成 298、308、318、328 K 初速扫描。',
      help: '每个点由初速换算 k，再用 ln k 对实际温度的 1/T 作图；漂移数据会影响数据质量。',
      operations: [
        { id: 'kinetics-temperature-select', type: 'select', key: 'kineticsTemperature', label: '扫描目标温度', options: KINETICS_TEMPERATURES.map((temperature) => ({ value: temperature, label: `${temperature} K` })) },
        { id: 'collect-temperature-rate', type: 'action', label: '恒温并采集温度点', detail: '保存初速、k、ln k 和实际温度。' },
      ],
      done: (values) => KINETICS_TEMPERATURES.every((temperature) => values.kineticsTemperatureRuns.some((run) => run.targetTemperature === Number(temperature) && Number.isFinite(run.rateConstant))),
    },
    {
      id: 'kinetics-catalyst',
      title: '阶段 3：催化剂同温对照',
      brief: '先测无催化对照，再加催化剂测量，比较 298 K、相同浓度下的初速。',
      help: '对照与催化样品都使用 [A]₀=0.20 mol/L；若恒温漂移，两次读数温度不同，不能得到标准速率比。',
      operations: [
        { id: 'measure-control', type: 'action', label: '测量无催化剂对照', detail: '重置为无催化样品并采集初速。' },
        { id: 'add-catalyst', type: 'action', label: '加入催化剂', detail: '将正、逆反应活化能切换为较低能垒路径。' },
        { id: 'measure-catalyzed', type: 'action', label: '采集催化样品初速', detail: '保存与对照相同浓度的催化数据。' },
      ],
      done: (values) => Boolean(Number.isFinite(values.kineticsControl?.rate) && Number.isFinite(values.kineticsCatalyzed?.rate)),
    },
    {
      id: 'kinetics-equilibrium',
      title: '阶段 4：平衡组成测量',
      brief: '分别记录无催化和催化路径的 A、B 浓度—时间曲线，比较判稳时间、最终组成和正逆速率。',
      help: '选择路径后读取完整曲线。标准条件下 K=4；两条路径最终组成相同，但催化路径更快。',
      operations: [
        { id: 'kinetics-equilibrium-path', type: 'select', key: 'kineticsEquilibriumPath', label: '平衡实验路径', options: [
          { value: 'uncatalyzed', label: '无催化剂路径' }, { value: 'catalyzed', label: '催化剂路径' },
        ] },
        { id: 'read-equilibrium', type: 'action', label: '采集并读取动态平衡', detail: '保存当前路径从初始到平衡的完整组成记录。' },
      ],
      done: (values) => Boolean(values.kineticsEquilibriumRuns?.uncatalyzed?.samples?.length && values.kineticsEquilibriumRuns?.catalyzed?.samples?.length),
    },
  ],
  report: [
    {
      id: 'rate-order', label: '正反应对 A 的反应级数 m', type: 'number', min: 0, max: 4, step: 0.05,
      expected: KINETICS_TRUE_ORDER, tolerance: 0.05, category: 'calculation',
      explanation: '298 K 标准初速满足 r=k[A]²；浓度加倍使初速变为四倍，因此 m=2。',
    },
    {
      id: 'activation-energy', label: '无催化正反应的 Arrhenius 活化能 Eₐ', type: 'number', unit: 'kJ/mol', min: 0, max: 120, step: 0.1,
      expected: 50, tolerance: 1, category: 'calculation',
      explanation: '用标准温度扫描的 ln k 对 1/T 拟合，斜率乘 −R 得 50 kJ/mol。漂移点不能直接当作标准 Arrhenius 数据。',
    },
    {
      id: 'catalyst-rate-ratio', label: '298 K 催化/无催化同浓度速率比', type: 'number', min: 1, max: 1000, step: 0.1,
      expected: catalystRatio298, tolerance: 8, category: 'calculation',
      explanation: '指前因子相同且温度、浓度相同，速率比为 exp[(50000−35000)/(R×298)]，约为 426。',
    },
    {
      id: 'equilibrium-k', label: '标准动态平衡组成给出的 K=[B]/[A]', type: 'number', min: 0, max: 10, step: 0.01,
      expected: KINETICS_EQUILIBRIUM_K, tolerance: 0.08, category: 'calculation',
      explanation: '标准平衡时总浓度 1.000 mol/L，[A]=0.200、[B]=0.800 mol/L，因此 K=4。',
    },
    {
      id: 'catalyst-k', label: '加入催化剂后，同温平衡常数 K', type: 'select', category: 'interpretation',
      options: [{ value: 'unchanged', label: '不变' }, { value: 'increases', label: '增大' }, { value: 'decreases', label: '减小' }],
      expected: 'unchanged',
      explanation: '催化剂改变路径和能垒，不改变由热力学决定的同温 K。',
    },
    {
      id: 'equilibrium-speed', label: '催化剂对达到平衡所需时间的影响', type: 'select', category: 'interpretation',
      options: [{ value: 'shorter', label: '缩短，正逆过程都加快' }, { value: 'longer', label: '延长' }, { value: 'unchanged', label: '不变' }],
      expected: 'shorter',
      explanation: '催化路径降低能垒，正、逆过程均加速，因此更快达到正逆速率相等的状态。',
    },
    {
      id: 'equilibrium-composition', label: '无催化与催化路径的最终平衡组成', type: 'select', category: 'interpretation',
      options: [{ value: 'same', label: '相同，只是到达快慢不同' }, { value: 'more-b', label: '催化时 B 更多' }, { value: 'more-a', label: '催化时 A 更多' }],
      expected: 'same',
      explanation: '两种路径的标准最终组成均为 [A]=0.200、[B]=0.800 mol/L；“更快达到”不等于“平衡更偏产物”。',
    },
    {
      id: 'dynamic-equilibrium', label: '达到宏观平衡后，正、逆反应速率', type: 'select', category: 'interpretation',
      options: [{ value: 'equal-nonzero', label: '相等且均不为零' }, { value: 'both-zero', label: '都为零' }, { value: 'forward-zero', label: '只有正反应停止' }],
      expected: 'equal-nonzero',
      explanation: '动态平衡时 A、B 仍相互转化，正逆速率相等而宏观组成不再变化。',
    },
  ],
  operate: kineticsOperate,
  instrument: kineticsInstrument,
  scores: {
    operation: (values) => clampScore(100
      - (values.kineticsReplicateRuns.length ? 0 : 15)
      - (values.kineticsInitialRuns.some((run) => run.quality !== 'stable') ? 15 : 0)
      - (values.kineticsTemperatureRuns.some((run) => run.quality !== 'stable') ? 15 : 0)
      - (values.kineticsControl ? 0 : 20)
      - (values.kineticsCatalyzed ? 0 : 15)
      - (values.kineticsControl?.quality !== 'stable' || values.kineticsCatalyzed?.quality !== 'stable' ? 10 : 0)
      - (Object.values(values.kineticsEquilibriumRuns).some((run) => run.quality !== 'stable') ? 10 : 0)),
    data: (values) => clampScore(100
      - (values.kineticsInitialRuns.some((run) => run.quality !== 'stable') ? 25 : 0)
      - (values.kineticsTemperatureRuns.some((run) => run.quality !== 'stable') ? 25 : 0)
      - (values.kineticsControl?.quality !== 'stable' || values.kineticsCatalyzed?.quality !== 'stable' ? 20 : 0)
      - (Object.values(values.kineticsEquilibriumRuns).some((run) => run.quality !== 'stable') ? 15 : 0)
      - (values.kineticsReplicateRuns.length ? 0 : 10)),
  },
};
