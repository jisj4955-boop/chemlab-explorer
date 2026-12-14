const R = 8.314462618;
const clampScore = (value) => Math.max(0, Math.min(100, Math.round(value)));
const fixed = (value, digits = 3) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const scientific = (value, digits = 3) => Number.isFinite(value) ? value.toExponential(digits) : '—';
const finitePoints = (points) => points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));

// Fe³⁺(aq) + SCN⁻(aq) ⇌ FeSCN²⁺(aq)（血红色），比色法测 Kc 与 ΔH。
const EPSILON = 4700;                 // ε(FeSCN²⁺) / L·mol⁻¹·cm⁻¹
const PATH_LENGTH = 1;                // 比色皿光程 / cm
const C0 = 1.0e-3;                    // 混合后 Fe³⁺、SCN⁻ 的初始浓度 / mol·L⁻¹
const MIX_ABSORBANCE = 0.686;         // 25 ℃ 平衡混合液的规范吸光度
const STANDARD_CONCENTRATIONS = [2.0e-5, 5.0e-5, 1.0e-4, 1.5e-4];
const STANDARD_ABSORBANCES = STANDARD_CONCENTRATIONS.map((c) => EPSILON * PATH_LENGTH * c);
const TEMPERATURES = ['298', '318', '338'];
const TRUE_K = { 298: 200, 318: 163.3, 338: 136.5 };
const DIRTY_STANDARD_FACTOR = 1.05;   // 指纹/未润洗对标准系列读数的抬高
const DIRTY_SAMPLE_FACTOR = 1.10;     // 对血色平衡液读数的抬高（指纹叠加未润洗）
const RUSH_MIX_FACTOR = 0.90;         // 未达平衡就读数：A 偏低
const RUSH_TEMP_FACTOR = 0.94;        // 恒温不足：A 偏低

// 由 K 解出 x = [FeSCN²⁺]eq：K(c0−x)² = x，取物理根（较小根）。
function feScnFromK(K, c0 = C0) {
  const b = 2 * K * c0 + 1;
  const discriminant = b * b - 4 * K * K * c0 * c0;
  if (!Number.isFinite(discriminant) || discriminant < 0) return c0 / 2;
  return (b - Math.sqrt(discriminant)) / (2 * K);
}

function linearRegression(points) {
  const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  const denominator = points.reduce((sum, point) => sum + (point.x - meanX) ** 2, 0);
  if (denominator <= 0) return { slope: EPSILON, intercept: 0 };
  const slope = points.reduce((sum, point) => sum + (point.x - meanX) * (point.y - meanY), 0) / denominator;
  return { slope, intercept: meanY - slope * meanX };
}

function calibrationFrom(values) {
  const points = Object.values(values.standardPoints || {})
    .filter((point) => Number.isFinite(point.concentration) && Number.isFinite(point.absorbance));
  if (!points.length) return null;
  const fit = points.length >= 2
    ? linearRegression(points.map((point) => ({ x: point.concentration, y: point.absorbance })))
    : { slope: points[0].absorbance / points[0].concentration, intercept: 0 };
  return { slope: fit.slope, intercept: fit.intercept, count: points.length };
}

function calibrationSlope(values) {
  return Number.isFinite(values.calibration?.slope) && values.calibration.slope > 0 ? values.calibration.slope : EPSILON;
}

function vantHoffRegression(values) {
  const points = Object.values(values.tempReadings || {})
    .filter((reading) => Number.isFinite(reading.inverseTemperature) && Number.isFinite(reading.lnK));
  if (points.length < 2) return { slope: 8000 / R, intercept: Math.log(200) + 8000 / (R * 298) };
  return linearRegression(points.map((reading) => ({ x: reading.inverseTemperature, y: reading.lnK })));
}

function vantHoffDeltaH(values) {
  return -vantHoffRegression(values).slope * R / 1000;
}

const transferredMl = (payload) => {
  const volume = Number(payload?.ml);
  return Number.isFinite(volume) && volume > 0 ? volume : 0;
};

function feScnOperate(values, stageId, operation, payload) {
  const dirty = values.cuvetteCare === 'dirty';

  if (stageId === 'eq-color' && operation.id === 'load-standard') {
    const volume = transferredMl(payload);
    if (values.cuvetteOccupied) return { values: { ...values }, message: '比色皿里还有上一种标准液，先倒入废液杯再装下一种。' };
    if (!volume) return { values: { ...values }, message: '空比色皿里还没有实际装入当前标准液。' };
    return { values: { ...values, standardLoadedIndex: values.standardIndex, standardLoadedMl: volume, cuvetteOccupied: true }, message: `已把 ${volume.toFixed(1)} mL ${Number(values.standardIndex) + 1} 号标准液装入空比色皿。` };
  }
  if (stageId === 'eq-color' && operation.id === 'measure-standard') {
    if (values.standardLoadedIndex !== values.standardIndex || !values.cuvetteOccupied) return { values: { ...values }, message: '当前编号的标准液尚未实际装入比色皿。' };
    const index = Number(values.standardIndex);
    const concentration = STANDARD_CONCENTRATIONS[index];
    const absorbance = STANDARD_ABSORBANCES[index] * (dirty ? DIRTY_STANDARD_FACTOR : 1);
    const point = { index, concentration, absorbance, quality: dirty ? 'dirty' : 'clean' };
    const standardPoints = { ...values.standardPoints, [values.standardIndex]: point };
    const next = { ...values, standardPoints, calibration: calibrationFrom({ ...values, standardPoints }) };
    return {
      values: next,
      message: dirty
        ? `标准液 ${index + 1}（c=${scientific(concentration, 1)} mol/L）读数 A=${fixed(absorbance, 3)}；比色皿外壁有指纹又没润洗，读数偏高约 5%。`
        : `标准液 ${index + 1}（c=${scientific(concentration, 1)} mol/L）已测：A=${fixed(absorbance, 3)}，已并入校准。`,
    };
  }

  if (stageId === 'eq-color' && operation.id === 'empty-cuvette') {
    if (!values.cuvetteOccupied || !transferredMl(payload)) return { values: { ...values }, message: '比色皿里的旧标准液还没有实际倒入废液杯。' };
    return { values: { ...values, cuvetteOccupied: false, standardLoadedIndex: null, standardLoadedMl: 0 }, message: '比色皿已倒空，可以装下一种标准液。' };
  }

  if (stageId === 'eq-mix' && ['measure-fe', 'measure-scn'].includes(operation.id)) {
    const volume = transferredMl(payload);
    const isFe = operation.id === 'measure-fe';
    if (!volume) return { values: { ...values }, message: `${isFe ? 'Fe³⁺' : 'SCN⁻'} 的空量筒里还没有实际量入溶液。` };
    return { values: { ...values, [isFe ? 'feMeasured' : 'scnMeasured']: volume }, message: `已量取 ${volume.toFixed(2)} mL ${isFe ? 'Fe(NO₃)₃' : 'KSCN'}。` };
  }
  if (stageId === 'eq-mix' && ['add-fe', 'add-scn'].includes(operation.id)) {
    const volume = transferredMl(payload);
    const isFe = operation.id === 'add-fe';
    if (!values[isFe ? 'feMeasured' : 'scnMeasured'] || !volume) return { values: { ...values }, message: '对应量筒里的溶液还没有实际倒入空混合管。' };
    return { values: { ...values, [isFe ? 'feAdded' : 'scnAdded']: volume, mixed: false, mixResult: null }, message: `${isFe ? 'Fe³⁺' : 'SCN⁻'} 量筒已倒空，${volume.toFixed(2)} mL 溶液进入混合管。` };
  }

  if (stageId === 'eq-mix' && operation.id === 'mix-solutions') {
    if (!values.feAdded || !values.scnAdded) return { values: { ...values }, message: 'Fe³⁺ 与 SCN⁻ 必须分别量取并真实加入混合管，才能搅拌。' };
    return {
      values: { ...values, mixed: true, mixResult: null },
      message: '已把 5.00 mL 0.00200 mol/L Fe(NO₃)₃ 与 5.00 mL 0.00200 mol/L KSCN 混合，Fe³⁺ 与 SCN⁻ 的初始浓度都变成 1.00×10⁻³ mol/L。',
    };
  }

  if (stageId === 'eq-mix' && operation.id === 'read-mixture') {
    if (!values.mixed) {
      return { values: { ...values }, message: '还没混合反应液，比色计里没有可测的样品。' };
    }
    const rushed = values.mixWait === 'immediate';
    const slope = calibrationSlope(values);
    const absorbance = MIX_ABSORBANCE * (dirty ? DIRTY_SAMPLE_FACTOR : 1) * (rushed ? RUSH_MIX_FACTOR : 1);
    const feScn = Math.min(absorbance / slope, C0 * 0.9);
    const remaining = C0 - feScn;
    const kc = feScn / (remaining * remaining);
    return {
      values: {
        ...values,
        mixResult: {
          absorbance,
          feScn,
          fe3: remaining,
          scn: remaining,
          Kc: kc,
          slopeUsed: slope,
          waitQuality: rushed ? 'rushed' : 'equilibrated',
          cuvetteQuality: dirty ? 'dirty' : 'rinsed',
        },
      },
      message: rushed
        ? `混合后立即读数：A=${fixed(absorbance, 3)}，颜色还在加深，这个吸光度低于平衡值，算出的 Kc 会偏小。`
        : dirty
          ? `恒温 25 ℃ 平衡后读数：A=${fixed(absorbance, 3)}；比色皿没润洗、外壁有指纹，读数偏高约 10%。`
          : `恒温 25 ℃ 等颜色稳定后读数：A=${fixed(absorbance, 3)}，[FeSCN²⁺]=${scientific(feScn, 3)} mol/L，Kc=${fixed(kc, 1)}。`,
    };
  }

  if (stageId === 'eq-temp' && operation.id === 'equilibrate-sample') {
    const held = values.eqHold === 'held';
    return {
      values: { ...values, equilibratedAt: held ? values.eqTemp : null },
      message: held
        ? `${values.eqTemp} K 水浴已恒温，混合液颜色不再变化，可以读数。`
        : '没等水浴恒温就准备读数：体系温度还没到位，颜色也未稳定。',
    };
  }

  if (stageId === 'eq-temp' && operation.id === 'read-temp') {
    const temperature = Number(values.eqTemp);
    const trueK = TRUE_K[temperature];
    const xTrue = feScnFromK(trueK);
    const trueAbsorbance = EPSILON * PATH_LENGTH * xTrue;
    const rushed = values.eqHold !== 'held' || values.equilibratedAt !== values.eqTemp;
    const slope = calibrationSlope(values);
    const absorbance = trueAbsorbance * (dirty ? DIRTY_SAMPLE_FACTOR : 1) * (rushed ? RUSH_TEMP_FACTOR : 1);
    const feScn = Math.min(absorbance / slope, C0 * 0.9);
    const remaining = C0 - feScn;
    const K = feScn / (remaining * remaining);
    const reading = {
      temperature,
      absorbance,
      feScn,
      K,
      lnK: Math.log(K),
      inverseTemperature: 1 / temperature,
      quality: rushed ? 'rushed' : 'equilibrated',
    };
    return {
      values: { ...values, tempReadings: { ...values.tempReadings, [values.eqTemp]: reading } },
      message: rushed
        ? `${temperature} K 读数已记录：A=${fixed(absorbance, 3)}、表观 K=${fixed(K, 1)}；恒温不足，反应没到达该温度的平衡，这一组被标记为低质量。`
        : `${temperature} K 平衡读数已记录：A=${fixed(absorbance, 3)}、[FeSCN²⁺]=${scientific(feScn, 3)} mol/L、K=${fixed(K, 1)}。`,
    };
  }

  if (stageId === 'eq-no2' && operation.id === 'no2-setup-baths') {
    return {
      values: { ...values, no2Baths: true },
      message: '双球泡已架好：一球浸入冰水，另一球浸入热水，两球通过连通管保持同一气体总量。',
    };
  }

  if (stageId === 'eq-no2' && operation.id === 'no2-observe-split') {
    if (!values.no2Baths) {
      return { values: { ...values }, message: '还没把双球泡分别放入冰水和热水，无从对比两球颜色。' };
    }
    return {
      values: { ...values, no2Split: { coldBulb: 'lighter', hotBulb: 'darker' } },
      message: '已记录：冰水球红棕色变浅，热水球红棕色变深。',
    };
  }

  if (stageId === 'eq-no2' && operation.id === 'no2-observe-whole') {
    const change = values.no2Whole;
    const observation = change === 'heat'
      ? { change: 'heat', color: 'darker' }
      : { change: 'cool', color: 'lighter' };
    return {
      values: { ...values, no2WholeObs: { ...values.no2WholeObs, [change]: observation } },
      message: change === 'heat'
        ? '整体升温后两球红棕色都加深，已记录。'
        : '整体降温后两球红棕色都变浅，已记录。',
    };
  }

  return { values: { ...values }, message: '当前操作没有产生新的实验数据。' };
}

function feScnInstrument(values, state) {
  const activeStage = state?.activeStage ?? 0;
  const standards = Object.values(values.standardPoints || {}).sort((a, b) => a.index - b.index);
  const readings = Object.values(values.tempReadings || {}).sort((a, b) => a.temperature - b.temperature);
  const mix = values.mixResult;
  const slope = values.calibration?.slope;
  const metrics = [
    { label: '比色皿状态', value: values.cuvetteCare === 'dirty' ? '外壁有指纹、未润洗' : '已润洗并擦干', tone: values.cuvetteCare === 'dirty' ? 'warn' : 'good' },
    { label: '标准点已测', value: `${standards.length} / 4` },
    { label: '校准斜率 k', value: Number.isFinite(slope) ? `${fixed(slope, 0)} L·mol⁻¹·cm⁻¹` : `名义 ε=${fixed(EPSILON, 0)} L·mol⁻¹·cm⁻¹`, tone: Number.isFinite(slope) ? 'good' : 'warn' },
  ];

  let table = null;
  let curve = null;
  if (activeStage === 0) {
    if (standards.length) {
      table = {
        headers: ['标准点', 'c(FeSCN²⁺) / mol·L⁻¹', 'A', 'A/c', '质量'],
        rows: standards.map((point) => [
          `${point.index + 1}`, scientific(point.concentration, 1), fixed(point.absorbance, 3),
          fixed(point.absorbance / point.concentration, 0), point.quality === 'clean' ? '润洗规范' : '皿壁脏污',
        ]),
      };
      curve = {
        title: '校准曲线：A 对 c',
        xLabel: 'c(FeSCN²⁺) / mol·L⁻¹',
        yLabel: 'A',
        series: [{ name: '标准系列', color: '#c9823f', points: finitePoints(standards.map((point) => ({ x: point.concentration, y: point.absorbance }))) }],
        markers: [],
      };
    }
  } else if (activeStage === 1) {
    metrics.push(
      { label: '混合液 A', value: mix ? fixed(mix.absorbance, 3) : '尚未读数' },
      { label: '[FeSCN²⁺]eq', value: mix ? `${scientific(mix.feScn, 3)} mol/L` : '—' },
      { label: '表观 Kc(298 K)', value: mix ? fixed(mix.Kc, 1) : '—', tone: mix ? 'good' : 'warn' },
    );
    if (mix) {
      table = {
        headers: ['物种', '初始 / mol·L⁻¹', '变化 / mol·L⁻¹', '平衡 / mol·L⁻¹'],
        rows: [
          ['Fe³⁺', scientific(C0, 2), `−${scientific(mix.feScn, 3)}`, scientific(mix.fe3, 3)],
          ['SCN⁻', scientific(C0, 2), `−${scientific(mix.feScn, 3)}`, scientific(mix.scn, 3)],
          ['FeSCN²⁺', '0', `+${scientific(mix.feScn, 3)}`, scientific(mix.feScn, 3)],
          ['A（测）', '—', '—', fixed(mix.absorbance, 3)],
          ['Kc', '—', '—', fixed(mix.Kc, 1)],
        ],
      };
    }
  } else if (activeStage === 2) {
    metrics.push({ label: '温度点已测', value: `${readings.length} / 3` });
    if (readings.length) {
      table = {
        headers: ['T / K', 'A', '[FeSCN²⁺]eq / mol·L⁻¹', '表观 K', '1/T / K⁻¹', 'ln K', '质量'],
        rows: readings.map((reading) => [
          fixed(reading.temperature, 0), fixed(reading.absorbance, 3), scientific(reading.feScn, 3),
          fixed(reading.K, 1), scientific(reading.inverseTemperature, 4), fixed(reading.lnK, 4),
          reading.quality === 'equilibrated' ? '充分恒温' : '恒温不足',
        ]),
      };
      curve = {
        title: "van't Hoff 原始数据图",
        xLabel: '1/T / K⁻¹',
        yLabel: 'ln K',
        series: [{ name: '平衡读数', color: '#4f8fba', points: finitePoints(readings.map((reading) => ({ x: reading.inverseTemperature, y: reading.lnK }))) }],
        markers: [],
      };
    }
  } else {
    const split = values.no2Split;
    const whole = values.no2WholeObs || {};
    metrics.push(
      { label: '双球泡', value: values.no2Baths ? '冰水球 + 热水球' : '尚未入浴', tone: values.no2Baths ? 'good' : 'warn' },
      { label: '冰火对比', value: split ? '已记录' : '未记录', tone: split ? 'good' : 'warn' },
      { label: '整体升温/降温', value: `${whole.heat ? 1 : 0}+${whole.cool ? 1 : 0} / 2` },
    );
    table = {
      headers: ['观察', '现象', '解释线索'],
      rows: [
        ['冰水球', split ? '红棕色变浅' : '待观察', '降温利于放热方向：2NO₂ ⇌ N₂O₄ 正向'],
        ['热水球', split ? '红棕色变深' : '待观察', '升温利于吸热方向：N₂O₄ 分解为 NO₂'],
        ['整体升温', whole.heat ? '两球都变深' : '待观察', 'NO₂ 比例增大'],
        ['整体降温', whole.cool ? '两球都变浅' : '待观察', 'N₂O₄ 比例增大'],
      ],
    };
  }

  return {
    title: '比色计与平衡联动工作站',
    status: readings.length === 3
      ? '三个温度的平衡数据齐全，可做 van’t Hoff 拟合'
      : mix ? '298 K 平衡混合液数据已保存' : standards.length === 4 ? '校准数据已保存' : '等待校准与混合',
    visual: 'equilibrium',
    metrics,
    table,
    curve,
    note: '比色计只给出吸光度 A 与由 A=εlc 换算的浓度；Kc、ΔH 和平衡移动方向要在报告里自己算、自己说。',
  };
}

export const FESCN_CAPSTONE = {
  id: 'equilibrium-capstone',
  module: 'equilibrium',
  title: '血色平衡：FeSCN²⁺ 比色测 Kc 与 NO₂ 冰火两重天',
  subtitle: '从一条校准曲线到 van’t Hoff 图，再到一球冰一球火',
  english: 'Colorimetric Kc of FeSCN²⁺, van’t Hoff ΔH, and the NO₂ Ice-and-Fire Bulbs',
  task: '用 SCN⁻ 限量法配标准色系列并校准比色计，测 25 ℃ 下 Fe³⁺+SCN⁻⇌FeSCN²⁺ 的 Kc；在 298、318、338 K 重复测量，用 van’t Hoff 图求 ΔH；最后用 NO₂/N₂O₄ 双球泡直观看到温度怎样移动平衡。',
  estimatedMinutes: 40,
  summary: {
    question: '同一杯血红色溶液，吸光度怎样变成 Kc，Kc 随温度的变化又怎样告诉我们反应是放热还是吸热？',
    connections: [
      { title: 'Q、K 与净方向', text: '稀释或改温的瞬间先比较 Q 与 K，就能判断净反应朝哪边走，NO₂ 双球泡的颜色正是这个判断的直观版。', lessonIds: ['reaction-direction'] },
      { title: '动态平衡的图像', text: '颜色不再变化不代表反应停止，正逆速率相等时组成恒定，这决定了"等平衡再读数"的必要性。', lessonIds: ['dynamic-equilibrium'] },
      { title: 'van’t Hoff 与焓', text: 'ln K 对 1/T 的斜率给出 ΔH；放热反应升温 K 减小，与量热、自由能一章的能量视角互相印证。', lessonIds: ['enthalpy', 'gibbs-energy'] },
    ],
    formulas: [
      { expression: 'A = εlc，l = 1 cm，ε(FeSCN²⁺) = 4700 L·mol⁻¹·cm⁻¹', condition: '稀溶液、447 nm 附近最大吸收；校准斜率 k = A/c = εl' },
      { expression: 'Kc = [FeSCN²⁺]eq / ([Fe³⁺]eq[SCN⁻]eq)', condition: '25 ℃，稀溶液用浓度近似活度' },
      { expression: '[Fe³⁺]eq = [SCN⁻]eq = c₀ − [FeSCN²⁺]eq，c₀ = 1.00×10⁻³ mol/L', condition: '等体积混合、1:1 计量，SCN⁻ 限量法保证标准液中 SCN⁻ 全部转为 FeSCN²⁺' },
      { expression: 'ln(K₂/K₁) = −(ΔH/R)(1/T₂ − 1/T₁)', condition: '298–338 K 内 ΔH 近似不变；ln K 对 1/T 的斜率 = −ΔH/R' },
    ],
    checkpoints: [
      '标准液用 Fe³⁺ 大过量把 SCN⁻ 全部推成 FeSCN²⁺，浓度才"已知"。',
      '比色皿要用待测液润洗、外壁擦干，否则 A 系统性偏高。',
      '混合液必须恒温等平衡再读数，立即读数 A 偏低、Kc 偏小。',
      'van’t Hoff 用 ln K 对 1/T 作图，斜率乘 −R 才是 ΔH，单位别丢 1000。',
    ],
  },
  materials: [
    { name: '0.00200 mol/L Fe(NO₃)₃ 与 0.00200 mol/L KSCN', detail: '各取 5.00 mL 混合，初始浓度均为 1.00×10⁻³ mol/L；标准系列由 SCN⁻ 限量法配制。' },
    { name: '可见分光光度计与 1 cm 比色皿', detail: '在 FeSCN²⁺ 最大吸收波长附近测 A；ε=4700 L·mol⁻¹·cm⁻¹，A=εlc。' },
    { name: '恒温水浴（298、318、338 K）', detail: '每个温度先恒温、等颜色稳定再读数；恒温不足的读数会被标记。' },
    { name: 'NO₂/N₂O₄ 双球泡、冰水与热水', detail: '两球连通、气体总量不变；ΔH(2NO₂⇌N₂O₄) = −57.2 kJ/mol，只做观察，不打开体系。' },
  ],
  safety: [
    'KSCN 有毒，避免接触皮肤和入口；废液单独回收，不与酸混倒（防止生成 HCN/硫氰酸蒸气）。',
    'Fe(NO₃)₃ 溶液有腐蚀性和氧化性，溅到皮肤立即用大量清水冲洗。',
    'NO₂ 有毒且有刺激性，双球泡实验必须在通风橱内进行，装置破损立即停止并报告。',
    '热水浴防烫；比色皿拿毛面、不碰光面，用待测液润洗后再装样。',
  ],
  initial: {
    cuvetteCare: 'rinsed',
    standardIndex: '0',
    standardPoints: {},
    calibration: null,
    standardLoadedIndex: null,
    standardLoadedMl: 0,
    cuvetteOccupied: false,
    feMeasured: 0,
    scnMeasured: 0,
    feAdded: 0,
    scnAdded: 0,
    mixed: false,
    mixWait: 'equilibrate',
    mixResult: null,
    eqTemp: '298',
    eqHold: 'held',
    equilibratedAt: null,
    tempReadings: {},
    no2Baths: false,
    no2Split: null,
    no2Whole: 'heat',
    no2WholeObs: {},
  },
  stages: [
    {
      id: 'eq-color',
      title: '阶段 1：标准色系列与比色校准',
      brief: '用 SCN⁻ 限量法配 4 个已知浓度的 FeSCN²⁺ 标准液，逐点测吸光度，得到校准斜率 k=A/c=εl。',
      help: '先决定比色皿怎么对待：润洗擦干是规范操作；外壁留指纹、不润洗会让标准系列读数整体偏高约 5%。',
      operations: [
        { id: 'cuvette-care', type: 'select', key: 'cuvetteCare', label: '比色皿处理', options: [
          { value: 'rinsed', label: '用待测液润洗并擦干外壁' },
          { value: 'dirty', label: '外壁有指纹、未润洗' },
        ] },
        { id: 'standard-index', type: 'select', key: 'standardIndex', label: '标准液编号', options: STANDARD_CONCENTRATIONS.map((concentration, index) => ({
          value: String(index), label: `${index + 1} 号：${scientific(concentration, 1)} mol/L`,
        })) },
        { id: 'load-standard', type: 'action', label: '当前标准液装入空比色皿', detail: '独立标准液瓶 → 空比色皿，松手记录体积。' },
        { id: 'measure-standard', type: 'action', label: '测量当前标准液吸光度', detail: '只有实际装液后才能保存标准点。' },
        { id: 'empty-cuvette', type: 'action', label: '旧标准液倒入废液杯', detail: '倒空后才能装下一编号。' },
      ],
      done: (values) => STANDARD_CONCENTRATIONS.every((concentration, index) => Number.isFinite(values.standardPoints?.[index]?.absorbance)
        && values.standardPoints[index].concentration === concentration)
        && Number.isFinite(values.calibration?.slope),
    },
    {
      id: 'eq-mix',
      title: '阶段 2：测 25 ℃ 的平衡常数',
      brief: '混合等体积 Fe(NO₃)₃ 与 KSCN，恒温 25 ℃ 等平衡后测 A，算出 [FeSCN²⁺]eq 和 Kc。',
      help: '"立即读数"能省时间，但颜色还没稳定，A 偏低、Kc 偏小，这个误差会记进数据质量。',
      operations: [
        { id: 'measure-fe', type: 'action', label: 'Fe(NO₃)₃ 量入专用空量筒', detail: '独立 Fe³⁺ 试剂瓶 → 空量筒。' },
        { id: 'measure-scn', type: 'action', label: 'KSCN 量入另一支空量筒', detail: '独立 SCN⁻ 试剂瓶 → 空量筒。' },
        { id: 'add-fe', type: 'action', label: 'Fe³⁺ 量筒倒空进混合管', detail: '记录实际加入体积。' },
        { id: 'add-scn', type: 'action', label: 'SCN⁻ 量筒倒空进混合管', detail: '两种液体都加入后再搅拌。' },
        { id: 'mix-solutions', type: 'action', label: '玻璃棒混合 Fe³⁺ 与 SCN⁻', detail: '真实完成两次量取和两次转移后启动。' },
        { id: 'mix-wait', type: 'select', key: 'mixWait', label: '读数时机', options: [
          { value: 'equilibrate', label: '恒温 25 ℃ 等平衡再读数' },
          { value: 'immediate', label: '混合后立即读数' },
        ] },
        { id: 'read-mixture', type: 'action', label: '读取平衡混合液吸光度', detail: '保存 A、[FeSCN²⁺]eq 与表观 Kc。' },
      ],
      done: (values) => Boolean(values.mixResult && Number.isFinite(values.mixResult.Kc)),
    },
    {
      id: 'eq-temp',
      title: '阶段 3：三个温度的 K 与 van’t Hoff',
      brief: '同配方在 298、318、338 K 恒温、测 A、算 K，得到三组 (T, K)，供报告做 ln K—1/T 拟合。',
      help: '每个温度都要先"执行恒温"再读数；恒温不足会得到偏低的表观 K，并被标记为低质量。',
      operations: [
        { id: 'eq-temp-select', type: 'select', key: 'eqTemp', label: '恒温温度', options: TEMPERATURES.map((temperature) => ({
          value: temperature, label: `${temperature} K`,
        })) },
        { id: 'eq-hold', type: 'select', key: 'eqHold', label: '恒温程序', options: [
          { value: 'held', label: '水浴恒温并等颜色稳定' },
          { value: 'rushed', label: '不恒温，直接测' },
        ] },
        { id: 'equilibrate-sample', type: 'action', label: '执行恒温', detail: '对当前选定温度运行恒温程序。' },
        { id: 'read-temp', type: 'action', label: '读取该温度的平衡吸光度', detail: '保存 A、[FeSCN²⁺]eq、表观 K、1/T 与 ln K。' },
      ],
      done: (values) => TEMPERATURES.every((temperature) => Number.isFinite(values.tempReadings?.[temperature]?.K)),
    },
    {
      id: 'eq-no2',
      title: '阶段 4：NO₂ 冰火两重天',
      brief: '双球泡一球浸冰水、一球浸热水，记录两球颜色；再整体升温、降温各观察一次。',
      help: '2NO₂(红棕) ⇌ N₂O₄(无色) 放热（ΔH=−57.2 kJ/mol）。这一步以观察为主，两组观察都记录后才能完成。',
      operations: [
        { id: 'no2-setup-baths', type: 'action', label: '一球入冰水、一球入热水', detail: '架好连通双球泡。' },
        { id: 'no2-observe-split', type: 'action', label: '记录两球颜色对比', detail: '冰水球与热水球各记一条。' },
        { id: 'no2-whole', type: 'select', key: 'no2Whole', label: '整体温度改变', options: [
          { value: 'heat', label: '整体升温' },
          { value: 'cool', label: '整体降温' },
        ] },
        { id: 'no2-observe-whole', type: 'action', label: '记录整体改变后的颜色', detail: '保存当前所选整体升温/降温的观察。' },
      ],
      done: (values) => Boolean(values.no2Split && values.no2WholeObs?.heat && values.no2WholeObs?.cool),
    },
  ],
  report: [
    {
      id: 'fe-calibration-k', label: '校准斜率 k = A/c（l=1 cm 时即 ε）', type: 'number', unit: 'L·mol⁻¹·cm⁻¹', min: 3000, max: 7000, step: 1,
      expected: (values) => calibrationSlope(values),
      tolerance: (values) => Math.abs(calibrationSlope(values)) * 0.02,
      category: 'calculation',
      explanation: 'A=εlc 中 l=1 cm，所以 A—c 直线斜率就是 ε；规范操作下应为 4700，皿壁脏污会把斜率整体抬高。',
    },
    {
      id: 'fe-fescn-eq', label: '25 ℃ 平衡混合液中 [FeSCN²⁺]eq', type: 'number', unit: 'mol/L', min: 0, max: 0.001, step: 0.000001,
      expected: (values) => values.mixResult?.feScn ?? MIX_ABSORBANCE / EPSILON,
      tolerance: (values) => Math.abs(values.mixResult?.feScn ?? MIX_ABSORBANCE / EPSILON) * 0.05,
      category: 'calculation',
      explanation: '[FeSCN²⁺]eq = A/k，k 用你自己校准出来的斜率；这就是"由颜色定浓度"。',
    },
    {
      id: 'fe-kc-298', label: '298 K 的 Kc', type: 'number', unit: '', min: 0, max: 1000, step: 0.1,
      expected: (values) => values.mixResult?.Kc ?? 200,
      tolerance: (values) => Math.abs(values.mixResult?.Kc ?? 200) * 0.08,
      category: 'calculation',
      explanation: 'Kc = [FeSCN²⁺]eq/([Fe³⁺]eq[SCN⁻]eq)，其中 [Fe³⁺]eq=[SCN⁻]eq=1.00×10⁻³−[FeSCN²⁺]eq；规范操作约 200。',
    },
    {
      id: 'fe-vant-hoff-dh', label: '由 ln K—1/T 斜率求 ΔH', type: 'number', unit: 'kJ/mol', min: -30, max: 0, step: 0.1,
      expected: (values) => vantHoffDeltaH(values),
      tolerance: (values) => Math.abs(vantHoffDeltaH(values)) * 0.15,
      category: 'calculation',
      explanation: '斜率 = −ΔH/R，所以 ΔH = −斜率×R，再由 J/mol 换算成 kJ/mol；用你保存的三组 (T, K) 计算，规范值约 −8.0 kJ/mol。',
    },
    {
      id: 'fe-no2-ice-color', label: 'NO₂ 双球泡中冰水球的颜色变化', type: 'select', category: 'interpretation',
      options: [
        { value: 'lighter', label: '变浅（N₂O₄ 比例增大）' },
        { value: 'darker', label: '变深（NO₂ 比例增大）' },
        { value: 'unchanged', label: '不变' },
      ],
      expected: 'lighter',
      explanation: '2NO₂⇌N₂O₄ 放热，降温使平衡正向移动，红棕色 NO₂ 减少、颜色变浅。',
    },
    {
      id: 'fe-heat-sign', label: 'Fe³⁺ + SCN⁻ ⇌ FeSCN²⁺ 的热效应', type: 'select', category: 'interpretation',
      options: [
        { value: 'exothermic', label: '放热（ΔH < 0）' },
        { value: 'endothermic', label: '吸热（ΔH > 0）' },
      ],
      expected: 'exothermic',
      explanation: '298→338 K 时 K 从 200 降到 136.5，ln K—1/T 斜率为正，ΔH=−斜率×R<0，升温不利于血红色配合物生成。',
    },
    {
      id: 'fe-dilution-shift', label: '把平衡混合液加水稀释，平衡向哪边移动？', type: 'select', category: 'interpretation',
      options: [
        { value: 'reverse', label: '逆向：离子数多的一侧，红色变浅' },
        { value: 'forward', label: '正向：生成更多 FeSCN²⁺' },
        { value: 'none', label: '不移动：K 不变所以组成不变' },
      ],
      expected: 'reverse',
      explanation: '稀释瞬间各浓度同比变小，Q=[FeSCN²⁺]/([Fe³⁺][SCN⁻]) 反而变大（分母是两个浓度相乘），Q>K，平衡逆向移动；K 本身不变。',
    },
  ],
  operate: feScnOperate,
  instrument: feScnInstrument,
  scores: {
    operation: (values) => clampScore(100
      - (values.cuvetteCare === 'dirty' ? 10 : 0)
      - (values.mixResult?.waitQuality === 'rushed' ? 10 : 0)
      - (Object.values(values.tempReadings || {}).filter((reading) => reading.quality !== 'equilibrated').length * 8)
      - (values.no2Split ? 0 : 5)
      - (values.no2WholeObs?.heat && values.no2WholeObs?.cool ? 0 : 5)),
    data: (values) => clampScore(100
      - (values.calibration ? 0 : 25)
      - (values.cuvetteCare === 'dirty' ? 20 : 0)
      - (values.mixResult?.waitQuality === 'rushed' ? 20 : 0)
      - (Object.values(values.tempReadings || {}).filter((reading) => reading.quality !== 'equilibrated').length * 12)),
  },
};
