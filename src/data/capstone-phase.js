const clamp = (value) => Math.max(0, Math.min(100, Math.round(value)));
const fmt = (value, digits = 2) => Number.isFinite(value) ? Number(value).toFixed(digits) : '—';
const round = (value, digits = 4) => Number(Number(value).toFixed(digits));
const action = (id, label, detail) => ({ id, type: 'action', label, ...(detail ? { detail } : {}) });
const select = (id, key, label, options, detail) => ({ id, type: 'select', key, label, options, ...(detail ? { detail } : {}) });

const G = 9.80665;
const R = 8.314462618;
const CAPILLARY_RADIUS_M = 0.000300;
const SURFACE_TEMPERATURE = 20;
const LIQUIDS = {
  water: { name: '水', heightMm: 49.2, density: 998.2 },
  ethanol: { name: '乙醇', heightMm: 19.0, density: 789.3 },
};
const VAPOR_TEMPERATURES = [50, 60, 70, 80, 90];
const VAPOR_OFFSETS = { 50: 0.03, 60: -0.02, 70: 0.02, 80: -0.03, 90: 0.01 };
const BOILING_PRESSURES = [80, 50, 30];
const BOILING_OFFSETS = { 80: 0.08, 50: -0.06, 30: 0.04 };
const SUPERCOOL_MINIMUM = -4.20;
const FREEZING_PLATEAU = 0.00;

// Antoine 常数适用于本实验的有限温区；p 以 kPa 计，T 以 ℃ 计。
const ANTOINE = { A: 8.07131, B: 1730.63, C: 233.426 };
const MMHG_TO_KPA = 0.133322368;

function vaporPressure(temperature) {
  const { A, B, C } = ANTOINE;
  return 10 ** (A - B / (C + temperature)) * MMHG_TO_KPA;
}

function boilingTemperature(pressureKpa) {
  const { A, B, C } = ANTOINE;
  return B / (A - Math.log10(pressureKpa / MMHG_TO_KPA)) - C;
}

function gammaFromHeight(liquid, heightMm) {
  return heightMm / 1000 * liquid.density * G * CAPILLARY_RADIUS_M / 2 * 1000;
}

function surfaceCalculation(values) {
  if (!Number.isFinite(values.phSurfaceHeights?.water) || !Number.isFinite(values.phSurfaceHeights?.ethanol)) return null;
  const water = gammaFromHeight(LIQUIDS.water, values.phSurfaceHeights.water);
  const ethanol = gammaFromHeight(LIQUIDS.ethanol, values.phSurfaceHeights.ethanol);
  return { water, ethanol, ratio: water / ethanol };
}

function operationVolume(payload) {
  const value = Number(payload?.ml);
  return Number.isFinite(value) && value > 0 ? round(value, 2) : null;
}

function measuredVolumePenalty(values) {
  return [
    ['phWaterVolume', 25], ['phEthanolVolume', 25], ['phVaporVolume', 30],
    ['phBoilingVolume', 40], ['phFreezeVolume', 20],
  ].reduce((penalty, [key, target]) => penalty + Math.min(10, Math.abs((values[key] ?? target) - target)), 0);
}

function fitClausiusClapeyron(readings) {
  if (!Array.isArray(readings) || readings.length < 3) return null;
  const points = readings.map((entry) => ({
    x: 1 / (entry.temperature + 273.15),
    y: Math.log(entry.pressure),
  })).filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y) && point.y > -Infinity);
  if (points.length < 3) return null;
  const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  const sxx = points.reduce((sum, point) => sum + (point.x - meanX) ** 2, 0);
  const sxy = points.reduce((sum, point) => sum + (point.x - meanX) * (point.y - meanY), 0);
  if (sxx <= 0) return null;
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const total = points.reduce((sum, point) => sum + (point.y - meanY) ** 2, 0);
  const residual = points.reduce((sum, point) => sum + (point.y - intercept - slope * point.x) ** 2, 0);
  const r2 = total > 0 ? 1 - residual / total : 1;
  return {
    slope,
    intercept,
    r2,
    enthalpy: -slope * R / 1000,
    points,
    count: points.length,
  };
}

function sortedVaporReadings(values) {
  return [...(values.phVaporData ?? [])].sort((a, b) => a.temperature - b.temperature);
}

function sortedBoilingReadings(values) {
  return [...(values.phBoilingData ?? [])].sort((a, b) => b.pressure - a.pressure);
}

function phaseInstrument(values, state) {
  const activeStage = state?.activeStage ?? 0;
  if (activeStage === 0) {
    const surface = values.phSurfaceData;
    return {
      title: '毛细上升法 · 20.0 ℃',
      status: surface ? '两种液体的表面张力已由本次高度算出' : '等待装液、插入毛细管并逐根读高',
      visual: 'micro',
      metrics: [
        { label: '毛细管内半径 r', value: '0.300 mm（内直径 0.600 mm）' },
        { label: '水上升高度', value: `${fmt(values.phSurfaceHeights?.water, 1)} mm` },
        { label: '乙醇上升高度', value: `${fmt(values.phSurfaceHeights?.ethanol, 1)} mm` },
        { label: 'γ(水) / γ(乙醇)', value: surface ? `${fmt(surface.water, 2)} / ${fmt(surface.ethanol, 2)} mN/m` : '—', tone: surface && values.phCapillariesClean ? 'mint' : 'coral' },
      ],
      table: {
        headers: ['液体', '密度 / (kg·m⁻³)', '原始高度 / mm', 'γ / (mN·m⁻¹)'],
        rows: Object.entries(LIQUIDS).map(([id, liquid]) => [
          liquid.name,
          fmt(liquid.density, 1),
          fmt(values.phSurfaceHeights?.[id], 1),
          fmt(surface?.[id], 2),
        ]),
      },
      note: `h = 2γcosθ/(ρgr)，本模型取完全润湿 cosθ≈1、T=${SURFACE_TEMPERATURE} ℃。未清洁毛细管会改变润湿与有效孔径，偏低读数必须保留并在误差分析说明。`,
    };
  }

  if (activeStage === 1) {
    const readings = sortedVaporReadings(values);
    return {
      title: '密闭水样 · 温度—饱和蒸气压',
      status: readings.length === VAPOR_TEMPERATURES.length ? '五组温度—蒸气压原始数据已记录' : `已记录 ${readings.length} / ${VAPOR_TEMPERATURES.length} 组`,
      visual: 'thermo',
      metrics: [
        { label: '装水 / 密封 / 压力计', value: `${values.phVaporFilled ? '已装水' : '未装水'} / ${values.phVaporSealed ? '已密封' : '未密封'} / ${values.phVaporConnected ? '已接' : '未接'}` },
        { label: '当前设定温度', value: `${values.phVaporTemperature ?? '—'} ℃` },
        { label: '最近蒸气压', value: readings.length ? `${fmt(readings.at(-1).pressure, 3)} kPa` : '—' },
        { label: '装置状态', value: values.phVaporHeatedOpen ? '曾在未密闭时加热，已记入异常' : '未记录 open-heating 异常', tone: values.phVaporHeatedOpen ? 'coral' : 'mint' },
      ],
      table: {
        headers: ['T / ℃', 'T / K', '实测 p / kPa', 'ln(p/kPa)', '1/T / K⁻¹'],
        rows: readings.map((entry) => [
          fmt(entry.temperature, 1),
          fmt(entry.temperature + 273.15, 2),
          fmt(entry.pressure, 3),
          fmt(Math.log(entry.pressure), 5),
          fmt(1 / (entry.temperature + 273.15), 7),
        ]),
      },
      curve: {
        title: '本次实测水的蒸气压曲线', xLabel: '温度 / ℃', yLabel: '蒸气压 p / kPa',
        series: [{ name: '实测点', color: '#527fb8', points: readings.map((entry) => ({ x: entry.temperature, y: entry.pressure })) }],
        markers: readings.map((entry) => ({ x: entry.temperature, y: entry.pressure, label: `${entry.temperature} ℃` })),
      },
      note: '每个温度都要重新加热、待气液平衡后读取。Antoine 关系只用于生成有限温区内的虚拟读数；拟合时不能把 ΔHvap 当成全温区严格常数。',
    };
  }

  if (activeStage === 2) {
    const fit = values.phVaporFit;
    const readings = sortedBoilingReadings(values);
    const fitLine = fit ? [Math.min(...fit.points.map((point) => point.x)), Math.max(...fit.points.map((point) => point.x))]
      .map((x) => ({ x, y: fit.intercept + fit.slope * x })) : [];
    return {
      title: 'Clausius–Clapeyron 拟合与减压沸腾',
      status: readings.length === BOILING_PRESSURES.length && fit ? '拟合与三档减压沸点均已完成' : '先拟合阶段 2 数据，再逐档抽气、加热、读沸点',
      visual: 'thermo',
      metrics: [
        { label: '拟合点数', value: fit ? `${fit.count} 组` : '尚未拟合' },
        { label: '斜率 Δ(ln p)/Δ(1/T)', value: fit ? `${fmt(fit.slope, 1)} K` : '—' },
        { label: 'ΔHvap = −斜率×R', value: fit ? `${fmt(fit.enthalpy, 2)} kJ/mol` : '—', tone: fit ? 'mint' : 'coral' },
        { label: '线性拟合 R²', value: fit ? fmt(fit.r2, 5) : '—' },
      ],
      table: {
        headers: ['实际压力 / kPa', '实测沸点 / ℃', 'Antoine 反算参考 / ℃', '相对常压沸点的变化'],
        rows: readings.map((entry) => [
          fmt(entry.pressure, 1),
          fmt(entry.temperature, 2),
          fmt(boilingTemperature(entry.pressure), 2),
          `${fmt(entry.temperature - 100, 2)} K`,
        ]),
      },
      curve: {
        title: 'ln p 对 1/T：斜率求汽化焓', xLabel: '1/T / K⁻¹', yLabel: 'ln(p/kPa)',
        series: [
          { name: '阶段 2 实测点', color: '#527fb8', points: fit?.points ?? [] },
          { name: '最小二乘直线', color: '#d17a48', points: fitLine },
        ],
        markers: fit?.points?.map((point) => ({ x: point.x, y: point.y })) ?? [],
      },
      note: 'ln(p₂/p₁) = −ΔHvap/R·(1/T₂−1/T₁)。本实验 50—90 ℃ 拟合值是有限温区近似，不应声称精确等于文献值；减压读数必须由当前泵入目标的压力产生。',
    };
  }

  const freeze = values.phFreezeData;
  const curve = values.phFreezeCurve ?? [];
  return {
    title: '过冷水成核 · 温度回升与凝固平台',
    status: freeze ? (freeze.quality === 'plateau' ? '已按 0 ℃ 平台记录凝固点' : '误把过冷最低点记成凝固点，原始曲线仍保留') : values.phSeeded ? '冰晶已投入，等待跟踪回升与平台' : '等待冷却到过冷状态并投入冰晶',
    visual: 'thermo',
    metrics: [
      { label: '过冷最低点', value: values.phSupercooled ? `${fmt(SUPERCOOL_MINIMUM, 2)} ℃` : '—' },
      { label: '凝固平台', value: freeze ? `${fmt(FREEZING_PLATEAU, 2)} ℃` : '—' },
      { label: '本次记录的凝固点', value: freeze ? `${fmt(freeze.recorded, 2)} ℃` : '—', tone: freeze?.quality === 'plateau' ? 'mint' : 'coral' },
      { label: '三相点解释', value: values.phTriplePointChoice === 'phase-equilibrium' ? '已识别为特定 T、p 的三相平衡' : values.phTriplePointChoice ? '当前选择需要修正' : '尚未作答', tone: values.phTriplePointChoice === 'phase-equilibrium' ? 'mint' : 'coral' },
    ],
    table: {
      headers: ['时间 / s', '温度 / ℃', '过程'],
      rows: curve.map((point) => [
        fmt(point.time, 0),
        fmt(point.temperature, 2),
        point.time < 240 ? '未成核，继续过冷' : point.temperature < -0.05 ? '冰晶诱发凝固，凝固放热使温度回升' : '固液共存平台（1 atm 附近）',
      ]),
    },
    curve: {
      title: '本次过冷—成核—凝固原始温度曲线', xLabel: '时间 / s', yLabel: '温度 / ℃',
      series: [{ name: '实测温度', color: '#527fb8', points: curve.map((point) => ({ x: point.time, y: point.temperature })) }],
      markers: values.phSeeded ? [{ x: 240, y: SUPERCOOL_MINIMUM, label: '投入冰晶' }, { x: 330, y: FREEZING_PLATEAU, label: '0 ℃ 平台' }] : [],
    },
    note: '过冷最低点是未发生成核时的亚稳液态温度，不是凝固点。水的三相点为约 0.01 ℃、0.611657 kPa 下固液气三相平衡；普通烧杯约 101.325 kPa 且通常开放，冰水共存并不等于三相点。',
  };
}

export const PHASE_CAPSTONE = {
  id: 'phase-capstone',
  module: 'phase',
  title: '相变·液态：从毛细上升到水的相图',
  subtitle: '亲手测量表面张力、蒸气压、减压沸点与过冷凝固曲线',
  english: 'Phase Changes and Liquids: Capillarity, Vapor Pressure, Reduced-Pressure Boiling, and Supercooling',
  task: '用已知内半径的毛细管分别测水和乙醇的上升高度并计算表面张力；组装密闭蒸气压装置，逐档加热记录五组数据；用这些数据拟合水的汽化焓，再亲手抽气验证沸点随压力降低；最后制取过冷水、投入冰晶并区分过冷最低点、凝固平台和三相点。',
  estimatedMinutes: 42,
  summary: {
    question: '液体表面的收缩、气液平衡、沸点移动与过冷凝固，怎样由同一套分子相互作用和相平衡观点联系起来？',
    connections: [
      { title: '分子间作用力与表面张力', text: '表面分子受力不对称，形成单位长度表面需要能量；水的氢键作用使其表面张力明显大于乙醇。', lessonIds: ['intermolecular-forces'] },
      { title: '蒸气压也是平衡问题', text: '密闭体系中蒸发与凝结速率相等时形成饱和蒸气压，升温使平衡蒸气压按 Clausius–Clapeyron 关系变化。', lessonIds: ['ideal-gas', 'dynamic-equilibrium'] },
      { title: '相变焓与条件边界', text: '汽化焓连接 ln p 与 1/T；三相点则要求特定温度和压力下三相共存，不能用普通烧杯中的冰水混合物替代。', lessonIds: ['enthalpy', 'gibbs-energy'] },
    ],
    formulas: [
      { expression: 'h = 2γcosθ/(ρgr) ⇒ γ = hρgr/(2cosθ)', condition: '本实验 θ≈0°、cosθ≈1；r=0.000300 m，h 以 m、ρ 以 kg/m³ 代入，γ 再由 N/m 换成 mN/m。' },
      { expression: 'lg(p/mmHg) = 8.07131 − 1730.63/(233.426 + T/℃)', condition: '仅用于本模型 50—100 ℃ 附近的水蒸气压读数与沸点反算，不能随意外推。' },
      { expression: 'ln p = −ΔHvap/(RT) + C', condition: '对 ln(p/kPa) 与 1/T 作最小二乘拟合，ΔHvap=−斜率×R；有限温区内近似把 ΔHvap 当常数。' },
      { expression: '三相点：T≈0.01 ℃，p≈0.611657 kPa', condition: '纯水固、液、气三相平衡共存；0 ℃、101.325 kPa 的冰水烧杯只描述通常的固液共存条件。' },
    ],
    checkpoints: [
      '水和乙醇分别装液，清洁并干燥毛细管，液面平静后从弯月面底部读上升高度。',
      '毛细管内半径是 0.300 mm，不是直径；公式中的 h、r 必须统一换成 m。',
      '蒸气压实验先装水、密封并接压力计，再逐档加热；每一档都要实际读数。',
      '汽化焓只由自己的五组蒸气压数据拟合，不用文献值替代实验斜率。',
      '每一档先抽气到所选压力，再加热到沸腾并读温度；压力越低，沸点越低。',
      '过冷最低点后投冰晶，凝固放热使温度回升；凝固点读平台而不是最低点。',
    ],
  },
  materials: [
    { name: '两根玻璃毛细管、直尺、水与乙醇', detail: '20.0 ℃；毛细管内半径 0.300 mm，水密度 998.2 kg/m³，乙醇密度 789.3 kg/m³。' },
    { name: '密闭蒸气压管、水浴、压力计与温度探头', detail: '50、60、70、80、90 ℃ 五档；每档重新加热并在气液平衡后记录 p。' },
    { name: '减压沸腾瓶、手动真空泵与加热装置', detail: '目标压力 80、50、30 kPa；每档抽气、加热、读取实际沸点。' },
    { name: '洁净凝固管、冰盐浴、温度探头与冰晶', detail: '蒸馏水 20.0 mL；先无核过冷，再投入一小份冰晶诱发凝固并记录温度—时间曲线。' },
  ],
  safety: [
    '乙醇易燃，远离明火；毛细管与温度计破损时不要徒手捡拾。',
    '密闭蒸气压装置只能使用配套耐压内管和水浴，不得用明火直接加热普通密闭玻璃容器。',
    '减压装置检查接口后再抽气，结束时先缓慢通大气再拆卸，避免暴沸和倒吸。',
    '冰盐浴可造成低温灼伤；热器皿使用夹具取放，实验结束待温度与压力恢复后再收拾。',
  ],
  initial: {
    phCapillariesClean: false,
    phWaterMeasuredMl: null,
    phEthanolMeasuredMl: null,
    phWaterVolume: null,
    phEthanolVolume: null,
    phWaterFilled: false,
    phEthanolFilled: false,
    phWaterInserted: false,
    phEthanolInserted: false,
    phSurfaceHeights: {},
    phSurfaceData: null,
    phVaporMeasuredMl: null,
    phVaporVolume: null,
    phVaporFilled: false,
    phVaporSealed: false,
    phVaporConnected: false,
    phVaporTarget: 50,
    phVaporTemperature: null,
    phVaporData: [],
    phVaporHeatedOpen: false,
    phVaporFit: null,
    phBoilingMeasuredMl: null,
    phBoilingVolume: null,
    phBoilingFilled: false,
    phBoilingTarget: 80,
    phBoilingPressure: 101.325,
    phBoilingPumped: false,
    phBoilingHeated: false,
    phBoilingData: [],
    phFreezeMeasuredMl: null,
    phFreezeVolume: null,
    phFreezeFilled: false,
    phFreezeInBath: false,
    phSupercooled: false,
    phSeeded: false,
    phFreezeTracked: false,
    phFreezeCurve: [],
    phSupercoolReading: 'plateau',
    phFreezeData: null,
    phTriplePointChoice: '',
  },
  stages: [
    {
      id: 'phase-surface', title: '阶段 1｜毛细管测表面张力',
      brief: '分别量取水和乙醇，清洁两根已知内半径的毛细管，插入液体后用直尺逐根读上升高度，再由 γ=hρgr/2 计算比较。',
      help: '20.0 ℃、r=0.300 mm、cosθ≈1。规范读数约为水 49.2 mm、乙醇 19.0 mm；省略清洁会得到偏低的润湿高度，数据不会被偷偷改回规范值。',
      operations: [
        action('ph-measure-water', '从蒸馏水瓶向量筒取水，读约 25 mL', '按住倾倒，松手停；以你实际量取的体积为准。'),
        action('ph-fill-water-cell', '把量筒中的水倒入空水样管'),
        action('ph-measure-ethanol', '从乙醇瓶向另一支量筒取约 25 mL', '按住倾倒，松手停；乙醇量筒与水量筒分开。'),
        action('ph-fill-ethanol-cell', '把量筒中的乙醇倒入空乙醇样管'),
        action('ph-clean-capillaries', '用洗瓶冲洗并干燥两根毛细管', '省略会造成润湿高度偏低约 5%。'),
        action('ph-insert-water-capillary', '把洁净毛细管插入水样'),
        action('ph-insert-ethanol-capillary', '把另一根毛细管插入乙醇'),
        action('ph-read-water-height', '直尺读水的毛细上升高度', '视线与弯月面底部齐平。'),
        action('ph-read-ethanol-height', '直尺读乙醇的毛细上升高度'),
        action('ph-calculate-surface', '记录 γ=hρgr/2 的计算结果', '使用自己的两组高度、给定密度和半径。'),
      ],
      done: (v) => Number.isFinite(v.phSurfaceData?.water) && Number.isFinite(v.phSurfaceData?.ethanol),
    },
    {
      id: 'phase-vapor', title: '阶段 2｜加热水并记录多组蒸气压',
      brief: '先向耐压内管加水，再密封并连接压力计；选择 50—90 ℃ 的五档温度，每档亲手加热水浴，平衡后读取温度—蒸气压。',
      help: '不能按一次就生成整张表：每一档都要重新选择温度、加热、测量。未装水、未密封或未接压力计时不会产生有效读数；未密闭就加热会留下安全操作异常。',
      operations: [
        action('ph-measure-vapor-water', '从蒸馏水瓶向量筒取约 30 mL 水', '自己看弯月面，松手决定实际体积。'),
        action('ph-fill-vapor-cell', '把量筒中的水倒入空耐压内管'),
        action('ph-seal-vapor-cell', '装入密封塞并检查内管密闭'),
        action('ph-connect-vapor-gauge', '把压力计接到密闭内管'),
        select('ph-select-vapor-temperature', 'phVaporTarget', '本档水浴目标温度', VAPOR_TEMPERATURES.map((temperature) => ({ value: temperature, label: `${temperature} ℃` }))),
        action('ph-heat-vapor-cell', '加热水浴到本档温度并等待气液平衡'),
        action('ph-read-vapor-pressure', '读取本档温度与蒸气压', '同温度重测会覆盖旧记录，五档必须各自操作。'),
      ],
      done: (v) => VAPOR_TEMPERATURES.every((temperature) => (v.phVaporData ?? []).some((entry) => entry.temperature === temperature)),
    },
    {
      id: 'phase-boiling', title: '阶段 3｜拟合汽化焓并验证减压沸腾',
      brief: '先对阶段 2 的五组 ln p—1/T 数据作最小二乘拟合求 ΔHvap；再依次选择 80、50、30 kPa，亲手抽气、加热并记录三档沸点。',
      help: '拟合只用阶段 2 自己记录的数据。每次换压力都要重新抽气；没有抽气就加热不会产生该档沸点。有限温区拟合通常约 40—44 kJ/mol，不宣称精确等于文献值。',
      operations: [
        action('ph-fit-vapor-enthalpy', '记录 ln p 对 1/T 的最小二乘拟合与 ΔHvap'),
        action('ph-measure-boiling-water', '从蒸馏水瓶向量筒取约 40 mL 水', '沸腾瓶起初是空的；先在量筒里自己读体积。'),
        action('ph-fill-boiling-cell', '把量筒中的水倒入空减压沸腾瓶'),
        select('ph-select-boiling-pressure', 'phBoilingTarget', '本档目标压力', BOILING_PRESSURES.map((pressure) => ({ value: pressure, label: `${pressure} kPa` }))),
        action('ph-pump-to-pressure', '把手动真空泵接到沸腾瓶并抽至本档压力'),
        action('ph-heat-reduced-boiling', '加热到本档压力下持续沸腾'),
        action('ph-read-reduced-boiling', '读取实际压力与沸腾温度'),
      ],
      done: (v) => Number.isFinite(v.phVaporFit?.enthalpy)
        && BOILING_PRESSURES.every((pressure) => (v.phBoilingData ?? []).some((entry) => entry.pressure === pressure)),
    },
    {
      id: 'phase-supercool', title: '阶段 4｜过冷水、成核与三相点',
      brief: '凝固管量取 20 mL 蒸馏水，放入冰盐浴并无搅拌冷却到过冷；投入冰晶后跟踪温度回升与 0 ℃ 平台，选择正确凝固点并解释三相点条件。',
      help: '先读数确认水已到 −4.20 ℃ 仍为液态，再投冰晶。凝固放热让温度回升到 0.00 ℃ 平台；若选择最低点记录，曲线仍保留但操作和数据评分会下降。',
      operations: [
        action('ph-measure-freeze-water', '从蒸馏水瓶向量筒取 20.0 mL 水', '视线与弯月面底部齐平，记录实际体积。'),
        action('ph-fill-freeze-tube', '把量筒中的水倒入空洁净凝固管'),
        action('ph-place-freeze-bath', '把凝固管放入冰盐浴，保持静止'),
        action('ph-cool-supercooled-water', '插入探头，冷却并读到 −4.20 ℃ 仍未结冰'),
        action('ph-seed-ice-crystal', '用药匙投入一小份冰晶诱发凝固'),
        action('ph-track-freezing-curve', '连续测量成核后的温度回升与平台'),
        select('ph-select-freezing-reading', 'phSupercoolReading', '凝固点记录方式', [
          { value: 'plateau', label: '读取回升后的 0.00 ℃ 固液共存平台' },
          { value: 'minimum', label: '把 −4.20 ℃ 过冷最低点当作凝固点' },
        ]),
        action('ph-record-freezing-result', '记录最低点、平台与本次凝固点读数'),
        select('ph-select-triple-point', 'phTriplePointChoice', '水的三相点为什么不是普通烧杯条件？', [
          { value: 'phase-equilibrium', label: '三相点要求约 0.01 ℃、0.611657 kPa 下固液气三相平衡；普通烧杯不是这个压力与封闭平衡条件' },
          { value: 'ice-water', label: '任何装有冰块和水的开放烧杯都自动处于三相点' },
          { value: 'normal-pressure', label: '三相点就是 0 ℃、101.325 kPa，与气相是否存在无关' },
        ]),
      ],
      done: (v) => Number.isFinite(v.phFreezeData?.recorded) && Boolean(v.phTriplePointChoice),
    },
  ],
  report: [
    {
      id: 'ph-report-gamma-water', label: '由本次毛细高度计算水的表面张力 γ(水)', type: 'number', unit: 'mN/m', min: 0, max: 120, step: 0.01,
      expected: (v) => Number(v.phSurfaceData?.water), tolerance: 0.03, category: 'calculation',
      explanation: (v) => `γ=hρgr/2。使用你记录的水柱高度 ${fmt(v.phSurfaceHeights?.water, 1)} mm、ρ=998.2 kg/m³、r=0.000300 m；20 ℃ 规范模型结果约 72.24 mN/m。`,
    },
    {
      id: 'ph-report-gamma-ethanol', label: '由本次毛细高度计算乙醇的表面张力 γ(乙醇)', type: 'number', unit: 'mN/m', min: 0, max: 80, step: 0.01,
      expected: (v) => Number(v.phSurfaceData?.ethanol), tolerance: 0.03, category: 'calculation',
      explanation: (v) => `使用你记录的乙醇高度 ${fmt(v.phSurfaceHeights?.ethanol, 1)} mm 与 ρ=789.3 kg/m³。同一半径下高度既受 γ 影响也受密度影响，不能只凭高度比直接当表面张力比。`,
    },
    {
      id: 'ph-report-delta-h', label: '由自己的蒸气压数据拟合 ΔHvap', type: 'number', unit: 'kJ/mol', min: 0, max: 100, step: 0.01,
      expected: (v) => Number(v.phVaporFit?.enthalpy), tolerance: 0.03, category: 'calculation',
      explanation: (v) => `ln p 对 1/T 的斜率为 ${fmt(v.phVaporFit?.slope, 1)} K，ΔHvap=−斜率×R=${fmt(v.phVaporFit?.enthalpy, 2)} kJ/mol。它是 50—90 ℃ 有限温区近似，不要求精确等于文献值。`,
    },
    {
      id: 'ph-report-boiling-50', label: '本次 50 kPa 下测得的水沸点', type: 'number', unit: '℃', min: 40, max: 100, step: 0.01,
      expected: (v) => Number(v.phBoilingData?.find((entry) => entry.pressure === 50)?.temperature), tolerance: 0.02, category: 'calculation',
      explanation: (v) => `报告填你实际抽至 50 kPa 后的读数 ${fmt(v.phBoilingData?.find((entry) => entry.pressure === 50)?.temperature, 2)} ℃，不是 100 ℃。沸腾时饱和蒸气压等于外压，降低外压便降低沸点。`,
    },
    {
      id: 'ph-report-supercool-minimum', label: '投入冰晶前的过冷最低温度', type: 'number', unit: '℃', min: -10, max: 0, step: 0.01,
      expected: (v) => Number(v.phFreezeData?.minimum), tolerance: 0.01, category: 'calculation',
      explanation: '最低点来自无成核条件下继续降温的亚稳液态水。它描述过冷程度，不能直接当作凝固点。',
    },
    {
      id: 'ph-report-freezing-plateau', label: '由本次温度曲线判断纯水的凝固点平台', type: 'number', unit: '℃', min: -5, max: 5, step: 0.01,
      expected: (v) => Number(v.phFreezeData?.plateau), tolerance: 0.01, category: 'calculation',
      explanation: (v) => `冰晶诱发凝固后，放出的凝固潜热使温度由 ${fmt(v.phFreezeData?.minimum, 2)} ℃ 回升到 ${fmt(v.phFreezeData?.plateau, 2)} ℃ 平台。即使操作者误记最低点，报告也应根据原始曲线改正。`,
    },
    {
      id: 'ph-report-surface-reason', label: '本实验中水的表面张力明显大于乙醇，主要说明', type: 'select', category: 'interpretation',
      options: [
        { value: 'hydrogen-bond', label: '水分子间氢键等内聚作用更强，形成表面需要克服更多分子间吸引' },
        { value: 'density-only', label: '只因为水密度更大，与分子间作用力无关' },
        { value: 'gravity', label: '水受到的重力加速度比乙醇大' },
      ],
      expected: 'hydrogen-bond',
      explanation: '密度已进入毛细公式，不能把计算后的差异再全归因于密度。水与乙醇都能形成氢键，但水的三维氢键网络和整体内聚作用更强，因此表面张力显著更大。',
    },
    {
      id: 'ph-report-triple-point', label: '关于水的三相点与普通冰水烧杯，正确的是', type: 'select', category: 'interpretation',
      options: [
        { value: 'specific-equilibrium', label: '三相点是约 0.01 ℃、0.611657 kPa 下固液气三相平衡；开放烧杯的冰水共存不是三相点' },
        { value: 'any-ice-water', label: '只要烧杯里同时有冰和水，就必然处于三相点' },
        { value: 'supercool-minimum', label: '过冷水达到的最低温度就是三相点温度' },
      ],
      expected: 'specific-equilibrium',
      explanation: '普通烧杯通常约 101.325 kPa、向空气开放，冰和水共存只说明固液两相在该条件下平衡。三相点要求特定温度和压力的固液气三相平衡，过冷最低点则是未成核的非平衡亚稳状态。',
    },
  ],
  operate(values, stageId, operation, payload) {
    const v = { ...values };
    let message = `${operation.label}已完成。`;
    switch (operation.id) {
      case 'ph-measure-water':
      case 'ph-measure-ethanol': {
        const id = operation.id === 'ph-measure-water' ? 'Water' : 'Ethanol';
        const volume = operationVolume(payload);
        if (volume === null) { message = '量筒还没有实际加入液体；从试剂瓶按住倾倒，松手读数。'; break; }
        v[`ph${id}MeasuredMl`] = volume;
        v[`ph${id}Filled`] = false;
        v[`ph${id}Inserted`] = false;
        v.phSurfaceData = null;
        message = `${id === 'Water' ? '水' : '乙醇'}量筒实际量取 ${fmt(volume, 2)} mL；现在由你把量筒中的液体转入空样品管。`;
        break;
      }
      case 'ph-fill-water-cell':
      case 'ph-fill-ethanol-cell': {
        const id = operation.id === 'ph-fill-water-cell' ? 'Water' : 'Ethanol';
        const volume = v[`ph${id}MeasuredMl`];
        if (!Number.isFinite(volume)) { message = '空样品管还没有液体可倒；先从试剂瓶向量筒量取。'; break; }
        v[`ph${id}Volume`] = volume;
        v[`ph${id}Filled`] = volume >= 10;
        v[`ph${id}Inserted`] = false;
        v.phSurfaceData = null;
        message = `已把量筒中的 ${fmt(volume, 2)} mL ${id === 'Water' ? '水' : '乙醇'}倒入空样品管。${volume >= 10 ? '接下来自己插入毛细管并读高。' : '液量太少，需重新量取后再插毛细管。'}`;
        break;
      }
      case 'ph-clean-capillaries':
        v.phCapillariesClean = true;
        message = '两根毛细管已冲洗并干燥，可按完全润湿近似处理。'; break;
      case 'ph-insert-water-capillary':
        if (!v.phWaterFilled) { message = '水样管还是空的，先装水再插毛细管。'; break; }
        v.phWaterInserted = true;
        message = '毛细管已竖直插入水样，等待弯月面稳定。'; break;
      case 'ph-insert-ethanol-capillary':
        if (!v.phEthanolFilled) { message = '乙醇样品管还是空的，先装乙醇。'; break; }
        v.phEthanolInserted = true;
        message = '另一根毛细管已竖直插入乙醇，等待弯月面稳定。'; break;
      case 'ph-read-water-height':
      case 'ph-read-ethanol-height': {
        const id = operation.id === 'ph-read-water-height' ? 'water' : 'ethanol';
        if (!v[`ph${id === 'water' ? 'Water' : 'Ethanol'}Inserted`]) { message = `先把毛细管插入${LIQUIDS[id].name}，再读高度。`; break; }
        const cleanFactor = v.phCapillariesClean ? 1 : 0.95;
        const height = round(LIQUIDS[id].heightMm * cleanFactor, 1);
        v.phSurfaceHeights = { ...v.phSurfaceHeights, [id]: height };
        message = `${LIQUIDS[id].name}的毛细上升高度记录为 ${fmt(height, 1)} mm。${v.phCapillariesClean ? '' : '毛细管未清洁，润湿高度比规范值低约 5%，该偏差会进入 γ。'}`;
        break;
      }
      case 'ph-calculate-surface': {
        const surface = surfaceCalculation(v);
        if (!surface) { message = '两种液体的高度还没有都读到，不能计算并比较。'; break; }
        v.phSurfaceData = {
          water: round(surface.water, 3), ethanol: round(surface.ethanol, 3), ratio: round(surface.ratio, 4),
          quality: v.phCapillariesClean ? 'clean' : 'unclean',
        };
        message = `γ(水)=${fmt(surface.water, 2)} mN/m，γ(乙醇)=${fmt(surface.ethanol, 2)} mN/m，比值 ${fmt(surface.ratio, 2)}。水的表面张力明显更大。`;
        break;
      }
      case 'ph-measure-vapor-water': {
        const volume = operationVolume(payload);
        if (volume === null) { message = '先用蒸馏水瓶实际向量筒倒水，再读体积。'; break; }
        v.phVaporMeasuredMl = volume;
        v.phVaporFilled = false;
        v.phVaporSealed = false;
        v.phVaporConnected = false;
        v.phVaporTemperature = null;
        message = `量筒实际量取 ${fmt(volume, 2)} mL 蒸馏水；还需亲手转入空耐压内管。`;
        break;
      }
      case 'ph-fill-vapor-cell':
        if (!Number.isFinite(v.phVaporMeasuredMl)) { message = '耐压内管仍是空的；先用量筒量水，再转移。'; break; }
        v.phVaporVolume = v.phVaporMeasuredMl;
        v.phVaporFilled = v.phVaporVolume >= 10;
        v.phVaporSealed = false;
        v.phVaporConnected = false;
        v.phVaporTemperature = null;
        message = `已把 ${fmt(v.phVaporVolume, 2)} mL 水倒入空耐压内管，保留气相空间；接着自己装密封塞并连接压力计。`; break;
      case 'ph-seal-vapor-cell':
        if (!v.phVaporFilled) { message = '先加水再密封，避免之后拆开已加热装置。'; break; }
        v.phVaporSealed = true;
        message = '密封塞与导管已装好，内管密闭。'; break;
      case 'ph-connect-vapor-gauge':
        if (!v.phVaporSealed) { message = '先密封内管，再连接压力计。'; break; }
        v.phVaporConnected = true;
        message = '压力计已接到密闭内管，可以同时读取气相压力。'; break;
      case 'ph-heat-vapor-cell':
        if (!v.phVaporFilled || !v.phVaporSealed || !v.phVaporConnected) {
          v.phVaporHeatedOpen = true;
          message = '装置尚未完成装水、密封和压力计连接，这次加热记为异常操作；先正确组装再加热。';
          break;
        }
        v.phVaporTemperature = Number(v.phVaporTarget);
        message = `水浴已加热到 ${v.phVaporTemperature} ℃，等待蒸发与凝结达到平衡后读压力。`; break;
      case 'ph-read-vapor-pressure': {
        const temperature = Number(v.phVaporTemperature);
        if (!v.phVaporSealed || !v.phVaporConnected || !VAPOR_TEMPERATURES.includes(temperature)) {
          message = '当前没有已平衡的有效温度档；完成密封、连接并加热后再读数。'; break;
        }
        const pressure = round(vaporPressure(temperature) + (VAPOR_OFFSETS[temperature] ?? 0), 3);
        v.phVaporData = [...(v.phVaporData ?? []).filter((entry) => entry.temperature !== temperature), { temperature, pressure }]
          .sort((a, b) => a.temperature - b.temperature);
        v.phVaporFit = null;
        message = `T=${temperature} ℃（${fmt(temperature + 273.15, 2)} K），p=${fmt(pressure, 3)} kPa，已写入原始表。`;
        break;
      }
      case 'ph-fit-vapor-enthalpy': {
        const fit = fitClausiusClapeyron(sortedVaporReadings(v));
        if (!fit || fit.count < VAPOR_TEMPERATURES.length) { message = '需要阶段 2 的全部五组温度—蒸气压数据才能拟合。'; break; }
        v.phVaporFit = fit;
        message = `拟合斜率 ${fmt(fit.slope, 2)} K，R²=${fmt(fit.r2, 5)}，ΔHvap=−斜率×R=${fmt(fit.enthalpy, 2)} kJ/mol（50—90 ℃ 有限温区近似）。`;
        break;
      }
      case 'ph-measure-boiling-water': {
        const volume = operationVolume(payload);
        if (volume === null) { message = '沸腾瓶和量筒起初都是空的；先从试剂瓶实际量水。'; break; }
        v.phBoilingMeasuredMl = volume;
        v.phBoilingFilled = false;
        v.phBoilingPumped = false;
        v.phBoilingHeated = false;
        message = `量筒实际量取 ${fmt(volume, 2)} mL 水；请再把量筒中的水倒入空沸腾瓶。`;
        break;
      }
      case 'ph-fill-boiling-cell':
        if (!Number.isFinite(v.phBoilingMeasuredMl)) { message = '空沸腾瓶没有预装水；先向量筒量水再转移。'; break; }
        v.phBoilingVolume = v.phBoilingMeasuredMl;
        v.phBoilingFilled = v.phBoilingVolume >= 10;
        v.phBoilingPumped = false;
        v.phBoilingHeated = false;
        message = `已亲手向空沸腾瓶加入 ${fmt(v.phBoilingVolume, 2)} mL 水；现在才能连接真空泵抽气。`; break;
      case 'ph-pump-to-pressure':
        if (!v.phBoilingFilled) { message = '沸腾瓶还是空的或水量不足，先自己量水并装瓶，不能抽空气代替液体的沸腾实验。'; break; }
        v.phBoilingPressure = Number(v.phBoilingTarget);
        v.phBoilingPumped = true;
        v.phBoilingHeated = false;
        message = `已亲手抽气，沸腾瓶实际压力为 ${fmt(v.phBoilingPressure, 1)} kPa；本档需要重新加热。`; break;
      case 'ph-heat-reduced-boiling':
        if (!v.phBoilingPumped) { message = '先用真空泵抽到所选压力，再加热；不能把常压加热当成减压实验。'; break; }
        v.phBoilingHeated = true;
        message = `在 ${fmt(v.phBoilingPressure, 1)} kPa 下加热至持续沸腾，温度已稳定，可以读数。`; break;
      case 'ph-read-reduced-boiling': {
        const pressure = Number(v.phBoilingPressure);
        if (!v.phBoilingPumped || !v.phBoilingHeated || !BOILING_PRESSURES.includes(pressure)) {
          message = '还没有完成本档抽气和加热，不能生成沸点读数。'; break;
        }
        const temperature = round(boilingTemperature(pressure) + (BOILING_OFFSETS[pressure] ?? 0), 2);
        v.phBoilingData = [...(v.phBoilingData ?? []).filter((entry) => entry.pressure !== pressure), { pressure, temperature }]
          .sort((a, b) => b.pressure - a.pressure);
        message = `实际压力 ${fmt(pressure, 1)} kPa，沸腾温度 ${fmt(temperature, 2)} ℃。压力低于 101.325 kPa，沸点低于 100 ℃。`;
        break;
      }
      case 'ph-measure-freeze-water': {
        const volume = operationVolume(payload);
        if (volume === null) { message = '凝固管起初是空的；先从蒸馏水瓶向量筒实际倒水。'; break; }
        v.phFreezeMeasuredMl = volume;
        v.phFreezeFilled = false;
        v.phFreezeInBath = false;
        v.phSupercooled = false;
        v.phSeeded = false;
        v.phFreezeTracked = false;
        message = `量筒实际量取 ${fmt(volume, 2)} mL 蒸馏水；接着亲手转入空凝固管。`;
        break;
      }
      case 'ph-fill-freeze-tube':
        if (!Number.isFinite(v.phFreezeMeasuredMl)) { message = '凝固管没有预装水；先用量筒量取再转移。'; break; }
        v.phFreezeVolume = v.phFreezeMeasuredMl;
        v.phFreezeFilled = v.phFreezeVolume >= 10;
        v.phFreezeInBath = false;
        v.phSupercooled = false;
        v.phSeeded = false;
        v.phFreezeTracked = false;
        message = `洁净空凝固管已加入 ${fmt(v.phFreezeVolume, 2)} mL 蒸馏水，避免震动和杂质成核。`; break;
      case 'ph-place-freeze-bath':
        if (!v.phFreezeFilled) { message = '先向量好的凝固管装水，再放入冰盐浴。'; break; }
        v.phFreezeInBath = true;
        message = '凝固管已放入冰盐浴并保持静止，准备无核冷却。'; break;
      case 'ph-cool-supercooled-water':
        if (!v.phFreezeInBath) { message = '凝固管尚未放入冰盐浴，不能进行过冷冷却。'; break; }
        v.phSupercooled = true;
        message = `温度已降到 ${fmt(SUPERCOOL_MINIMUM, 2)} ℃，水仍是液态：这是缺少成核中心的过冷状态，不是凝固点平台。`; break;
      case 'ph-seed-ice-crystal':
        if (!v.phSupercooled) { message = '先制得并读出过冷水，再投入冰晶；否则看不到从最低点回升的过程。'; break; }
        v.phSeeded = true;
        message = '一小份冰晶已投入，立即出现白色冰晶骨架，凝固放热使温度开始回升。'; break;
      case 'ph-track-freezing-curve':
        if (!v.phSeeded) { message = '还没有投入冰晶，尚未诱发凝固，不能记录回升和平台。'; break; }
        v.phFreezeTracked = true;
        v.phFreezeCurve = [
          { time: 0, temperature: 20.00 }, { time: 60, temperature: 8.00 },
          { time: 120, temperature: 0.00 }, { time: 180, temperature: -2.10 },
          { time: 240, temperature: SUPERCOOL_MINIMUM }, { time: 250, temperature: -3.10 },
          { time: 265, temperature: -0.40 }, { time: 280, temperature: FREEZING_PLATEAU },
          { time: 330, temperature: FREEZING_PLATEAU }, { time: 380, temperature: FREEZING_PLATEAU },
        ];
        message = `曲线已记录：${fmt(SUPERCOOL_MINIMUM, 2)} ℃ 后投冰晶，温度回升并稳定在 ${fmt(FREEZING_PLATEAU, 2)} ℃ 平台。`; break;
      case 'ph-record-freezing-result': {
        if (!v.phFreezeTracked) { message = '先连续测量成核后的温度曲线，再记录最低点与平台。'; break; }
        const useMinimum = v.phSupercoolReading === 'minimum';
        v.phFreezeData = {
          minimum: SUPERCOOL_MINIMUM,
          plateau: FREEZING_PLATEAU,
          recorded: useMinimum ? SUPERCOOL_MINIMUM : FREEZING_PLATEAU,
          quality: useMinimum ? 'minimum' : 'plateau',
        };
        message = useMinimum
          ? `你把过冷最低点 ${fmt(SUPERCOOL_MINIMUM, 2)} ℃ 记成凝固点；原始曲线显示真正的凝固平台为 ${fmt(FREEZING_PLATEAU, 2)} ℃，该误读已保留。`
          : `已区分：过冷最低点 ${fmt(SUPERCOOL_MINIMUM, 2)} ℃，凝固点取回升后的 ${fmt(FREEZING_PLATEAU, 2)} ℃ 平台。`;
        break;
      }
      default: message = `${operation.label}未改变实验数据。`;
    }
    return { values: v, message };
  },
  instrument: phaseInstrument,
  scores: {
    operation: (v) => clamp(100
      - measuredVolumePenalty(v)
      - (v.phCapillariesClean ? 0 : 12)
      - (v.phVaporHeatedOpen ? 15 : 0)
      - (v.phFreezeData?.quality === 'minimum' ? 15 : 0)
      - (v.phTriplePointChoice === 'phase-equilibrium' ? 0 : 5)),
    data: (v) => {
      const vaporCount = new Set((v.phVaporData ?? []).map((entry) => entry.temperature)).size;
      const boilingCount = new Set((v.phBoilingData ?? []).map((entry) => entry.pressure)).size;
      const fitPenalty = v.phVaporFit ? Math.min(15, Math.max(0, 1 - v.phVaporFit.r2) * 10000) : 15;
      return clamp(100
        - measuredVolumePenalty(v) / 2
        - (v.phSurfaceData?.quality === 'clean' ? 0 : 20)
        - (VAPOR_TEMPERATURES.length - vaporCount) * 5
        - (BOILING_PRESSURES.length - boilingCount) * 5
        - fitPenalty
        - (v.phVaporHeatedOpen ? 5 : 0)
        - (v.phFreezeData?.quality === 'plateau' ? 0 : 25));
    },
  },
};
