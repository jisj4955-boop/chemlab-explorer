import {
  applyMonolayerOperation,
  calibrationComplete,
  createMonolayerState,
  filmComplete,
  filmVisible,
  monoPrimaryError,
  monolayerResults,
  prepareComplete,
  repeatComplete,
  SOLUTION_CONCENTRATION,
  ACID_DENSITY,
  MOLAR_MASS,
  MOLECULE_SECTION,
  TRAY_MIN_WATER_ML,
} from '../core/monolayerWorkbench.js';

const fmt = (value, digits = 2) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const action = (id, label, detail) => ({ id, type: 'action', label, ...(detail ? { detail } : {}) });

const BENCH_OPERATIONS = Object.entries({
  'ml-add': '从仪器架取下仪器',
  'ml-select': '选中实验台仪器',
  'ml-move': '移动实验台仪器',
  'ml-remove': '收回实验台仪器',
  'ml-pair': '配对倾倒来源与目标',
  'ml-pour': '配对后按住倾倒液体',
  'ml-drops': '逐滴滴加并累计滴数',
  'ml-sprinkle': '把滑石粉盒拖到水面薄撒',
  'ml-measure-diameter': '读取并记录水槽内径',
  'ml-calibrate': '记录量筒读数并校准每滴体积',
  'ml-record': '记录铺膜数据',
  'ml-empty': '倒空废液缸并回收',
}).map(([id, label]) => action(id, label));

function results(values) {
  return monolayerResults(values.mono ?? createMonolayerState());
}

function monoInstrument(values, state) {
  const mono = values.mono ?? createMonolayerState();
  const stage = state?.activeStage ?? 0;
  const data = results(values);
  const trayWater = Math.round((mono.objects.find((item) => item.type === 'tray')?.contents.ml) || 0);
  if (stage === 0) {
    return {
      title: '滴管校准',
      status: mono.calibrated ? '每滴体积已校准' : '尚未完成校准',
      visual: 'gas',
      metrics: [
        { label: '校准滴数 / 体积', value: `${mono.calibDrops} 滴 / ${fmt(Math.min(mono.calibDrops * 0.02, 10), 2)} mL` },
        { label: '每滴体积', value: mono.calibrated ? `${fmt(mono.dropVolume * 1000, 1)} μL` : '未校准', tone: mono.calibrated ? 'mint' : 'coral' },
      ],
      table: {
        headers: ['项目', '当前记录', '说明'],
        rows: [
          ['校准', mono.calibrated ? `${mono.calibDrops} 滴 = ${fmt(mono.dropVolume * mono.calibDrops, 2)} mL` : '未完成', '滴到量筒约 1 mL 再校准，体积太小读数不可靠'],
        ],
      },
      note: '校准是本实验的第一把"尺子"：后面所有计算都建立在你自己数出来的每滴体积上。',
    };
  }
  if (stage === 1) {
    return {
      title: '量水槽与准备水面',
      status: prepareComplete(mono) ? '水面已就绪，可以铺膜' : '还缺内径、水量或滑石粉',
      visual: 'gas',
      metrics: [
        { label: '水槽内径', value: mono.diameterCm ? `${fmt(mono.diameterCm, 1)} cm` : '未量', tone: mono.diameterCm ? 'mint' : 'coral' },
        { label: '水面面积 A', value: data.area ? `${fmt(data.area, 1)} cm²` : '—' },
        { label: '槽内水量', value: `${trayWater} mL`, tone: trayWater >= TRAY_MIN_WATER_ML ? 'mint' : 'coral' },
        { label: '滑石粉', value: mono.powderDoses === 0 ? '没撒' : `撒了 ${mono.powderDoses} 次`, tone: mono.powderDoses === 1 ? 'mint' : 'coral' },
      ],
      table: {
        headers: ['项目', '当前记录', '说明'],
        rows: [
          ['水槽直径', mono.diameterCm ? `${fmt(mono.diameterCm, 1)} cm` : '未量', 'A = πr²，铺膜面积由此而来'],
          ['水量', `${trayWater} mL`, trayWater < TRAY_MIN_WATER_ML ? `不到约 ${TRAY_MIN_WATER_ML} mL 时液滴落在槽底铺不成膜` : '足够铺膜'],
          ['滑石粉', mono.powderDoses === 0 ? '没撒' : `撒了 ${mono.powderDoses} 次`, mono.powderBlock ? '粉层过厚，会阻碍铺展' : '薄薄一层就能显出膜边界'],
        ],
      },
      note: '内径是第二把"尺子"：膜面积 A 全由你量出的内径决定；水要没过槽底刻度线。',
    };
  }
  return {
    title: '单分子膜铺展记录',
    status: mono.filmRuns >= 2 && mono.recorded ? '两次平行测定都已记录' : mono.recorded ? '铺膜数据已记录' : mono.totalDrops > 0 ? '正在铺膜' : '尚未开始滴加',
    visual: 'gas',
    metrics: [
      { label: '累计 / 铺展 / 多滴', value: `${mono.totalDrops} / ${mono.spreadDrops} / ${mono.overshootDrops}`, tone: mono.overshootDrops > 0 ? 'coral' : 'mint' },
      { label: '膜覆盖', value: filmVisible(mono) ? `${fmt(mono.coverage * 100, 1)} %` : '没撒粉，看不见', tone: filmVisible(mono) ? 'mint' : 'coral' },
      { label: '膜厚 d（按你的数据）', value: data.thicknessNm ? `${fmt(data.thicknessNm, 4)} nm` : '—' },
      { label: 'Nₐ（按你的数据）', value: data.avogadro ? `${fmt(data.avogadro / 1e23, 3)} ×10²³` : '—', tone: data.avogadro && Math.abs(data.avogadro / 6.022e23 - 1) < 0.15 ? 'mint' : 'coral' },
    ],
    table: {
      headers: ['项目', '当前记录', '数据影响'],
      rows: [
        ['平行测定', `已记录 ${mono.filmRuns} 次`, mono.filmRuns >= 2 ? '两次滴数接近说明结果可靠' : '换水重铺再做一次，才有平行数据'],
        ['滑石粉', mono.powderDoses === 0 ? '没撒' : `撒了 ${mono.powderDoses} 次`, mono.powderBlock ? '粉层过厚，阻碍铺展，滴数偏多' : mono.powderDoses === 0 ? '看不到膜边界，容易滴过量' : '边界清晰'],
        ['水量', `${trayWater} mL`, mono.lowWaterAttempts ? '曾在水量不足时滴加，那些滴没有铺成膜' : '足够或尚未加水'],
        ['终点判断', mono.overshootDrops > 0 ? `铺满后又滴了 ${mono.overshootDrops} 滴` : mono.coverage >= 1 ? '恰好停在铺满' : '膜尚未铺满', mono.overshootDrops > 0 ? '多计的滴数使 d 偏大、Nₐ 偏小' : '滴数记录可信'],
      ],
    },
    note: '膜一铺满就停手。多滴的溶液缩成透镜状油珠浮在膜上，滴数照实计入记录，误差留到报告里分析。',
  };
}

export const INTRO_CAPSTONE = {
  id: 'intro-capstone',
  module: 'stoichiometry',
  title: '章末综合实验：单分子膜法数出阿伏伽德罗常数',
  subtitle: '一滴一滴把分子铺满水面，用宏观滴数反推 10²³ 数量级',
  english: 'Counting Avogadro: The Monolayer Method',
  task: '校准胶头滴管的每滴体积，量出水槽内径，向撒了滑石粉的水面逐滴滴加硬脂酸—酒精溶液；膜恰好铺满时停手，再换水重铺做一次平行测定，用滴数、浓度和分子截面积算出分子直径与 Nₐ。',
  estimatedMinutes: 25,
  summary: {
    question: '一滴溶液里有多少个分子？怎样只用量筒、滴管和一把尺子，把 6×10²³ 这个天文数字测出来？',
    connections: [
      { title: '计量是绪论的主线', text: '整个实验就是一条计量链：滴数×每滴体积×浓度得到质量，质量除以密度得到体积，体积除以面积得到分子长度。', lessonIds: ['mole-stoichiometry'] },
      { title: '宏观可测，微观可算', text: '单分子膜把"一个分子的大小"放大成"整槽水的面积"，微观量第一次变成可以称、可以量、可以数的东西。', lessonIds: ['mole-stoichiometry'] },
      { title: '限量思想再现', text: '膜铺满的那一刻就是"限量"：再多的硬脂酸无处安放，只能缩成油珠。判断停手时机和判断限量试剂是同一种思维。', lessonIds: ['limiting-reagent'] },
    ],
    formulas: [
      { expression: 'V(滴) = 校准体积 ÷ 滴数', condition: '同一支滴管、同一种溶液，滴体积才恒定；换液或换滴管都要重新校准。' },
      { expression: 'd = n·V(滴)·c ÷ ρ ÷ A', condition: '酒精完全挥发、膜恰好单分子层且铺满整槽水面；n 取铺满时的累计滴数。' },
      { expression: 'Nₐ = M ÷ (ρ·S·d)', condition: 'S≈0.22 nm² 是硬脂酸分子的横截面积；把分子立起来看，V(分子)=S·d=M/(Nₐ·ρ)。' },
    ],
    checkpoints: ['校准要滴到约 1 mL，滴数太少读数不可靠', '水要加够，槽底见底的液滴铺不成膜', '滑石粉只撒薄薄一层，撒多会挡住铺展', '膜一铺满立即停手，多滴的油珠不算膜', '换水重铺再做一次，平行数据才能说明结果可靠', '报告里的 Nₐ 必须用你自己校准的滴体积算'],
  },
  materials: [
    { name: '硬脂酸—酒精稀溶液', detail: `标签浓度 ${SOLUTION_CONCENTRATION.toExponential(1)} g/mL；酒精遇水挥发，硬脂酸留在水面铺膜。整瓶搬上实验台，倒出多少瓶里少多少。` },
    { name: '圆形水槽、10 mL 量筒、150 mL 烧杯、胶头滴管、直尺', detail: '水槽内径约 20 cm，需用尺子量取后记录；烧杯做中转，量筒接滴做校准。' },
    { name: '滑石粉', detail: '薄撒一层显出膜边界；撒多了会阻碍铺展。' },
    { name: '硬脂酸物性（后台常数）', detail: `M = ${MOLAR_MASS} g/mol，ρ = ${ACID_DENSITY} g/cm³，分子截面积 S ≈ ${(MOLECULE_SECTION * 1e14).toFixed(1)}×10⁻¹ nm²。` },
  ],
  safety: ['酒精溶液易燃，远离明火。', '玻璃量筒轻拿轻放；水槽打翻及时擦干防滑。', '滑石粉避免吸入扬尘，取用后盖好瓶盖。'],
  initial: { mono: createMonolayerState() },
  stages: [
    {
      id: 'mono-calibrate', title: '阶段 1｜校准滴管',
      brief: '滴管吸硬脂酸溶液，向量筒数着滴到约 1 mL，完成每滴体积的校准。',
      help: '每滴体积不能抄标签，必须自己数滴校准。校准体积太小（不到 0.5 mL）会放大读数误差。',
      operations: BENCH_OPERATIONS,
      done: (v) => calibrationComplete(v.mono),
    },
    {
      id: 'mono-prepare', title: '阶段 2｜量水槽与准备水面',
      brief: '用尺子量出水槽内径；加蒸馏水到约 250 mL 以上，轻撒一层滑石粉。',
      help: 'A = πr² 全由你量的内径决定；水没过槽底刻度线膜才铺得开。粉要薄，撒两次以上会挡住铺展。',
      operations: BENCH_OPERATIONS,
      done: (v) => prepareComplete(v.mono),
    },
    {
      id: 'mono-film', title: '阶段 3｜水面铺膜数滴数',
      brief: '逐滴滴加溶液；膜恰好铺满整个水面时停手，记录总滴数。',
      help: '没撒粉就看不到膜边界，容易滴过头；铺满后多滴的会缩成透镜状油珠。系统不拦你，但数据会如实记住每一滴。',
      operations: BENCH_OPERATIONS,
      done: (v) => filmComplete(v.mono),
    },
    {
      id: 'mono-repeat', title: '阶段 4｜换水重铺做平行测定',
      brief: '把水槽配对到废液缸，亲手倒空旧水；废液缸满了就先倒空回收。再加水、撒粉、铺膜，记录第二次滴数。',
      help: '两次滴数接近说明结果可靠；差得多说明终点判断或操作有问题。每次铺膜要铺满才能记录，一槽只能记一次，平行数据会分别保留。',
      operations: BENCH_OPERATIONS,
      done: (v) => repeatComplete(v.mono),
    },
  ],
  report: [
    {
      id: 'mono-report-drop', label: '你校准出的每滴体积', type: 'number', unit: 'mL', min: 0, max: 0.1, step: 0.0001,
      expected: (v) => results(v).dropVolume ?? 0, tolerance: 0.0005, category: 'calculation',
      explanation: 'V(滴) = 量筒里的体积 ÷ 滴数。这是全实验的第一把尺子。',
    },
    {
      id: 'mono-report-area', label: '水槽水面面积 A', type: 'number', unit: 'cm²', min: 0, max: 1000, step: 0.1,
      expected: (v) => results(v).area ?? 0, tolerance: 1, category: 'calculation',
      explanation: 'A = πr²，r 取你量得的内径的一半。',
    },
    {
      id: 'mono-report-thickness', label: '单分子膜厚度 d（即分子长度）', type: 'number', unit: 'nm', min: 0, max: 10, step: 0.001,
      expected: (v) => results(v).thicknessNm ?? 0, tolerance: (v) => Math.max(0.02, (results(v).thicknessNm ?? 0) * 0.02), category: 'calculation',
      explanation: (v) => `d = n·V(滴)·c÷ρ÷A，代入你的 ${v.mono?.totalDrops ?? 0} 滴。膜是单分子层，这个厚度就是硬脂酸分子"站起来"的长度。`,
    },
    {
      id: 'mono-report-na', label: '你测出的阿伏伽德罗常数 Nₐ', type: 'number', unit: '×10²³ mol⁻¹', min: 0, max: 20, step: 0.001,
      expected: (v) => (results(v).avogadro ?? 0) / 1e23, tolerance: (v) => Math.max(0.05, ((results(v).avogadro ?? 0) / 1e23) * 0.02), category: 'calculation',
      explanation: 'Nₐ = M÷(ρ·S·d)。用你自己校准的滴体积和记录的滴数算，不要抄 6.022。',
    },
    {
      id: 'mono-report-overshoot', label: '膜铺满后又多滴了几滴，对测得的 Nₐ 有什么影响', type: 'select',
      options: [
        { value: 'smaller', label: '滴数偏多 → d 偏大 → Nₐ 偏小' },
        { value: 'bigger', label: '滴数偏多 → d 偏大 → Nₐ 偏大' },
        { value: 'none', label: '油珠浮在膜上，不影响结果' },
      ],
      expected: 'smaller', category: 'interpretation',
      explanation: '多计的滴数让算出的膜厚 d 偏大；Nₐ = M/(ρ·S·d) 里 d 在分母，所以 Nₐ 偏小。',
    },
    {
      id: 'mono-report-powder', label: '滑石粉在这个实验里的作用', type: 'select',
      options: [
        { value: 'boundary', label: '显出膜铺展的边界，帮助判断恰好铺满' },
        { value: 'catalyst', label: '催化酒精挥发，加快成膜' },
        { value: 'reactant', label: '与硬脂酸反应生成不溶膜' },
      ],
      expected: 'boundary', category: 'interpretation',
      explanation: '膜推开粉末，粉末退到哪里膜就铺到哪里；它只是"显影剂"，不参与反应。',
    },
    {
      id: 'mono-report-error', label: '你这次操作里最需要说明的误差来源', type: 'select',
      options: [
        { value: 'uncalibrated', label: '滴管未校准，滴体积是猜的' },
        { value: 'powder-block', label: '滑石粉撒多了，铺展受阻、滴数偏多' },
        { value: 'overshoot', label: '膜铺满后继续滴加，滴数偏多' },
        { value: 'no-powder', label: '没撒滑石粉，看不到终点只能盲滴' },
        { value: 'reading-error', label: '量筒或直尺读数看错，偏差进入后续计算' },
        { value: 'none', label: '关键步骤规范，主要剩终点判断和读数误差' },
      ],
      expected: (v) => monoPrimaryError(v.mono), category: 'interpretation',
      explanation: '误差分析要对得上你实际做过的事，不能统一写"仪器误差"。',
    },
  ],
  operate(values, stageId, operation, payload) {
    return applyMonolayerOperation(values, operation.id, payload);
  },
  instrument: monoInstrument,
  scores: {
    operation(values) {
      const mono = values.mono ?? createMonolayerState();
      let score = 100;
      if (!mono.calibrated) score -= 35;
      if (!mono.diameterCm) score -= 15;
      if (mono.powderDoses === 0) score -= 20;
      if (mono.powderBlock) score -= 15;
      if (mono.overshootDrops > 0) score -= Math.min(20, 5 * mono.overshootDrops);
      if (mono.lowWaterAttempts > 0) score -= 10;
      if (mono.diameterReadingError || mono.calibrationReadingError) score -= 10;
      const calibVolume = mono.calibDrops * (mono.dropVolume ?? 0);
      if (mono.calibrated && calibVolume < 0.8) score -= 10;
      return Math.max(0, score);
    },
    data(values) {
      const mono = values.mono ?? createMonolayerState();
      let score = 100;
      if (mono.overshootDrops > 0) score -= Math.min(30, 8 * mono.overshootDrops);
      if (mono.powderBlock) score -= 20;
      if (mono.powderDoses === 0) score -= 20;
      const calibVolume = mono.calibDrops * (mono.dropVolume ?? 0);
      if (mono.calibrated && calibVolume < 0.5) score -= 25;
      else if (mono.calibrated && calibVolume < 0.8) score -= 10;
      const data = results(values);
      if (data.avogadro && Math.abs(data.avogadro / 6.022e23 - 1) > 0.3) score -= 15;
      return Math.max(0, score);
    },
  },
};
