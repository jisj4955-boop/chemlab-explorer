const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const num = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const action = (id, label, detail) => ({ id, type: 'action', label, ...(detail ? { detail } : {}) });
const select = (id, key, label, options) => ({ id, type: 'select', key, label, options });

const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
function sci(value, digits = 2) {
  if (!Number.isFinite(Number(value)) || Number(value) === 0) return '—';
  const exponent = Math.floor(Math.log10(Math.abs(value)));
  const mantissa = value / 10 ** exponent;
  const superScript = String(exponent).split('').map((char) => SUP[char] ?? char).join('');
  return `${mantissa.toFixed(digits)}×10${superScript}`;
}

// 25 °C 文献常数，全部固定，不做任何随机扰动。
const KSP = {
  AgCl: 1.8e-10,
  AgBr: 5.4e-13,
  AgI: 8.5e-17,
  Ag2S: 6.3e-50,
};
const AG_SATURATED = 1.34e-5;          // AgCl 饱和溶液 [Ag⁺] = √Ksp
const UNAGED_FACTOR = 1.15;             // 未陈化：细晶溶解偏大，读数偏高
const UNFILTERED_FACTOR = 2.4;          // 未过滤：悬浮细晶一起进电极，读数明显偏高
const NACL_COMMON_ION = 0.010;          // 同离子环境 c(Cl⁻)
const SOLUBILITY_WATER = Math.sqrt(KSP.AgCl); // 纯水中 s = √Ksp ≈ 1.34×10⁻⁵
const SOLUBILITY_NACL = KSP.AgCl / NACL_COMMON_ION; // 1.8×10⁻⁸
const transferredMl = (payload) => {
  const volume = Number(payload?.ml);
  return Number.isFinite(volume) && volume > 0 ? volume : 0;
};
const deliveredDrops = (payload) => {
  const drops = Number(payload?.drops);
  return Number.isInteger(drops) && drops > 0 ? drops : 0;
};

const CHAIN_STEPS = [
  { key: 'AgCl', color: '白色', reagent: 'NaCl', ksp: KSP.AgCl },
  { key: 'AgBr', color: '淡黄色', reagent: 'KBr', ksp: KSP.AgBr },
  { key: 'AgI', color: '黄色', reagent: 'KI', ksp: KSP.AgI },
  { key: 'Ag₂S', color: '黑色', reagent: 'Na₂S', ksp: KSP.Ag2S },
];

function agReading(values) {
  if (!values.ppPrecipMade) return null;
  let reading = AG_SATURATED;
  if (!values.ppAged) reading *= UNAGED_FACTOR;
  if (!values.ppFiltered) reading *= UNFILTERED_FACTOR;
  return reading;
}

function precipInstrument(values, state) {
  const stage = state?.activeStage ?? 0;
  if (stage === 0) {
    const measured = Number.isFinite(values.ppAgReading);
    return {
      title: 'AgCl 饱和溶液：银电极电位法读 [Ag⁺]',
      status: measured
        ? `读数已记录：[Ag⁺]=${sci(values.ppAgReading)} mol/L`
        : '等待生成沉淀 → 陈化 → 过滤 → 测量',
      visual: 'equilibrium',
      metrics: [
        { label: '流程状态', value: `${values.ppPrecipMade ? '已生成沉淀' : '未生成沉淀'} / ${values.ppAged ? '已陈化' : '未陈化'} / ${values.ppFiltered ? '已过滤' : '未过滤'}` },
        { label: '[Ag⁺] 读数', value: `${sci(values.ppAgReading)} mol/L`, tone: measured && values.ppAged && values.ppFiltered ? 'mint' : 'coral' },
        { label: 'Ksp=[Ag⁺]²', value: measured ? `${sci(values.ppKspMeasured)} mol²/L²` : '未测' },
        { label: '文献 Ksp(AgCl)', value: '1.8×10⁻¹⁰ mol²/L²' },
      ],
      table: {
        headers: ['环节', '当前状态', '对读数的影响'],
        rows: [
          ['生成沉淀', values.ppPrecipMade ? 'AgNO₃ 稀溶液 + 微量 NaCl，出现白色浑浊' : '未开始', '沉淀存在才能建立 AgCl(s)⇌Ag⁺+Cl⁻ 平衡'],
          ['陈化', values.ppAged ? '已完成，细晶溶解粗晶长大' : '未完成', '未陈化时细小晶粒溶解偏多，[Ag⁺] 读数偏高'],
          ['过滤', values.ppFiltered ? '已完成，取澄清饱和液' : '未完成', '未过滤时悬浮细晶进入测量，读数明显偏高'],
          ['电位法测量', measured ? `银电极读数 ${sci(values.ppAgReading)} mol/L` : '未测量', '饱和溶液中 [Ag⁺]=[Cl⁻]，故 Ksp=[Ag⁺]²'],
        ],
      },
      note: '电位法由银电极电势按 Nernst 关系换算出 [Ag⁺]；只有陈化并过滤后的澄清液才代表真正的饱和浓度。',
    };
  }
  if (stage === 1) {
    const colors = Array.isArray(values.ppChainColors) ? values.ppChainColors : [];
    const current = colors.length ? colors[colors.length - 1] : '尚未开始';
    return {
      title: '一支离心管里的沉淀转化链',
      status: `当前颜色序列：${colors.length ? colors.join(' → ') : '空管'}${values.ppChainSkipped ? '（有跳步，数据已标记）' : ''}`,
      visual: 'equilibrium',
      metrics: [
        { label: '当前沉淀颜色', value: current, tone: values.ppChainStep === 4 ? 'mint' : 'coral' },
        { label: '转化进度', value: `${values.ppChainStep} / 4 步` },
        { label: '跳步标记', value: values.ppChainSkipped ? '有：缺少中间产物记录' : '无', tone: values.ppChainSkipped ? 'coral' : 'mint' },
        { label: '序列记录', value: values.ppChainRecorded ? '已记录并解释' : '未记录' },
      ],
      table: {
        headers: ['滴加试剂', '生成沉淀', '颜色', 'Q 与 Ksp 的关系'],
        rows: CHAIN_STEPS.map((step, index) => [
          index === 0 ? 'AgNO₃ + NaCl' : step.reagent,
          step.key,
          colors[index] ? `${step.color}（已观察到 ${step.color}）` : step.color,
          index === 0
            ? 'Q(AgCl)=[Ag⁺][Cl⁻]＞Ksp(AgCl)=1.8×10⁻¹⁰，先生成白色沉淀'
            : `新阴离子使 Q(${step.key}) 超过其更小的 Ksp=${sci(step.ksp)}，前一种沉淀持续溶解供 Ag⁺`,
        ]),
      },
      note: '每一步转化的推动力都是后生成物的 Ksp 更小：Q 超过它就先沉淀，Ag⁺ 被消耗又拉动前一种沉淀溶解，颜色随之改变。',
    };
  }
  if (stage === 2) {
    const kDone = Number.isFinite(values.ppKClBr) && Number.isFinite(values.ppKClI) && Number.isFinite(values.ppKBrI) && Number.isFinite(values.ppKReverse);
    return {
      title: '转化方向定量：K = Ksp(前者)/Ksp(后者)',
      status: kDone ? '四个转化常数均已算出' : '尚有转化常数未计算',
      visual: 'equilibrium',
      metrics: [
        { label: 'AgCl→AgBr', value: `K=${sci(values.ppKClBr)}` },
        { label: 'AgCl→AgI', value: `K=${sci(values.ppKClI)}`, tone: Number.isFinite(values.ppKClI) ? 'mint' : 'coral' },
        { label: 'AgBr→AgI', value: `K=${sci(values.ppKBrI)}` },
        { label: 'AgI→AgCl（反向）', value: `K′=${sci(values.ppKReverse)}`, tone: Number.isFinite(values.ppKReverse) ? 'coral' : 'mint' },
      ],
      table: {
        headers: ['转化反应', 'K 表达式', '数值', '量级判断'],
        rows: [
          ['AgCl(s)+Br⁻ ⇌ AgBr(s)+Cl⁻', 'Ksp(AgCl)/Ksp(AgBr)=1.8×10⁻¹⁰/5.4×10⁻¹³', Number.isFinite(values.ppKClBr) ? sci(values.ppKClBr) : '未计算', 'K>1 有利，但只有 10² 量级，不算完全转化'],
          ['AgCl(s)+I⁻ ⇌ AgI(s)+Cl⁻', 'Ksp(AgCl)/Ksp(AgI)=1.8×10⁻¹⁰/8.5×10⁻¹⁷', Number.isFinite(values.ppKClI) ? sci(values.ppKClI) : '未计算', 'K>10⁵，可认为完全转化'],
          ['AgBr(s)+I⁻ ⇌ AgI(s)+Br⁻', 'Ksp(AgBr)/Ksp(AgI)=5.4×10⁻¹³/8.5×10⁻¹⁷', Number.isFinite(values.ppKBrI) ? sci(values.ppKBrI) : '未计算', 'K≈6.4×10³，有利但未到完全转化量级'],
          ['AgI(s)+Cl⁻ ⇌ AgCl(s)+I⁻', 'Ksp(AgI)/Ksp(AgCl)=8.5×10⁻¹⁷/1.8×10⁻¹⁰', Number.isFinite(values.ppKReverse) ? sci(values.ppKReverse) : '未计算', 'K′≪1，常规加 Cl⁻ 不能把 AgI 转回 AgCl'],
        ],
      },
      note: '两个沉淀溶解平衡相减，常数相除：转化反应的 K 就是两种 Ksp 之比，K 越大转化越彻底。',
    };
  }
  const ratioDone = Number.isFinite(values.ppSolubilityRatio);
  return {
    title: '同离子效应：AgCl 在 0.010 mol/L NaCl 中的溶解度',
    status: values.ppDiluted ? '溶解度对比与稀释验证均已完成' : ratioDone ? '已完成定量对比，等待稀释验证' : '等待配环境 → 测量 → 计算 → 稀释',
    visual: 'equilibrium',
    metrics: [
      { label: '纯水中 s', value: Number.isFinite(values.ppSolubilityWater) ? `${sci(values.ppSolubilityWater)} mol/L` : '未计算' },
      { label: '0.010 M NaCl 中 [Ag⁺] 读数', value: `${sci(values.ppAgCommonIon)} mol/L`, tone: Number.isFinite(values.ppAgCommonIon) ? 'mint' : 'coral' },
      { label: '溶解度降低倍数', value: ratioDone ? `约 ${Math.round(values.ppSolubilityRatio)} 倍` : '未计算' },
      { label: '稀释观察', value: values.ppDiluted ? '沉淀量减少（定性验证）' : '未进行', tone: values.ppDiluted ? 'mint' : 'coral' },
    ],
    table: {
      headers: ['体系', '溶解度表达式', '数值', '说明'],
      rows: [
        ['纯水', 's=√Ksp', `${sci(SOLUBILITY_WATER)} mol/L`, '[Ag⁺]=[Cl⁻]，直接开方'],
        ['0.010 mol/L NaCl', 's=Ksp/c(Cl⁻)=1.8×10⁻¹⁰/0.010', Number.isFinite(values.ppAgCommonIon) ? `${sci(values.ppAgCommonIon)} mol/L` : '未测量', 'Cl⁻ 过量使平衡左移，AgCl 溶解得更少'],
        ['对比', 's(水)/s(NaCl)', ratioDone ? `约 ${Math.round(values.ppSolubilityRatio)} 倍` : '未计算', '同离子效应把溶解度压低两个多数量级'],
        ['加蒸馏水稀释', 'Q=[Ag⁺][Cl⁻] 与 Ksp 比较', values.ppDiluted ? '沉淀量减少' : '未进行', '稀释降低 [Cl⁻]，Q<Ksp 时固体继续溶解'],
      ],
    },
    note: '同离子效应只是移动平衡，不改变 Ksp 本身；温度不变时 Ksp 仍是 1.8×10⁻¹⁰。',
  };
}

export const PRECIP_CAPSTONE = {
  id: 'precipitation-capstone',
  module: 'precipitation',
  title: '银盐沉淀转化链与溶度积定量',
  subtitle: '从 AgCl 的 Ksp 测量到 AgCl→AgBr→AgI→Ag₂S 转化链，再到同离子效应',
  english: 'Solubility Equilibrium: Silver Halide Conversion Chain and Ksp',
  task: '用电位法测出 AgCl 的 Ksp，在一支离心管里做出白→淡黄→黄→黑的沉淀转化链，用 K=Ksp(前者)/Ksp(后者) 判断每个转化的方向和限度，最后定量比较 AgCl 在纯水和 0.010 mol/L NaCl 中的溶解度。',
  estimatedMinutes: 30,
  summary: {
    question: '为什么滴加不同阴离子能让一支管子里的银盐沉淀按固定顺序变色？怎样用 Ksp 和转化常数把“颜色变了”说成“方向定了”？',
    connections: [
      { title: '溶度积与沉淀判据', text: '本章主线：Q=[Ag⁺][X⁻] 与 Ksp 的比较决定沉淀生成还是溶解，转化链每一步都是同一判据换了一组离子。', lessonIds: ['precipitation'] },
      { title: '耦合平衡互相拉动', text: 'AgCl 溶解供出的 Ag⁺ 立刻被更小的 Ksp(AgBr) 消耗，两个平衡耦合，总反应常数就是两个 Ksp 之比；配位溶解 AgCl 也是同样的拉动思路。', lessonIds: ['coupled-equilibria', 'coordination'] },
      { title: '电极电势读出浓度', text: '电位法测 [Ag⁺] 靠银电极的 Nernst 关系把离子浓度变成可读电势，和原电池里浓度进入电势是同一件事。', lessonIds: ['redox-cell'] },
    ],
    formulas: [
      { expression: 'Ksp(AgCl)=[Ag⁺][Cl⁻]', condition: '稀溶液、25 °C；饱和澄清液中 [Ag⁺]=[Cl⁻]，所以 Ksp=[Ag⁺]²=1.8×10⁻¹⁰。' },
      { expression: 'Q＞Ksp 生成沉淀；Q＜Ksp 沉淀溶解', condition: 'Q 用混合瞬间的离子浓度计算；判据只看 Q 与 Ksp 的相对大小，与沉淀颜色无关。' },
      { expression: '转化常数 K=Ksp(前者)/Ksp(后者)', condition: '如 AgCl(s)+I⁻⇌AgI(s)+Cl⁻ 的 K=1.8×10⁻¹⁰/8.5×10⁻¹⁷≈2.1×10⁶；K 超过 10⁵ 量级可认为完全转化。' },
      { expression: '同离子环境中 s≈Ksp/c(Cl⁻)', condition: 'c(Cl⁻) 远大于沉淀溶解贡献时成立；0.010 mol/L NaCl 中 s=1.8×10⁻⁸ mol/L，比纯水低约 745 倍。' },
    ],
    checkpoints: ['先陈化再过滤，取澄清液才测 [Ag⁺]', '转化链按 NaCl→KBr→KI→Na₂S 顺序滴加，不跳步', '每个转化都写 K=Ksp(前者)/Ksp(后者) 并比较量级', '同离子效应只压低溶解度，不改变 Ksp', '稀释后沉淀量变化用 Q 与 Ksp 解释'],
  },
  materials: [
    { name: 'AgNO₃ 稀溶液、微量 NaCl、滤纸与漏斗', detail: '用于配 AgCl 饱和溶液：生成沉淀、陈化、过滤后用银电极电位法读 [Ag⁺]。' },
    { name: '离心管一支，0.1 mol/L KBr、KI、Na₂S 滴加液', detail: '同一支管里依次滴加，观察白→淡黄→黄→黑的转化链，不跳步。' },
    { name: '0.010 mol/L NaCl 溶液、银电极与电位计、蒸馏水', detail: '同离子环境测 [Ag⁺]，算溶解度并与纯水对比，再加蒸馏水做稀释的定性验证。' },
  ],
  safety: [
    'AgNO₃ 有腐蚀性，沾到皮肤会被还原成黑色银斑，操作时戴手套，溅到立即大量水洗。',
    'Na₂S 有恶臭且有毒，遇酸放出 H₂S，只在通风处小量使用，严禁与酸液混放。',
    '所有含银废液（包括 Ag₂S 黑色沉淀和滤液）统一倒入银回收瓶，不得直接排入下水道。',
  ],
  initial: {
    ppAgNo3Loaded: 0, ppNaclDrops: 0,
    ppPrecipMade: false, ppAged: false, ppFiltered: false,
    ppAgReading: null, ppKspMeasured: null,
    ppChainAgLoaded: 0,
    ppChainColors: [], ppChainStep: 0, ppChainSkipped: false, ppChainRecorded: false, ppChainSequence: '',
    ppKClBr: null, ppKClI: null, ppKBrI: null, ppKReverse: null, ppCompleteJudge: '',
    ppNaclStockMeasured: 0, ppNaclStockTransferred: 0, ppNaclDiluted: false, ppNaclMixed: false,
    ppCommonSolid: false, ppCommonVolume: 0,
    ppNaClSetup: false, ppAgCommonIon: null,
    ppSolubilityWater: null, ppSolubilityNaCl: null, ppSolubilityRatio: null,
    ppDiluted: false, ppDilutionNote: '',
  },
  stages: [
    {
      id: 'pp-ksp', title: '阶段 1｜配 AgCl 饱和溶液并测 Ksp',
      brief: '从独立 AgNO₃ 试剂瓶向量取液进空试管，再逐滴加入 NaCl、搅拌生成 AgCl；陈化、过滤取澄清饱和液，用银电极读出 [Ag⁺]。',
      help: '未陈化时细晶溶解偏多、未过滤时悬浮颗粒进入测量，都会让 [Ag⁺] 读数偏高，算出的 Ksp 随之偏大。',
      operations: [
        action('pp-charge-agno3', 'AgNO₃ 试剂瓶向量取液进空试管', '先建立试剂瓶→空试管连接，再按住倾倒；松手体积即为本次取液量。'),
        action('pp-add-nacl-ksp', '向 AgNO₃ 液中逐滴加入 NaCl', '用 NaCl 滴管逐滴加入，不用搅拌空管代替反应。'),
        action('pp-make-agcl', '用玻璃棒搅拌，生成 AgCl 沉淀', '两种溶液都已真实加入后才能搅拌。'),
        action('pp-age', '陈化沉淀', '静置让小晶粒溶解、大晶粒长大'),
        action('pp-filter', '过滤取澄清饱和液', '滤去全部固体，只留清液'),
        action('pp-measure-ag', '银电极电位法测 [Ag⁺]', '读数换算为 Ksp=[Ag⁺]²'),
      ],
      done: (v) => Boolean(v.ppPrecipMade && Number.isFinite(v.ppAgReading) && Number.isFinite(v.ppKspMeasured)),
    },
    {
      id: 'pp-chain', title: '阶段 2｜一支离心管里的沉淀转化链',
      brief: '先把独立 AgNO₃ 试剂倒入空离心管，再在同一支管中依次滴加 NaCl、KBr、KI、Na₂S，观察白→淡黄→黄→黑并记录。',
      help: '后加试剂的银盐 Ksp 更小，Q 超过它就沉淀，Ag⁺ 被消耗又拉动前面的沉淀溶解。按顺序滴加才能记录完整颜色序列；跳过 KBr 直接加 KI 会缺一段中间产物，数据会被标记。',
      operations: [
        action('pp-charge-chain-agno3', 'AgNO₃ 试剂瓶向量取液进空离心管', '离心管起初为空，先真实倒入本组银盐溶液。'),
        action('pp-add-nacl', '逐滴加入 NaCl，生成白色 AgCl'),
        action('pp-add-kbr', '滴加 KBr，观察是否变为淡黄色 AgBr'),
        action('pp-add-ki', '滴加 KI，观察是否变为黄色 AgI'),
        action('pp-add-na2s', '滴加 Na₂S，观察是否变为黑色 Ag₂S'),
        action('pp-record-chain', '记录颜色序列并写出每步的 Q/Ksp 解释'),
      ],
      done: (v) => Boolean(v.ppChainStep === 4 && v.ppChainRecorded),
    },
    {
      id: 'pp-direction', title: '阶段 3｜转化方向定量：K=Ksp(前者)/Ksp(后者)',
      brief: '逐个算出 AgCl→AgBr、AgCl→AgI、AgBr→AgI 的转化常数，判断哪些达到“完全转化”量级（K>10⁵），再算反向 AgI+Cl⁻ 的 K′ 并讨论能否转回。',
      help: '转化反应是两个溶解平衡相减，常数相除。K=333、6.4×10³ 有利但不到完全转化；K=2.1×10⁶ 才算完全；K′=4.7×10⁻⁷ 说明反向几乎走不动。',
      operations: [
        action('pp-calc-agcl-agbr', '计算 AgCl→AgBr 的转化常数 K'),
        action('pp-calc-agcl-agi', '计算 AgCl→AgI 的转化常数 K'),
        action('pp-calc-agbr-agi', '计算 AgBr→AgI 的转化常数 K'),
        action('pp-calc-reverse', '计算反向 AgI(s)+Cl⁻⇌AgCl(s)+I⁻ 的 K′'),
        select('pp-judge-complete', 'ppCompleteJudge', '哪些转化可认为“完全转化”（K>10⁵ 量级）', [
          { value: 'cl-i', label: '只有 AgCl→AgI（K≈2.1×10⁶）' },
          { value: 'cl-br-and-cl-i', label: 'AgCl→AgBr 与 AgCl→AgI 两个' },
          { value: 'all-three', label: '三个正向转化都是' },
          { value: 'none', label: '三个都不到 10⁵，没有完全转化' },
        ]),
      ],
      done: (v) => Boolean(Number.isFinite(v.ppKClBr) && Number.isFinite(v.ppKClI) && Number.isFinite(v.ppKBrI) && Number.isFinite(v.ppKReverse) && v.ppCompleteJudge !== ''),
    },
    {
      id: 'pp-commonion', title: '阶段 4｜同离子效应：AgCl 在 NaCl 溶液中的溶解度',
      brief: '用 0.100 mol/L NaCl 母液取 10.0 mL，在 100 mL 容量瓶中加水定容并摇匀；把 AgCl 固体放入空管，加入配好的 NaCl 液建立同离子环境，再测量和稀释。',
      help: '同离子压低的是溶解度不是 Ksp。稀释降低 [Cl⁻] 后 Q<Ksp，固体继续溶解，沉淀量减少——这与转化链是同一套 Q 判据。',
      operations: [
        action('pp-measure-nacl-stock', 'NaCl 母液量入空移液管', '从独立 0.100 mol/L 母液瓶取 10.0 mL。'),
        action('pp-transfer-nacl-stock', '母液移液管放液进空容量瓶', '把真实量取的母液全部转移。'),
        action('pp-setup-nacl', '容量瓶加蒸馏水至 100 mL 刻度', '只能用已转移的母液定容，不凭空生成 NaCl 溶液。'),
        action('pp-mix-nacl', '盖塞颠倒摇匀容量瓶', '定容后真实摇匀再取用。'),
        action('pp-add-agcl-commonion', '药匙取 AgCl 固体放进空试管', '同离子实验的固体也由学生自己取。'),
        action('pp-load-commonion', '把配好的 NaCl 液倒入 AgCl 试管', '建立 0.010 mol/L NaCl 与 AgCl(s) 的平衡体系。'),
        action('pp-measure-commonion', '银电极测该环境中的 [Ag⁺]'),
        action('pp-calc-solubility', '计算两种环境中的溶解度并对比'),
        action('pp-dilute', '加蒸馏水稀释，观察沉淀量变化'),
      ],
      done: (v) => Boolean(v.ppNaClSetup && Number.isFinite(v.ppAgCommonIon) && Number.isFinite(v.ppSolubilityRatio) && v.ppDiluted),
    },
  ],
  report: [
    {
      id: 'pp-report-ksp', label: '由本次 [Ag⁺] 读数得到的 Ksp(AgCl)', type: 'number', unit: 'mol²/L²', min: 0, max: 1, step: 'any',
      expected: (v) => num(v.ppKspMeasured, KSP.AgCl),
      tolerance: (v) => Math.max(1e-13, num(v.ppKspMeasured, KSP.AgCl) * 0.02),
      category: 'calculation',
      explanation: (v) => `饱和澄清液中 [Ag⁺]=[Cl⁻]，Ksp=[Ag⁺]²=(${sci(v.ppAgReading)})²=${sci(v.ppKspMeasured)}。规范操作应落在文献值 1.8×10⁻¹⁰ 附近；未陈化或未过滤会让读数偏高、Ksp 偏大。`,
    },
    {
      id: 'pp-report-k-convert', label: 'AgCl(s)+Br⁻⇌AgBr(s)+Cl⁻ 的转化常数 K', type: 'number', unit: '', min: 0, max: 1e6, step: 'any',
      expected: (v) => num(v.ppKClBr, KSP.AgCl / KSP.AgBr),
      tolerance: (v) => Math.max(1e-6, num(v.ppKClBr, KSP.AgCl / KSP.AgBr) * 0.02),
      category: 'calculation',
      explanation: '转化反应是两个溶解平衡相减，常数相除：K=Ksp(AgCl)/Ksp(AgBr)=1.8×10⁻¹⁰/5.4×10⁻¹³≈333，有利但只有 10² 量级。',
    },
    {
      id: 'pp-report-solubility-nacl', label: 'AgCl 在 0.010 mol/L NaCl 中的溶解度 s', type: 'number', unit: 'mol/L', min: 0, max: 1, step: 'any',
      expected: (v) => num(v.ppSolubilityNaCl, SOLUBILITY_NACL),
      tolerance: (v) => Math.max(1e-12, num(v.ppSolubilityNaCl, SOLUBILITY_NACL) * 0.02),
      category: 'calculation',
      explanation: '溶解出的 Cl⁻ 远少于 0.010 mol/L，可近似 s=Ksp/c(Cl⁻)=1.8×10⁻¹⁰/0.010=1.8×10⁻⁸ mol/L，比纯水的 1.34×10⁻⁵ 低约 745 倍。',
    },
    {
      id: 'pp-report-chain-order', label: '规范滴加时转化链的颜色顺序', type: 'select',
      options: [
        { value: 'w-py-y-bk', label: '白色→淡黄色→黄色→黑色（AgCl→AgBr→AgI→Ag₂S）' },
        { value: 'w-y-py-bk', label: '白色→黄色→淡黄色→黑色' },
        { value: 'py-w-y-bk', label: '淡黄色→白色→黄色→黑色' },
        { value: 'w-py-bk-y', label: '白色→淡黄色→黑色→黄色' },
      ],
      expected: 'w-py-y-bk', category: 'interpretation',
      explanation: 'Ksp 依次减小：AgCl 1.8×10⁻¹⁰＞AgBr 5.4×10⁻¹³＞AgI 8.5×10⁻¹⁷＞Ag₂S 6.3×10⁻⁵⁰，每加一种阴离子，Q 超过更小的 Ksp 就转化，颜色随之白→淡黄→黄→黑。',
    },
    {
      id: 'pp-report-reverse', label: '向 AgI 沉淀中加 Cl⁻，能否把它转回 AgCl', type: 'select',
      options: [
        { value: 'no', label: '不能：K′=Ksp(AgI)/Ksp(AgCl)≈4.7×10⁻⁷≪1，正向加 Cl⁻ 走不动' },
        { value: 'yes', label: '能：只要 Cl⁻ 足够多就能完全转回 AgCl' },
        { value: 'heat', label: '能：加热一下就与 Cl⁻ 浓度无关地转回' },
      ],
      expected: (v) => num(v.ppKReverse, KSP.AgI / KSP.AgCl) < 1 ? 'no' : 'yes',
      category: 'interpretation',
      explanation: '反向转化常数 K′=8.5×10⁻¹⁷/1.8×10⁻¹⁰≈4.7×10⁻⁷，远小于 1，说明平衡强烈偏向 AgI；常规浓度的 Cl⁻ 无法把 AgI 转回 AgCl，转化链基本是单向的。',
    },
    {
      id: 'pp-report-baso4', label: 'BaSO₄(Ksp=1.1×10⁻¹⁰) 为什么能用饱和 Na₂CO₃ 反复处理转成 BaCO₃(Ksp=2.6×10⁻⁹)', type: 'select',
      options: [
        { value: 'push', label: '转化 K=Ksp(BaSO₄)/Ksp(BaCO₃)≈0.042 接近 1，用高浓度 CO₃²⁻ 并反复更换溶液可推动转化' },
        { value: 'impossible', label: 'Ksp(BaCO₃) 更大，无论怎么处理都不可能转化' },
        { value: 'auto', label: '只要 Ksp(BaCO₃)＞Ksp(BaSO₄)，两者一接触就自动完全转化，浓度无所谓' },
      ],
      expected: 'push', category: 'interpretation',
      explanation: '这一对 Ksp 相差不到 25 倍，转化常数 0.042 不算小。用饱和 Na₂CO₃ 把 [CO₃²⁻] 拉得很高使 Q(BaCO₃)＞Ksp，再移走含 SO₄²⁻ 的上清液，反复几次就能把 BaSO₄ 基本转成 BaCO₃——K 接近 1 时靠浓度和移除产物推动方向。',
    },
  ],
  operate(values, stageId, operation, payload) {
    const v = { ...values };
    let message = `${operation.label}已完成。`;
    switch (operation.id) {
      case 'pp-charge-agno3': {
        const ml = transferredMl(payload);
        if (!ml) { message = '还没有从 AgNO₃ 试剂瓶向量入试管，空管不能用来反应。'; break; }
        v.ppAgNo3Loaded = num(v.ppAgNo3Loaded) + ml;
        message = `已从独立 AgNO₃ 试剂瓶倒入 ${ml.toFixed(1)} mL；试管中现在只有银盐溶液。`;
        break;
      }
      case 'pp-add-nacl-ksp': {
        const drops = deliveredDrops(payload);
        if (!v.ppAgNo3Loaded) { message = '试管还是空的，先把 AgNO₃ 溶液真实倒进去。'; break; }
        if (!drops) { message = '还没有实际滴入 NaCl，不能记为已加样。'; break; }
        v.ppNaclDrops = num(v.ppNaclDrops) + drops;
        message = `已逐滴加入 ${drops} 滴 NaCl，接着用玻璃棒搅拌，让白色 AgCl 沉淀充分析出。`;
        break;
      }
      case 'pp-make-agcl':
        if (v.ppPrecipMade) { message = '沉淀已经生成，无需重复加样。'; break; }
        if (!v.ppAgNo3Loaded || !v.ppNaclDrops) { message = '必须先把 AgNO₃ 倒入空管，再实际滴加 NaCl；搅拌空管不会生成沉淀。'; break; }
        v.ppPrecipMade = true;
        message = '玻璃棒搅动已装入的 AgNO₃ 与 NaCl 混合液，出现白色浑浊：Q(AgCl)=[Ag⁺][Cl⁻]＞Ksp=1.8×10⁻¹⁰，生成 AgCl 沉淀。';
        break;
      case 'pp-age':
        if (!v.ppPrecipMade) { message = '尚未生成沉淀，无从陈化。'; break; }
        v.ppAged = true;
        message = '静置陈化完成：细小晶粒逐渐溶解、较大晶粒长大，固液两相接近平衡，饱和液浓度更稳定。';
        break;
      case 'pp-filter': {
        if (!v.ppPrecipMade) { message = '尚未生成沉淀，没有可过滤的悬浊液。'; break; }
        const ml = transferredMl(payload);
        if (!ml) { message = '还没有把悬浊液真实倒入过滤装置，不能记为已过滤。'; break; }
        v.ppFiltered = true;
        v.ppAgNo3Loaded = 0;
        message = `已把 ${ml.toFixed(1)} mL 悬浊液倒入过滤装置，得到澄清 AgCl 饱和液；固体全部留在滤纸上。`;
        break;
      }
      case 'pp-measure-ag': {
        if (!v.ppPrecipMade) { message = '尚未配制饱和溶液，银电极没有可测体系。'; break; }
        const reading = agReading(v);
        v.ppAgReading = reading;
        v.ppKspMeasured = reading * reading;
        const flaws = [];
        if (!v.ppAged) flaws.push('未陈化，细晶溶解使读数偏高');
        if (!v.ppFiltered) flaws.push('未过滤，悬浮细晶一起被测，读数明显偏高');
        message = `银电极电位法读数 [Ag⁺]=${sci(reading)} mol/L，Ksp=[Ag⁺]²=${sci(v.ppKspMeasured)} mol²/L²。${flaws.length ? `${flaws.join('；')}，结果比文献值 1.8×10⁻¹⁰ 偏大。` : '与文献值 1.8×10⁻¹⁰ 一致。'}`;
        break;
      }
      case 'pp-charge-chain-agno3': {
        const ml = transferredMl(payload);
        if (v.ppChainStep !== 0) { message = '转化链已经开始，不能再另加一份 AgNO₃ 充当新实验。'; break; }
        if (!ml) { message = '空离心管里还没有 AgNO₃，先连接试剂瓶并真实倾倒。'; break; }
        v.ppChainAgLoaded = num(v.ppChainAgLoaded) + ml;
        message = `已向空离心管加入 ${ml.toFixed(1)} mL AgNO₃，现在可以开始逐滴转化。`;
        break;
      }
      case 'pp-add-nacl':
        if (v.ppChainStep !== 0) { message = '离心管中已有沉淀，这一步早已完成。'; break; }
        if (!v.ppChainAgLoaded) { message = '离心管还是空的，先倒入 AgNO₃ 再滴 NaCl。'; break; }
        if (!deliveredDrops(payload)) { message = '还没有实际滴入 NaCl，不能记录白色沉淀。'; break; }
        v.ppChainColors = ['白色'];
        v.ppChainStep = 1;
        message = 'AgNO₃ 中实际滴入 NaCl，生成白色 AgCl 沉淀：Q(AgCl)＞Ksp(AgCl)=1.8×10⁻¹⁰。颜色序列：白色。';
        break;
      case 'pp-add-kbr':
        if (!deliveredDrops(payload)) { message = '还没有实际滴入 KBr，颜色不会因点击记录而改变。'; break; }
        if (v.ppChainStep === 1) {
          v.ppChainColors = [...v.ppChainColors, '淡黄色'];
          v.ppChainStep = 2;
          message = '滴加 KBr 后白色转为淡黄色：AgCl 溶解供出 Ag⁺，Q(AgBr)=[Ag⁺][Br⁻]＞Ksp(AgBr)=5.4×10⁻¹³，生成 AgBr。颜色序列：白色 → 淡黄色。';
        } else if (v.ppChainStep === 0) message = '管内还没有 AgCl 沉淀，先加 NaCl。';
        else message = 'KBr 阶段已经过去了，此时再滴加看不到新的变化。';
        break;
      case 'pp-add-ki':
        if (!deliveredDrops(payload)) { message = '还没有实际滴入 KI，颜色不会因点击记录而改变。'; break; }
        if (v.ppChainStep === 2) {
          v.ppChainColors = [...v.ppChainColors, '黄色'];
          v.ppChainStep = 3;
          message = '滴加 KI 后淡黄色转为黄色：Q(AgI)=[Ag⁺][I⁻]＞Ksp(AgI)=8.5×10⁻¹⁷，AgBr 转化为 AgI。颜色序列：白色 → 淡黄色 → 黄色。';
        } else if (v.ppChainStep === 1) {
          v.ppChainColors = [...v.ppChainColors, '黄色'];
          v.ppChainStep = 3;
          v.ppChainSkipped = true;
          message = '跳步：没有先加 KBr 就直接加 KI，AgCl 一步转成黄色 AgI（K=2.1×10⁶ 更大，转化更快），缺少淡黄色 AgBr 中间记录，数据已标记跳步。';
        } else if (v.ppChainStep === 0) message = '管内还没有沉淀，先加 NaCl。';
        else message = 'KI 阶段已经过去了，此时再滴加看不到新的变化。';
        break;
      case 'pp-add-na2s':
        if (!deliveredDrops(payload)) { message = '还没有实际滴入 Na₂S，颜色不会因点击记录而改变。'; break; }
        if (v.ppChainStep === 3) {
          v.ppChainColors = [...v.ppChainColors, '黑色'];
          v.ppChainStep = 4;
          message = '滴加 Na₂S 后黄色转为黑色：Q(Ag₂S)=[Ag⁺]²[S²⁻]＞Ksp(Ag₂S)=6.3×10⁻⁵⁰，AgI 转化为 Ag₂S。颜色序列：白色 → 淡黄色 → 黄色 → 黑色。';
        } else if (v.ppChainStep === 1 || v.ppChainStep === 2) {
          v.ppChainColors = [...v.ppChainColors, '黑色'];
          v.ppChainStep = 4;
          v.ppChainSkipped = true;
          message = '跳步：Ag₂S 的 Ksp 极小，直接把管内沉淀转为黑色，中间颜色记录缺失，数据已标记跳步。';
        } else if (v.ppChainStep === 0) message = '管内还没有沉淀，先加 NaCl。';
        else message = 'Na₂S 已经加过，管内保持黑色，不再有新变化。';
        break;
      case 'pp-record-chain':
        if (v.ppChainStep !== 4) { message = '转化链还没走完，暂不能记录完整序列。'; break; }
        v.ppChainRecorded = true;
        v.ppChainSequence = v.ppChainColors.join(' → ');
        message = `已记录颜色序列：${v.ppChainSequence}。每步的解释都是同一句话：新阴离子让 Q 超过更小的 Ksp，前一种沉淀持续溶解供 Ag⁺。${v.ppChainSkipped ? '（存在跳步，序列不完整）' : ''}`;
        break;
      case 'pp-calc-agcl-agbr':
        v.ppKClBr = KSP.AgCl / KSP.AgBr;
        message = `AgCl(s)+Br⁻⇌AgBr(s)+Cl⁻：K=Ksp(AgCl)/Ksp(AgBr)=1.8×10⁻¹⁰/5.4×10⁻¹³=${sci(v.ppKClBr)}。有利，但只有 10² 量级。`;
        break;
      case 'pp-calc-agcl-agi':
        v.ppKClI = KSP.AgCl / KSP.AgI;
        message = `AgCl(s)+I⁻⇌AgI(s)+Cl⁻：K=1.8×10⁻¹⁰/8.5×10⁻¹⁷=${sci(v.ppKClI)}，超过 10⁵，可认为完全转化。`;
        break;
      case 'pp-calc-agbr-agi':
        v.ppKBrI = KSP.AgBr / KSP.AgI;
        message = `AgBr(s)+I⁻⇌AgI(s)+Br⁻：K=5.4×10⁻¹³/8.5×10⁻¹⁷=${sci(v.ppKBrI)}，有利但未到完全转化量级。`;
        break;
      case 'pp-calc-reverse':
        v.ppKReverse = KSP.AgI / KSP.AgCl;
        message = `反向 AgI(s)+Cl⁻⇌AgCl(s)+I⁻：K′=8.5×10⁻¹⁷/1.8×10⁻¹⁰=${sci(v.ppKReverse)}≪1，常规加 Cl⁻ 不能把 AgI 转回 AgCl。`;
        break;
      case 'pp-measure-nacl-stock': {
        const ml = transferredMl(payload);
        if (!ml) { message = '还没有把 NaCl 母液量入空移液管。'; break; }
        v.ppNaclStockMeasured = ml;
        v.ppNaclStockTransferred = 0;
        v.ppNaclDiluted = false;
        v.ppNaclMixed = false;
        v.ppNaClSetup = false;
        message = `已从 0.100 mol/L NaCl 母液瓶量取 ${ml.toFixed(1)} mL 到空移液管。`;
        break;
      }
      case 'pp-transfer-nacl-stock': {
        const ml = transferredMl(payload);
        if (!v.ppNaclStockMeasured) { message = '移液管是空的，先量取 NaCl 母液。'; break; }
        if (!ml || ml > v.ppNaclStockMeasured + 0.05) { message = '放液体积必须与刚才真实量取的母液一致。'; break; }
        v.ppNaclStockTransferred = ml;
        message = `已把移液管中的 ${ml.toFixed(1)} mL NaCl 母液全部放入空容量瓶，下一步加水定容。`;
        break;
      }
      case 'pp-setup-nacl':
        if (!v.ppNaclStockTransferred) { message = '容量瓶里没有母液，直接加水只会得到蒸馏水。'; break; }
        v.ppNaclDiluted = true;
        v.ppNaclMixed = false;
        v.ppNaClSetup = false;
        message = '已沿瓶壁加蒸馏水至 100 mL 刻度；母液已稀释为 0.010 mol/L，还需要盖塞摇匀。';
        break;
      case 'pp-mix-nacl':
        if (!v.ppNaclDiluted) { message = '容量瓶尚未完成定容，不能记为已摇匀。'; break; }
        v.ppNaclMixed = true;
        message = '已盖塞颠倒摇匀，0.010 mol/L NaCl 溶液现在可以取用。';
        break;
      case 'pp-add-agcl-commonion':
        v.ppCommonSolid = true;
        v.ppNaClSetup = false;
        message = '已用药匙把 AgCl 固体放入空试管；还需要倒入刚配好的 NaCl 溶液。';
        break;
      case 'pp-load-commonion': {
        const ml = transferredMl(payload);
        if (!v.ppNaclMixed || !v.ppCommonSolid) { message = '先完成母液转移、定容、摇匀，并把 AgCl 固体放进空管。'; break; }
        if (!ml) { message = '还没有把配好的 NaCl 溶液真实倒入 AgCl 试管。'; break; }
        v.ppCommonVolume = ml;
        v.ppNaClSetup = true;
        v.ppAgCommonIon = null;
        v.ppDiluted = false;
        message = `已向 AgCl 固体加入 ${ml.toFixed(1)} mL 0.010 mol/L NaCl，建立同离子平衡体系。`;
        break;
      }
      case 'pp-measure-commonion':
        if (!v.ppNaClSetup) { message = '还没有配 NaCl 环境，电极测的仍是上一个体系的溶液。'; break; }
        v.ppAgCommonIon = SOLUBILITY_NACL;
        message = `银电极读数 [Ag⁺]=${sci(SOLUBILITY_NACL)} mol/L，比纯水饱和液的 1.34×10⁻⁵ 低了三个数量级——同离子把 Ag⁺ 压了下去。`;
        break;
      case 'pp-calc-solubility':
        if (!Number.isFinite(v.ppAgCommonIon)) { message = '先测出 NaCl 环境中的 [Ag⁺]，再算溶解度。'; break; }
        v.ppSolubilityWater = SOLUBILITY_WATER;
        v.ppSolubilityNaCl = v.ppAgCommonIon;
        v.ppSolubilityRatio = SOLUBILITY_WATER / v.ppAgCommonIon;
        message = `纯水中 s=√Ksp=${sci(SOLUBILITY_WATER)} mol/L；0.010 mol/L NaCl 中 s=Ksp/0.010=${sci(v.ppSolubilityNaCl)} mol/L；溶解度降低约 ${Math.round(v.ppSolubilityRatio)} 倍。`;
        break;
      case 'pp-dilute':
        if (!v.ppNaClSetup) { message = '尚未建立同离子体系，稀释无从对比。'; break; }
        v.ppDiluted = true;
        v.ppDilutionNote = '加蒸馏水后 [Cl⁻] 下降，Q=[Ag⁺][Cl⁻]<Ksp，固体继续溶解，沉淀量减少';
        message = '加入蒸馏水稀释：[Cl⁻] 降低使 Q<Ksp，管底沉淀量肉眼可见地减少——定性验证了同离子效应的方向。';
        break;
      default: message = `${operation.label}未改变实验数据。`;
    }
    return { values: v, message };
  },
  instrument: precipInstrument,
  scores: {
    operation: (v) => clamp(Math.round(100
      - (v.ppAged ? 0 : 10)
      - (v.ppFiltered ? 0 : 10)
      - (v.ppChainSkipped ? 12 : 0)
      - (v.ppChainRecorded ? 0 : 4)
      - (v.ppDiluted ? 0 : 5)), 0, 100),
    data: (v) => {
      const readingPenalty = Number.isFinite(v.ppAgReading)
        ? Math.min(24, Math.round(Math.abs(v.ppAgReading - AG_SATURATED) / AG_SATURATED * 120))
        : 0;
      return clamp(Math.round(100
        - readingPenalty
        - (v.ppChainSkipped ? 8 : 0)
        - (v.ppChainRecorded ? 0 : 3)
        - (Number.isFinite(v.ppSolubilityRatio) ? 0 : 3)), 0, 100);
    },
  },
};
