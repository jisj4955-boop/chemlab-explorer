const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const num = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const fmt = (value, digits = 2) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const action = (id, label, detail) => ({ id, type: 'action', label, ...(detail ? { detail } : {}) });
const number = (id, key, label, min, max, step, unit) => ({ id, type: 'number', key, label, min, max, step, unit });
const select = (id, key, label, options, detail) => ({ id, type: 'select', key, label, options, ...(detail ? { detail } : {}) });

const SAMPLE_IDS = ['nacl', 'kcl', 'licl', 'cucl2', 'cacl2', 'srcl2', 'bacl2'];

const SAMPLES = {
  nacl: { name: 'NaCl', color: '黄色' },
  kcl: { name: 'KCl', color: '紫色' },
  licl: { name: 'LiCl', color: '洋红色' },
  cucl2: { name: 'CuCl₂', color: '绿色' },
  cacl2: { name: 'CaCl₂', color: '砖红色' },
  srcl2: { name: 'SrCl₂', color: '洋红色（深）' },
  bacl2: { name: 'BaCl₂', color: '黄绿色' },
};

const LINE_NS = [3, 4, 5, 6];

const TRUE_LINES = {
  3: { lambda: 656.3, color: '红色' },
  4: { lambda: 486.1, color: '蓝绿色' },
  5: { lambda: 434.0, color: '蓝紫色' },
  6: { lambda: 410.2, color: '紫色' },
};

const CALIBRATION_OFFSET_NM = 0.5;
const RYDBERG_TRUE = 1.097373e7;

const balmerFactor = (n) => 0.25 - 1 / (n * n);
const rydbergFrom = (lambdaNm, n) => (1e9 / lambdaNm) / balmerFactor(n);
const RYDBERG_REFERENCE = LINE_NS.reduce((sum, n) => sum + rydbergFrom(TRUE_LINES[n].lambda, n), 0) / LINE_NS.length;

function meanRydberg(v) {
  const list = LINE_NS.map((n) => v.atRydberg?.[n]?.r).filter((r) => Number.isFinite(r));
  return list.length ? list.reduce((sum, r) => sum + r, 0) / list.length : NaN;
}

function contaminationCount(v) {
  return Object.values(v.atContaminated ?? {}).filter(Boolean).length;
}

function observedCount(v) {
  return SAMPLE_IDS.filter((id) => Boolean(v.atObserved?.[id])).length;
}

function wavelengthCount(v) {
  return LINE_NS.filter((n) => Number.isFinite(v.atWavelengths?.[n])).length;
}

function kViewedDirect(v) {
  return Boolean(v.atObserved?.kcl) && v.atObservedMode?.kcl === 'direct';
}

function nClosestTo(v, target) {
  let best = 5;
  let bestGap = Infinity;
  for (const n of LINE_NS) {
    const lambda = v.atWavelengths?.[n];
    if (!Number.isFinite(lambda)) continue;
    const gap = Math.abs(lambda - target);
    if (gap < bestGap) { bestGap = gap; best = n; }
  }
  return best;
}

function atomicPrimaryError(v) {
  if (contaminationCount(v) > 0) return 'contamination';
  if (kViewedDirect(v)) return 'cobalt';
  if (v.atReadWhileUncalibrated) return 'calibration';
  return 'none';
}

const FINGERPRINT_OPTIONS = [
  { value: 'energy-gap', label: '不同元素原子的能级差不同，跃迁发出的光波长各不相同' },
  { value: 'impurity', label: '样品里的杂质成分不同，烧出来的颜色自然不同' },
  { value: 'temperature', label: '火焰温度不同，把同一种原子烧出了不同颜色' },
];

const DISCRETE_OPTIONS = [
  { value: 'quantized', label: '氢原子能级是量子化的，电子只能在各分立能级之间跃迁' },
  { value: 'slit', label: '分光计狭缝把连续的光切成了几条细线' },
  { value: 'thin-gas', label: '氢灯里气体太稀薄，能量不够发出连续光谱' },
];

const VISIBLE_OPTIONS = [
  { value: 'final-n2', label: '巴尔末系的终态都是 n=2，这些跃迁的能量差恰好对应可见光' },
  { value: 'final-n1', label: '终态是 n=1，能量差最大，所以落在可见区' },
  { value: 'glass-window', label: '可见区是由观察用的玻璃器件透光范围决定的' },
];

function flameInstrument(values, state) {
  const stage = state?.activeStage ?? 0;
  const current = SAMPLES[values.atSample] ?? SAMPLES.nacl;
  const done = observedCount(values);
  if (stage === 0) {
    return {
      title: '焰色反应台：铂丝与七种氯化物',
      status: done === 7 ? '七个样品的焰色均已记录' : `已记录 ${done} / 7 个样品`,
      visual: 'elements',
      metrics: [
        { label: '当前样品', value: current.name },
        { label: '当前样品焰色', value: values.atObserved?.[values.atSample] || (values.atBurned ? '已灼烧，等待观察' : values.atLoadedSample === values.atSample ? '已蘸样，等待灼烧' : '尚未蘸样灼烧'), tone: values.atObserved?.[values.atSample] ? (values.atContaminated?.[values.atSample] ? 'coral' : 'mint') : 'coral' },
        { label: '铂丝洁净状态', value: values.atWireClean ? '已洗净（灼烧至无色）' : values.atAcidDipped ? '已蘸盐酸，待灼烧' : '未洗净', tone: values.atWireClean ? 'mint' : 'coral' },
        { label: '铂丝蘸样状态', value: values.atLoadedSample ? `已蘸 ${SAMPLES[values.atLoadedSample]?.name ?? '样品'}` : '未蘸当前样品', tone: values.atLoadedSample === values.atSample ? 'mint' : 'coral' },
        { label: '观察方式', value: values.atViewMode === 'cobalt' ? '透过蓝色钴玻璃' : '直接肉眼观察' },
      ],
      table: {
        headers: ['样品', '观测焰色', '状态'],
        rows: SAMPLE_IDS.map((id) => {
          const sample = SAMPLES[id];
          const observed = values.atObserved?.[id];
          const status = !observed ? '待测' : values.atContaminated?.[id] ? '有串色污染' : values.atObservedMode?.[id] === 'cobalt' ? '钴玻璃下观察' : '已记录';
          return [sample.name, observed || '—', status];
        }),
      },
      note: '每换一个样品，都要把铂丝蘸盐酸灼烧至无色再蘸新样品；观察钾的焰色必须透过蓝色钴玻璃，否则微量钠杂质的黄光会盖住紫色。',
    };
  }
  if (stage === 1) {
    const readCount = wavelengthCount(values);
    return {
      title: '氢光谱观测：分光计与巴尔末系',
      status: !values.atSpectroCalibrated ? '分光计尚未校准' : readCount === 4 ? '四条谱线波长已记录' : '等待逐条对准刻度并读数',
      visual: 'micro',
      metrics: [
        { label: '分光计校准', value: values.atSpectroCalibrated ? '已校准' : '未校准（读数将偏高 0.5 nm）', tone: values.atSpectroCalibrated ? 'mint' : 'coral' },
        { label: '当前谱线', value: `n=${values.atLine}（${TRUE_LINES[values.atLine]?.color ?? '—'}）` },
        { label: '当前谱线对准', value: values.atLineAligned?.[values.atLine] ? '已对准刻度' : '未对准', tone: values.atLineAligned?.[values.atLine] ? 'mint' : 'coral' },
        { label: '已读波长', value: `${readCount} / 4 条` },
      ],
      table: {
        headers: ['谱线（跃迁终态 n=2）', '颜色', '本次波长读数 / nm'],
        rows: LINE_NS.map((n) => [
          `n=${n} → n=2`,
          TRUE_LINES[n].color,
          Number.isFinite(values.atWavelengths?.[n]) ? fmt(values.atWavelengths[n], 1) : '—',
        ]),
      },
      note: '先用标准谱线校准分光计，再逐条对准刻度读数。未校准时所有读数带 +0.5 nm 的系统偏移，会直接进入里德伯常数。',
    };
  }
  if (stage === 2) {
    const mean = meanRydberg(values);
    const computed = LINE_NS.filter((n) => Number.isFinite(values.atRydberg?.[n]?.r)).length;
    return {
      title: '里德伯常数计算：1/λ = R(1/2² − 1/n²)',
      status: computed === 4 ? '四条 R 值均已算出' : `已算出 ${computed} / 4 条`,
      visual: 'micro',
      metrics: [
        { label: 'R 平均值', value: Number.isFinite(mean) ? `${fmt(mean / 1e7, 4)} ×10⁷ m⁻¹` : '—', tone: Number.isFinite(mean) ? 'mint' : 'coral' },
        { label: '推荐值', value: `${fmt(RYDBERG_TRUE / 1e7, 4)} ×10⁷ m⁻¹` },
        { label: '相对偏差', value: Number.isFinite(mean) ? `${fmt(Math.abs(mean - RYDBERG_REFERENCE) / RYDBERG_REFERENCE * 100, 3)}%` : '—' },
        { label: '线系极限波长 4/R̄', value: Number.isFinite(mean) ? `${fmt(4 / mean * 1e9, 1)} nm` : '—' },
      ],
      table: {
        headers: ['n', '本次波长 λ / nm', '1/4 − 1/n²', 'R / ×10⁷ m⁻¹'],
        rows: LINE_NS.map((n) => [
          String(n),
          Number.isFinite(values.atWavelengths?.[n]) ? fmt(values.atWavelengths[n], 1) : '—',
          fmt(balmerFactor(n), 4),
          Number.isFinite(values.atRydberg?.[n]?.r) ? fmt(values.atRydberg[n].r / 1e7, 4) : '—',
        ]),
      },
      note: '每条谱线单独算 R 再取平均，可以削弱单条读数误差。若平均值明显偏离推荐值，多半来自分光计的系统偏移。',
    };
  }
  const mean = meanRydberg(values);
  const limit = Number.isFinite(mean) ? 4 / mean * 1e9 : NaN;
  const answered = [values.atWhyFingerprint, values.atWhyDiscrete, values.atWhyVisible].filter(Boolean).length;
  return {
    title: '玻尔模型：把观测串成证据链',
    status: answered === 3 && Number.isFinite(values.atLimitWavelength) ? '证据链解释已全部作答' : '等待补全解释与极限波长',
    visual: 'micro',
    metrics: [
      { label: '解释题', value: `${answered} / 3 题` },
      { label: '你填的线系极限波长', value: Number.isFinite(values.atLimitWavelength) ? `${fmt(values.atLimitWavelength, 1)} nm` : '未作答' },
      { label: '由 R̄ 反推的极限波长', value: Number.isFinite(limit) ? `${fmt(limit, 1)} nm` : '—' },
      { label: 'R 平均值', value: Number.isFinite(mean) ? `${fmt(mean / 1e7, 4)} ×10⁷ m⁻¹` : '—' },
    ],
    table: {
      headers: ['证据', '本实验观测', '玻尔模型解释'],
      rows: [
        ['焰色是元素的指纹', '七种氯化物灼烧各呈特征颜色', '不同元素原子能级差不同，跃迁发出的光波长不同'],
        ['谱线分立', '氢光谱可见区只有四条清晰的线', '能级量子化，跃迁能量只能取分立值，ΔE=hν'],
        ['巴尔末系在可见区', '四条谱线都对应终态 n=2', 'n≥3 落到 n=2 的能级差恰好对应可见光光子'],
        ['线系极限', `n→∞ 时 λ→4/R̄=${fmt(limit, 1)} nm`, '谱线向极限波长靠拢、越来越密，再往短波方向进入紫外'],
      ],
    },
    note: '焰色和氢光谱是同一件事的两个侧面：核外电子在分立能级之间跃迁，吸收或放出特定波长的光。',
  };
}

export const ATOMIC_CAPSTONE = {
  id: 'atomic-structure-capstone',
  module: 'atomic-structure',
  title: '焰色反应与氢光谱：从观测到里德伯常数',
  subtitle: '用一根铂丝和一台分光计，把"元素的指纹"和玻尔模型连起来',
  english: 'Flame Tests and the Hydrogen Spectrum: Evidence for Quantized Energy Levels',
  task: '先规范完成七种氯化物的焰色反应（洗净铂丝、钾隔钴玻璃观察），再校准分光计逐条读取巴尔末系四条可见谱线的波长，用 1/λ=R(1/2²−1/n²) 逐条算出里德伯常数并取平均，最后用玻尔模型把全部观测串成一条证据链。',
  estimatedMinutes: 36,
  summary: {
    question: '焰色的"元素指纹"和氢光谱的分立谱线，为什么都能用同一套量子化能级和跃迁图像来解释？',
    connections: [
      { title: '焰色来自核外电子跃迁', text: '灼烧时电子吸收能量跳到高能级，回落时放出特定波长的光；不同元素能级差不同，焰色就成了元素的指纹。', lessonIds: ['atom-ion', 'electron-configuration'] },
      { title: '氢光谱验证玻尔模型', text: '巴尔末系四条可见谱线对应 n=3—6 到 n=2 的跃迁，分立波长和里德伯公式直接证明能级是量子化的。', lessonIds: ['electron-configuration', 'atom-ion'] },
      { title: '从谱线数据到周期律', text: '由谱线算出的 R 与 Eₙ=−13.6/n² eV 把光谱数据接回原子结构，能级与价电子排布又解释了元素性质的周期性。', lessonIds: ['periodic-trends', 'electron-configuration'] },
    ],
    formulas: [
      { expression: '1/λ = R(1/2² − 1/n²)，n=3,4,5,6…', condition: '氢原子巴尔末系（终态 n=2）；R 的推荐值约 1.097373×10⁷ m⁻¹，n→∞ 给出线系极限 λ=4/R≈364.6 nm。' },
      { expression: 'ΔE = hν = hc/λ', condition: '电子在两个能级之间跃迁时吸收或放出的光子能量；波长越短，能级差越大。' },
      { expression: 'Eₙ = −13.6/n² eV', condition: '氢原子能级，n 为主量子数；n→∞ 时 E=0 对应电离，巴尔末极限就是 n=2 的电离边界。' },
    ],
    checkpoints: ['每换一个样品前都要把铂丝蘸盐酸灼烧至无色，否则如实记录串色', '钾的焰色必须透过蓝色钴玻璃观察，直接看会读到钠的黄光', '先校准分光计，再逐条对准刻度读数', '里德伯常数用自己测得的波长计算，不直接抄推荐值', '报告里区分自己的 R 平均值与推荐值 1.097373×10⁷ m⁻¹，并说明偏差来源'],
  },
  materials: [
    { name: '铂丝（或镍铬丝）、6 mol/L 盐酸、酒精灯', detail: '铂丝蘸盐酸灼烧至无色即为洗净；每次换样品前都要重新洗净，否则上一个样品的颜色会串进读数。' },
    { name: 'NaCl、KCl、LiCl、CuCl₂、CaCl₂、SrCl₂、BaCl₂ 固体样品', detail: '各取微量即可。市售 KCl 常含微量钠杂质，直接观察时钠的黄光会盖住钾的紫色。' },
    { name: '蓝色钴玻璃', detail: '可吸收黄光，观察钾焰色时隔在它后面才能看到紫色。' },
    { name: '分光计与氢放电灯', detail: '分光计先用标准谱线校准；氢灯可见区给出巴尔末系四条谱线（红、蓝绿、蓝紫、紫），逐条对准刻度后读数。' },
  ],
  safety: [
    '盐酸有腐蚀性，蘸取时避免溅到皮肤和衣物，废液倒入指定回收容器。',
    '灼烧后的铂丝长时间保持高温，不要用手触碰，用完后放在石棉网上冷却。',
    '氢灯是高压放电装置，点亮时不要触碰接线端子，也不要长时间近距离直视灯管。',
  ],
  initial: {
    atSample: 'nacl', atViewMode: 'direct', atAcidDipped: false, atWireClean: false,
    atLoadedSample: null, atBurned: false,
    atObserved: {}, atObservedMode: {}, atContaminated: {},
    atSpectroCalibrated: false, atReadWhileUncalibrated: false, atLine: 3,
    atLineAligned: {}, atWavelengths: {},
    atRydberg: {},
    atWhyFingerprint: '', atWhyDiscrete: '', atWhyVisible: '', atLimitWavelength: null,
  },
  stages: [
    {
      id: 'at-flame', title: '阶段 1｜七种氯化物的焰色反应',
      brief: '逐个样品：选择样品（钾需选钴玻璃观察）→ 铂丝蘸盐酸 → 灼烧至无色 → 用药匙取当前固体到铂丝 → 灼烧 → 观察并记录焰色。',
      help: '不蘸盐酸灼烧就不能把铂丝洗净；不取当前样品也不能直接灼烧。未洗净就蘸样会串色，记录会如实带上污染标记。KCl 直接看会读到钠杂质的黄色，紫色被盖住。',
      operations: [
        {
          ...select('at-select-sample', 'atSample', '选择样品', SAMPLE_IDS.map((id) => ({ value: id, label: `${SAMPLES[id].name}（预期：${SAMPLES[id].color}）` }))),
          resetOnChange: ['atAcidDipped', 'atWireClean', 'atLoadedSample', 'atBurned'],
        },
        select('at-select-view', 'atViewMode', '观察方式', [
          { value: 'direct', label: '直接肉眼观察' },
          { value: 'cobalt', label: '透过蓝色钴玻璃观察' },
        ], '观察钾的焰色时必须选钴玻璃。'),
        action('at-dip-acid', '铂丝蘸盐酸', '先把铂丝环拖到独立盐酸瓶上蘸取。'),
        action('at-clean-wire', '灼烧铂丝至无色（洗净）', '只有已蘸盐酸的铂丝才能灼烧洗净。'),
        action('at-load-sample', '用药匙取当前固体样品到铂丝', '从当前样品瓶取一匙固体，放到铂丝环上。'),
        action('at-burn-sample', '灼烧铂丝上的当前样品'),
        action('at-observe-flame', '观察焰色并记录'),
      ],
      done: (v) => SAMPLE_IDS.every((id) => Boolean(v.atObserved?.[id])),
    },
    {
      id: 'at-spectrum', title: '阶段 2｜氢光谱巴尔末系的波长读数',
      brief: '先校准分光计，再对 n=3—6 四条谱线逐条：选择谱线 → 对准刻度 → 读取波长。',
      help: '未校准时每条读数都带 +0.5 nm 的系统偏移，这个偏移会原样进入下一阶段的里德伯常数，事后修不回来。',
      operations: [
        action('at-calibrate-spectro', '用标准谱线校准分光计', '校准后需要重新对准并读数。'),
        select('at-select-line', 'atLine', '选择谱线', LINE_NS.map((n) => ({ value: n, label: `n=${n} → n=2（${TRUE_LINES[n].color}）` }))),
        action('at-align-line', '把当前谱线对准刻度'),
        action('at-read-line', '读取并记录当前谱线波长'),
      ],
      done: (v) => LINE_NS.every((n) => Number.isFinite(v.atWavelengths?.[n])),
    },
    {
      id: 'at-rydberg', title: '阶段 3｜逐条计算里德伯常数并取平均',
      brief: '对每条已读波长的谱线，用 1/λ = R(1/2² − 1/n²) 算出对应的 R，四条都算完后取平均。',
      help: 'R 只由你本次测得的波长决定：λ 偏大 0.5 nm，R 就整体偏小。逐条算再平均，比拿一条谱线下结论稳。',
      operations: LINE_NS.map((n) => action(`at-calc-r${n}`, `用 n=${n}（${TRUE_LINES[n].color}）谱线计算 R`, '需要该谱线的波长读数；计算结果按 n 存入数据。')),
      done: (v) => LINE_NS.every((n) => Number.isFinite(v.atRydberg?.[n]?.r)),
    },
    {
      id: 'at-bohr', title: '阶段 4｜玻尔模型：把观测串成证据链',
      brief: '回答三个解释题，再用自己的 R 平均值算出巴尔末系的线系极限波长并填入。',
      help: '极限波长就是 n→∞ 时的波长：1/λ=R/4，即 λ=4/R̄。算出来应该离 364.6 nm 不远。',
      operations: [
        select('at-answer-fingerprint', 'atWhyFingerprint', '为什么焰色可以当作"元素的指纹"？', FINGERPRINT_OPTIONS),
        select('at-answer-discrete', 'atWhyDiscrete', '氢光谱为什么是一条条分立的线，而不是连续彩带？', DISCRETE_OPTIONS),
        select('at-answer-visible', 'atWhyVisible', '为什么巴尔末系的谱线都落在可见光区？', VISIBLE_OPTIONS),
        number('at-answer-limit', 'atLimitWavelength', '由你的 R 平均值算出的线系极限波长 λ=4/R̄', 300, 400, 0.1, 'nm'),
      ],
      done: (v) => Boolean(v.atWhyFingerprint && v.atWhyDiscrete && v.atWhyVisible) && Number.isFinite(v.atLimitWavelength),
    },
  ],
  report: [
    {
      id: 'at-report-r-mean', label: '四条谱线算出的里德伯常数平均值', type: 'number', unit: '×10⁷ m⁻¹', min: 1, max: 1.2, step: 0.0001,
      expected: (v) => Number.isFinite(meanRydberg(v)) ? meanRydberg(v) / 1e7 : RYDBERG_REFERENCE / 1e7, tolerance: 0.0002, category: 'calculation',
      explanation: (v) => `把每条谱线的 R=1/[λ(1/4−1/n²)] 算出来再取平均。你的数据${contaminationCount(v) || kViewedDirect(v) || v.atReadWhileUncalibrated ? '带有操作误差' : '来自规范操作'}，报告要用自己的平均值，不直接抄 1.097373×10⁷。`,
    },
    {
      id: 'at-report-n-434', label: '本次数据中蓝紫线（约 434 nm）对应的跃迁上能级 n', type: 'number', unit: '', min: 3, max: 6, step: 1,
      expected: (v) => nClosestTo(v, 434.0), tolerance: 0, category: 'calculation',
      explanation: '巴尔末系四条可见线依次是 n=3（红 656.3 nm）、n=4（蓝绿 486.1 nm）、n=5（蓝紫 434.0 nm）、n=6（紫 410.2 nm），波长越短上能级越高。',
    },
    {
      id: 'at-report-limit', label: '巴尔末系的线系极限波长（用你的 R 平均值，λ=4/R̄）', type: 'number', unit: 'nm', min: 300, max: 400, step: 0.1,
      expected: (v) => Number.isFinite(meanRydberg(v)) ? 4 / meanRydberg(v) * 1e9 : 364.6, tolerance: 0.6, category: 'calculation',
      explanation: 'n→∞ 时 1/n²→0，公式退化为 1/λ=R/4。用推荐值算得约 364.6 nm：谱线向这里靠拢、越来越密，再往短波方向属于紫外。',
    },
    {
      id: 'at-report-cobalt', label: '观察钾的焰色为什么要隔蓝色钴玻璃？', type: 'select',
      options: [
        { value: 'sodium-filter', label: '钴玻璃能吸收钠的黄光，避免微量钠杂质的黄色盖住钾的紫色' },
        { value: 'amplify', label: '钴玻璃能把钾的紫光放大，看得更清楚' },
        { value: 'eye-protection', label: '只是为了保护眼睛不被火焰强光晃到' },
      ],
      expected: 'sodium-filter', category: 'interpretation',
      explanation: '市售钾盐几乎总带微量钠，钠黄光（589 nm）非常强；蓝色钴玻璃把黄光滤掉，才能看到钾的紫色。直接看 KCl 得到的"黄色（混有钠杂质）"就是这个原因。',
    },
    {
      id: 'at-report-flame-nature', label: '焰色反应属于物理变化还是化学变化？', type: 'select',
      options: [
        { value: 'electron-transition', label: '原子核外电子受激发跃迁后回落发光，没有生成新物质，不是化学反应' },
        { value: 'chemical', label: '氯化物在火焰里发生了化学反应，颜色是产物的颜色' },
        { value: 'nuclear', label: '火焰让原子核发生了变化，所以每种元素颜色不同' },
      ],
      expected: 'electron-transition', category: 'interpretation',
      explanation: '焰色只是核外电子"受热跳上去、回落放光"的过程，元素本身没变，也没有新物质生成，所以教材把它归为物理变化，用来检验金属元素的存在。',
    },
    {
      id: 'at-report-discrete', label: '氢光谱为什么是分立的线状谱？', type: 'select',
      options: DISCRETE_OPTIONS.map((option) => ({ ...option })),
      expected: 'quantized', category: 'interpretation',
      explanation: '氢原子的能级是量子化的，电子只能在分立能级之间跃迁，ΔE=hν 决定了放出的光波长也只能取分立值——这正是玻尔模型解释巴尔末公式的核心。',
    },
    {
      id: 'at-report-error', label: '本次记录里最需要优先说明的操作/数据问题', type: 'select',
      options: [
        { value: 'contamination', label: '铂丝没有每次都洗净，部分焰色混入了上一样品的残留色' },
        { value: 'cobalt', label: '钾焰色没隔蓝色钴玻璃，读到的是钠杂质的黄色' },
        { value: 'calibration', label: '分光计没校准，波长读数整体偏高 0.5 nm，R 平均值随之偏差' },
        { value: 'none', label: '关键步骤都规范，数据只剩微小的读数误差' },
      ],
      expected: atomicPrimaryError, category: 'interpretation',
      explanation: '误差分析要对着自己的操作记录说：先看焰色是否串色、钾是否隔钴玻璃，再看分光计是否校准，不能笼统写"仪器误差"。',
    },
  ],
  operate(values, stageId, operation, payload) {
    const v = { ...values };
    let message = `${operation.label}已完成。`;
    switch (operation.id) {
      case 'at-dip-acid':
        v.atAcidDipped = true;
        v.atWireClean = false;
        v.atLoadedSample = null;
        v.atBurned = false;
        message = '铂丝已蘸盐酸，接下来要在火焰上灼烧至无色才算洗净。';
        break;
      case 'at-clean-wire':
        if (!v.atAcidDipped) { message = '铂丝还没蘸盐酸，直接灼烧不能代替酸洗，尚未洗净。'; break; }
        v.atAcidDipped = false;
        v.atWireClean = true;
        v.atLoadedSample = null;
        v.atBurned = false;
        message = '蘸过盐酸的铂丝已在火焰上灼烧至无色，洗净完成；可以取当前固体样品了。';
        break;
      case 'at-load-sample': {
        const id = v.atSample ?? 'nacl';
        const sample = SAMPLES[id] ?? SAMPLES.nacl;
        v.atLoadedSample = id;
        v.atBurned = false;
        message = `已用药匙从样品瓶取 ${sample.name} 固体并放到铂丝环上，等待灼烧。`;
        break;
      }
      case 'at-burn-sample': {
        const id = v.atSample ?? 'nacl';
        const sample = SAMPLES[id] ?? SAMPLES.nacl;
        if (v.atLoadedSample !== id) { message = `还没有取当前样品 ${sample.name} 到铂丝上，不能空烧代替蘸样灼烧。`; break; }
        v.atBurned = true;
        message = v.atWireClean
          ? `铂丝上的 ${sample.name} 已送入外焰灼烧，可以观察焰色。`
          : `铂丝还没洗净就灼烧了 ${sample.name}，残留会串进焰色。`;
        break;
      }
      case 'at-observe-flame': {
        const id = v.atSample ?? 'nacl';
        const sample = SAMPLES[id] ?? SAMPLES.nacl;
        if (!v.atBurned || v.atLoadedSample !== id) { message = '当前样品还没蘸到铂丝上灼烧，火焰里没有可观察的样品焰色。'; break; }
        let observed;
        if (id === 'kcl') {
          observed = v.atViewMode === 'cobalt' ? '紫色（透过蓝色钴玻璃）' : '黄色（混有钠杂质）';
        } else {
          observed = sample.color;
        }
        if (!v.atWireClean) {
          observed = `${observed}，混有残留杂色`;
          v.atContaminated = { ...v.atContaminated, [id]: true };
        }
        v.atObserved = { ...v.atObserved, [id]: observed };
        v.atObservedMode = { ...v.atObservedMode, [id]: v.atViewMode };
        v.atAcidDipped = false;
        v.atWireClean = false;
        v.atLoadedSample = null;
        v.atBurned = false;
        message = `${sample.name} 焰色记录：${observed}。铂丝已带上样品残留，测下一个样品前要重新洗净。`;
        break;
      }
      case 'at-calibrate-spectro':
        v.atSpectroCalibrated = true;
        v.atLineAligned = {};
        v.atWavelengths = {};
        message = '已用标准谱线校准分光计，零点偏移消除；此前的对准与读数作废，需要重新逐条测量。';
        break;
      case 'at-align-line': {
        const n = num(v.atLine, 3);
        v.atLineAligned = { ...v.atLineAligned, [n]: true };
        message = `已把 n=${n}（${TRUE_LINES[n]?.color ?? ''}）谱线对准刻度，可以读数了。`;
        break;
      }
      case 'at-read-line': {
        const n = num(v.atLine, 3);
        if (!v.atLineAligned?.[n]) { message = '这条谱线还没对准刻度，现在读数会读偏。'; break; }
        const truth = TRUE_LINES[n]?.lambda ?? 656.3;
        const reading = v.atSpectroCalibrated ? truth : truth + CALIBRATION_OFFSET_NM;
        v.atWavelengths = { ...v.atWavelengths, [n]: reading };
        if (!v.atSpectroCalibrated) v.atReadWhileUncalibrated = true;
        message = `n=${n} 谱线波长记录为 ${fmt(reading, 1)} nm（${TRUE_LINES[n]?.color ?? ''}）。${v.atSpectroCalibrated ? '' : '分光计未校准，这个读数带有 +0.5 nm 的系统偏移。'}`;
        break;
      }
      case 'at-calc-r3': case 'at-calc-r4': case 'at-calc-r5': case 'at-calc-r6': {
        const n = Number(operation.id.slice(-1));
        const lambda = v.atWavelengths?.[n];
        if (!Number.isFinite(lambda)) { message = `n=${n} 的波长还没读数，先在上一阶段完成对准和读数。`; break; }
        const r = rydbergFrom(lambda, n);
        v.atRydberg = { ...v.atRydberg, [n]: { n, lambda, r } };
        message = `n=${n}：λ=${fmt(lambda, 1)} nm，R=1/[λ(1/4−1/${n}²)]=${fmt(r / 1e7, 4)}×10⁷ m⁻¹。`;
        break;
      }
      default: message = `${operation.label}未改变实验数据。`;
    }
    return { values: v, message };
  },
  instrument: flameInstrument,
  scores: {
    operation: (v) => clamp(Math.round(100
      - contaminationCount(v) * 5
      - (kViewedDirect(v) ? 8 : 0)
      - (v.atReadWhileUncalibrated ? 8 : 0)), 0, 100),
    data: (v) => {
      const missingPenalty = (4 - wavelengthCount(v)) * 8 + (4 - LINE_NS.filter((n) => Number.isFinite(v.atRydberg?.[n]?.r)).length) * 6;
      const mean = meanRydberg(v);
      const devPenalty = Number.isFinite(mean)
        ? Math.min(30, Math.abs(mean - RYDBERG_REFERENCE) / RYDBERG_REFERENCE * 20000)
        : 30;
      return clamp(Math.round(100 - missingPenalty - devPenalty - contaminationCount(v) * 4 - (kViewedDirect(v) ? 6 : 0)), 0, 100);
    },
  },
};
