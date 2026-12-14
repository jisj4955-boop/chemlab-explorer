const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const action = (id, label, detail) => ({ id, type: 'action', label, ...(detail ? { detail } : {}) });
const select = (id, key, label, options) => ({ id, type: 'select', key, label, options });

const BOTTLES = ['A', 'B', 'C', 'D', 'E'];
const emptyRecord = () => Object.fromEntries(BOTTLES.map((bottle) => [bottle, '']));
const IDENT_KEYS = BOTTLES.map((bottle) => `bdIdentify${bottle}`);
const BOND_KEYS = BOTTLES.map((bottle) => `bdBond${bottle}`);

// 瓶号与物质的对应关系固定，但对学生只展示"未知白色粉末"。
const TRUTH = {
  A: {
    substance: 'sucrose', substanceLabel: '蔗糖', bond: 'molecular',
    solubility: 'dissolved', appearance: '无色透明溶液',
    conductivity: 'off',
    thermal300: '熔化并焦化', thermal300Detail: '加热到约 186 ℃ 时熔化，继续受热变焦黄并放出气味。',
    thermal800: null,
    acid: '无现象', acidDetail: '加入稀盐酸后没有气泡，固体照常溶解在酸液里。',
  },
  B: {
    substance: 'nacl', substanceLabel: '氯化钠', bond: 'ionic',
    solubility: 'dissolved', appearance: '无色透明溶液',
    conductivity: 'bright',
    thermal300: '无变化', thermal300Detail: '加热到 300 ℃ 仍是白色固体，没有任何变化。',
    thermal800: '仍无变化', thermal800Detail: '强热到 800 ℃ 仍无变化——熔点约 801 ℃，是典型的高熔点离子晶体。',
    acid: '无现象', acidDetail: '加入稀盐酸没有气泡，也没有其他可见变化。',
  },
  C: {
    substance: 'stearic', substanceLabel: '硬脂酸', bond: 'molecular',
    solubility: 'insoluble', appearance: '固体浮在水面，液体仍澄清',
    conductivity: 'off',
    thermal300: '熔化', thermal300Detail: '约 69 ℃ 就熔成无色液体，远没到 300 ℃。',
    thermal800: null,
    acid: '无现象', acidDetail: '加入稀盐酸没有气泡，固体也不溶解。',
  },
  D: {
    substance: 'caco3', substanceLabel: '碳酸钙', bond: 'ionic',
    solubility: 'insoluble', appearance: '白色固体沉底，液层基本无色',
    conductivity: 'off',
    thermal300: '无变化', thermal300Detail: '加热到 300 ℃ 无变化（碳酸钙要到 800 ℃ 以上才分解）。',
    thermal800: '分解产生使石灰水变浑的气体', thermal800Detail: '强热到 800 ℃ 分解，产生的气体通入石灰水使其变浑浊。',
    acid: '冒气泡，气体使石灰水变浑', acidDetail: '加入稀盐酸持续冒气泡，气体使澄清石灰水变浑浊。',
  },
  E: {
    substance: 'nahco3', substanceLabel: '碳酸氢钠', bond: 'ionic',
    solubility: 'dissolved', appearance: '无色透明溶液',
    conductivity: 'dim',
    thermal300: '分解冒气泡', thermal300Detail: '约 270 ℃ 开始分解，持续冒出气体，固体量减少。',
    thermal800: null,
    acid: '常温快速冒泡并溶解', acidDetail: '常温下加稀盐酸立刻快速冒气泡，固体很快溶解。',
  },
};

const SOLUBLE_BOTTLES = BOTTLES.filter((bottle) => TRUTH[bottle].solubility === 'dissolved');
const STRONG_HEAT_BOTTLES = BOTTLES.filter((bottle) => TRUTH[bottle].thermal800 !== null);
const SOL_LABEL = { dissolved: '溶解', insoluble: '不溶', '': '未测' };
const COND_LABEL = { bright: '灯泡明亮', dim: '灯泡较暗地亮（弱于 B 瓶）', off: '灯泡不亮', '': '未测' };

const SUBSTANCE_OPTIONS = [
  { value: 'sucrose', label: '蔗糖' },
  { value: 'nacl', label: '氯化钠' },
  { value: 'stearic', label: '硬脂酸' },
  { value: 'caco3', label: '碳酸钙' },
  { value: 'nahco3', label: '碳酸氢钠' },
];
const BOND_OPTIONS = [
  { value: 'ionic', label: '离子晶体（离子键）' },
  { value: 'molecular', label: '分子晶体（分子间作用力）' },
];
const bottleSelect = select('bd-select-bottle', 'bdSelectedBottle', '选择待测瓶号', BOTTLES.map((bottle) => ({ value: bottle, label: `${bottle} 瓶（未知白色粉末）` })));

const recordedCount = (record) => BOTTLES.filter((bottle) => Boolean(record?.[bottle])).length;
const missingCount = (record) => BOTTLES.filter((bottle) => !record?.[bottle]).length;
const pendingList = (record) => BOTTLES.filter((bottle) => !record?.[bottle]).map((bottle) => `${bottle} 瓶`).join('、');
const allRecorded = (record) => missingCount(record) === 0;

function bondingInstrument(values, state) {
  const stage = state?.activeStage ?? 0;
  const selected = values.bdSelectedBottle || 'A';
  if (stage === 0) {
    const tested = recordedCount(values.bdSolubility);
    const dissolved = BOTTLES.filter((bottle) => values.bdSolubility?.[bottle] === 'dissolved').length;
    return {
      title: '五瓶未知白色粉末的溶解性测试',
      status: tested >= 5 ? '五瓶溶解性均已记录' : `已记录 ${tested} / 5 瓶`,
      visual: 'micro',
      metrics: [
        { label: '当前选中', value: `${selected} 瓶` },
        { label: '已测 / 待测', value: `${tested} / ${5 - tested} 瓶` },
        { label: '易溶 / 不溶', value: `${dissolved} / ${tested - dissolved} 瓶` },
        { label: '待测瓶号', value: pendingList(values.bdSolubility) || '无' },
      ],
      table: {
        headers: ['瓶号', '溶解性', '溶液/混合物外观'],
        rows: BOTTLES.map((bottle) => [
          `${bottle} 瓶${bottle === selected ? '（选中）' : ''}`,
          SOL_LABEL[values.bdSolubility?.[bottle] ?? ''] || '未测',
          values.bdAppearance?.[bottle] || '未测',
        ]),
      },
      note: '每瓶取少量样品加蒸馏水振荡，先如实记录溶解与外观，不要急着下结论；溶解性会决定下一步测溶液还是测固体。',
    };
  }
  if (stage === 1) {
    const tested = recordedCount(values.bdConductivity);
    const conducting = BOTTLES.filter((bottle) => ['bright', 'dim'].includes(values.bdConductivity?.[bottle])).length;
    return {
      title: '导电性测试：溶液或固体接入导电回路',
      status: tested >= 5 ? '五瓶导电结果均已记录' : `已记录 ${tested} / 5 瓶`,
      visual: 'micro',
      metrics: [
        { label: '当前选中', value: `${selected} 瓶` },
        { label: '已测 / 待测', value: `${tested} / ${5 - tested} 瓶` },
        { label: '能导电的瓶数', value: `${conducting} 瓶` },
        { label: '待测瓶号', value: pendingList(values.bdConductivity) || '无' },
      ],
      table: {
        headers: ['瓶号', '溶解性（阶段 1）', '导电结果'],
        rows: BOTTLES.map((bottle) => [
          `${bottle} 瓶${bottle === selected ? '（选中）' : ''}`,
          SOL_LABEL[values.bdSolubility?.[bottle] ?? ''] || '未测',
          COND_LABEL[values.bdConductivity?.[bottle] ?? ''] || '未测',
        ]),
      },
      note: '易溶的瓶配成溶液测导电，不溶的瓶直接测固体。灯泡亮说明体系里有能自由移动的离子，是判断离子化合物的关键证据。',
    };
  }
  if (stage === 2) {
    const tested = recordedCount(values.bdThermal300);
    const strong = recordedCount(values.bdThermal800);
    return {
      title: '受热行为：先 300 ℃，再对"无变化"的瓶强热 800 ℃',
      status: tested >= 5 && strong >= STRONG_HEAT_BOTTLES.length ? '加热实验全部记录完成' : `300 ℃ 已测 ${tested} / 5 瓶，强热已测 ${strong} / ${STRONG_HEAT_BOTTLES.length} 瓶`,
      visual: 'thermo',
      metrics: [
        { label: '当前选中', value: `${selected} 瓶` },
        { label: '300 ℃ 待测', value: pendingList(values.bdThermal300) || '无' },
        { label: '需强热的瓶', value: '300 ℃ 时无变化的瓶（测完 300 ℃ 才知道是谁）' },
        { label: '低熔点（≤300 ℃ 有变化）', value: `${BOTTLES.filter((bottle) => values.bdThermal300?.[bottle] && values.bdThermal300[bottle] !== '无变化').length} 瓶` },
      ],
      table: {
        headers: ['瓶号', '加热到 300 ℃', '强热到 800 ℃'],
        rows: BOTTLES.map((bottle) => [
          `${bottle} 瓶${bottle === selected ? '（选中）' : ''}`,
          values.bdThermal300?.[bottle] || '未测',
          values.bdThermal800?.[bottle] || (values.bdThermal300?.[bottle] === '无变化' ? '待强热' : '—（300 ℃ 已有变化，无需强热）'),
        ]),
      },
      note: '熔点低（几百度以内就熔化或分解）多指向分子晶体或热稳定性差的盐；到 800 ℃ 仍无变化则指向高熔点离子晶体。',
    };
  }
  const acidTested = recordedCount(values.bdAcid);
  const identified = IDENT_KEYS.filter((key) => Boolean(values[key])).length;
  return {
    title: '稀盐酸反应与五瓶综合鉴定',
    status: acidTested >= 5 && identified >= 5 ? '酸反应与鉴定均已提交' : `酸反应已测 ${acidTested} / 5 瓶，鉴定已提交 ${identified} / 5 瓶`,
    visual: 'elements',
    metrics: [
      { label: '当前选中', value: `${selected} 瓶` },
      { label: '加酸冒气泡', value: `${BOTTLES.filter((bottle) => (values.bdAcid?.[bottle] ?? '').includes('泡')).length} 瓶` },
      { label: '鉴定待提交', value: pendingList(values.bdAcid) ? `先补酸反应：${pendingList(values.bdAcid)}` : (identified < 5 ? '还有瓶号未提交鉴定' : '无') },
      { label: '键型待提交', value: `${BOND_KEYS.filter((key) => !values[key]).length} 瓶` },
    ],
    table: {
      headers: ['瓶号', '加稀盐酸', '提交的鉴定', '提交的键型'],
      rows: BOTTLES.map((bottle) => [
        `${bottle} 瓶${bottle === selected ? '（选中）' : ''}`,
        values.bdAcid?.[bottle] || '未测',
        SUBSTANCE_OPTIONS.find((option) => option.value === values[`bdIdentify${bottle}`])?.label ?? '未提交',
        BOND_OPTIONS.find((option) => option.value === values[`bdBond${bottle}`])?.label ?? '未提交',
      ]),
    },
    note: '不溶于水又遇酸产气（气体使石灰水变浑）指向碳酸盐；常温遇酸快速冒泡且受热易分解指向碳酸氢盐。鉴定提交后系统只如实记录，对错在报告评分时核算。',
  };
}

export const BONDING_CAPSTONE = {
  id: 'bonding-capstone',
  module: 'bonding',
  title: '侦探实验：五瓶无标签白色粉末的鉴定',
  subtitle: '用溶解性、导电性、受热行为和酸反应四条证据反推键型，再锁定每种物质',
  english: 'Detective Lab: Identifying Five Unlabeled White Powders by Bonding Type',
  task: '实验台上摆着 A—E 五瓶失去标签的白色粉末，候选物质是蔗糖、氯化钠、硬脂酸、碳酸钙和碳酸氢钠。依次完成溶解性、导电性、受热行为和稀盐酸反应四组测试，把每条现象归入证据链，推断各瓶的键型（离子晶体还是分子晶体），最后提交五瓶的鉴定结论并回答报告问题。',
  estimatedMinutes: 30,
  summary: {
    question: '只允许用水、导电回路、酒精灯（可到 800 ℃）和稀盐酸，怎样把五瓶无标签白色粉末逐一鉴定，并说清每种物质属于离子晶体还是分子晶体？',
    connections: [
      { title: '键型决定导电性', text: '离子化合物在水溶液或熔融态能解离出自由移动的离子而导电；蔗糖这类分子化合物溶解时仍以分子形式存在，溶液不导电。', lessonIds: ['chemical-bonding', 'solution-electrolyte'] },
      { title: '微粒间作用决定熔点', text: '分子晶体熔化只需克服较弱的分子间作用力，所以硬脂酸 69 ℃ 就熔；离子晶体要靠强离子键结合，氯化钠到 801 ℃ 才熔。', lessonIds: ['intermolecular-forces', 'crystal-lattice'] },
      { title: '分子组成解释溶解差异', text: '蔗糖和硬脂酸都由分子构成，但蔗糖分子极性强、能与水分子形成氢键而易溶，硬脂酸长碳链非极性部分占主导而不溶。', lessonIds: ['molecule-geometry', 'intermolecular-forces'] },
    ],
    formulas: [
      { expression: '水溶液或熔融态导电 ⇒ 离子化合物', condition: '判据：体系中存在能自由移动的离子。分子化合物的水溶液一般不导电（能电离出离子的酸等除外）。' },
      { expression: '熔点低于约 300 ℃ ⇒ 多为分子晶体或受热易分解的盐', condition: '熔化只克服分子间作用力时熔点低；离子键强，离子晶体熔点通常数百到上千摄氏度。' },
      { expression: 'CO₃²⁻ + 2H⁺ → CO₂↑ + H₂O；CO₂ + Ca(OH)₂ → CaCO₃↓ + H₂O', condition: '不溶于水又遇稀盐酸产生使石灰水变浑的气体，指向碳酸盐。' },
      { expression: '2NaHCO₃ →(Δ,约270 ℃) Na₂CO₃ + H₂O + CO₂↑', condition: '碳酸氢盐受热易分解、常温遇酸即快速冒泡；碳酸钙则要到 800 ℃ 以上才分解，可用热稳定性区分两者。' },
    ],
    checkpoints: ['每瓶都要留下溶解性、导电性、受热、加酸四条记录，漏一瓶证据链就断', '导电结果要区分测的是溶液还是固体', '强热 800 ℃ 只对 300 ℃ 无变化的瓶有意义', '遇酸产气还要看气体能否使石灰水变浑', '鉴定结论必须同时给出物质名称和键型分类'],
  },
  materials: [
    { name: 'A—E 五瓶无标签白色粉末', detail: '每瓶约 2 g；候选物质为蔗糖、氯化钠、硬脂酸、碳酸钙、碳酸氢钠，瓶号与物质的对应固定但对学生保密。' },
    { name: '蒸馏水、试管与试管架', detail: '溶解性测试每瓶加水约 5 mL，振荡 30 s 后观察并记录溶液外观。' },
    { name: '导电性测试装置（电极、灯泡、电源）', detail: '易溶样品配成溶液测导电，不溶样品直接测固体；灯泡分明亮、较暗、不亮三档。' },
    { name: '酒精喷灯与温控加热台（室温—800 ℃）、温度计', detail: '先统一加热到 300 ℃ 观察，再对无变化的样品强热到 800 ℃；气体产物可通入石灰水检验。' },
    { name: '稀盐酸（1 mol/L）与澄清石灰水', detail: '酸反应每瓶加约 2 mL 稀盐酸；产生的气体通入石灰水观察是否变浑。' },
  ],
  safety: ['稀盐酸有腐蚀性，加酸时戴护目镜，避免溅到皮肤和衣物；废液倒入指定回收桶。', '加热到 300—800 ℃ 的坩埚和试管温度极高，必须用坩埚钳取放并放在石棉网上冷却，谨防烫伤。', '石灰水呈碱性，检验气体时不要倒吸入口；蔗糖焦化产生的气味不要凑近猛吸。'],
  initial: {
    bdSelectedBottle: 'A',
    bdSolubilityLoaded: emptyRecord(), bdSolubilityWater: emptyRecord(),
    bdConductivityLoaded: emptyRecord(), bdConductivitySolution: emptyRecord(),
    bdThermalLoaded: emptyRecord(), bdAcidLoaded: emptyRecord(),
    bdSolubility: emptyRecord(),
    bdAppearance: emptyRecord(),
    bdConductivity: emptyRecord(),
    bdThermal300: emptyRecord(),
    bdThermal800: emptyRecord(),
    bdAcid: emptyRecord(),
    bdIdentifyA: '', bdIdentifyB: '', bdIdentifyC: '', bdIdentifyD: '', bdIdentifyE: '',
    bdBondA: '', bdBondB: '', bdBondC: '', bdBondD: '', bdBondE: '',
  },
  stages: [
    {
      id: 'bd-solubility', title: '阶段 1｜溶解性测试',
      brief: '逐瓶取样加蒸馏水振荡，记录溶解还是不溶，并记下溶液（或混合物）的外观。',
      help: '五瓶都要测，漏一瓶后面的证据链就不完整。溶解性会决定阶段 2 测溶液导电还是测固体导电。',
      operations: [
        bottleSelect,
        action('bd-load-sample', '用药匙取约 0.2 g 选中粉末到空试管'),
        action('bd-add-water', '从蒸馏水瓶向量取 5 mL 到试管'),
        action('bd-shake-sample', '按住试管振荡 30 s 并记录溶解性'),
      ],
      done: (v) => allRecorded(v.bdSolubility) && allRecorded(v.bdAppearance),
    },
    {
      id: 'bd-conductivity', title: '阶段 2｜导电性测试',
      brief: '对可溶的瓶配成溶液测导电，对不溶的瓶测固体导电，记录灯泡亮、较暗还是不亮。',
      help: '灯泡亮说明有自由移动的离子，是离子化合物的直接证据；溶液导电的强弱差别（B 亮、E 略暗）也要如实记录。',
      operations: [
        bottleSelect,
        action('bd-load-conductivity-sample', '把选中样品取到空测试管'),
        action('bd-prepare-conductivity', '可溶样品加入 5 mL 水配成测试液', '不溶样品直接测固体，不需要加水。'),
        action('bd-test-conductivity', '把电极接入测试管并记录导电性'),
      ],
      done: (v) => allRecorded(v.bdConductivity),
    },
    {
      id: 'bd-thermal', title: '阶段 3｜受热行为',
      brief: '先把五瓶逐一加热到 300 ℃ 观察；再对 300 ℃ 无变化的瓶强热到 800 ℃，气体产物通入石灰水。',
      help: '低熔点（69 ℃、186 ℃）或低温分解（270 ℃）指向分子晶体或不稳定的盐；到 800 ℃ 仍无变化说明熔点很高，指向典型离子晶体。',
      operations: [
        bottleSelect,
        action('bd-load-thermal-sample', '用药匙把选中粉末取到空坩埚'),
        action('bd-heat-300', '加热选中瓶到 300 ℃ 并记录', '缓慢升温，记录熔化、分解、焦化或无变化。'),
        action('bd-heat-800', '对选中瓶强热到 800 ℃ 并记录', '只对 300 ℃ 无变化的瓶做这一步。'),
      ],
      done: (v) => allRecorded(v.bdThermal300) && STRONG_HEAT_BOTTLES.every((bottle) => Boolean(v.bdThermal800?.[bottle])),
    },
    {
      id: 'bd-acid-id', title: '阶段 4｜酸反应与综合鉴定',
      brief: '逐瓶加稀盐酸并记录现象；然后综合四条证据，提交五瓶各自的鉴定结论和键型分类。',
      help: '遇酸产气且气体使石灰水变浑指向碳酸盐；常温就快速冒泡且受热易分解的是碳酸氢钠。系统只如实记录你的提交，对错在报告评分时核算。',
      operations: [
        bottleSelect,
        action('bd-load-acid-sample', '用药匙把选中粉末取到空试管'),
        action('bd-add-acid', '从稀盐酸瓶向量取 2 mL 到试管并记录', '产气时通入石灰水检验。'),
        ...BOTTLES.map((bottle) => select(`bd-id-${bottle.toLowerCase()}`, `bdIdentify${bottle}`, `${bottle} 瓶的鉴定结论`, SUBSTANCE_OPTIONS)),
        ...BOTTLES.map((bottle) => select(`bd-bond-${bottle.toLowerCase()}`, `bdBond${bottle}`, `${bottle} 瓶的键型（晶体类型）`, BOND_OPTIONS)),
      ],
      done: (v) => allRecorded(v.bdAcid) && IDENT_KEYS.every((key) => Boolean(v[key])) && BOND_KEYS.every((key) => Boolean(v[key])),
    },
  ],
  report: [
    {
      id: 'bd-report-ionic-count', label: '五瓶中属于离子化合物的有几瓶', type: 'number', unit: '瓶', min: 0, max: 5, step: 1,
      expected: 3, category: 'calculation',
      explanation: '氯化钠、碳酸钙、碳酸氢钠都由阴阳离子构成，是离子化合物（3 瓶）；蔗糖和硬脂酸由分子构成，不是。',
    },
    {
      id: 'bd-report-gas-count', label: '加稀盐酸产生气体的有几瓶', type: 'number', unit: '瓶', min: 0, max: 5, step: 1,
      expected: 2, category: 'calculation',
      explanation: '碳酸钙和碳酸氢钠遇稀盐酸都产生 CO₂（2 瓶）：CaCO₃+2HCl→CaCl₂+H₂O+CO₂↑，NaHCO₃+HCl→NaCl+H₂O+CO₂↑。蔗糖、氯化钠、硬脂酸加酸无气体。',
    },
    {
      id: 'bd-report-a-id', label: 'A 瓶的鉴定结论与键型', type: 'select',
      options: [
        { value: 'sucrose-molecular', label: '蔗糖 · 分子晶体' },
        { value: 'nacl-ionic', label: '氯化钠 · 离子晶体' },
        { value: 'stearic-molecular', label: '硬脂酸 · 分子晶体' },
        { value: 'caco3-ionic', label: '碳酸钙 · 离子晶体' },
        { value: 'nahco3-ionic', label: '碳酸氢钠 · 离子晶体' },
      ],
      expected: 'sucrose-molecular', category: 'interpretation',
      explanation: 'A 瓶易溶于水但溶液不导电、186 ℃ 熔化并焦化、加酸无现象：不导电排除离子化合物，低熔点加焦化是糖类的典型表现，应鉴定为蔗糖（分子晶体）。',
    },
    {
      id: 'bd-report-sucrose-conduct', label: '蔗糖易溶于水，溶液却不导电，正确解释是', type: 'select',
      options: [
        { value: 'molecular-no-ion', label: '蔗糖由分子构成，溶解时只以分子形式分散，没有产生自由移动的离子' },
        { value: 'ion-too-large', label: '蔗糖在水中电离了，只是离子太大无法定向移动' },
        { value: 'not-dissolved', label: '蔗糖其实没有真正溶解，所以测不出导电' },
        { value: 'too-dilute', label: '蔗糖是离子化合物，只是这次溶液浓度太低' },
      ],
      expected: 'molecular-no-ion', category: 'interpretation',
      explanation: '导电需要自由移动的离子。蔗糖是分子晶体，靠氢键溶于水但整个分子不带电、也不解离，所以溶液不导电；这正是"易溶 ≠ 离子化合物"的反例。',
    },
    {
      id: 'bd-report-stearic-melt', label: '硬脂酸 69 ℃ 就熔化，正确解释是', type: 'select',
      options: [
        { value: 'weak-intermolecular', label: '硬脂酸是分子晶体，熔化只需克服较弱的分子间作用力，分子内共价键不断裂' },
        { value: 'weak-ionic', label: '硬脂酸晶体中的离子键较弱，低温就能断裂' },
        { value: 'weak-metallic', label: '硬脂酸中的金属键较弱，受热即破坏' },
        { value: 'covalent-break', label: '熔化时分子内的共价键断裂，所以需要的能量少' },
      ],
      expected: 'weak-intermolecular', category: 'interpretation',
      explanation: '分子晶体熔化破坏的只是分子间作用力（范德华力），远弱于离子键或共价键，所以熔点低；对比氯化钠 801 ℃ 的熔点即可看出键型差别。',
    },
    {
      id: 'bd-report-b-vs-e', label: '区分 B 瓶（氯化钠）和 E 瓶（碳酸氢钠）的关键证据是', type: 'select',
      options: [
        { value: 'thermal-acid', label: 'B 强热到 800 ℃ 仍无变化、加酸无气体；E 约 270 ℃ 就分解冒气、常温加酸快速冒泡' },
        { value: 'solubility', label: 'B 易溶于水，E 不溶于水' },
        { value: 'conductivity', label: 'B 的溶液导电，E 的溶液完全不导电' },
        { value: 'melting-char', label: 'B 加热会焦化，E 在 69 ℃ 就熔化' },
      ],
      expected: 'thermal-acid', category: 'interpretation',
      explanation: '两瓶都易溶、溶液都导电（E 略暗），溶解性和导电性分不开它们；热稳定性（270 ℃ 分解 vs 800 ℃ 无变化）和遇酸是否产气才是决定性证据。',
    },
  ],
  operate(values, stageId, operation) {
    const v = {
      ...values,
      bdSolubility: { ...values.bdSolubility }, bdAppearance: { ...values.bdAppearance },
      bdSolubilityLoaded: { ...values.bdSolubilityLoaded }, bdSolubilityWater: { ...values.bdSolubilityWater },
      bdConductivityLoaded: { ...values.bdConductivityLoaded }, bdConductivitySolution: { ...values.bdConductivitySolution },
      bdThermalLoaded: { ...values.bdThermalLoaded }, bdAcidLoaded: { ...values.bdAcidLoaded },
      bdConductivity: { ...values.bdConductivity },
      bdThermal300: { ...values.bdThermal300 }, bdThermal800: { ...values.bdThermal800 },
      bdAcid: { ...values.bdAcid },
    };
    const bottle = v.bdSelectedBottle || 'A';
    const truth = TRUTH[bottle];
    let message = `${operation.label}已完成。`;
    switch (operation.id) {
      case 'bd-load-sample':
        v.bdSolubilityLoaded[bottle] = true; v.bdSolubilityWater[bottle] = false;
        message = `${bottle} 瓶粉末已取约 0.2 g 到空试管。`; break;
      case 'bd-add-water':
        if (!v.bdSolubilityLoaded[bottle]) { message = '空试管里还没有样品；先用药匙取粉末。'; break; }
        v.bdSolubilityWater[bottle] = true;
        message = `${bottle} 样品管已加入 5 mL 蒸馏水，还需振荡后观察。`; break;
      case 'bd-shake-sample':
        if (!v.bdSolubilityLoaded[bottle] || !v.bdSolubilityWater[bottle]) { message = '先取样品并加入蒸馏水，才能振荡观察。'; break; }
        v.bdSolubility[bottle] = truth.solubility;
        v.bdAppearance[bottle] = truth.appearance;
        message = `${bottle} 瓶：${truth.solubility === 'dissolved' ? '固体很快溶解' : '固体基本不溶解'}，记为"${SOL_LABEL[truth.solubility]}"；外观：${truth.appearance}。`;
        break;
      case 'bd-load-conductivity-sample':
        v.bdConductivityLoaded[bottle] = true; v.bdConductivitySolution[bottle] = false;
        message = `${bottle} 样品已取到空测试管。`; break;
      case 'bd-prepare-conductivity':
        if (!v.bdConductivityLoaded[bottle]) { message = '测试管还是空的；先取样品。'; break; }
        if (truth.solubility !== 'dissolved') { message = `${bottle} 瓶不溶于水，应直接测固体，不需要配溶液。`; break; }
        v.bdConductivitySolution[bottle] = true; message = `${bottle} 样品已加入 5 mL 水配成测试液。`; break;
      case 'bd-test-conductivity':
        if (!v.bdConductivityLoaded[bottle]) { message = '先取样品到空测试管。'; break; }
        if (truth.solubility === 'dissolved' && !v.bdConductivitySolution[bottle]) { message = '可溶样品还没加水配成测试液，不能把空管当作溶液。'; break; }
        v.bdConductivity[bottle] = truth.conductivity;
        message = truth.solubility === 'dissolved'
          ? `${bottle} 瓶配成溶液测试：${COND_LABEL[truth.conductivity]}。`
          : `${bottle} 瓶不溶于水，改测固体：${COND_LABEL[truth.conductivity]}。`;
        break;
      case 'bd-load-thermal-sample':
        v.bdThermalLoaded[bottle] = true; message = `${bottle} 粉末已取到空坩埚，可以升温。`; break;
      case 'bd-heat-300':
        if (!v.bdThermalLoaded[bottle]) { message = '坩埚还是空的；先用药匙取样品。'; break; }
        v.bdThermal300[bottle] = truth.thermal300;
        message = `${bottle} 瓶加热到 300 ℃：${truth.thermal300Detail}`;
        break;
      case 'bd-heat-800':
        if (!v.bdThermal300[bottle]) {
          message = `${bottle} 瓶还没做 300 ℃ 加热，先完成常规加热再决定是否强热。`;
          break;
        }
        if (v.bdThermal300[bottle] !== '无变化') {
          message = `${bottle} 瓶在 300 ℃ 已经${v.bdThermal300[bottle]}，强热到 800 ℃ 没有额外意义，未做记录。`;
          break;
        }
        v.bdThermal800[bottle] = truth.thermal800;
        message = `${bottle} 瓶强热到 800 ℃：${truth.thermal800Detail}`;
        break;
      case 'bd-load-acid-sample':
        v.bdAcidLoaded[bottle] = true; message = `${bottle} 粉末已取到空试管。`; break;
      case 'bd-add-acid':
        if (!v.bdAcidLoaded[bottle]) { message = '空试管里还没有样品；先用药匙取粉末。'; break; }
        v.bdAcid[bottle] = truth.acid;
        message = `${bottle} 瓶加稀盐酸：${truth.acidDetail}`;
        break;
      default:
        message = `${operation.label}未改变实验数据。`;
    }
    return { values: v, message };
  },
  instrument: bondingInstrument,
  scores: {
    operation: (v) => clamp(Math.round(100
      - 4 * missingCount(v.bdSolubility)
      - 4 * missingCount(v.bdConductivity)
      - 4 * missingCount(v.bdThermal300)
      - 5 * STRONG_HEAT_BOTTLES.filter((bottle) => !v.bdThermal800?.[bottle]).length
      - 4 * missingCount(v.bdAcid)
      - 2 * [...IDENT_KEYS, ...BOND_KEYS].filter((key) => !v[key]).length), 0, 100),
    data: (v) => clamp(Math.round(100
      - 3 * missingCount(v.bdAppearance)
      - 8 * BOTTLES.filter((bottle) => v[`bdIdentify${bottle}`] && v[`bdIdentify${bottle}`] !== TRUTH[bottle].substance).length
      - 8 * BOTTLES.filter((bottle) => v[`bdBond${bottle}`] && v[`bdBond${bottle}`] !== TRUTH[bottle].bond).length), 0, 100),
  },
};
