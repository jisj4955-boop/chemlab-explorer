const R = 8.314462618;
const clampScore = (value) => Math.max(0, Math.min(100, Math.round(value)));
const fixed = (value, digits = 3) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const scientific = (value, digits = 3) => Number.isFinite(value) ? value.toExponential(digits) : '—';
const finitePoints = (points) => points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));

// 碘钟体系：S2O8^2- + 2I- -> I2 + 2SO4^2-（慢）；I2 + 2S2O3^2- -> 2I- + S4O6^2-（快）。
// 每组固定 [S2O3^2-]0 = 0.0020 mol/L、淀粉 2 mL，v = [S2O3^2-]0/(2*dt) = 0.0010/dt。
const CLOCK_THIOSULFATE = 0.0020;
const CLOCK_RATE_NUMERATOR = CLOCK_THIOSULFATE / 2; // 0.0010 mol/L

// 级数实验（恒温水浴，温度固定）：
// 第一组固定 [S2O8^2-]=0.040，变 [I-]；第二组固定 [I-]=0.080，变 [S2O8^2-]。
const CLOCK_ORDER_TIMES = {
  '0.040|0.040': 88.0,
  '0.080|0.040': 44.0,
  '0.160|0.040': 22.0,
  '0.320|0.040': 11.0,
  '0.080|0.080': 22.0,
  '0.080|0.160': 11.0,
};
const CLOCK_ORDER_KEYS = Object.keys(CLOCK_ORDER_TIMES);
const CLOCK_SERIES_B_KEYS = ['0.080|0.040', '0.080|0.080', '0.080|0.160'];

// Arrhenius 实验：配方 [I-]=0.080、[S2O8^2-]=0.040，Ea 约 52.0 kJ/mol。
const CLOCK_TEMPERATURE_TIMES = { '293': 120.0, '303': 59.3, '313': 30.8, '323': 17.1 };
const CLOCK_TEMPERATURES = Object.keys(CLOCK_TEMPERATURE_TIMES);
const CLOCK_ARRHENIUS_IODIDE = 0.080;
const CLOCK_ARRHENIUS_PERSULFATE = 0.040;

// 催化与预测
const CLOCK_CONTROL_TIME = 120.0;
const CLOCK_CATALYZED_TIME = 25.0;
const CLOCK_PREDICT_TIME = 11.1;
const CLOCK_PREDICT_IODIDE = 0.160;
const CLOCK_PREDICT_PERSULFATE = 0.080;
const CLOCK_DEVIATION_LIMIT = 0.2;

const clockK = (time, iodide, persulfate) => CLOCK_RATE_NUMERATOR / time / (iodide * persulfate);
const CLOCK_STAGE_PREFIX = {
  'kc-order': 'kc',
  'kc-temperature': 'kc-temp',
  'kc-catalyst': 'kc-catalyst',
  'kc-predict': 'kc-predict',
};
const emptyClockPrep = () => ({
  iodideMeasured: 0,
  persulfateMeasured: 0,
  thioMeasured: 0,
  iodideAdded: 0,
  persulfateAdded: 0,
  thioAdded: 0,
  iodideRecipe: null,
  persulfateRecipe: null,
  startKind: null,
  resetRequired: false,
});
const transferredMl = (payload) => {
  const volume = Number(payload?.ml);
  return Number.isFinite(volume) && volume > 0 ? volume : 0;
};
const clockPrepReady = (prep) => Boolean(prep.iodideAdded && prep.persulfateAdded && prep.thioAdded && !prep.resetRequired);
const clockPrepOperations = (prefix) => [
  { id: `${prefix}-measure-iodide`, type: 'action', label: 'KI 量入专用空量筒', detail: '独立 KI 试剂瓶 → 空量筒。' },
  { id: `${prefix}-add-iodide`, type: 'action', label: 'KI 量筒倒空进反应管', detail: '记录本组真实加入体积。' },
  { id: `${prefix}-measure-persulfate`, type: 'action', label: '过硫酸钾量入另一支空量筒', detail: '与 KI 分开量取。' },
  { id: `${prefix}-add-persulfate`, type: 'action', label: '过硫酸钾量筒倒空进反应管', detail: '真实转移，不预装。' },
  { id: `${prefix}-measure-thiosulfate`, type: 'action', label: '硫代硫酸钠—淀粉液吸入空移液管', detail: '每组重新量取。' },
  { id: `${prefix}-add-thiosulfate`, type: 'action', label: '移液管放液进反应管', detail: '三种液体都加入后才能搅拌。' },
  { id: `${prefix}-reset-tube`, type: 'action', label: '本组旧液倒入废液杯', detail: '计时结束后倒空，再配下一组。' },
];

function clockRateConstant(values) {
  const run = values.clockOrderRuns?.['0.080|0.040'];
  const time = Number.isFinite(run?.time) ? run.time : CLOCK_ORDER_TIMES['0.080|0.040'];
  return clockK(time, CLOCK_ARRHENIUS_IODIDE, CLOCK_ARRHENIUS_PERSULFATE);
}

function clockArrheniusEa(values) {
  const points = Object.values(values.clockTemperatureRuns || {})
    .filter((run) => Number.isFinite(run.inverseTemperature) && Number.isFinite(run.lnK));
  if (points.length < 2) return 52.0;
  const meanX = points.reduce((sum, point) => sum + point.inverseTemperature, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.lnK, 0) / points.length;
  const denominator = points.reduce((sum, point) => sum + (point.inverseTemperature - meanX) ** 2, 0);
  if (denominator <= 0) return 52.0;
  const slope = points.reduce((sum, point) => sum
    + (point.inverseTemperature - meanX) * (point.lnK - meanY), 0) / denominator;
  return -slope * R / 1000;
}

function clockOperate(values, stageId, operation, payload) {
  const stable = values.clockThermostat === 'stable';
  const driftFactor = (index) => (stable ? 1 : 1 + 0.08 * ((index % 3) - 1));
  const prefix = CLOCK_STAGE_PREFIX[stageId];
  const prep = { ...emptyClockPrep(), ...values.clockPrep?.[stageId] };
  const savePrep = (nextPrep, extra = {}) => ({
    ...values,
    ...extra,
    clockPrep: { ...values.clockPrep, [stageId]: nextPrep },
  });

  if (prefix && operation.id.startsWith(`${prefix}-`)) {
    const step = operation.id.slice(prefix.length + 1);
    const reagents = [
      ['iodide', 'KI'],
      ['persulfate', 'K₂S₂O₈'],
      ['thiosulfate', 'Na₂S₂O₃＋淀粉'],
    ];
    for (const [reagent, name] of reagents) {
      const measuredKey = reagent === 'thiosulfate' ? 'thioMeasured' : `${reagent}Measured`;
      const addedKey = reagent === 'thiosulfate' ? 'thioAdded' : `${reagent}Added`;
      if (step === `measure-${reagent}`) {
        const volume = transferredMl(payload);
        if (prep.resetRequired) return { values: { ...values }, message: '反应管里还是上一组旧液，先倒入废液杯再重新量取。' };
        if (!volume) return { values: { ...values }, message: `${name} 还没有实际量入空量取器皿。` };
        const recipeKey = reagent === 'iodide' ? 'iodideRecipe' : reagent === 'persulfate' ? 'persulfateRecipe' : null;
        return {
          values: savePrep({
            ...prep,
            [measuredKey]: volume,
            ...(recipeKey ? { [recipeKey]: reagent === 'iodide' ? values.clockIodide : values.clockPersulfate } : {}),
          }),
          message: `已为本组量取 ${volume.toFixed(2)} mL ${name}，尚未倒入反应管。`,
        };
      }
      if (step === `add-${reagent}`) {
        const volume = transferredMl(payload);
        if (!prep[measuredKey] || !volume) return { values: { ...values }, message: `${name} 还没有从量取器皿真实转入反应管。` };
        return {
          values: savePrep({ ...prep, [addedKey]: volume, startKind: null }),
          message: `${name} 量取器皿已倒空，${volume.toFixed(2)} mL 液体进入反应管。`,
        };
      }
    }
    if (step === 'reset-tube') {
      if (!prep.resetRequired || !transferredMl(payload)) return { values: { ...values }, message: '本组计时结束后，才能把反应管旧液真实倒入废液杯。' };
      return {
        values: savePrep(emptyClockPrep(), stageId === 'kc-catalyst' ? { clockCatalystAdded: false } : {}),
        message: '上一组反应液已倒空，反应管可以重新配样。',
      };
    }
  }

  const requireReady = () => {
    if (!clockPrepReady(prep)) return '三种液体都必须分别量取并真实加入空反应管。';
    if (prep.startKind) return '本组已经搅拌开始计时，请读取变蓝时间。';
    return null;
  };

  if (stageId === 'kc-order' && operation.id === 'kc-start-run') {
    const blocked = requireReady();
    if (blocked) return { values: { ...values }, message: blocked };
    if (prep.iodideRecipe !== values.clockIodide || prep.persulfateRecipe !== values.clockPersulfate) {
      return { values: { ...values }, message: '量取后改了浓度档，当前管内液体与所选配方不一致，请倒空重配。' };
    }
    return { values: savePrep({ ...prep, startKind: 'order' }), message: '三种液体已用玻璃棒混合，秒表启动，等待变蓝。' };
  }

  if (stageId === 'kc-temperature' && operation.id === 'kc-start-temperature') {
    const blocked = requireReady();
    if (blocked) return { values: { ...values }, message: blocked };
    return { values: savePrep({ ...prep, startKind: 'temperature' }), message: `${values.clockTemperature} K 下重新配好的样品已搅拌，秒表启动。` };
  }

  if (stageId === 'kc-catalyst' && ['kc-start-control', 'kc-start-catalyzed'].includes(operation.id)) {
    const blocked = requireReady();
    if (blocked) return { values: { ...values }, message: blocked };
    const catalyzed = operation.id === 'kc-start-catalyzed';
    if (catalyzed && !values.clockCatalystAdded) return { values: { ...values }, message: '催化组还没有实际加入 2 滴 CuSO₄。' };
    if (!catalyzed && values.clockCatalystAdded) return { values: { ...values }, message: '这一管已经加入催化剂，不能当作无催化对照。' };
    return { values: savePrep({ ...prep, startKind: catalyzed ? 'catalyzed' : 'control' }), message: catalyzed ? '催化组已搅拌并开始计时。' : '无催化对照组已搅拌并开始计时。' };
  }

  if (stageId === 'kc-predict' && operation.id === 'kc-start-prediction') {
    const blocked = requireReady();
    if (blocked) return { values: { ...values }, message: blocked };
    return { values: savePrep({ ...prep, startKind: 'prediction' }), message: '预测配方已亲手配好并搅拌，秒表启动。' };
  }

  if (stageId === 'kc-order' && operation.id === 'kc-collect-run') {
    if (prep.startKind !== 'order') return { values: { ...values }, message: '当前配方还没有完成三种液体的量取、转移和搅拌启动。' };
    const key = `${values.clockIodide}|${values.clockPersulfate}`;
    const ideal = CLOCK_ORDER_TIMES[key];
    if (!Number.isFinite(ideal)) {
      return {
        values: { ...values },
        message: `配方 [I⁻]=${values.clockIodide}、[S₂O₈²⁻]=${values.clockPersulfate} 不在方案内：第一组固定 [S₂O₈²⁻]=0.040，第二组固定 [I⁻]=0.080。`,
      };
    }
    const iodide = Number(values.clockIodide);
    const persulfate = Number(values.clockPersulfate);
    const index = Object.keys(values.clockOrderRuns || {}).length;
    const time = ideal * driftFactor(index);
    const rate = CLOCK_RATE_NUMERATOR / time;
    const record = {
      iodide,
      persulfate,
      time,
      rate,
      rateConstant: rate / (iodide * persulfate),
      quality: stable ? 'stable' : 'drift',
    };
    return {
      values: savePrep(
        { ...prep, startKind: null, resetRequired: true },
        { clockOrderRuns: { ...values.clockOrderRuns, [key]: record } },
      ),
      message: stable
        ? `配方 ${key.replace('|', ' / ')} 的变蓝时间 ${time.toFixed(1)} s 已记录，可换下一个配方或重复本配方。`
        : `变蓝时间 ${time.toFixed(1)} s 已记录，但水浴温度发生漂移，该时间带质量标记，不能当作标准数据。`,
    };
  }

  if (stageId === 'kc-temperature' && operation.id === 'kc-collect-temperature') {
    if (prep.startKind !== 'temperature') return { values: { ...values }, message: '当前温度点还没有重新配样并搅拌启动。' };
    const key = values.clockTemperature;
    const ideal = CLOCK_TEMPERATURE_TIMES[key];
    const targetTemperature = Number(key);
    const index = Object.keys(values.clockTemperatureRuns || {}).length;
    const time = ideal * driftFactor(index);
    const rate = CLOCK_RATE_NUMERATOR / time;
    const rateConstant = clockK(time, CLOCK_ARRHENIUS_IODIDE, CLOCK_ARRHENIUS_PERSULFATE);
    const record = {
      targetTemperature,
      time,
      rate,
      rateConstant,
      lnK: Math.log(rateConstant),
      inverseTemperature: 1 / targetTemperature,
      quality: stable ? 'stable' : 'drift',
    };
    return {
      values: savePrep(
        { ...prep, startKind: null, resetRequired: true },
        { clockTemperatureRuns: { ...values.clockTemperatureRuns, [key]: record } },
      ),
      message: stable
        ? `${key} K 变蓝时间 ${time.toFixed(1)} s 已记录，可换算 k、ln k 与 1/T。`
        : `${key} K 扫描点已记录，但水浴温度漂移，该时间带质量标记，会影响 Arrhenius 拟合。`,
    };
  }

  if (stageId === 'kc-catalyst' && operation.id === 'kc-measure-control') {
    if (prep.startKind !== 'control') return { values: { ...values }, message: '无催化对照还没有重新配样并搅拌启动。' };
    const index = (values.clockCatalystControl ? 1 : 0) + (values.clockCatalyzed ? 1 : 0);
    const time = CLOCK_CONTROL_TIME * driftFactor(index);
    return {
      values: savePrep(
        { ...prep, startKind: null, resetRequired: true },
        {
          clockCatalystAdded: false,
          clockCatalystControl: {
            time,
            rate: CLOCK_RATE_NUMERATOR / time,
            quality: stable ? 'stable' : 'drift',
          },
        },
      ),
      message: stable
        ? `293 K 无催化剂对照已测量：变蓝时间 ${time.toFixed(1)} s。催化实验须用同一配方和温度。`
        : '对照已测量，但水浴温度漂移，该时间带质量标记，与催化样品不构成标准同温对照。',
    };
  }

  if (stageId === 'kc-catalyst' && operation.id === 'kc-add-catalyst') {
    if (!clockPrepReady(prep) || prep.startKind) return { values: { ...values }, message: '先为催化组重新量取并加入三种液体，再滴加 CuSO₄。' };
    return {
      values: { ...values, clockCatalystAdded: true },
      message: '已加入 2 滴 0.10 mol/L CuSO₄；Cu²⁺ 提供低活化能路径，但不改变反应的焓变和平衡位置。',
    };
  }

  if (stageId === 'kc-catalyst' && operation.id === 'kc-measure-catalyzed') {
    if (prep.startKind !== 'catalyzed') return { values: { ...values }, message: '催化组还没有重新配样、加催化剂并搅拌启动。' };
    if (!values.clockCatalystAdded) {
      return { values: { ...values }, message: '尚未加入 CuSO₄ 催化剂，无法取得催化样品读数。' };
    }
    const time = CLOCK_CATALYZED_TIME * driftFactor(1);
    const controlFirst = Boolean(values.clockCatalystControl);
    return {
      values: savePrep(
        { ...prep, startKind: null, resetRequired: true },
        {
          clockCatalyzed: {
            time,
            rate: CLOCK_RATE_NUMERATOR / time,
            quality: stable ? 'stable' : 'drift',
            controlFirst,
          },
        },
      ),
      message: controlFirst
        ? (stable
          ? `催化样品变蓝时间 ${time.toFixed(1)} s 已记录，可与同温对照比较。`
          : `催化样品变蓝时间 ${time.toFixed(1)} s 已记录，但温度漂移，该读数带质量标记。`)
        : '催化读数已记录，但之前没有测对照，顺序颠倒使比较缺少基准，操作将被扣分。',
    };
  }

  if (stageId === 'kc-predict' && operation.id === 'kc-run-prediction') {
    if (prep.startKind !== 'prediction') return { values: { ...values }, message: '预测配方还没有完成量取、转移和搅拌启动。' };
    const predicted = Number(values.clockPredictedTime);
    if (!Number.isFinite(predicted) || predicted <= 0) {
      return { values: { ...values }, message: '请先用阶段 1 拟合的 k 计算并填写预测变蓝时间，再做验证实验。' };
    }
    const measured = CLOCK_PREDICT_TIME * driftFactor(0);
    const deviation = Math.abs(predicted - measured) / measured;
    return {
      values: savePrep(
        { ...prep, startKind: null, resetRequired: true },
        {
          clockPrediction: {
            iodide: CLOCK_PREDICT_IODIDE,
            persulfate: CLOCK_PREDICT_PERSULFATE,
            predicted,
            measured,
            deviation,
            quality: stable ? 'stable' : 'drift',
          },
        },
      ),
      message: deviation <= CLOCK_DEVIATION_LIMIT
        ? `实测变蓝 ${measured.toFixed(1)} s，与预测 ${predicted.toFixed(1)} s 的相对偏差为 ${(deviation * 100).toFixed(1)}%，速率方程外推成立。`
        : `实测变蓝 ${measured.toFixed(1)} s，与预测 ${predicted.toFixed(1)} s 偏差 ${(deviation * 100).toFixed(1)}%，超过 20%，数据分将被扣减；请检查你用的 k 来自哪组条件。`,
    };
  }

  return { values: { ...values }, message: '当前操作没有产生新的实验数据。' };
}

function clockInstrument(values, state) {
  const activeStage = state?.activeStage ?? 0;
  const orderRuns = CLOCK_ORDER_KEYS
    .map((key) => values.clockOrderRuns?.[key])
    .filter(Boolean);
  const temperatureRuns = Object.values(values.clockTemperatureRuns || {})
    .sort((a, b) => a.targetTemperature - b.targetTemperature);
  const metrics = [
    { label: '恒温状态', value: values.clockThermostat === 'stable' ? '稳定' : '存在漂移', tone: values.clockThermostat === 'stable' ? 'good' : 'warn' },
    { label: '[S₂O₃²⁻]₀', value: `${fixed(CLOCK_THIOSULFATE, 4)} mol/L` },
    { label: '级数实验记录', value: `${orderRuns.length}/${CLOCK_ORDER_KEYS.length} 组` },
  ];
  let table = null;
  let curve = null;

  if (activeStage === 0) {
    if (orderRuns.length) {
      table = {
        headers: ['系列', '[I⁻]₀ / (mol·L⁻¹)', '[S₂O₈²⁻]₀ / (mol·L⁻¹)', 'Δt / s', 'v / (mol·L⁻¹·s⁻¹)', 'k / (L·mol⁻¹·s⁻¹)', '质量'],
        rows: orderRuns.map((run) => {
          const key = `${run.iodide.toFixed(3)}|${run.persulfate.toFixed(3)}`;
          return [
            CLOCK_SERIES_B_KEYS.includes(key) && run.persulfate !== 0.040 ? '二（变 [S₂O₈²⁻]）' : '一（变 [I⁻]）',
            fixed(run.iodide, 3), fixed(run.persulfate, 3), fixed(run.time, 1),
            scientific(run.rate, 3), scientific(run.rateConstant, 3),
            run.quality === 'stable' ? '恒温' : '漂移',
          ];
        }),
      };
      curve = {
        title: '初速与所变反应物浓度',
        xLabel: '所变反应物浓度 / (mol·L⁻¹)',
        yLabel: 'v / (mol·L⁻¹·s⁻¹)',
        series: [
          { name: '第一组（固定 [S₂O₈²⁻]=0.040）', color: '#4f8fba', points: finitePoints(orderRuns.filter((run) => run.persulfate === 0.040).map((run) => ({ x: run.iodide, y: run.rate }))) },
          { name: '第二组（固定 [I⁻]=0.080）', color: '#ef8354', points: finitePoints(orderRuns.filter((run) => run.persulfate !== 0.040).map((run) => ({ x: run.persulfate, y: run.rate }))) },
        ],
        markers: [],
      };
    }
  } else if (activeStage === 1) {
    metrics.push({ label: '温度扫描点', value: `${temperatureRuns.length}/${CLOCK_TEMPERATURES.length} 组` });
    if (temperatureRuns.length) {
      table = {
        headers: ['T / K', 'Δt / s', 'v / (mol·L⁻¹·s⁻¹)', 'k / (L·mol⁻¹·s⁻¹)', 'ln k', '1/T / K⁻¹', '质量'],
        rows: temperatureRuns.map((run) => [
          fixed(run.targetTemperature, 0), fixed(run.time, 1), scientific(run.rate, 3),
          scientific(run.rateConstant, 3), fixed(run.lnK, 4), scientific(run.inverseTemperature, 4),
          run.quality === 'stable' ? '恒温' : '漂移',
        ]),
      };
      curve = {
        title: 'Arrhenius 原始数据图',
        xLabel: '1/T / K⁻¹',
        yLabel: 'ln k',
        series: [{ name: '温度扫描', color: '#6c5ce7', points: finitePoints(temperatureRuns.map((run) => ({ x: run.inverseTemperature, y: run.lnK }))) }],
        markers: [],
      };
    }
  } else if (activeStage === 2) {
    const comparison = [
      values.clockCatalystControl ? { name: '无催化剂对照', ...values.clockCatalystControl, order: '—' } : null,
      values.clockCatalyzed ? { name: '加 2 滴 CuSO₄', ...values.clockCatalyzed, order: values.clockCatalyzed.controlFirst ? '对照在前' : '缺对照' } : null,
    ].filter(Boolean);
    if (values.clockCatalystControl && values.clockCatalyzed
      && Number.isFinite(values.clockCatalystControl.time) && Number.isFinite(values.clockCatalyzed.time)
      && values.clockCatalyzed.time > 0) {
      metrics.push({ label: '催化加速倍数 Δt对照/Δt催化', value: fixed(values.clockCatalystControl.time / values.clockCatalyzed.time, 2) });
    }
    if (comparison.length) {
      table = {
        headers: ['实验', 'Δt / s', 'v / (mol·L⁻¹·s⁻¹)', '顺序', '质量'],
        rows: comparison.map((run) => [
          run.name, fixed(run.time, 1), scientific(run.rate, 3), run.order,
          run.quality === 'stable' ? '恒温' : '漂移',
        ]),
      };
    }
  } else if (activeStage === 3) {
    const prediction = values.clockPrediction;
    if (prediction) {
      metrics.push({ label: '预测相对偏差', value: `${fixed(prediction.deviation * 100, 1)} %`, tone: prediction.deviation <= CLOCK_DEVIATION_LIMIT ? 'good' : 'warn' });
      table = {
        headers: ['新配方 [I⁻]₀', '新配方 [S₂O₈²⁻]₀', '预测 Δt / s', '实测 Δt / s', '相对偏差', '质量'],
        rows: [[
          fixed(prediction.iodide, 3), fixed(prediction.persulfate, 3), fixed(prediction.predicted, 1),
          fixed(prediction.measured, 1), `${fixed(prediction.deviation * 100, 1)} %`,
          prediction.quality === 'stable' ? '恒温' : '漂移',
        ]],
      };
    } else {
      metrics.push({ label: '新配方', value: `[I⁻]=${fixed(CLOCK_PREDICT_IODIDE, 3)}、[S₂O₈²⁻]=${fixed(CLOCK_PREDICT_PERSULFATE, 3)} mol/L` });
    }
  }

  return {
    title: '碘钟反应动力学工作站',
    status: values.clockPrediction
      ? '预测验证已完成，可整理章末报告'
      : values.clockCatalyzed ? '催化对照数据已保存'
        : temperatureRuns.length ? 'Arrhenius 温度扫描进行中'
          : orderRuns.length ? '级数计时实验进行中' : '等待第一组变蓝计时',
    visual: 'kinetics',
    metrics,
    table,
    curve,
    note: '仪器只给出各配方的变蓝时间与换算的 v、k；级数、活化能和预测偏差需在报告中自己计算。',
  };
}

export const CLOCK_CAPSTONE = {
  id: 'kinetics-capstone',
  module: 'kinetics',
  title: '碘钟反应：级数、活化能、催化与预测',
  subtitle: '一次变蓝就是一个数据点，把速率方程用起来',
  english: 'Iodine Clock: Orders, Activation Energy, Catalysis, and Prediction',
  task: '用碘钟反应计时：初始速率法定出 m 和 n 并求 k，变温扫描求活化能，做 Cu²⁺ 催化同温对照，最后用自己拟合的 k 预测新配方的变蓝时间并验证。',
  estimatedMinutes: 40,
  summary: {
    question: '变蓝时间怎样换算成速率？由速率方程拟合出的 k 能不能预测一个没做过的配方？',
    connections: [
      { title: '初速与级数', text: '固定一种反应物、改变另一种，用变蓝时间的倍数关系定出经验级数 m 和 n。', lessonIds: ['reaction-rate'] },
      { title: 'Arrhenius 与活化能', text: '同一配方在四个温度下计时，ln k 对 1/T 的斜率给出活化能。', lessonIds: ['reaction-rate', 'catalysis'] },
      { title: '催化剂与平衡', text: 'Cu²⁺ 缩短变蓝时间靠的是降低活化能；它不改变焓变，也不移动平衡位置。', lessonIds: ['catalysis', 'dynamic-equilibrium'] },
    ],
    formulas: [
      { expression: 'v = Δc/Δt = [S₂O₃²⁻]₀/(2·Δt) = 0.0010/Δt', condition: '每组固定 [S₂O₃²⁻]₀=0.0020 mol/L；变蓝瞬间 S₂O₃²⁻ 恰好耗尽' },
      { expression: 'v = k[I⁻]ᵐ[S₂O₈²⁻]ⁿ（本实验 m=1、n=1）', condition: '恒温、初始速率近似；由两组配方分别定 m 和 n' },
      { expression: 'ln k = ln A − Eₐ/(RT)', condition: 'Eₐ 在 293–323 K 内近似不变；斜率 = −Eₐ/R' },
      { expression: 'Δt预测 = 0.0010/(k[I⁻]新[S₂O₈²⁻]新)', condition: '把阶段 1 拟合的 k 外推到新配方，再与实测比较' },
    ],
    checkpoints: [
      '先想清楚变蓝对应的是 S₂O₃²⁻ 耗尽，而不是碘离子耗尽。',
      '定级数时只让一种反应物浓度变化，另一种必须固定。',
      '每个温度点都先恒温再计时；漂移数据带质量标记。',
      '催化实验必须先测同温同配方对照，再加催化剂。',
      '预测要用自己拟合的 k，偏差超过 20% 要能说出问题出在哪。',
    ],
  },
  materials: [
    { name: '过硫酸钾溶液', detail: '提供 S₂O₈²⁻，浓度档 0.040、0.080、0.160 mol/L。' },
    { name: '碘化钾溶液', detail: '提供 I⁻，浓度档 0.040、0.080、0.160、0.320 mol/L。' },
    { name: '硫代硫酸钠与淀粉混合液', detail: '每组固定 [S₂O₃²⁻]₀=0.0020 mol/L、淀粉 2 mL，作变蓝指示。' },
    { name: '恒温水浴与秒表', detail: '级数实验在固定温度下进行；Arrhenius 扫描点 293、303、313、323 K。关闭恒温会引入漂移。' },
    { name: 'CuSO₄ 催化剂', detail: '0.10 mol/L，每份样品加 2 滴；催化实验在 293 K 与对照同配方。' },
  ],
  safety: [
    '过硫酸盐是强氧化剂，避免接触皮肤和衣物，取用后立即盖瓶。',
    '碘液会染色并刺激皮肤，溅到手上立刻用大量清水冲洗。',
    '含碘、含铜废液分类回收到指定废液桶，不得直接倒入水槽。',
    '恒温水浴换温前先取出反应杯，防止烫伤和温度计破裂。',
  ],
  initial: {
    clockThermostat: 'stable',
    clockIodide: '0.040',
    clockPersulfate: '0.040',
    clockTemperature: '293',
    clockPredictedTime: null,
    clockOrderRuns: {},
    clockTemperatureRuns: {},
    clockCatalystAdded: false,
    clockCatalystControl: null,
    clockCatalyzed: null,
    clockPrediction: null,
    clockPrep: Object.fromEntries(Object.keys(CLOCK_STAGE_PREFIX).map((stageId) => [stageId, emptyClockPrep()])),
  },
  stages: [
    {
      id: 'kc-order',
      title: '阶段 1：初始速率法定级数',
      brief: '第一组固定 [S₂O₈²⁻]=0.040，把 [I⁻] 从 0.040 变到 0.320；第二组固定 [I⁻]=0.080，把 [S₂O₈²⁻] 从 0.040 变到 0.160，共 6 个配方各计时一次。',
      help: '浓度加倍、变蓝时间减半说明 v 加倍，对应一级。选浓度后点采集计时；同一配方可重复采集覆盖旧记录。未恒温的数据会带漂移标记。',
      operations: [
        { id: 'kc-iodide-select', type: 'select', key: 'clockIodide', label: '[I⁻]₀', options: [
          { value: '0.040', label: '0.040 mol/L' }, { value: '0.080', label: '0.080 mol/L' },
          { value: '0.160', label: '0.160 mol/L' }, { value: '0.320', label: '0.320 mol/L' },
        ] },
        { id: 'kc-persulfate-select', type: 'select', key: 'clockPersulfate', label: '[S₂O₈²⁻]₀', options: [
          { value: '0.040', label: '0.040 mol/L' }, { value: '0.080', label: '0.080 mol/L' },
          { value: '0.160', label: '0.160 mol/L' },
        ] },
        { id: 'kc-thermostat', type: 'select', key: 'clockThermostat', label: '恒温控制', options: [
          { value: 'stable', label: '开启稳定恒温' }, { value: 'drift', label: '关闭恒温（允许漂移）' },
        ] },
        ...clockPrepOperations('kc'),
        { id: 'kc-start-run', type: 'action', label: '玻璃棒搅拌并启动秒表', detail: '确认三种液体都已加入当前配方。' },
        { id: 'kc-collect-run', type: 'action', label: '读取本组变蓝时间', detail: '记录当前配方的 Δt，并换算 v 和 k。' },
      ],
      done: (values) => CLOCK_ORDER_KEYS.every((key) => Number.isFinite(values.clockOrderRuns?.[key]?.time)),
    },
    {
      id: 'kc-temperature',
      title: '阶段 2：变温扫描求活化能',
      brief: '配方固定为 [I⁻]=0.080、[S₂O₈²⁻]=0.040，在 293、303、313、323 K 各计时一次，用 ln k 对 1/T 拟合求 Eₐ。',
      help: '每个温度先选温度再采集。k 由 v=0.0010/Δt 和 k=v/([I⁻][S₂O₈²⁻]) 换算；漂移点会污染拟合。',
      operations: [
        { id: 'kc-temperature-select', type: 'select', key: 'clockTemperature', label: '水浴温度', options: CLOCK_TEMPERATURES.map((temperature) => ({ value: temperature, label: `${temperature} K` })) },
        ...clockPrepOperations('kc-temp'),
        { id: 'kc-start-temperature', type: 'action', label: '当前温度下搅拌并启动秒表', detail: '每个温度点都重新配样。' },
        { id: 'kc-collect-temperature', type: 'action', label: '读取该温度的变蓝时间', detail: '保存当前温度的 Δt、k、ln k 和 1/T。' },
      ],
      done: (values) => CLOCK_TEMPERATURES.every((temperature) => Number.isFinite(values.clockTemperatureRuns?.[temperature]?.rateConstant)),
    },
    {
      id: 'kc-catalyst',
      title: '阶段 3：Cu²⁺ 催化同温对照',
      brief: '293 K、同配方先测无催化剂对照，再加 2 滴 0.10 mol/L CuSO₄ 测催化样品，比较两次变蓝时间。',
      help: '顺序很重要：必须先对照后催化。颠倒顺序或温度漂移都会扣分。',
      operations: [
        ...clockPrepOperations('kc-catalyst'),
        { id: 'kc-start-control', type: 'action', label: '无催化对照组搅拌并计时', detail: '第一管不加 CuSO₄。' },
        { id: 'kc-measure-control', type: 'action', label: '读取无催化对照变蓝时间', detail: '记录后倒空，再为催化组重新配样。' },
        { id: 'kc-add-catalyst', type: 'action', label: '催化组加入 2 滴 CuSO₄', detail: '只加入重新配好的第二管。' },
        { id: 'kc-start-catalyzed', type: 'action', label: '催化组搅拌并启动秒表', detail: '与对照使用同温同配方。' },
        { id: 'kc-measure-catalyzed', type: 'action', label: '读取催化组变蓝时间', detail: '保存与对照同温同配方的催化计时。' },
      ],
      done: (values) => Boolean(Number.isFinite(values.clockCatalystControl?.time) && Number.isFinite(values.clockCatalyzed?.time)),
    },
    {
      id: 'kc-predict',
      title: '阶段 4：用 k 预测新配方',
      brief: '新配方 [I⁻]=0.160、[S₂O₈²⁻]=0.080（293 K 条件）。先用阶段 1 拟合的 k 算出预测变蓝时间并填写，再做实验验证。',
      help: 'Δt预测 = 0.0010/(k×0.160×0.080)。系统记录预测与实测的相对偏差；偏差超过 20% 会扣数据分。',
      operations: [
        { id: 'kc-predicted-time', type: 'number', key: 'clockPredictedTime', label: '预测变蓝时间 Δt / s', min: 0.5, max: 600, step: 0.1 },
        ...clockPrepOperations('kc-predict'),
        { id: 'kc-start-prediction', type: 'action', label: '预测配方搅拌并启动秒表', detail: '先预测，再亲手配新配方。' },
        { id: 'kc-run-prediction', type: 'action', label: '读取预测配方的实测变蓝时间', detail: '记录实测变蓝时间和预测偏差。' },
      ],
      done: (values) => Number.isFinite(values.clockPrediction?.measured),
    },
  ],
  report: [
    {
      id: 'kc-order-m', label: '对 I⁻ 的反应级数 m', type: 'number', min: 0, max: 3, step: 0.05,
      expected: 1, tolerance: 0.05, category: 'calculation',
      explanation: '第一组中 [I⁻] 加倍、Δt 减半即 v 加倍，ln2/ln2=1，所以 m=1。',
    },
    {
      id: 'kc-order-n', label: '对 S₂O₈²⁻ 的反应级数 n', type: 'number', min: 0, max: 3, step: 0.05,
      expected: 1, tolerance: 0.05, category: 'calculation',
      explanation: '第二组中 [S₂O₈²⁻] 加倍、Δt 同样减半，n=1；总级数为 2。',
    },
    {
      id: 'kc-rate-constant', label: '阶段 1 数据给出的速率常数 k', type: 'number', unit: 'L·mol⁻¹·s⁻¹', min: 0, max: 0.05, step: 0.0001,
      expected: (values) => clockRateConstant(values), tolerance: 0.0008, category: 'calculation',
      explanation: '取 [I⁻]=0.080、[S₂O₈²⁻]=0.040 那次：v=0.0010/44.0=2.27×10⁻⁵，k=v/([I⁻][S₂O₈²⁻])≈7.1×10⁻³ L·mol⁻¹·s⁻¹。若该次数据漂移，期望值随实际记录变化。',
    },
    {
      id: 'kc-activation-energy', label: '由 Arrhenius 拟合求活化能 Eₐ', type: 'number', unit: 'kJ/mol', min: 0, max: 200, step: 0.1,
      expected: (values) => clockArrheniusEa(values),
      tolerance: (values) => Math.max(1, Math.abs(clockArrheniusEa(values)) * 0.15),
      category: 'calculation',
      explanation: 'ln k 对 1/T 作直线拟合，斜率=−Eₐ/R；四个标准温度点给出约 52 kJ/mol。',
    },
    {
      id: 'kc-blue-mechanism', label: '溶液为什么在某一瞬间才突然变蓝？', type: 'select', category: 'interpretation',
      options: [
        { value: 'thiosulfate-exhausted', label: 'S₂O₃²⁻ 耗尽后碘才开始积累，遇淀粉变蓝' },
        { value: 'iodide-exhausted', label: 'I⁻ 耗尽时碘一次性出现' },
        { value: 'starch-activated', label: '淀粉需要时间被活化后才显色' },
      ],
      expected: 'thiosulfate-exhausted',
      explanation: '快反应 I₂+2S₂O₃²⁻→2I⁻+S₄O₆²⁻ 不断消耗生成的碘；S₂O₃²⁻ 耗尽的瞬间游离碘才积累起来，与淀粉显蓝色。',
    },
    {
      id: 'kc-catalyst-principle', label: 'Cu²⁺ 让变蓝时间从 120 s 缩到 25 s，是因为它', type: 'select', category: 'interpretation',
      options: [
        { value: 'lowers-ea', label: '降低反应活化能，提供新路径' },
        { value: 'lowers-dh', label: '降低反应焓变 ΔH' },
        { value: 'raises-concentration', label: '提高了反应物浓度' },
      ],
      expected: 'lowers-ea',
      explanation: '催化剂改变反应路径、降低活化能，从而加快速率；它不改变 ΔH，也不改变反应物浓度。',
    },
    {
      id: 'kc-catalyst-thermo', label: '加入催化剂后，反应的 ΔH 和平衡位置', type: 'select', category: 'interpretation',
      options: [
        { value: 'unchanged', label: '都不变，只是更快到达' },
        { value: 'dh-changes', label: 'ΔH 变小' },
        { value: 'equilibrium-shifts', label: '平衡向产物方向移动' },
      ],
      expected: 'unchanged',
      explanation: '催化剂同等加速正、逆过程，热力学量 ΔH 与平衡常数由始终态决定，不受路径影响。',
    },
    {
      id: 'kc-predict-reading', label: '对你的预测与实测偏差，正确的解读是', type: 'select', category: 'interpretation',
      options: [
        { value: 'consistent', label: '偏差在 20% 以内，说明速率方程和 k 可以外推到新配方' },
        { value: 'deviated', label: '偏差超过 20%，说明我用的 k 或级数与新配方条件不一致' },
      ],
      expected: (values) => (Number.isFinite(values.clockPrediction?.deviation)
        && values.clockPrediction.deviation <= CLOCK_DEVIATION_LIMIT ? 'consistent' : 'deviated'),
      explanation: '若用阶段 1 恒温数据拟合的 k 外推，Δt预测=0.0010/(7.1×10⁻³×0.160×0.080)≈11.0 s，与实测 11.1 s 偏差约 1%；偏差大通常是用错了温度下的 k。',
    },
  ],
  operate: clockOperate,
  instrument: clockInstrument,
  scores: {
    operation: (values) => {
      const orderDrift = Object.values(values.clockOrderRuns || {}).some((run) => run.quality !== 'stable');
      const temperatureDrift = Object.values(values.clockTemperatureRuns || {}).some((run) => run.quality !== 'stable');
      const catalystDrift = [values.clockCatalystControl, values.clockCatalyzed]
        .some((run) => run && run.quality !== 'stable');
      const predictionDrift = Boolean(values.clockPrediction && values.clockPrediction.quality !== 'stable');
      const controlMissing = values.clockCatalyzed && values.clockCatalyzed.controlFirst === false;
      return clampScore(100
        - (orderDrift ? 15 : 0)
        - (temperatureDrift ? 15 : 0)
        - (catalystDrift ? 10 : 0)
        - (controlMissing ? 10 : 0)
        - (predictionDrift ? 5 : 0));
    },
    data: (values) => {
      const orderDrift = Object.values(values.clockOrderRuns || {}).some((run) => run.quality !== 'stable');
      const temperatureDrift = Object.values(values.clockTemperatureRuns || {}).some((run) => run.quality !== 'stable');
      const catalystDrift = [values.clockCatalystControl, values.clockCatalyzed]
        .some((run) => run && run.quality !== 'stable');
      const controlMissing = values.clockCatalyzed && values.clockCatalyzed.controlFirst === false;
      const badPrediction = Boolean(values.clockPrediction
        && Number.isFinite(values.clockPrediction.deviation)
        && values.clockPrediction.deviation > CLOCK_DEVIATION_LIMIT);
      const predictionDrift = Boolean(values.clockPrediction && values.clockPrediction.quality !== 'stable');
      return clampScore(100
        - (orderDrift ? 25 : 0)
        - (temperatureDrift ? 25 : 0)
        - (catalystDrift ? 20 : 0)
        - (controlMissing ? 10 : 0)
        - (predictionDrift ? 10 : 0)
        - (badPrediction ? 20 : 0));
    },
  },
};
