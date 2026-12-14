import {
  createVcTitration, vcAddI2, vcAddStarch, vcAppearance, vcEquivalenceMl,
  vcRecord, vcMassMg, vcTrueMassMg, vcOvershootMl, I2_MOLARITY,
} from '../core/vcTitration.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const num = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const fmt = (value, digits = 2) => Number.isFinite(value) ? Number(value).toFixed(digits) : '—';
const round = (value, digits = 4) => Number(Number(value).toFixed(digits));
const action = (id, label, detail) => ({ id, type: 'action', label, ...(detail ? { detail } : {}) });
const number = (id, key, label, min, max, step, unit) => ({ id, type: 'number', key, label, min, max, step, unit });
const select = (id, key, label, options) => ({ id, type: 'select', key, label, options });

/** 后台常数：全部取确定值，不用随机数。 */
const E_STANDARD = 1.10;                 // Zn/Cu 标准电动势 / V
const NERNST_SLOPE = 0.0592 / 2;         // 25 ℃、n=2
const COPPER_MOLAR_MASS = 63.55;         // g/mol
const ELECTROLYSIS_CURRENT = 0.500;      // A
const ELECTROLYSIS_TIME = 1800;          // s
const FARADAY_LITERATURE = 96485;        // C/mol
const ELECTRON_CHARGE = 1.6022e-19;      // C（题目给定）
const IDEAL_DEPOSIT_G = round(ELECTROLYSIS_CURRENT * ELECTROLYSIS_TIME * COPPER_MOLAR_MASS / (2 * FARADAY_LITERATURE), 4); // 0.2964
const UNSTABLE_DEPOSIT_G = round(IDEAL_DEPOSIT_G * 0.97, 4);                     // 0.2875
const WATER_FILM_G = 0.0200;             // 未烘干时阴极带的水膜质量
const CATHODE_M1_G = 12.5000;            // 阴极初值
const OXIDE_FILM_DROP = 0.025;           // 电极未打磨时读数偏低量 / V
const VC_MMOL = 0.568;                   // 全部待测液含 VC
const VC_LABEL_MG = 100;                 // 标示量 100 mg/片
const CU_CONCENTRATIONS = [1, 0.1, 0.01];
const transferredMl = (payload) => {
  const volume = Number(payload?.ml);
  return Number.isFinite(volume) && volume > 0 ? volume : 0;
};

const nernstE = (cu) => round(E_STANDARD + NERNST_SLOPE * Math.log10(Math.max(num(cu, 1), 1e-9)), 3);

function experimentalF(values) {
  const deltaM = num(values.rdDeltaM, 0);
  if (deltaM <= 0) return null;
  return round(ELECTROLYSIS_CURRENT * ELECTROLYSIS_TIME * COPPER_MOLAR_MASS / (2 * deltaM), 1);
}

function naFromF(f) {
  if (!Number.isFinite(f)) return null;
  return round(f / ELECTRON_CHARGE / 1e23, 4);
}

function cellReadingPenalty(values) {
  const readings = Array.isArray(values.rdCellReadings) ? values.rdCellReadings : [];
  if (!readings.length) return 15;
  const total = readings.reduce((sum, item) => sum + Math.abs(num(item.reading) - nernstE(item.cu)), 0);
  return Math.min(15, total * 12);
}

function redoxInstrument(values, state) {
  const stage = state?.activeStage ?? 0;
  if (stage === 0) {
    const cu = num(values.rdCuConcentration, 1);
    const theory = nernstE(cu);
    const readings = Array.isArray(values.rdCellReadings) ? values.rdCellReadings : [];
    const points = Array.from({ length: 21 }, (_, index) => {
      const concentration = 10 ** (-2 + index * 0.1);
      return { x: concentration, y: nernstE(concentration) };
    });
    return {
      title: 'Zn/Cu 原电池与 Nernst 读数',
      status: readings.length >= 3 ? '三个浓度的读数已记录' : values.rdMeterConnected ? '电压表已接，等待读数' : '电池尚未组装完成',
      visual: 'equilibrium',
      metrics: [
        { label: '[Zn²⁺] / [Cu²⁺]', value: `1.00 / ${fmt(cu, 4)} mol/L` },
        { label: 'Nernst 理论电势', value: `${fmt(theory, 3)} V` },
        { label: '最近一次读数', value: values.rdCellReading === null ? '尚未读数' : `${fmt(values.rdCellReading, 3)} V`, tone: values.rdBridgeConnected && values.rdPolished ? 'mint' : 'coral' },
        { label: '打磨 / 盐桥 / 电压表', value: `${values.rdPolished ? '已打磨' : '未打磨'} / ${values.rdBridgeConnected ? '已连' : '未连'} / ${values.rdMeterConnected ? '已接' : '未接'}` },
      ],
      table: {
        headers: ['[Cu²⁺] / mol·L⁻¹', '电压表读数 / V', 'Nernst 理论值 / V'],
        rows: CU_CONCENTRATIONS.map((concentration) => {
          const entry = readings.find((item) => item.cu === concentration);
          return [fmt(concentration, 4), entry ? fmt(entry.reading, 3) : '未读', fmt(nernstE(concentration), 3)];
        }),
      },
      curve: {
        title: 'Cu²⁺ 浓度对电动势的影响（[Zn²⁺]=1.00 mol/L）', xLabel: '[Cu²⁺] / mol·L⁻¹（对数取点）', yLabel: 'E / V',
        series: [{ name: 'E = 1.10 + 0.0296·lg[Cu²⁺]', color: '#5b8def', points }],
        markers: [{ x: cu, y: theory, label: '当前浓度' }],
      },
      note: 'E = E° + (0.0592/2)·lg[Cu²⁺]。没有盐桥时内电路断开，读数只能是 0；电极未打磨时氧化膜让读数偏低。',
    };
  }
  if (stage === 1) {
    return {
      title: '铜阴极电解与法拉第常数',
      status: Number.isFinite(values.rdFExperimental) ? 'F 已由你的数据算出' : values.rdElectrolyzed ? '电解已完成，等待复称' : '尚未开始电解',
      visual: 'equilibrium',
      metrics: [
        { label: '阴极 m₁ / m₂', value: `${fmt(values.rdM1, 4)} / ${fmt(values.rdM2, 4)} g` },
        { label: 'Δm（阴极增重）', value: `${fmt(values.rdDeltaM, 4)} g`, tone: values.rdDriedFinal ? 'mint' : 'coral' },
        { label: 'F = I·t·M/(2Δm)', value: Number.isFinite(values.rdFExperimental) ? `${fmt(values.rdFExperimental, 1)} C/mol` : '尚未计算' },
        { label: '电流 / 时间', value: `${values.rdCurrentMode === 'stable' ? '0.500 A 恒流' : '电流不稳'} / 1800 s` },
      ],
      table: {
        headers: ['步骤', '状态', '对 Δm 和 F 的影响'],
        rows: [
          ['打磨阴极', values.rdCathodePolished ? '已打磨' : '未打磨', values.rdCathodePolished ? '镀层附着均匀' : '氧化膜使镀层附着差'],
          ['初值称量', Number.isFinite(values.rdM1) ? `m₁ = ${fmt(values.rdM1, 4)} g` : '未称', values.rdCathodeDried ? '烘干后称量，基线可靠' : '未烘干，基线含水膜'],
          ['恒流电解', values.rdElectrolyzed ? `沉积 ${fmt(values.rdDepositedG, 4)} g` : '未电解', values.rdCurrentMode === 'stable' ? '0.500 A × 1800 s = 900 C' : '电流波动，实际电量偏离 900 C'],
          ['洗涤与复称前烘干', `${values.rdWashed ? '已洗' : '未洗'} / ${values.rdDriedFinal ? '已烘干' : '未烘干'}`, values.rdDriedFinal ? 'Δm 只来自铜' : `带水膜约 ${WATER_FILM_G.toFixed(4)} g，Δm 偏大、F 偏小`],
        ],
      },
      note: '阴极只发生 Cu²⁺ + 2e⁻ → Cu。Δm 必须来自烘干后的两次称量之差，F 用你自己称出的 Δm 算，不抄文献值。',
    };
  }
  if (stage === 2) {
    return {
      title: '由 F 算 Nₐ：三条路线会师',
      status: Number.isFinite(values.rdNaComputed23) ? 'Nₐ 已算出' : '等待提交你的计算',
      visual: 'equilibrium',
      metrics: [
        { label: '你算出的 F', value: Number.isFinite(values.rdFExperimental) ? `${fmt(values.rdFExperimental, 1)} C/mol` : '阶段 2 尚未完成' },
        { label: 'e（给定）', value: `${ELECTRON_CHARGE.toExponential(4)} C` },
        { label: 'Nₐ = F/e', value: Number.isFinite(values.rdNaComputed23) ? `${fmt(values.rdNaComputed23, 4)} ×10²³ mol⁻¹` : '尚未计算' },
        { label: '你填入的 Nₐ', value: `${fmt(num(values.rdNaEntered, 0), 2)} ×10²³ mol⁻¹` },
      ],
      table: {
        headers: ['路线', '原理', '得到的 Nₐ / ×10²³'],
        rows: [
          ['01 章 · 单分子膜', '膜面积 ÷ 单个分子截面积', '≈ 6.0（你自己在那章测的）'],
          ['10 章 · 电解（本章）', 'Nₐ = F/e，电量数电子', Number.isFinite(values.rdNaComputed23) ? fmt(values.rdNaComputed23, 3) : '等待计算'],
          ['13 章 · XRD—密度', '晶胞参数 + 密度 + 摩尔质量', '≈ 6.02（13 章等着你去测）'],
        ],
      },
      note: '铺膜、电解、衍射三套装置互不相干，却指向同一个数——这是"分子真实存在"的最硬证据。',
    };
  }
  const titration = values.vc ?? createVcTitration(VC_MMOL);
  const mass = vcMassMg(titration);
  return {
    title: '维生素 C 片的碘量滴定',
    status: titration.recorded ? '终点体积已记录' : values.rdVcPrepared ? '待测液已定容，等待滴定' : '尚未制备待测液',
    visual: 'equilibrium',
    metrics: [
      { label: '累计加入 I₂', value: `${fmt(titration.addedMl, 2)} mL（等当点 ${fmt(vcEquivalenceMl(titration), 2)} mL）` },
      { label: '液面颜色', value: vcAppearance(titration), tone: titration.starch ? 'mint' : 'coral' },
      { label: '记录体积', value: titration.recordMl === null ? '尚未记录' : `${fmt(titration.recordMl, 2)} mL` },
      { label: 'VC 含量（按记录体积）', value: mass === null ? '尚未记录' : `${fmt(mass, 1)} mg（标示 ${VC_LABEL_MG} mg/片）`, tone: mass !== null && Math.abs(mass - vcTrueMassMg(titration)) <= 0.5 ? 'mint' : 'coral' },
    ],
    table: {
      headers: ['项目', '状态', '说明'],
      rows: [
        ['待测液', values.rdVcPrepared ? `全部含 VC ${VC_MMOL} mmol（定容 100 mL）` : '未制备', 'C₆H₈O₆ + I₂ → C₆H₆O₆ + 2I⁻ + 2H⁺，按 1:1 计量'],
        ['淀粉指示剂', values.rdStarchAdded ? '已加' : '未加', values.rdStarchAdded ? '等当点后微量过量碘即蓝黑不褪' : '只能靠浅黄猜终点，容易多滴'],
        ['过量情况', `过量 ${fmt(vcOvershootMl(titration), 2)} mL`, vcOvershootMl(titration) > 0 ? '记录体积偏大，结果偏大' : '未越过等当点'],
      ],
    },
    note: `I₂ 标准液 ${I2_MOLARITY.toFixed(4)} mol/L；m(VC) = V(I₂)×c(I₂)×M(VC)。接近等当点改用 0.05 mL/滴，最后可用 payload 微调每滴体积。`,
  };
}

export const REDOX_CAPSTONE = {
  id: 'redox-capstone',
  module: 'redox',
  title: '章末综合实验：原电池、电解与碘量滴定三路会师 Nₐ',
  subtitle: '用电压、电量和滴定体积三种宏观读数，逼近同一个 6.02×10²³',
  english: 'Redox Capstone: Nernst Cell, Faraday Constant, Avogadro and Iodometric VC Titration',
  task: '组装 Zn/Cu 原电池验证 Nernst 方程；用恒流电解铜称出 Δm 算法拉第常数 F；再由 Nₐ=F/e 得到阿伏伽德罗常数——这是继 01 章单分子膜之后的第二路；最后用碘量滴定测 VC 片含量，练同一套 n=cV 计量。',
  estimatedMinutes: 36,
  summary: {
    question: '电压、电量、滴定体积是三样互不相干的宏观测量，为什么它们能把同一个 6.02×10²³ 逼出来？',
    connections: [
      { title: '第二路：用电量数电子', text: '01 章单分子膜用面积数分子，本章电解用 F/e 数电子：1 mol 电子的总电荷除以单个电子电荷，就得到 1 mol 里有多少个粒子。', lessonIds: ['mole-stoichiometry', 'redox-cell'] },
      { title: '第三路在 13 章等着', text: 'XRD 给出晶胞边长，配合密度和摩尔质量同样能算 Nₐ。三条原理完全不同的路线收敛到同一个数，是"分子真实存在"的最硬证据。', lessonIds: ['crystal-lattice'] },
      { title: '浓度进入电势', text: 'Nernst 方程把 Cu²⁺ 浓度换算成可测电压：浓度每降 10 倍，电动势降约 0.030 V；盐桥决定电路能否闭合。', lessonIds: ['redox-cell'] },
      { title: '碘量滴定与酸碱滴定同一套计量', text: 'VC 与 I₂ 按 1:1 反应，n=cV 的等当点思想、指示剂择时和终点判断，与第 8 章的滴定完全同源。', lessonIds: ['titration'] },
    ],
    formulas: [
      { expression: 'E = E° + (0.0592/n)·lg c(Cu²⁺)，n=2，E°=1.10 V', condition: '25 ℃，[Zn²⁺] 固定 1.00 mol/L；[Cu²⁺]=1.00/0.100/0.0100 mol/L 时 E=1.100/1.070/1.041 V。' },
      { expression: 'F = I·t·M(Cu)/(2·Δm)', condition: '阴极只发生 Cu²⁺+2e⁻→Cu；Δm 必须是烘干后两次称量之差，I=0.500 A、t=1800 s。' },
      { expression: 'Nₐ = F/e，e = 1.6022×10⁻¹⁹ C', condition: 'e 由题目给定；F 用你自己电解数据算出的值，不抄文献值。' },
      { expression: 'n(VC) = c(I₂)·V(I₂)；m(VC) = n·M(VC)', condition: 'C₆H₈O₆+I₂→C₆H₆O₆+2I⁻+2H⁺ 按 1:1；V 取等当点处记录体积，过量则结果偏大。' },
    ],
    checkpoints: ['电压读数必须在盐桥连通、电极打磨后才有意义，读数为 0 本身就是数据', 'm₁、m₂ 都取烘干后的称量值，Δm 偏大会把 F 算小', 'F 用自己称出的 Δm 算，Nₐ 用自己算出的 F 代', '滴定接近等当点改用 0.05 mL/滴，蓝黑刚出现且不褪时记录', '报告里的 VC 含量按你记录的体积算，与标示量比较并解释偏差'],
  },
  materials: [
    { name: 'Zn 片、Cu 片、1.00 mol/L ZnSO₄、三档 CuSO₄、盐桥、电压表', detail: 'CuSO₄ 可选 1.00 / 0.100 / 0.0100 mol/L；电极可打磨，盐桥和电压表分别连接。' },
    { name: '铜片阴极、CuSO₄ 电解液、0.500 A 恒流电源、分析天平、烘箱', detail: '电解 t=1800 s；阴极打磨、烘干、称初值，电解后洗、烘干、复称。电流可选恒流或不稳。' },
    { name: 'VC 片（标示 100 mg/片）、0.0500 mol/L I₂ 标准液、淀粉指示剂', detail: '研碎溶解定容 100 mL，全部待测液含 VC 0.568 mmol；滴定管可 0.50 mL/次或 0.05 mL/滴步进。' },
    { name: '研钵、100 mL 容量瓶、锥形瓶、烧杯等通用玻璃仪器', detail: '定容、转移与滴定常规操作。' },
  ],
  safety: [
    'CuSO₄ 有害，不可入口，避免皮肤长时间接触；打磨电极时佩戴护目镜。',
    '碘液会染色皮肤和衣物，溅到立即用水冲洗；淀粉指示剂按常规少量使用。',
    '电解电源不可短接两极；含铜、含碘废液分类回收，不直接倒入下水道。',
  ],
  initial: {
    rdZnLoaded: 0, rdCuLoaded: 0, rdLoadedCuConcentration: null,
    rdPolished: false, rdElectrodesInserted: false, rdBridgeConnected: false, rdMeterConnected: false,
    rdCuConcentration: 1, rdCellReadings: [], rdCellReading: null,
    rdElectrolyteMl: 0, rdCathodeInCell: false,
    rdCathodePolished: false, rdCathodeDried: false, rdM1: null,
    rdCurrentMode: 'stable', rdElectrolyzed: false, rdDepositedG: null,
    rdWashed: false, rdDriedFinal: false, rdM2: null, rdDeltaM: null, rdFExperimental: null,
    rdNaEntered: 6.02, rdNaComputed23: null,
    rdVcTablet: false, rdVcGround: false, rdVcWaterMl: 0, rdVcDissolved: false,
    rdVcTransferredMl: 0, rdVcRinsed: false, rdVcDiluted: false, rdVcMixed: false,
    rdVcPrepared: false, rdI2Loaded: 0, rdStarchAdded: false, rdVcRecorded: false,
    vc: createVcTitration(VC_MMOL),
  },
  stages: [
    {
      id: 'rd-cell', title: '阶段 1｜Zn/Cu 原电池与 Nernst 方程',
      brief: '两个半电池都从空烧杯开始：分别倒入 ZnSO₄ 和当前档 CuSO₄，打磨并插入电极，连盐桥和电压表；换浓度时倒空铜半电池再重配。',
      help: 'E = 1.10 + (0.0592/2)·lg[Cu²⁺]。忘连盐桥读数会是 0，电极不打磨读数偏低——这些"坏数据"系统都会如实记下，报告里要能解释。',
      operations: [
        action('rd-charge-zinc', 'ZnSO₄ 试剂瓶向量入空锌半电池', '锌半电池从空杯开始，真实倒入 1.00 mol/L 溶液。'),
        select('rd-select-copper', 'rdCuConcentration', '选择本组 CuSO₄ 浓度', [
          { value: 1, label: '1.00 mol/L' }, { value: 0.1, label: '0.100 mol/L' }, { value: 0.01, label: '0.0100 mol/L' },
        ]),
        action('rd-charge-copper', '当前档 CuSO₄ 向量入空铜半电池', '装入浓度会随本次真实体积记录。'),
        action('rd-empty-copper-cell', '铜半电池旧液倒入废液杯', '换浓度前倒空，再选择新档并重新装液。'),
        action('rd-polish-electrodes', '用砂纸打磨锌片和铜片', '去掉氧化膜，读数才可靠。'),
        action('rd-insert-electrodes', 'Zn 插入锌半电池，Cu 插入铜半电池'),
        action('rd-connect-bridge', '连接盐桥', '不连盐桥内电路断开，电压表读数为 0。'),
        action('rd-connect-meter', '连接电压表'),
        action('rd-read-cell', '读取并记录当前浓度的电压', '同一浓度重复读数会覆盖旧记录。'),
      ],
      done: (v) => Boolean(v.rdElectrodesInserted && v.rdMeterConnected
        && CU_CONCENTRATIONS.every((cu) => (v.rdCellReadings || []).some((item) => item.cu === cu))),
    },
    {
      id: 'rd-electrolysis', title: '阶段 2｜恒流电解铜测法拉第常数',
      brief: '先把独立 CuSO₄ 电解液倒入空电解槽；阴极打磨、烘干、称初值后装入槽内，恒流电解，再取出洗涤、烘干、复称。',
      help: 'F = I·t·M/(2·Δm)，理论 Δm = 0.2964 g。未烘干就复称，水膜会混进 Δm，把 F 算小；电流不稳则实际电量偏离 900 C。',
      operations: [
        action('rd-charge-electrolysis', 'CuSO₄ 电解液向量入空电解槽', '空槽不导电，先真实装液。'),
        action('rd-polish-cathode', '打磨阴极铜片'),
        action('rd-dry-cathode', '烘干阴极'),
        action('rd-weigh-initial', '称量阴极初值 m₁'),
        action('rd-place-cathode', '把称过的阴极放入电解槽', '与阳极和电源组成电解回路。'),
        select('rd-select-current', 'rdCurrentMode', '电源状态', [
          { value: 'stable', label: '恒流 0.500 A（稳压电源）' },
          { value: 'unstable', label: '电流不稳（电源波动）' },
        ]),
        action('rd-run-electrolysis', '恒流电解：I=0.500 A，t=1800 s'),
        action('rd-wash-cathode', '取出阴极，蒸馏水洗涤'),
        action('rd-dry-final', '烘干阴极（复称前必做）', '跳过这步，水膜质量会算进 Δm。'),
        action('rd-weigh-final', '复称 m₂ 并计算 Δm 与 F'),
      ],
      done: (v) => Boolean(v.rdElectrolyzed && Number.isFinite(v.rdDeltaM) && Number.isFinite(v.rdFExperimental)),
    },
    {
      id: 'rd-na', title: '阶段 3｜由 F 算 Nₐ：第二路会师',
      brief: '把阶段 2 自己算出的 F 除以电子电荷 e=1.6022×10⁻¹⁹ C，填入并提交你的 Nₐ。',
      help: 'Nₐ = F/e ≈ 6.02×10²³ mol⁻¹。01 章单分子膜、本章电解、13 章 XRD—密度是三条完全不相干的路线，它们指向同一个数。',
      operations: [
        number('rd-enter-na', 'rdNaEntered', '你算出的 Nₐ', 1, 20, 0.01, '×10²³ mol⁻¹'),
        action('rd-submit-na', '提交 Nₐ 计算过程', '系统用你阶段 2 的 F 核对，并给出三路会师的说明。'),
      ],
      done: (v) => Number.isFinite(v.rdNaComputed23),
    },
    {
      id: 'rd-vc', title: '阶段 4｜VC 片的碘量滴定',
      brief: 'VC 片放进研钵研碎，加水溶解，转入空容量瓶并洗涤、定容、摇匀；全部待测液转入锥形瓶后加淀粉，用自行装液的 I₂ 滴定管滴定。',
      help: '等当点 11.36 mL：先 0.50 mL/次加到 11.00 mL，再 0.05 mL/滴逼近，最后一滴可用 payload 微调（如 0.01 mL）。不加淀粉只能靠浅黄猜终点；滴过头蓝黑不褪，结果偏大。',
      operations: [
        action('rd-vc-add-tablet', '取一片 VC 放进空研钵'),
        action('rd-vc-grind', '用研杵把 VC 片研碎'),
        action('rd-vc-add-water', '向量有 VC 粉末的研钵加蒸馏水'),
        action('rd-vc-dissolve', '用玻璃棒搅拌溶解 VC'),
        action('rd-vc-transfer', 'VC 溶液全部转入空容量瓶'),
        action('rd-vc-rinse', '另取蒸馏水洗涤研钵'),
        action('rd-vc-wash', '研钵洗液全部转入容量瓶'),
        action('rd-vc-fill', '容量瓶加水定容至 100 mL'),
        action('rd-vc-mix', '盖塞颠倒摇匀待测液'),
        action('rd-vc-to-conical', '全部待测液转入空锥形瓶'),
        action('rd-vc-fill-buret', 'I₂ 标准液装入空滴定管'),
        action('rd-vc-starch', '向锥形瓶加入淀粉指示剂'),
        action('rd-vc-add-050', '滴加 I₂ 标准液 0.50 mL/次', 'payload 可传数字改为一次加其他体积。'),
        action('rd-vc-add-drop', '滴加 I₂ 标准液 0.05 mL/滴', 'payload 可传数字微调每滴体积（如 0.01 mL）。'),
        action('rd-vc-record', '读取并记录消耗 I₂ 的体积'),
      ],
      done: (v) => Boolean(v.rdVcPrepared && v.vc && v.vc.recorded),
    },
  ],
  report: [
    {
      id: 'rd-report-cell-e', label: '计算 [Cu²⁺]=0.0100 mol/L 时的电池电动势', type: 'number', unit: 'V', min: 0, max: 2, step: 0.001,
      expected: (v) => nernstE(0.01), tolerance: 0.002, category: 'calculation',
      explanation: 'E = E° + (0.0592/2)·lg[Cu²⁺] = 1.10 + 0.0296×(−2) = 1.041 V。[Zn²⁺] 固定 1.00 mol/L，不进入修正项。',
    },
    {
      id: 'rd-report-f', label: '由你的电解数据计算法拉第常数 F', type: 'number', unit: 'C/mol', min: 50000, max: 150000, step: 1,
      expected: (v) => num(v.rdFExperimental, 0), tolerance: 5, category: 'calculation',
      explanation: (v) => `F = I·t·M/(2·Δm) = 0.500×1800×63.55/(2×${fmt(v.rdDeltaM, 4)}) ≈ ${fmt(v.rdFExperimental, 1)} C/mol，文献值 96485 C/mol。未烘干复称会使 Δm 偏大、F 偏小。`,
    },
    {
      id: 'rd-report-na', label: '由 Nₐ = F/e 计算阿伏伽德罗常数（用你自己算出的 F）', type: 'number', unit: '×10²³ mol⁻¹', min: 1, max: 20, step: 0.001,
      expected: (v) => naFromF(v.rdFExperimental) ?? 0, tolerance: 0.02, category: 'calculation',
      explanation: 'e=1.6022×10⁻¹⁹ C 给定。1 mol 电子的总电荷 F 除以单个电子电荷 e，就是 1 mol 里的粒子数：Nₐ≈6.02×10²³ mol⁻¹。',
    },
    {
      id: 'rd-report-vc-mass', label: '按你记录的滴定体积计算 VC 含量', type: 'number', unit: 'mg', min: 0, max: 200, step: 0.1,
      expected: (v) => vcMassMg(v.vc) ?? 0, tolerance: 0.15, category: 'calculation',
      explanation: (v) => `m = V(I₂)×c(I₂)×M(VC) = ${fmt(v.vc?.recordMl, 2)}×0.0500×176.12 mg；标示量 ${VC_LABEL_MG} mg/片，真实含量约 ${fmt(vcTrueMassMg(v.vc ?? createVcTitration(VC_MMOL)), 1)} mg。`,
    },
    {
      id: 'rd-report-bridge', label: '忘连盐桥时电压表读数为 0，最根本的原因是', type: 'select',
      options: [
        { value: 'ion-path', label: '内电路离子通路断开，电路不闭合，无法形成持续电流' },
        { value: 'no-reaction', label: '没有盐桥时 Zn 与 Cu²⁺ 之间的氧化还原反应不再发生' },
        { value: 'meter-fault', label: '电压表量程选错了，所以显示 0' },
      ],
      expected: (v) => 'ion-path', category: 'interpretation',
      explanation: '盐桥让离子在两半电池间迁移、维持电荷平衡。没有它外电路无法形成持续电流，读数停在 0；Zn 置换 Cu²⁺ 的反应倾向仍然存在，只是电路不闭合。',
    },
    {
      id: 'rd-report-overshoot', label: '滴定越过等当点后才记录体积，算出的 VC 含量会', type: 'select',
      options: [
        { value: 'larger', label: '偏大：n(VC)=c(I₂)·V 正比于记录体积，多滴的 I₂ 都算进了 VC' },
        { value: 'smaller', label: '偏小：过量的碘会把部分 VC 消耗掉' },
        { value: 'unchanged', label: '不变：过量碘不参与计算' },
      ],
      expected: (v) => 'larger', category: 'interpretation',
      explanation: (v) => `计算只用记录体积：V 偏大则 n=cV 偏大，m 偏大。你这次过量 ${fmt(vcOvershootMl(v.vc ?? createVcTitration(VC_MMOL)), 2)} mL；加了淀粉时蓝黑不褪就是在提醒你已越过等当点。`,
    },
    {
      id: 'rd-report-na-meaning', label: '01 章单分子膜、本章电解、13 章 XRD—密度三条路线都给出 Nₐ≈6.02×10²³，这最能说明', type: 'select',
      options: [
        { value: 'converge', label: '三条原理互不相干的方法收敛到同一个数，是分子、原子真实存在的最硬证据' },
        { value: 'coincidence', label: '只是巧合，换一批样品三个数就对不上了' },
        { value: 'same-instrument', label: '因为三处用了同一台仪器，所以数值必然相同' },
      ],
      expected: (v) => 'converge', category: 'interpretation',
      explanation: '铺膜靠几何、电解靠电量、衍射靠晶胞——三者的原理、装置、误差来源完全不同，却给出同一个 Nₐ。独立路线的收敛排除了巧合，说明 6.02×10²³ 是自然界的真实数字。',
    },
  ],
  operate(values, stageId, operation, payload) {
    const v = { ...values };
    let message = `${operation.label}已完成。`;
    switch (operation.id) {
      case 'rd-charge-zinc': {
        const ml = transferredMl(payload);
        if (!ml) { message = '锌半电池还是空杯，先从 ZnSO₄ 试剂瓶装液。'; break; }
        v.rdZnLoaded = ml;
        v.rdElectrodesInserted = false;
        message = `已向空锌半电池加入 ${ml.toFixed(1)} mL 1.00 mol/L ZnSO₄。`;
        break;
      }
      case 'rd-charge-copper': {
        const ml = transferredMl(payload);
        if (!ml) { message = '铜半电池还是空杯，先从当前档 CuSO₄ 试剂瓶装液。'; break; }
        v.rdCuLoaded = ml;
        v.rdLoadedCuConcentration = num(v.rdCuConcentration, 1);
        v.rdElectrodesInserted = false;
        message = `已向空铜半电池加入 ${ml.toFixed(1)} mL CuSO₄，本杯浓度为 ${v.rdLoadedCuConcentration} mol/L。`;
        break;
      }
      case 'rd-empty-copper-cell': {
        const ml = transferredMl(payload);
        if (!v.rdCuLoaded || !ml) { message = '铜半电池没有真实倒出的旧液，不能记为已倒空。'; break; }
        v.rdCuLoaded = 0;
        v.rdLoadedCuConcentration = null;
        v.rdElectrodesInserted = false;
        message = `已把铜半电池的 ${ml.toFixed(1)} mL 旧液倒入废液杯；选择新浓度后重新装液。`;
        break;
      }
      case 'rd-polish-electrodes':
        v.rdPolished = true;
        message = '锌片和铜片已打磨，氧化膜去除；后续读数不再偏低。'; break;
      case 'rd-insert-electrodes':
        if (!v.rdZnLoaded || !v.rdCuLoaded) { message = '两个半电池都必须先有真实盐溶液，不能把电极插进空杯。'; break; }
        v.rdElectrodesInserted = true;
        message = '锌片插入本组 ZnSO₄，铜片插入本组 CuSO₄ 溶液。'; break;
      case 'rd-connect-bridge':
        v.rdBridgeConnected = true;
        message = '盐桥已连接，两半电池之间形成离子通路。'; break;
      case 'rd-connect-meter':
        v.rdMeterConnected = true;
        message = '电压表已接好：Cu 接正端，Zn 接负端。'; break;
      case 'rd-read-cell': {
        if (!v.rdElectrodesInserted || !v.rdMeterConnected) { message = '电极或电压表尚未接好，无法读数。'; break; }
        const cu = num(v.rdCuConcentration, 1);
        if (v.rdLoadedCuConcentration !== cu) { message = '当前选择的浓度与铜半电池实际装液不一致；倒空旧液并重新装液后再读。'; break; }
        const theory = nernstE(cu);
        let reading;
        if (!v.rdBridgeConnected) {
          reading = 0;
          message = `电压表读数为 0.000 V：盐桥未连接，内电路断开，形不成持续电流（理论值应为 ${fmt(theory, 3)} V）。`;
        } else if (!v.rdPolished) {
          reading = round(theory - OXIDE_FILM_DROP, 3);
          message = `读数 ${fmt(reading, 3)} V，比理论值 ${fmt(theory, 3)} V 偏低：电极未打磨，氧化膜增大了界面电阻。`;
        } else {
          reading = theory;
          message = `读数 ${fmt(reading, 3)} V，与 Nernst 计算一致（E = 1.10 + 0.0296·lg[Cu²⁺]）。`;
        }
        v.rdCellReading = reading;
        v.rdCellReadings = [...(v.rdCellReadings || []).filter((item) => item.cu !== cu), { cu, reading }];
        break;
      }
      case 'rd-charge-electrolysis': {
        const ml = transferredMl(payload);
        if (!ml) { message = '电解槽是空的，先倒入 CuSO₄ 电解液。'; break; }
        v.rdElectrolyteMl = ml;
        v.rdCathodeInCell = false;
        message = `已向空电解槽加入 ${ml.toFixed(1)} mL CuSO₄ 电解液。`;
        break;
      }
      case 'rd-polish-cathode':
        v.rdCathodePolished = true;
        message = '阴极铜片已打磨，镀层可以均匀附着。'; break;
      case 'rd-dry-cathode':
        v.rdCathodeDried = true;
        message = '阴极已烘干，可以称初值。'; break;
      case 'rd-weigh-initial':
        v.rdM1 = CATHODE_M1_G;
        message = `天平读数 m₁ = ${fmt(v.rdM1, 4)} g。${v.rdCathodeDried ? '' : '注意：阴极还没烘干，基线里可能含水膜。'}`; break;
      case 'rd-place-cathode':
        if (!Number.isFinite(v.rdM1) || !v.rdElectrolyteMl) { message = '先称阴极初值，并确认空电解槽已经装入电解液。'; break; }
        v.rdCathodeInCell = true;
        message = '已把称过的阴极放入电解液中，并与阳极、直流电源组成回路。'; break;
      case 'rd-run-electrolysis': {
        if (!Number.isFinite(v.rdM1)) { message = '阴极还没有称初值，先完成打磨、烘干、称量再通电。'; break; }
        if (!v.rdElectrolyteMl || !v.rdCathodeInCell) { message = '空电解槽或未装入的阴极不能通电；先装液并装配电极。'; break; }
        v.rdElectrolyzed = true;
        v.rdDepositedG = v.rdCurrentMode === 'stable' ? IDEAL_DEPOSIT_G : UNSTABLE_DEPOSIT_G;
        message = v.rdCurrentMode === 'stable'
          ? `0.500 A 恒流电解 1800 s（Q=900 C），阴极理论上增重 ${fmt(IDEAL_DEPOSIT_G, 4)} g，表面析出红色铜层。`
          : `电解 1800 s，但电流波动使实际电量偏离 900 C，沉积约 ${fmt(UNSTABLE_DEPOSIT_G, 4)} g；这会直接拉偏 F。`;
        break;
      }
      case 'rd-wash-cathode':
        v.rdWashed = true;
        v.rdCathodeInCell = false;
        message = '阴极已取出并用蒸馏水洗去附着的 CuSO₄ 溶液。'; break;
      case 'rd-dry-final':
        v.rdDriedFinal = true;
        message = '阴极已烘干，复称时 Δm 只来自沉积的铜。'; break;
      case 'rd-weigh-final': {
        if (!v.rdElectrolyzed) { message = '还没有电解，不能复称。'; break; }
        v.rdM2 = round(num(v.rdM1) + num(v.rdDepositedG) + (v.rdDriedFinal ? 0 : WATER_FILM_G), 4);
        v.rdDeltaM = round(v.rdM2 - num(v.rdM1), 4);
        v.rdFExperimental = experimentalF(v);
        message = `m₂ = ${fmt(v.rdM2, 4)} g，Δm = ${fmt(v.rdDeltaM, 4)} g，F = I·t·M/(2Δm) ≈ ${fmt(v.rdFExperimental, 1)} C/mol。`
          + (v.rdDriedFinal ? '' : `未烘干复称：约 ${WATER_FILM_G.toFixed(4)} g 水膜混进 Δm，Δm 偏大，F 偏小（文献值 96485）。`);
        break;
      }
      case 'rd-submit-na': {
        if (!Number.isFinite(v.rdFExperimental)) { message = '阶段 2 还没有算出 F，先完成电解和复称。'; break; }
        v.rdNaComputed23 = naFromF(v.rdFExperimental);
        const entered = num(v.rdNaEntered, 0);
        const agrees = Math.abs(entered - v.rdNaComputed23) <= 0.05;
        message = `Nₐ = F/e = ${fmt(v.rdFExperimental, 1)}/${ELECTRON_CHARGE.toExponential(4)} ≈ ${fmt(v.rdNaComputed23, 4)}×10²³ mol⁻¹。${agrees ? '和你填入的值一致。' : `你填入的是 ${fmt(entered, 2)}×10²³，和系统核对值有差距，检查计算。`}点题：01 章单分子膜用面积数分子、本章用电量数电子、13 章 XRD—密度用晶胞数原子，三条完全不相干的路线都指向同一个数——这是"分子真实存在"的最硬证据。`;
        break;
      }
      case 'rd-vc-add-tablet':
        v.rdVcTablet = true;
        v.rdVcGround = false;
        v.rdVcPrepared = false;
        message = `已把一片标示 ${VC_LABEL_MG} mg 的 VC 放进空研钵，下一步用研杵研碎。`; break;
      case 'rd-vc-grind':
        if (!v.rdVcTablet) { message = '研钵是空的，先放入 VC 片。'; break; }
        v.rdVcGround = true;
        message = 'VC 片已用研杵研成细粉，可以加水溶解。'; break;
      case 'rd-vc-add-water': {
        const ml = transferredMl(payload);
        if (!v.rdVcGround) { message = '先取 VC 片并研碎，再加水。'; break; }
        if (!ml) { message = '还没有真实加入蒸馏水。'; break; }
        v.rdVcWaterMl = num(v.rdVcWaterMl) + ml;
        message = `已向 VC 粉末加入 ${ml.toFixed(1)} mL 蒸馏水，用玻璃棒搅拌溶解。`;
        break;
      }
      case 'rd-vc-dissolve':
        if (!v.rdVcGround || !v.rdVcWaterMl) { message = '研钵里必须有研碎的 VC 和真实加入的水，不能空搅出待测液。'; break; }
        v.rdVcDissolved = true;
        message = 'VC 粉末已搅拌溶解，下一步把溶液全部转入空容量瓶。'; break;
      case 'rd-vc-transfer': {
        const ml = transferredMl(payload);
        if (!v.rdVcDissolved || !ml) { message = '先溶解 VC，再把研钵中的溶液真实倒入空容量瓶。'; break; }
        v.rdVcTransferredMl = ml;
        message = `已把 ${ml.toFixed(1)} mL VC 溶液转入空容量瓶，另取水洗涤研钵。`;
        break;
      }
      case 'rd-vc-rinse': {
        const ml = transferredMl(payload);
        if (!v.rdVcDissolved || !ml) { message = '先完成溶解，并真实加入研钵洗涤水。'; break; }
        v.rdVcRinsed = true;
        message = `已用 ${ml.toFixed(1)} mL 蒸馏水洗涤研钵，洗液也要转入容量瓶。`;
        break;
      }
      case 'rd-vc-wash': {
        const ml = transferredMl(payload);
        if (!v.rdVcRinsed || !ml) { message = '还没有研钵洗液可转移。'; break; }
        v.rdVcTransferredMl = num(v.rdVcTransferredMl) + ml;
        message = `研钵洗液 ${ml.toFixed(1)} mL 已并入容量瓶，避免 VC 损失。`;
        break;
      }
      case 'rd-vc-fill':
        if (!v.rdVcTransferredMl) { message = '容量瓶里还没有 VC 溶液，直接加水不能配出待测液。'; break; }
        v.rdVcDiluted = true;
        v.rdVcMixed = false;
        message = '容量瓶已加水至 100 mL 刻度，盖塞颠倒摇匀后才能取用。'; break;
      case 'rd-vc-mix':
        if (!v.rdVcDiluted) { message = '先完成 VC 转移和定容，再摇匀。'; break; }
        v.rdVcMixed = true;
        message = '100 mL VC 待测液已颠倒摇匀。'; break;
      case 'rd-vc-to-conical': {
        const ml = transferredMl(payload);
        if (!v.rdVcMixed || ml < 99.5) { message = '要把摇匀后的 100 mL 待测液全部真实转入空锥形瓶。'; break; }
        v.rdVcPrepared = true;
        message = `全部 ${ml.toFixed(1)} mL 待测液已转入锥形瓶，含 VC ${VC_MMOL} mmol，与 I₂ 按 1:1 反应。`;
        break;
      }
      case 'rd-vc-fill-buret': {
        const ml = transferredMl(payload);
        if (!ml) { message = '空滴定管还没有装入 I₂ 标准液。'; break; }
        v.rdI2Loaded = ml;
        message = `已从独立 I₂ 试剂瓶向量空滴定管装入 ${ml.toFixed(1)} mL 标准液。`;
        break;
      }
      case 'rd-vc-starch':
        if (!v.rdVcPrepared) { message = '锥形瓶里还没有制备好的 VC 待测液，不能只加淀粉开始滴定。'; break; }
        v.vc = vcAddStarch(v.vc);
        v.rdStarchAdded = true;
        message = '淀粉指示剂已加入：等当点后微量过量碘即呈蓝黑且不褪。'; break;
      case 'rd-vc-add-050':
      case 'rd-vc-add-drop': {
        if (!v.rdVcPrepared) { message = '先完成 VC 取样、研碎、溶解、转移、定容和锥形瓶装样。'; break; }
        const fallback = operation.id === 'rd-vc-add-050' ? 0.5 : 0.05;
        const requested = Number(payload?.ml ?? payload);
        const ml = Number.isFinite(requested) && requested > 0 ? requested : fallback;
        if (v.rdI2Loaded + 1e-9 < ml) { message = '滴定管里没有足够的 I₂；先从独立试剂瓶真实装液。'; break; }
        v.rdI2Loaded = round(Math.max(0, v.rdI2Loaded - ml), 6);
        v.vc = vcAddI2(v.vc, ml);
        message = `本次加入 ${ml} mL，累计 ${fmt(v.vc.addedMl, 2)} mL（等当点 ${fmt(vcEquivalenceMl(v.vc), 2)} mL）；液面：${vcAppearance(v.vc)}。`;
        break;
      }
      case 'rd-vc-record': {
        if (!v.rdVcPrepared || !v.vc.addedMl) { message = '还没有 VC 待测液和实际加入的 I₂，不能记录终点。'; break; }
        v.vc = vcRecord(v.vc);
        v.rdVcRecorded = true;
        const mass = vcMassMg(v.vc);
        const overshoot = vcOvershootMl(v.vc);
        message = `记录消耗 I₂ ${fmt(v.vc.recordMl, 2)} mL，算得 VC ${fmt(mass, 1)} mg（标示 ${VC_LABEL_MG} mg/片）。`
          + (overshoot > 0 ? `已越过等当点 ${fmt(overshoot, 2)} mL，蓝黑不褪，结果偏大。` : '')
          + (v.rdStarchAdded ? '' : '未加淀粉，只能靠浅黄猜终点，很容易多滴。');
        break;
      }
      default: message = `${operation.label}未改变实验数据。`;
    }
    return { values: v, message };
  },
  instrument: redoxInstrument,
  scores: {
    operation: (v) => clamp(Math.round(100
      - (v.rdBridgeConnected ? 0 : 18)
      - (v.rdPolished ? 0 : 6)
      - (v.rdCathodePolished ? 0 : 4)
      - (v.rdCurrentMode === 'stable' ? 0 : 8)
      - (v.rdWashed ? 0 : 4)
      - (v.rdDriedFinal ? 0 : 12)
      - (v.rdStarchAdded ? 0 : 8)
      - (vcOvershootMl(v.vc ?? createVcTitration(VC_MMOL)) > 0 ? 10 : 0)), 0, 100),
    data: (v) => {
      const titration = v.vc ?? createVcTitration(VC_MMOL);
      const mass = vcMassMg(titration);
      const fPenalty = Number.isFinite(v.rdFExperimental)
        ? Math.min(25, Math.abs(v.rdFExperimental - FARADAY_LITERATURE) / FARADAY_LITERATURE * 150) : 25;
      const vcPenalty = mass === null ? 10 : Math.min(20, Math.max(0, Math.abs(mass - vcTrueMassMg(titration)) - 0.2) * 30);
      return clamp(Math.round(100 - cellReadingPenalty(v) - fPenalty - vcPenalty), 0, 100);
    },
  },
};
