const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const num = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const fmt = (value, digits = 2) => Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : '—';
const action = (id, label, detail) => ({ id, type: 'action', label, ...(detail ? { detail } : {}) });
const select = (id, key, label, options, detail) => ({ id, type: 'select', key, label, options, ...(detail ? { detail } : {}) });
const finiteSeries = (series) => series.map((line) => ({
  ...line,
  points: line.points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y)).slice(0, 81),
}));
const transferredMl = (payload) => {
  const volume = Number(payload?.ml);
  return Number.isFinite(volume) && volume > 0 ? volume : 0;
};

// 给定常数（25 ℃，浓度近似活度）
const KF_CU_NH3 = 4.8e12;      // [Cu(NH₃)₄]²⁺
const KF_AG_NH3 = 1.1e7;       // [Ag(NH₃)₂]⁺
const KF_AG_S2O3 = 2.9e13;     // [Ag(S₂O₃)₂]³⁻
const KF_CU_EDTA = 5.0e18;     // CuY²⁻
const KSP_AGCL = 1.8e10;
const KSP_AGI = 8.5e-17;
const KSP_AGBR = 5.4e-13;
const K_AGCL_NH3 = KSP_AGCL * KF_AG_NH3;   // ≈ 2.0×10⁻³
const K_AGI_NH3 = KSP_AGI * KF_AG_NH3;     // ≈ 9.4×10⁻¹⁰
const K_FIXING = KSP_AGBR * KF_AG_S2O3;    // ≈ 15.7

// 阶段 1：每滴 2 mol/L 氨水约 0.05 mL（0.10 mmol NH₃），试液含 0.20 mmol Cu²⁺
const NH3_PER_DROP_MMOL = 0.10;
const CU_MMOL = 0.20;
const DEEP_BLUE_RATIO = 4;

function copperAmmoniaState(values) {
  const drops = Math.max(0, Math.round(num(values.coDrops, 0)));
  const ratio = drops * NH3_PER_DROP_MMOL / CU_MMOL; // n(NH₃)/n(Cu²⁺)，每滴 +0.5
  let precipitate;
  if (ratio < 0.5) precipitate = ratio / 0.5 * 0.6;
  else if (ratio < 2) precipitate = 0.6 + (ratio - 0.5) / 1.5 * 0.4;
  else if (ratio < DEEP_BLUE_RATIO) precipitate = 1 - (ratio - 2) / 2;
  else precipitate = 0;
  precipitate = clamp(precipitate, 0, 1);
  let observation;
  if (drops === 0) observation = '0.10 mol/L CuSO₄ 浅蓝色溶液，尚未加氨水';
  else if (ratio < 2) observation = '生成浅蓝色碱式盐沉淀 Cu₂(OH)₂SO₄，溶液变浑';
  else if (ratio < DEEP_BLUE_RATIO) observation = '沉淀逐渐溶解，溶液蓝色加深';
  else observation = '沉淀完全溶解，溶液变为深蓝色 [Cu(NH₃)₄]²⁺';
  return { drops, ratio, precipitate, observation, deepBlue: ratio >= DEEP_BLUE_RATIO };
}

// 阶段 2：620 nm 吸光度，比例 ≥4 后进入平台
const RATIO_SERIES = [1, 2, 3, 4, 5, 6, 8];
const ratioAbsorbance = (ratio) => 0.15 * Math.min(num(ratio), DEEP_BLUE_RATIO);

function measuredRatioData(values) {
  return Array.isArray(values.coRatioData)
    ? values.coRatioData.filter((point) => point && Number.isFinite(point.ratio) && Number.isFinite(point.absorbance))
    : [];
}

function breakpointX(values) {
  const data = measuredRatioData(values);
  if (!data.length) return DEEP_BLUE_RATIO;
  const maxA = Math.max(...data.map((point) => point.absorbance));
  const plateau = data
    .filter((point) => point.absorbance >= maxA - 1e-9)
    .sort((a, b) => a.ratio - b.ratio)[0];
  return plateau ? plateau.ratio : DEEP_BLUE_RATIO;
}

function coordinationInstrument(values, state) {
  const stage = state?.activeStage ?? 0;
  if (stage === 0) {
    const cu = copperAmmoniaState(values);
    const points = Array.from({ length: 17 }, (_, index) => ({ x: index, y: copperAmmoniaState({ coDrops: index }).precipitate }));
    return {
      title: '向 CuSO₄ 中逐滴加 2 mol/L 氨水',
      status: !values.coCuLoaded ? '空试管：先量取并加入 CuSO₄' : cu.deepBlue ? '深蓝色 [Cu(NH₃)₄]²⁺ 已形成' : cu.drops === 0 ? '等待第一滴氨水' : cu.precipitate >= 0.99 ? '浅蓝色碱式盐沉淀最多' : '沉淀与深蓝色配离子此消彼长',
      visual: 'elements',
      metrics: [
        { label: '累计滴数', value: `${cu.drops} 滴`, tone: cu.deepBlue ? 'mint' : 'coral' },
        { label: 'n(NH₃)/n(Cu²⁺)', value: fmt(cu.ratio, 2) },
        { label: '沉淀相对量', value: `${fmt(cu.precipitate * 100, 1)}%`, tone: cu.deepBlue ? 'mint' : 'coral' },
        { label: '当前现象', value: values.coCuLoaded ? cu.observation : values.coObservation },
      ],
      table: {
        headers: ['阶段', '反应', '现象'],
        rows: [
          ['前几滴', '2Cu²⁺+SO₄²⁻+2NH₃+2H₂O → Cu₂(OH)₂SO₄↓+2NH₄⁺', '浅蓝色碱式盐沉淀'],
          ['继续滴加', 'Cu₂(OH)₂SO₄+8NH₃ → 2[Cu(NH₃)₄]²⁺+SO₄²⁻+2OH⁻', '沉淀溶解，蓝色加深'],
          ['氨过量', 'Cu²⁺+4NH₃ ⇌ [Cu(NH₃)₄]²⁺', '深蓝色溶液，比例≥4 后不再变化'],
        ],
      },
      curve: {
        title: '滴数与沉淀相对量（模拟）', xLabel: '2 mol/L 氨水 / 滴', yLabel: '沉淀相对量',
        series: finiteSeries([{ name: 'Cu₂(OH)₂SO₄', color: '#5b8def', points }]),
        markers: [{ x: cu.drops, y: cu.precipitate, label: '当前状态' }],
      },
      note: '每滴约 0.05 mL，含 0.10 mmol NH₃；试液固定含 0.20 mmol Cu²⁺。滴加不足会停在沉淀阶段，看到深蓝色才算完成。',
    };
  }
  if (stage === 1) {
    const data = measuredRatioData(values);
    const points = Array.from({ length: 33 }, (_, index) => {
      const ratio = index * 0.25;
      return { x: ratio, y: ratioAbsorbance(ratio) };
    });
    return {
      title: '摩尔比法：620 nm 吸光度',
      status: data.some((point) => point.ratio >= 5) ? '已测过拐点，平台段有数据' : data.length ? '已测若干点，尚未测到平台之后' : '尚未测量任何一份',
      visual: 'elements',
      metrics: [
        { label: '已测点数', value: `${data.length} / ${RATIO_SERIES.length}` },
        { label: '当前选择比例', value: fmt(num(values.coRatio, 1), 0) },
        { label: '最大已测比例', value: data.length ? fmt(Math.max(...data.map((point) => point.ratio)), 0) : '—' },
        { label: '由已测数据定的拐点 x', value: data.length ? fmt(breakpointX(values), 0) : '数据不足', tone: data.some((point) => point.ratio >= 5) ? 'mint' : 'coral' },
      ],
      table: {
        headers: ['n(NH₃)/n(Cu²⁺)', 'A(620 nm)', '说明'],
        rows: RATIO_SERIES.map((ratio) => {
          const point = data.find((item) => item.ratio === ratio);
          return [`${ratio}`, point ? fmt(point.absorbance, 2) : '未测', point ? '已记录' : '分别量取母液，混合后装入比色皿测量'];
        }),
      },
      curve: {
        title: '吸光度—摩尔比（理论线与已测点）', xLabel: 'n(NH₃)/n(Cu²⁺)', yLabel: 'A(620 nm)',
        series: finiteSeries([{ name: '理论趋势', color: '#48a999', points }]),
        markers: data.map((point) => ({ x: point.ratio, y: point.absorbance, label: `比例 ${point.ratio}` })),
      },
      note: '固定 n(Cu²⁺)=1.0 mmol，改变 n(NH₃) 各配一份。吸光度先随比例线性上升，拐点后进入平台；给定 Kf([Cu(NH₃)₄]²⁺)≈4.8×10¹²。',
    };
  }
  if (stage === 2) {
    const agcl = values.coAgClPrepared ? (values.coAgClDissolved ? '沉淀已溶解，溶液澄清' : values.coAgClObservation || '白色 AgCl 沉淀') : '尚未制备 AgCl';
    const agi = values.coAgiTested ? values.coAgiObservation || '黄色沉淀不溶解' : values.coAgiPrepared ? '淡黄色 AgI 沉淀，等待加氨水' : '尚未制备 AgI';
    return {
      title: 'AgCl / AgI 与氨水的对比',
      status: values.coAgClDissolved && values.coAgiTested ? '溶解与不溶解的对比都已记录' : values.coAgClDissolved ? 'AgCl 已溶解，还缺 AgI 对比' : '等待 AgCl 溶解实验',
      visual: 'equilibrium',
      metrics: [
        { label: 'AgCl 试管', value: agcl, tone: values.coAgClDissolved ? 'mint' : 'coral' },
        { label: 'AgI 试管', value: agi },
        { label: '最近加入的氨水', value: values.coAmmoniaConc === 'concentrated' ? '2 mol/L 浓氨水' : values.coAmmoniaConc === 'dilute' ? '0.1 mol/L 稀氨水' : '尚未加入', tone: values.coAmmoniaConc === 'concentrated' ? 'mint' : 'coral' },
        { label: '稀氨水尝试', value: values.coDiluteAttempted ? '已记录：沉淀基本不变' : '无' },
      ],
      table: {
        headers: ['体系', '总反应与 K', '现象结论'],
        rows: [
          ['AgCl + 2NH₃', `K = Ksp·Kf = 1.8×10⁻¹⁰×1.1×10⁷ ≈ ${fmt(K_AGCL_NH3 * 1000, 1)}×10⁻³`, values.coAgClDissolved ? '浓氨水足量时可溶' : 'K 小，需浓氨水且量大'],
          ['AgI + 2NH₃', `K = Ksp·Kf = 8.5×10⁻¹⁷×1.1×10⁷ ≈ ${fmt(K_AGI_NH3 * 1e10, 1)}×10⁻¹⁰`, values.coAgiTested ? '浓氨水也不溶' : '待对比实验'],
        ],
      },
      curve: null,
      note: '先用 AgNO₃ 与 NaCl 新生成 AgCl，再逐滴加氨水。稀氨水不溶是有效数据，换浓氨水溶解；AgI 对比说明 K 太小时浓氨水也无能为力。',
    };
  }
  const edtaK = Number.isFinite(values.coEdtaK) ? values.coEdtaK : null;
  const fixingK = Number.isFinite(values.coFixingK) ? values.coFixingK : null;
  return {
    title: '稳定常数与转化方向',
    status: values.coEdtaAnswer && values.coFixingAnswer && values.coAgiAnswer ? '三个方向判断均已作答' : '还有方向判断未作答',
    visual: 'equilibrium',
    metrics: [
      { label: 'Cu(NH₃)₄²⁺ + EDTA 转化 K', value: edtaK === null ? '尚未计算' : `≈ ${fmt(edtaK / 1e6, 1)}×10⁶`, tone: edtaK === null ? 'coral' : 'mint' },
      { label: '定影反应转化 K', value: fixingK === null ? '尚未计算' : fmt(fixingK, 1), tone: fixingK === null ? 'coral' : 'mint' },
      { label: 'EDTA 方向判断', value: values.coEdtaAnswer ? '已作答' : '未作答' },
      { label: '定影 / AgI 判断', value: `${values.coFixingAnswer ? '已作答' : '未作答'} / ${values.coAgiAnswer ? '已作答' : '未作答'}` },
    ],
    table: {
      headers: ['配位个体', 'Kf（25 ℃）', '在本实验中的用途'],
      rows: [
        ['[Ag(NH₃)₂]⁺', '1.1×10⁷', '解释 AgCl 氨溶、AgI 不氨溶'],
        ['[Cu(NH₃)₄]²⁺', '4.8×10¹²', '摩尔比法测定的配离子'],
        ['[Ag(S₂O₃)₂]³⁻', '2.9×10¹³', '摄影定影溶解 AgBr'],
        ['CuY²⁻', '5.0×10¹⁸', 'EDTA 把铜氨配离子抢过来'],
      ],
    },
    curve: null,
    note: '转化方向看总 K：配体取代用 K=Kf(产物)/Kf(反应物)，沉淀溶解用 K=Ksp·Kf。K 明显大于 1 才认为转化可以进行到底。',
  };
}

export const COORD_CAPSTONE = {
  id: 'coordination-capstone',
  module: 'coordination',
  title: '铜氨配离子的组成、溶解与方向',
  subtitle: '从逐滴加氨水的颜色变化，到摩尔比法、AgCl 氨溶和稳定常数判断',
  english: 'Coordination Capstone: Composition, Solubility Coupling and Stability Constants',
  task: '向 CuSO₄ 中逐滴加氨水看沉淀—深蓝色全过程；用摩尔比法测 [Cu(NH₃)ₓ]²⁺ 的配位数；做 AgCl 氨溶并用 AgI 对比；最后用给定 Kf 判断 EDTA 取代和摄影定影的方向并算出转化 K。',
  estimatedMinutes: 32,
  summary: {
    question: '配位数、稳定常数和 K=Ksp·Kf 怎样共同决定配合物的组成、颜色和沉淀能不能被氨水溶解？',
    connections: [
      { title: '配体用量决定组成', text: '逐滴加氨水先出现碱式盐沉淀，比例够了才变成深蓝色配离子；摩尔比法把这一过程变成吸光度拐点。', lessonIds: ['coordination'] },
      { title: '沉淀与配位耦合', text: 'AgCl 氨溶和 AgI 不氨溶用的是同一条 K=Ksp·Kf 判据，差别只在 Ksp 带来的数量级。', lessonIds: ['coupled-equilibria', 'precipitation'] },
      { title: '自由离子连接多个平衡', text: 'EDTA 取代铜氨、S₂O₃²⁻ 溶解 AgBr，都是通过压低自由金属离子把反应拉向 Kf 更大的一侧。', lessonIds: ['coordination', 'coupled-equilibria'] },
    ],
    formulas: [
      { expression: 'K稳 = [Cu(NH₃)₄²⁺]/([Cu²⁺][NH₃]⁴) ≈ 4.8×10¹²', condition: '25 ℃、稀溶液以浓度近似活度；Kf 只随温度变，不随用量变。' },
      { expression: 'AgCl(s)+2NH₃ ⇌ [Ag(NH₃)₂]⁺+Cl⁻　K = Ksp·Kf', condition: '沉淀溶解与配位两平衡相加，常数相乘；K≈2.0×10⁻³ 小，所以要浓氨水且量大。' },
      { expression: '转化 K = Kf(产物配离子)/Kf(反应物配离子)', condition: '同中心离子的配体取代反应；如 Cu(NH₃)₄²⁺+Y⁴⁻ ⇌ CuY²⁻+4NH₃，K≈1.0×10⁶。' },
      { expression: 'AgBr(s)+2S₂O₃²⁻ ⇌ [Ag(S₂O₃)₂]³⁻+Br⁻　K = Ksp·Kf ≈ 15.7', condition: 'K 明显大于 1，定影时 AgBr 可持续溶解；K 太小（如 AgI 氨溶）则不溶。' },
    ],
    checkpoints: ['深蓝色出现前不要停止滴加，沉淀阶段不是终点', '摩尔比法必须测过拐点，平台段至少有一个点', '稀氨水不溶也是数据，如实记录后再换浓氨水', 'AgI 对比实验不能省，它划定氨溶的边界', '转化方向先用 K 判断，再谈颜色变化'],
  },
  materials: [
    { name: '0.10 mol/L CuSO₄ 与 2 mol/L 氨水', detail: '试液固定含 0.20 mmol Cu²⁺；胶头滴管每滴约 0.05 mL（0.10 mmol NH₃），逐滴加入并摇匀。' },
    { name: 'Cu²⁺ 与 NH₃ 系列母液、620 nm 比色计', detail: '每份固定 n(Cu²⁺)=1.0 mmol，n(NH₃) 取 1/2/3/4/5/6/8 mmol，定容到同一体积后测吸光度。' },
    { name: 'AgNO₃、NaCl、KI 与 0.1 / 2 mol/L 氨水', detail: '现场新生成 AgCl 白色沉淀和 AgI 淡黄色沉淀，各约 0.5 mmol，用于氨溶对比。' },
    { name: 'Na₂S₂O₃、EDTA（Y⁴⁻）示范液', detail: '用于定影原理和 EDTA 取代铜氨配离子的方向判断；Kf 数值在帮助栏给定。' },
  ],
  safety: [
    '氨水挥发有刺激性，滴加时在通风处操作，不要把管口对着自己或他人闻气味。',
    'AgNO₃ 有腐蚀性，沾到皮肤会留下黑斑，操作时戴手套；溅到台面立即擦净。',
    '含银废液（氨溶后的银氨溶液、AgI/AgBr 悬浊液）单独回收，不能直接倒入下水道。',
  ],
  initial: {
    coCuCylinderMl: 0, coCuLoaded: false,
    coDrops: 0, coPrecipitate: 0, coObservation: '空试管：先量取并加入 CuSO₄ 溶液', coDeepBlue: false,
    coRatio: 1, coRatioData: [],
    coRatioCuCylinderMl: 0, coRatioCuLoadedMl: 0,
    coRatioAmmoniaCylinderMl: 0, coRatioPreparedRatio: 0,
    coRatioMixed: false, coRatioCuvetteLoaded: false,
    coAgClSilverMl: 0, coAgClChlorideMl: 0,
    coAgClPrepared: false, coAmmoniaConc: '', coDiluteAttempted: false,
    coAgClDissolved: false, coAgClObservation: '',
    coAgiSilverMl: 0, coAgiIodideMl: 0,
    coAgiPrepared: false, coAgiTested: false, coAgiObservation: '',
    coEdtaAnswer: '', coFixingAnswer: '', coAgiAnswer: '',
    coEdtaK: null, coFixingK: null,
  },
  stages: [
    {
      id: 'co-ammonia', title: '阶段 1｜向 CuSO₄ 中逐滴加氨水',
      brief: '从独立 CuSO₄ 试剂瓶量取 2.00 mL 到空移液管，再放入空试管；随后逐滴加入氨水，直到看到深蓝色。',
      help: '前几滴氨水量少，OH⁻ 与 Cu²⁺ 生成浅蓝色碱式盐 Cu₂(OH)₂SO₄；继续滴加到 n(NH₃)/n(Cu²⁺)≥4 时沉淀溶解，生成深蓝色 [Cu(NH₃)₄]²⁺（Kf≈4.8×10¹²）。空试管不能直接滴出实验现象。',
      operations: [
        action('co-measure-cu', '量取 2.00 mL 0.10 mol/L CuSO₄', '把独立试剂瓶中的 CuSO₄ 倒入空移液管。'),
        action('co-load-cu', '把 CuSO₄ 放入空试管', '将移液管中的试液全部转移，试管起初不含铜液。'),
        action('co-ammonia-drop', '从氨水瓶加入一滴并摇匀', '每滴约 0.05 mL，含 0.10 mmol NH₃；注意沉淀量和颜色变化。'),
      ],
      done: (v) => Boolean(v.coDeepBlue),
    },
    {
      id: 'co-ratio', title: '阶段 2｜摩尔比法测配位数',
      brief: '每份都从空量筒、空容量瓶和空比色皿开始：量取 10.00 mL CuSO₄，再按所选比例量取 1.0 mol/L 氨水，混合、装比色皿并测量。',
      help: '固定 n(Cu²⁺)=1.0 mmol，1.0 mol/L 氨水的体积 mL 数就等于目标摩尔比。测完必须把比色皿倒入废液杯，再配下一份；平台段至少测到比例 5。',
      operations: [
        select('co-select-ratio', 'coRatio', '本份的 n(NH₃)/n(Cu²⁺)', RATIO_SERIES.map((ratio) => ({ value: ratio, label: `${ratio}（量取 1.0 mol/L 氨水 ${ratio}.00 mL）` })), '换比例后重新从空容器配制。'),
        action('co-ratio-measure-cu', '量取 10.00 mL 0.10 mol/L CuSO₄'),
        action('co-ratio-add-cu', '把 CuSO₄ 全部转入空容量瓶'),
        action('co-ratio-measure-ammonia', '按所选体积量取 1.0 mol/L 氨水'),
        action('co-ratio-add-ammonia', '把氨水全部转入同一容量瓶'),
        action('co-ratio-mix', '盖塞并颠倒混匀本份溶液'),
        action('co-ratio-fill-cuvette', '把本份溶液转入空比色皿'),
        action('co-ratio-collect', '把比色皿放入 620 nm 分光光度计读数', '同比例重复测量会覆盖旧记录。'),
        action('co-ratio-empty', '把测完的比色皿倒入废液杯'),
      ],
      done: (v) => measuredRatioData(v).some((point) => point.ratio >= 5),
    },
    {
      id: 'co-silver', title: '阶段 3｜AgCl 氨溶与 AgI 对比',
      brief: '新生成 AgCl 白色沉淀，先试稀氨水再换浓氨水；另制备 AgI 沉淀加浓氨水做对比，现象都如实记录。',
      help: 'AgCl+2NH₃ ⇌ [Ag(NH₃)₂]⁺+Cl⁻ 的 K=Ksp·Kf=1.8×10⁻¹⁰×1.1×10⁷≈2.0×10⁻³，K 小，稀氨水（0.1 mol/L）驱动不够，要用浓氨水（2 mol/L）且足量。AgI 的 K=8.5×10⁻¹⁷×1.1×10⁷≈9.4×10⁻¹⁰，浓氨水也不溶——这个对比实验别省。',
      operations: [
        action('co-load-agcl-silver', '向空离心管 A 加入 5.00 mL AgNO₃'),
        action('co-load-agcl-chloride', '向离心管 A 加入 5.00 mL NaCl'),
        action('co-prepare-agcl', '搅拌离心管 A，观察新生 AgCl'),
        action('co-add-dilute-agcl', '从稀氨水瓶逐滴加入 AgCl 管'),
        action('co-add-ammonia-agcl', '换浓氨水瓶，向 AgCl 中逐滴加入并摇匀'),
        action('co-load-agi-silver', '向空离心管 B 加入 5.00 mL AgNO₃'),
        action('co-load-agi-iodide', '向离心管 B 加入 5.00 mL KI'),
        action('co-prepare-agi', '搅拌离心管 B，观察新生 AgI'),
        action('co-add-ammonia-agi', '从浓氨水瓶向 AgI 逐滴加氨水'),
      ],
      done: (v) => Boolean(v.coAgClPrepared && v.coAgClDissolved),
    },
    {
      id: 'co-constant', title: '阶段 4｜稳定常数与反应方向',
      brief: '用给定的四个 Kf 判断 EDTA 取代铜氨、定影溶解 AgBr 和 AgI 不氨溶的原因，并算出两个转化 K。',
      help: '给定 25 ℃ 常数：[Ag(NH₃)₂]⁺ Kf=1.1×10⁷，[Cu(NH₃)₄]²⁺ Kf=4.8×10¹²，[Ag(S₂O₃)₂]³⁻ Kf=2.9×10¹³，CuY²⁻ Kf=5.0×10¹⁸。配体取代看 K=Kf(产物)/Kf(反应物)：铜氨加 EDTA 的 K=5.0×10¹⁸/4.8×10¹²≈1.0×10⁶，转化完全；沉淀溶解看 K=Ksp·Kf：AgBr 定影 K=5.4×10⁻¹³×2.9×10¹³≈15.7，可溶。',
      operations: [
        select('co-select-edta', 'coEdtaAnswer', '向深蓝色 [Cu(NH₃)₄]²⁺ 溶液中加入足量 EDTA，会怎样', [
          { value: 'to-cuy', label: '转化为更稳定的 CuY²⁻，深蓝色褪成 CuY²⁻ 的蓝色' },
          { value: 'no-change', label: '没有变化，铜氨配离子已经是最终形态' },
          { value: 'precipitate', label: '生成 Cu(OH)₂ 沉淀，溶液变浑' },
        ]),
        select('co-select-fixing', 'coFixingAnswer', '摄影定影中 S₂O₃²⁻ 对 AgBr 的作用', [
          { value: 'soluble', label: '生成 [Ag(S₂O₃)₂]³⁻，K=Ksp·Kf≈15.7，AgBr 持续溶解' },
          { value: 'insoluble', label: 'K 太小，AgBr 不能被 S₂O₃²⁻ 溶解' },
        ]),
        select('co-select-agi', 'coAgiAnswer', 'AgI 连浓氨水都不溶的主要原因', [
          { value: 'k-too-small', label: 'AgI+2NH₃ 的 K=Ksp·Kf≈9.4×10⁻¹⁰ 太小，浓氨水也推不动' },
          { value: 'kf-changed', label: '[Ag(NH₃)₂]⁺ 的 Kf 在 AgI 体系中变小了' },
          { value: 'oxidized', label: 'I⁻ 被氨水氧化，破坏了配位' },
        ]),
        action('co-calc-edta-k', '计算 Cu(NH₃)₄²⁺+Y⁴⁻ ⇌ CuY²⁻+4NH₃ 的转化 K'),
        action('co-calc-fixing-k', '计算 AgBr(s)+2S₂O₃²⁻ ⇌ [Ag(S₂O₃)₂]³⁻+Br⁻ 的转化 K'),
      ],
      done: (v) => Boolean(v.coEdtaAnswer && v.coFixingAnswer && v.coAgiAnswer),
    },
  ],
  report: [
    {
      id: 'co-report-x', label: '摩尔比法拐点给出的配位数 x（[Cu(NH₃)ₓ]²⁺）', type: 'number', unit: '', min: 0, max: 8, step: 1,
      expected: (v) => breakpointX(v), tolerance: 0.001, category: 'calculation',
      explanation: (v) => {
        const data = measuredRatioData(v);
        return data.length
          ? `已测 ${data.length} 个点，吸光度最早达到平台值的比例是 ${breakpointX(v)}，即 x=${breakpointX(v)}；平台段没有数据时拐点只能靠外推，不可靠。`
          : '没有测量数据时按给定常数默认 x=4；请先完成摩尔比法测量。';
      },
    },
    {
      id: 'co-report-agcl-k', label: 'AgCl 氨溶反应 AgCl+2NH₃⇌[Ag(NH₃)₂]⁺+Cl⁻ 的 K×10³', type: 'number', unit: '', min: 0, max: 10, step: 0.01,
      expected: () => Number((K_AGCL_NH3 * 1000).toFixed(2)), tolerance: 0.05, category: 'calculation',
      explanation: 'K=Ksp·Kf=1.8×10⁻¹⁰×1.1×10⁷=1.98×10⁻³，即 K×10³≈1.98（约 2.0）。K 小是"要浓氨水且量大"的定量理由。',
    },
    {
      id: 'co-report-edta-exp', label: 'Cu(NH₃)₄²⁺+EDTA 转化 K 的数量级（lg K 取整）', type: 'number', unit: '', min: 0, max: 20, step: 1,
      expected: (v) => Number.isFinite(v.coEdtaK) ? Math.round(Math.log10(v.coEdtaK)) : Math.round(Math.log10(KF_CU_EDTA / KF_CU_NH3)),
      tolerance: 0.5, category: 'calculation',
      explanation: 'K=Kf(CuY²⁻)/Kf([Cu(NH₃)₄]²⁺)=5.0×10¹⁸/4.8×10¹²≈1.0×10⁶，lg K≈6；K≫1 说明转化进行完全，深蓝色褪成 CuY²⁻ 的蓝色。',
    },
    {
      id: 'co-report-fixing-k', label: '定影反应 AgBr+2S₂O₃²⁻⇌[Ag(S₂O₃)₂]³⁻+Br⁻ 的 K（一位小数）', type: 'number', unit: '', min: 0, max: 100, step: 0.1,
      expected: (v) => Number((Number.isFinite(v.coFixingK) ? v.coFixingK : K_FIXING).toFixed(1)), tolerance: 0.08, category: 'calculation',
      explanation: 'K=Ksp·Kf=5.4×10⁻¹³×2.9×10¹³≈15.7。K 明显大于 1，未曝光的 AgBr 能被定影液持续溶解，这就是定影原理。',
    },
    {
      id: 'co-report-agi', label: 'AgI 不溶于浓氨水的原因', type: 'select',
      options: [
        { value: 'k-too-small', label: '总反应 K=Ksp·Kf≈9.4×10⁻¹⁰ 太小，浓氨水也推不动' },
        { value: 'kf-changed', label: '[Ag(NH₃)₂]⁺ 的 Kf 变小了' },
        { value: 'oxidized', label: 'I⁻ 被氨水氧化' },
      ],
      expected: 'k-too-small', category: 'interpretation',
      explanation: 'Kf 是常数不会因沉淀而改变；AgI 与 AgCl 的差别在 Ksp（8.5×10⁻¹⁷ 对 1.8×10⁻¹⁰），乘上同一个 Kf 后 AgI 的总 K 小到浓氨水也无法驱动溶解。',
    },
    {
      id: 'co-report-color', label: '阶段 1 最终深蓝色来自什么', type: 'select',
      options: [
        { value: 'd-d', label: '[Cu(NH₃)₄]²⁺ 配离子本身的颜色（d-d 跃迁）' },
        { value: 'precipitate', label: '残留的浅蓝色碱式盐沉淀' },
        { value: 'ammonia', label: '过量氨水本身显的颜色' },
      ],
      expected: 'd-d', category: 'interpretation',
      explanation: '沉淀已完全溶解，氨水本身无色；深蓝色是 NH₃ 取代 H₂O 配位后，中心 Cu²⁺ 的 d 轨道分裂能改变，d-d 跃迁吸收的波长移动造成的——颜色属于配离子本身。',
    },
    {
      id: 'co-report-fixing', label: '摄影定影能溶解 AgBr 的原理', type: 'select',
      options: [
        { value: 'complex-dissolve', label: 'S₂O₃²⁻ 与 Ag⁺ 配位，K=Ksp·Kf≈15.7，AgBr 持续溶解' },
        { value: 'redox', label: 'S₂O₃²⁻ 把 Ag⁺ 还原成银单质' },
        { value: 'acid-dissolve', label: '定影液呈酸性，AgBr 直接酸溶' },
      ],
      expected: 'complex-dissolve', category: 'interpretation',
      explanation: '定影不是氧化还原也不是酸溶：S₂O₃²⁻ 压低自由 Ag⁺，使 Qsp<Ksp，AgBr 边溶边配位；总 K=Ksp·Kf≈15.7 大于 1，溶解可以进行到底。',
    },
  ],
  operate(values, stageId, operation, payload) {
    const v = { ...values };
    let message = `${operation.label}已完成。`;
    switch (operation.id) {
      case 'co-measure-cu': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '空移液管里没有 CuSO₄；请从独立试剂瓶实际量取。'; break; }
        v.coCuCylinderMl = ml;
        message = `移液管中已有 ${fmt(ml)} mL CuSO₄，还需全部转入空试管。`;
        break;
      }
      case 'co-load-cu': {
        const ml = transferredMl(payload);
        if (ml <= 0 || v.coCuCylinderMl <= 0) { message = '移液管是空的，先量取 CuSO₄。'; break; }
        v.coCuCylinderMl = Math.max(0, v.coCuCylinderMl - ml);
        v.coCuLoaded = true;
        v.coObservation = '0.10 mol/L CuSO₄ 浅蓝色溶液，尚未加氨水';
        message = `已把 ${fmt(ml)} mL CuSO₄ 放入空试管，现在可以逐滴加氨水。`;
        break;
      }
      case 'co-ammonia-drop': {
        const drops = Math.max(0, Math.round(num(payload?.drops, 0)));
        if (!v.coCuLoaded) { message = '试管还是空的，先量取并加入 CuSO₄。'; break; }
        if (transferredMl(payload) <= 0 || drops <= 0) { message = '氨水滴管还没有真正向试管滴液。'; break; }
        v.coDrops = Math.max(0, Math.round(num(v.coDrops))) + drops;
        const cu = copperAmmoniaState(v);
        v.coPrecipitate = cu.precipitate;
        v.coObservation = cu.observation;
        v.coDeepBlue = cu.deepBlue;
        message = `第 ${cu.drops} 滴：n(NH₃)/n(Cu²⁺)=${fmt(cu.ratio, 1)}，${cu.observation}。`;
        break;
      }
      case 'co-ratio-measure-cu': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '空量筒里没有 CuSO₄；先从独立母液瓶量取。'; break; }
        v.coRatioCuCylinderMl = ml;
        v.coRatioCuLoadedMl = 0;
        v.coRatioAmmoniaCylinderMl = 0;
        v.coRatioPreparedRatio = 0;
        v.coRatioMixed = false;
        v.coRatioCuvetteLoaded = false;
        message = `已量取 ${fmt(ml)} mL CuSO₄，还需转入空容量瓶。`;
        break;
      }
      case 'co-ratio-add-cu': {
        const ml = transferredMl(payload);
        if (ml <= 0 || v.coRatioCuCylinderMl <= 0) { message = 'CuSO₄ 量筒是空的，先实际量取。'; break; }
        v.coRatioCuCylinderMl = Math.max(0, v.coRatioCuCylinderMl - ml);
        v.coRatioCuLoadedMl = ml;
        message = `容量瓶中已有 ${fmt(ml)} mL CuSO₄，再量取本份所需氨水。`;
        break;
      }
      case 'co-ratio-measure-ammonia': {
        const ml = transferredMl(payload);
        if (!v.coRatioCuLoadedMl) { message = '先把本份 CuSO₄ 转入空容量瓶。'; break; }
        if (ml <= 0) { message = '氨水量筒还是空的，请从独立氨水瓶实际量取。'; break; }
        v.coRatioAmmoniaCylinderMl = ml;
        message = `已量取 ${fmt(ml)} mL 氨水；所选比例为 ${v.coRatio}，还需把氨水转入容量瓶。`;
        break;
      }
      case 'co-ratio-add-ammonia': {
        const ml = transferredMl(payload);
        if (ml <= 0 || v.coRatioAmmoniaCylinderMl <= 0) { message = '氨水量筒是空的，先按所选比例量取。'; break; }
        v.coRatioAmmoniaCylinderMl = Math.max(0, v.coRatioAmmoniaCylinderMl - ml);
        v.coRatioPreparedRatio = Number((ml / (0.1 * v.coRatioCuLoadedMl)).toFixed(3));
        v.coRatioMixed = false;
        message = `两种母液已按实际体积混合，n(NH₃)/n(Cu²⁺)=${fmt(v.coRatioPreparedRatio, 2)}；请盖塞摇匀。`;
        break;
      }
      case 'co-ratio-mix':
        if (!v.coRatioPreparedRatio) message = '容量瓶里还没有按体积配好的两种母液。';
        else { v.coRatioMixed = true; message = '本份溶液已颠倒混匀，还需转入空比色皿。'; }
        break;
      case 'co-ratio-fill-cuvette': {
        const ml = transferredMl(payload);
        if (!v.coRatioMixed) { message = '先把容量瓶中的本份溶液混匀。'; break; }
        if (ml <= 0) { message = '比色皿还是空的，请从容量瓶实际转液。'; break; }
        v.coRatioCuvetteLoaded = true;
        message = `比色皿已装入 ${fmt(ml)} mL 本份溶液，可以放入分光光度计。`;
        break;
      }
      case 'co-ratio-collect': {
        if (!v.coRatioCuvetteLoaded || !v.coRatioPreparedRatio) { message = '空比色皿不能读数；先配液、混匀并实际装样。'; break; }
        const ratio = v.coRatioPreparedRatio;
        const absorbance = ratioAbsorbance(ratio);
        const data = measuredRatioData(v).filter((point) => Math.abs(point.ratio - ratio) > 1e-9);
        data.push({ ratio, absorbance });
        data.sort((a, b) => a.ratio - b.ratio);
        v.coRatioData = data;
        message = `实际比例 ${ratio}：A(620 nm)=${fmt(absorbance, 2)}，已记录（共 ${data.length} 个点）。${ratio >= DEEP_BLUE_RATIO && data.some((point) => point.ratio < DEEP_BLUE_RATIO) ? '平台段出现了。' : ''}`;
        break;
      }
      case 'co-ratio-empty': {
        if (!v.coRatioCuvetteLoaded || transferredMl(payload) <= 0) { message = '比色皿已经为空，或还没有实际倒入废液杯。'; break; }
        v.coRatioCuvetteLoaded = false;
        v.coRatioCuLoadedMl = 0;
        v.coRatioPreparedRatio = 0;
        v.coRatioMixed = false;
        message = '测完的溶液已倒入废液杯；下一份重新从空容器配制。';
        break;
      }
      case 'co-load-agcl-silver':
      case 'co-load-agcl-chloride':
      case 'co-load-agi-silver':
      case 'co-load-agi-iodide': {
        const ml = transferredMl(payload);
        if (ml <= 0) { message = '没有实际倒入试剂，空离心管不会自动生成沉淀。'; break; }
        const key = {
          'co-load-agcl-silver': 'coAgClSilverMl',
          'co-load-agcl-chloride': 'coAgClChlorideMl',
          'co-load-agi-silver': 'coAgiSilverMl',
          'co-load-agi-iodide': 'coAgiIodideMl',
        }[operation.id];
        v[key] = ml;
        if (operation.id.includes('agcl')) {
          v.coAgClPrepared = false; v.coAgClDissolved = false; v.coAgClObservation = '';
        } else {
          v.coAgiPrepared = false; v.coAgiTested = false; v.coAgiObservation = '';
        }
        message = `已实际加入 ${fmt(ml)} mL 试剂；两种反应物都加入后再搅拌观察。`;
        break;
      }
      case 'co-prepare-agcl':
        if (!v.coAgClSilverMl || !v.coAgClChlorideMl) { message = '离心管 A 还缺 AgNO₃ 或 NaCl，不能空管制备沉淀。'; break; }
        v.coAgClPrepared = true; v.coAgClDissolved = false;
        v.coAgClObservation = '白色 AgCl 沉淀';
        message = 'AgNO₃ 与 NaCl 经实际加入并搅拌，新生成白色 AgCl 沉淀（约 0.5 mmol）。'; break;
      case 'co-add-dilute-agcl': {
        if (!v.coAgClPrepared) { message = '还没有制备 AgCl 沉淀，先加入两种试剂并搅拌。'; break; }
        if (transferredMl(payload) <= 0 || num(payload?.drops) < 3) { message = '请从稀氨水瓶实际逐滴加入，再完成观察。'; break; }
        v.coAmmoniaConc = 'dilute';
        v.coDiluteAttempted = true;
        v.coAgClObservation = '白色沉淀基本不变';
        message = '逐滴加入 0.1 mol/L 稀氨水后白色沉淀基本不变：K≈2.0×10⁻³ 太小，稀氨水提供的 NH₃ 不足以驱动溶解。这次尝试已记录，请换浓氨水。';
        break;
      }
      case 'co-add-ammonia-agcl': {
        if (!v.coAgClPrepared) { message = '还没有制备 AgCl 沉淀，先加入两种试剂并搅拌。'; break; }
        if (transferredMl(payload) <= 0 || num(payload?.drops) < 3) { message = '请换浓氨水瓶实际逐滴加入，再完成观察。'; break; }
        v.coAmmoniaConc = 'concentrated';
        v.coAgClDissolved = true;
        v.coAgClObservation = '沉淀溶解，溶液澄清';
        message = '逐滴加入 2 mol/L 浓氨水，白色沉淀逐渐溶解得到澄清溶液：AgCl+2NH₃ ⇌ [Ag(NH₃)₂]⁺+Cl⁻。';
        break;
      }
      case 'co-prepare-agi':
        if (!v.coAgiSilverMl || !v.coAgiIodideMl) { message = '离心管 B 还缺 AgNO₃ 或 KI，不能空管制备沉淀。'; break; }
        v.coAgiPrepared = true; v.coAgiTested = false;
        v.coAgiObservation = '淡黄色 AgI 沉淀';
        message = 'AgNO₃ 与 KI 经实际加入并搅拌，生成淡黄色 AgI 沉淀，用作对比。'; break;
      case 'co-add-ammonia-agi': {
        if (!v.coAgiPrepared) { message = '还没有制备 AgI 沉淀，先加入两种试剂并搅拌。'; break; }
        if (transferredMl(payload) <= 0 || num(payload?.drops) < 3) { message = '请从浓氨水瓶实际逐滴加入，再完成观察。'; break; }
        v.coAmmoniaConc = 'concentrated';
        v.coAgiTested = true;
        v.coAgiObservation = '浓氨水中淡黄色沉淀也不溶解';
        message = '即使逐滴加入 2 mol/L 浓氨水，AgI 也不溶解：K=Ksp·Kf=8.5×10⁻¹⁷×1.1×10⁷≈9.4×10⁻¹⁰，太小了。对比实验已记录。';
        break;
      }
      case 'co-calc-edta-k':
        v.coEdtaK = KF_CU_EDTA / KF_CU_NH3;
        message = `K=Kf(CuY²⁻)/Kf([Cu(NH₃)₄]²⁺)=5.0×10¹⁸/4.8×10¹²≈${fmt(v.coEdtaK / 1e6, 1)}×10⁶；K≫1，转化完全，深蓝色褪成 CuY²⁻ 的蓝色。`;
        break;
      case 'co-calc-fixing-k':
        v.coFixingK = K_FIXING;
        message = `K=Ksp(AgBr)·Kf([Ag(S₂O₃)₂]³⁻)=5.4×10⁻¹³×2.9×10¹³≈${fmt(v.coFixingK, 1)}；K>1，AgBr 可被 S₂O₃²⁻ 溶解，这就是定影原理。`;
        break;
      default: message = `${operation.label}未改变实验数据。`;
    }
    return { values: v, message };
  },
  instrument: coordinationInstrument,
  scores: {
    operation: (v) => clamp(Math.round(100
      - (v.coDiluteAttempted ? 8 : 0)
      - (v.coAgiTested ? 0 : 10)
      - (Number.isFinite(v.coEdtaK) ? 0 : 5)
      - (Number.isFinite(v.coFixingK) ? 0 : 5)), 0, 100),
    data: (v) => {
      const data = measuredRatioData(v);
      const plateauPenalty = data.some((point) => point.ratio >= 5) ? 0 : 15;
      const coveragePenalty = data.length >= 4 ? 0 : 10;
      const dilutePenalty = v.coDiluteAttempted ? 7 : 0;
      return clamp(Math.round(100 - plateauPenalty - coveragePenalty - dilutePenalty), 0, 100);
    },
  },
};
