import { COURSE_MODULES, EXTENDED_LESSONS } from './extended-lessons.js';
import { MERGED_LESSONS } from './merged-content.js';
import { getBank } from './banks.js';

const range = (key, label, min, max, step, unit = '') => ({
  type: 'range', key, label, min, max, step, unit,
});
const select = (key, label, options) => ({ type: 'select', key, label, options });
const toggle = (key, label) => ({ type: 'toggle', key, label });
const lenses = (micro, thermo, kinetics) => ({ micro, thermo, kinetics });

export const MODULES = COURSE_MODULES;

const LESSON_CONTENT = [
  {
    id: 'atom-ion', module: 'atomic-structure', model: 'atom', scene: 'atom', duration: 4,
    title: '原子与离子', subtitle: '得失电子，改变的是电荷',
    prerequisites: [], tags: ['原子结构', '离子'],
    question: '钠原子变成 Na⁺ 后，原子核改变了吗？',
    concept: '原子由原子核与核外电子构成。原子失去或得到电子会形成离子；质子数没有改变，因此元素种类也没有改变。',
    equation: 'Na → Na⁺ + e⁻',
    task: '切换元素并改变电荷，比较质子数、电子数和粒子电性。',
    modelNote: '电子壳层与运动轨迹均为结构示意，不表示电子沿圆形轨道运动。',
    defaults: { element: 'sodium', charge: 0 },
    controls: [
      select('element', '元素', [
        { value: 'hydrogen', label: '氢 H' },
        { value: 'sodium', label: '钠 Na' },
        { value: 'chlorine', label: '氯 Cl' },
      ]),
      range('charge', '粒子电荷', -1, 1, 1, 'e'),
    ],
    prediction: {
      prompt: '钠原子失去 1 个电子后，哪项不变？',
      options: ['电子总数', '粒子电荷', '质子数'], answer: 2,
      why: '失去电子只改变电子数和净电荷；质子数仍决定它是钠元素。',
    },
    lenses: lenses(
      '比较原子核和核外电子：形成简单阳离子或阴离子时，原子核保持不变。',
      '真实的电离或得电子过程涉及能量变化，但本模型只展示粒子组成。',
      '电子转移有多快取决于具体过程，不能从粒子电荷直接判断。',
    ),
  },
  {
    id: 'molecule-geometry', module: 'bonding', model: 'molecule', scene: 'molecule', duration: 6,
    title: '分子与空间构型', subtitle: '化学式相同，不代表结构信息相同',
    prerequisites: ['atom-ion'], tags: ['分子', 'VSEPR'],
    question: 'NH₃ 和 CH₄ 的中心原子都有四对电子，为什么分子形状不同？',
    concept: '分子构型描述原子的空间位置。孤对电子参与电子对排斥，却不作为原子顶点画进分子形状，因此 NH₃ 是三角锥形，而 CH₄ 是四面体形。',
    equation: '电子对构型 ≠ 一定等于分子构型',
    task: '旋转四种分子，比较原子连接方式、几何形状和典型键角。',
    modelNote: '球棍模型用于展示连接关系；球半径、键长和画面比例经过视觉调整。',
    defaults: { molecule: 'water', showBonds: true },
    controls: [
      select('molecule', '分子', [
        { value: 'water', label: 'H₂O 水' },
        { value: 'co2', label: 'CO₂ 二氧化碳' },
        { value: 'methane', label: 'CH₄ 甲烷' },
        { value: 'ammonia', label: 'NH₃ 氨' },
      ]),
      toggle('showBonds', '显示连接杆'),
    ],
    prediction: {
      prompt: 'NH₃ 的分子构型是哪一种？',
      options: ['平面三角形', '三角锥形', '正四面体形'], answer: 1,
      why: '三个氢原子构成三角锥的底面，氮原子位于顶点；孤对电子不是一个原子顶点。',
    },
    lenses: lenses(
      '数清成键电子对和孤对电子，再区分电子对构型与原子实际形成的分子构型。',
      '稳定结构与能量有关，但 VSEPR 是解释典型构型的模型，不是完整能量计算。',
      '本节关注静态结构，不用键角推断化学反应速率。',
    ),
  },
  {
    id: 'crystal-lattice', module: 'crystals', model: 'crystal', scene: 'crystal', duration: 5,
    title: '晶体与晶格', subtitle: '宏观规则外形，来自微观有序排列',
    prerequisites: ['atom-ion'], tags: ['晶体', '晶胞'],
    question: 'NaCl 晶体里能找到一个个彼此独立的“NaCl 分子”吗？',
    concept: '晶体是大量粒子在三维空间中有序排列形成的固体。NaCl 晶体中 Na⁺ 与 Cl⁻ 交替排列，通常不把整块晶体拆成独立的 NaCl 分子。',
    equation: '晶胞：能够代表晶体周期性排列的基本单元',
    task: '改变晶格层数和层间距，观察局部单元怎样扩展为三维晶体。',
    modelNote: '层间距滑块用于拆开观察，不表示真实晶格可任意膨胀而保持性质不变。',
    defaults: { layers: 2, separation: 0.15 },
    controls: [
      range('layers', '晶格层数', 1, 4, 1, '层'),
      range('separation', '层间展开', 0, 0.8, 0.05, ''),
    ],
    prediction: {
      prompt: '把 NaCl 晶格扩展一层后，最主要的新信息是什么？',
      options: ['出现独立 NaCl 分子', 'Na⁺ 与 Cl⁻ 的周期性交替排列', '每个离子都变成中性原子'], answer: 1,
      why: '晶格扩展展示了空间周期性，不会改变离子的电荷或形成孤立分子。',
    },
    lenses: lenses(
      '观察粒子在三个方向上的重复排列，晶胞是理解周期性的简化工具。',
      '晶格形成与能量降低有关，但本实验不计算晶格能。',
      '真实晶体生长需要时间；展开动画仅用于观察，不是晶体生长速率模拟。',
    ),
  },
  {
    id: 'solution-electrolyte', module: 'solutions', model: 'solution', scene: 'solution', duration: 7,
    title: '溶液、电解质与稀释', subtitle: '宏观浓度背后，是不同的微观粒子',
    prerequisites: ['molecule-geometry'], tags: ['溶液', '电解质', '浓度'],
    question: '同浓度的 NaCl、醋酸和葡萄糖溶液，粒子组成与导电能力相同吗？',
    concept: '强电解质在模型中近似完全解离，弱电解质只部分电离，非电解质主要以分子形式存在。加水稀释时，溶质的物质的量不变，浓度随总体积增大而减小。',
    equation: 'c₁V₁ = c₂V₂（仅稀释）',
    task: '选择溶质并加水，比较最终浓度、粒子类型和定性导电能力。',
    modelNote: '导电能力采用同浓度下的定性比较，不模拟离子迁移率、活度或真实电导率。',
    defaults: { solute: 'nacl', concentration: 0.1, water: 0 },
    controls: [
      select('solute', '溶质', [
        { value: 'nacl', label: 'NaCl（强电解质）' },
        { value: 'acetate', label: '醋酸（弱电解质）' },
        { value: 'glucose', label: '葡萄糖（非电解质）' },
      ]),
      range('concentration', '初始浓度', 0.01, 0.5, 0.01, 'mol/L'),
      range('water', '加入水', 0, 100, 5, 'mL'),
    ],
    prediction: {
      prompt: '向 50 mL 溶液中再加入 50 mL 水，溶质的物质的量怎样变？',
      options: ['约减半', '不变', '约加倍'], answer: 1,
      why: '只加水不会改变溶质的物质的量；总体积约加倍，因此浓度约减半。',
    },
    lenses: lenses(
      'NaCl 以离子为主，醋酸同时存在大量分子和少量离子，葡萄糖主要以分子分散。',
      '弱电解质电离涉及平衡；稀释会改变平衡组成，本节只作定性比较。',
      '导电测量可以很快显示差异，但读数快慢不代表电离反应本身的速率。',
    ),
  },
  {
    id: 'enthalpy', module: 'thermo', model: 'enthalpy', scene: 'energy', duration: 5,
    title: '能量变化与焓变', subtitle: '温度变化是能量转移的证据之一',
    prerequisites: ['first-law', 'solution-electrolyte'], tags: ['焓', '能量'],
    question: '反应放热时，体系的焓变为正还是为负？',
    concept: '恒压条件下，常用焓变描述体系与环境的能量交换。放热反应向环境释放能量，体系焓变 ΔH<0；吸热反应则相反。温度计读数变化还需要结合装置和热容分析。',
    equation: 'ΔH = H(产物) − H(反应物)',
    task: '改变反应焓变与温度，观察能量图和体系—环境之间的能量方向。',
    modelNote: '温度滑块只改变环境展示，不用来反推真实溶液温升；温升还需要物质的量和热容。',
    defaults: { deltaH: -57.3, temperature: 298 },
    controls: [
      range('deltaH', '反应焓变 ΔH', -100, 100, 1, 'kJ/mol'),
      range('temperature', '环境温度', 273, 373, 1, 'K'),
    ],
    prediction: {
      prompt: '某反应 ΔH = −57.3 kJ/mol，这表示什么？',
      options: ['体系向环境放热', '体系一定升温', '反应一定很快'], answer: 0,
      why: '负焓变表示放热方向；实际温度变化和反应速率都不能只由 ΔH 决定。',
    },
    lenses: lenses(
      '旧键断裂与新键形成伴随能量变化，宏观能量收支表现为焓变。',
      'ΔH 只描述能量项，不足以单独决定反应自发方向，还需要熵和温度。',
      '放热不等于瞬间完成；速率需要活化能和动力学条件。',
    ),
  },
  {
    id: 'gibbs-energy', module: 'thermo', model: 'gibbs', scene: 'energy', duration: 7,
    title: '熵与吉布斯自由能', subtitle: '方向来自能量与分散程度的共同作用',
    prerequisites: ['enthalpy'], tags: ['熵', 'ΔG'],
    question: '一个放热反应为什么在某些温度下仍可能非自发？',
    concept: '熵可以从微观状态分布等角度理解，不能简单等同于肉眼看到的“混乱”。恒温恒压下，ΔG=ΔH−TΔS 用于判断反应趋势；本页使用给定 ΔH、ΔS 的教学模型。',
    equation: 'ΔG = ΔH − TΔS',
    task: '调整 ΔH、ΔS 和温度，找出 ΔG=0 的边界，并解释能量项与熵项的竞争。',
    modelNote: '假定 ΔH、ΔS 在所选温度范围内近似不变；熵输入单位为 J/(mol·K)，计算时换成 kJ。',
    defaults: { deltaH: -40, deltaS: 60, temperature: 298 },
    controls: [
      range('deltaH', '焓变 ΔH', -100, 100, 1, 'kJ/mol'),
      range('deltaS', '熵变 ΔS', -150, 150, 5, 'J/(mol·K)'),
      range('temperature', '温度', 250, 450, 1, 'K'),
    ],
    prediction: {
      prompt: '若 ΔH<0、ΔS>0，在模型适用范围内，ΔG 通常怎样？',
      options: ['恒为正', '恒为负', '正负与温度无关'], answer: 1,
      why: '此时 ΔH 为负，而 −TΔS 也为负，所以两项都使 ΔG 降低。',
    },
    lenses: lenses(
      '微观状态数与能量分布为熵提供解释，但本实验使用宏观量，不逐一枚举微态。',
      '比较 ΔH 与 TΔS：ΔG<0 表示当前条件下正向有自发趋势，ΔG=0 对应平衡边界。',
      'ΔG 再负也不能说明反应需要几秒还是几年。',
    ),
  },
  {
    id: 'reaction-direction', module: 'equilibrium', model: 'direction', scene: 'equilibrium', duration: 7,
    title: '反应商与平衡常数', subtitle: '用当前组成判断净变化方向',
    prerequisites: ['gibbs-energy'], tags: ['Q', 'K', '平衡移动'],
    question: '只知道 K 很大，能直接判断当前混合物一定正向反应吗？',
    concept: 'K 描述指定反应在温度一定时的平衡特征，Q 描述当前组成。比较 Q 与 K 才能判断净变化方向；平衡时 Q=K，但正、逆反应仍在进行。',
    equation: 'A ⇌ B　Q = [B]/[A]',
    task: '改变 K、A 与 B 的浓度，观察净变化方向和粒子数量的调整。',
    modelNote: '采用单一均相反应 A⇌B，浓度视为活度的教学近似；不把该规则无条件用于任意复杂反应。',
    defaults: { logK: 0, reactant: 1, product: 0.2 },
    controls: [
      range('logK', 'lg K', -2, 2, 0.1, ''),
      range('reactant', '反应物 A', 0.1, 2, 0.1, 'mol/L'),
      range('product', '产物 B', 0, 2, 0.1, 'mol/L'),
    ],
    prediction: {
      prompt: '当 Q<K 时，为重新达到平衡，净反应方向是？',
      options: ['正向', '逆向', '完全停止'], answer: 0,
      why: '当前产物相对不足，正向净变化使 Q 增大，直到 Q=K。',
    },
    lenses: lenses(
      '粒子碰撞使 A 与 B 相互转化；宏观净方向取决于哪一种转化暂时占净优势。',
      'Q<K 时正向净变化，Q>K 时逆向净变化；K 随温度改变，而不是随初始浓度改变。',
      '这里只判断方向和平衡趋势，达到平衡所需时间要由正、逆速率决定。',
    ),
  },
  {
    id: 'reaction-rate', module: 'kinetics', model: 'rate', scene: 'kinetics', duration: 6,
    title: '浓度、温度与反应速率', subtitle: '同样的反应，也可以有不同的时间尺度',
    prerequisites: ['solution-electrolyte'], tags: ['速率', 'Arrhenius'],
    question: '升温为什么常使反应加快？是否因为所有粒子都必然发生反应？',
    concept: '温度升高会改变粒子能量分布，使具备足够能量的碰撞比例显著增加；浓度变化也会影响碰撞频率。速率规律需要由具体反应的实验确定。',
    equation: 'k = A·e^(−Eₐ/RT)',
    task: '改变浓度、温度和活化能，比较相对速率常数与反应物剩余曲线。',
    modelNote: '假定一级浓度依赖与 Arrhenius 形式，用于展示趋势；曲线不是某具体试剂的精确实验数据。',
    defaults: { concentration: 1, temperature: 298, activationEnergy: 50 },
    controls: [
      range('concentration', '反应物初始浓度', 0.1, 2, 0.1, 'mol/L'),
      range('temperature', '温度', 273, 350, 1, 'K'),
      range('activationEnergy', '活化能 Eₐ', 20, 100, 5, 'kJ/mol'),
    ],
    prediction: {
      prompt: '其他条件不变，升高温度通常会怎样？',
      options: ['只提高平衡常数', '提高速率常数', '保证所有碰撞都反应'], answer: 1,
      why: 'Arrhenius 方程显示升温会提高 k，但碰撞仍需满足能量和取向等条件。',
    },
    lenses: lenses(
      '只有满足能量和取向等要求的有效碰撞才可能导致反应，升温提高高能量粒子的比例。',
      '热力学给方向，动力学给时间尺度；温度也可能改变平衡，二者不要混为一谈。',
      '本模型用 k=Ae^(−Eₐ/RT)，曲线显示相对速率变化而非真实时间预测。',
    ),
  },
  {
    id: 'catalysis', module: 'kinetics', model: 'catalysis', scene: 'catalysis', duration: 6,
    title: '活化能与催化剂', subtitle: '改变路径，不改变同温度下的平衡常数',
    prerequisites: ['reaction-rate'], tags: ['催化剂', '活化能'],
    question: '加入催化剂后，反应热力学平衡会不会因此向产物一侧移动？',
    concept: '催化剂提供不同反应路径并降低关键步骤的活化能，从而加快正、逆反应达到平衡。温度不变时，催化剂不改变该反应的平衡常数。',
    equation: 'k = A·e^(−Eₐ/RT)',
    task: '切换催化剂并改变温度，比较能垒和相对速率常数。',
    modelNote: '有、无催化剂采用不同活化能作对比，指前因子近似相同；真实催化剂还可能改变机理和指前因子。',
    defaults: { temperature: 298, catalyst: false },
    controls: [
      range('temperature', '温度', 273, 350, 1, 'K'),
      toggle('catalyst', '加入催化剂（模型开关）'),
    ],
    prediction: {
      prompt: '在温度不变时，催化剂不会改变哪一项？',
      options: ['达到平衡的速率', '平衡常数 K', '关键步骤活化能'], answer: 1,
      why: '催化剂改变反应路径和速率，不改变同温度下由热力学决定的 K。',
    },
    lenses: lenses(
      '催化路径通常包含吸附、中间体等微观步骤；本实验用较低能垒概括其效果。',
      '催化剂不改变同温度下的 K 和平衡组成；改变温度则可能改变 K。',
      '降低活化能会使 Arrhenius 指数项显著增大，因此少量条件变化可能带来明显速率差异。',
    ),
  },
  {
    id: 'dynamic-equilibrium', module: 'kinetics', model: 'dynamic', scene: 'dynamic', duration: 7,
    title: '动态平衡', subtitle: '宏观不再变化，微观仍在往返',
    prerequisites: ['reaction-rate', 'reaction-direction'], tags: ['正逆反应', '动态平衡'],
    question: '达到化学平衡后，正反应和逆反应都停止了吗？',
    concept: '可逆反应中，正向速率逐渐与逆向速率相等，宏观组成不再改变，但微观转化仍在进行。平衡常数由平衡组成决定，不是“反应停止”的标志。',
    equation: 'A ⇌ B　v₊ = v₋（平衡时）',
    task: '调整正、逆速率常数和时间，比较 A、B 浓度以及瞬时正逆速率。',
    modelNote: '采用正、逆均为一级反应且总浓度归一化为 1 的解析模型，便于独立验证。',
    defaults: { forward: 0.8, reverse: 0.4, time: 0 },
    controls: [
      range('forward', '正向速率常数 k₊', 0.1, 2, 0.1, 's⁻¹'),
      range('reverse', '逆向速率常数 k₋', 0.1, 2, 0.1, 's⁻¹'),
      range('time', '观察时间', 0, 10, 0.1, 's'),
    ],
    prediction: {
      prompt: '平衡时正、逆反应的关系是什么？',
      options: ['两者都停止', '速率相等且转化继续', '反应物浓度必须等于产物浓度'], answer: 1,
      why: '动态平衡要求 v₊=v₋，不要求 A 与 B 浓度相等，更不是微观停止。',
    },
    lenses: lenses(
      'A 仍不断变成 B，B 也不断变回 A；单位时间内两者相互抵消，所以总量不再改变。',
      '平衡组成为 [B]/[A]=k₊/k₋，对应本模型的 K。',
      '时间越大越接近平衡；平衡时速率相等，但正、逆速率都不必为零。',
    ),
  },
  {
    id: 'weak-acid', module: 'acids', model: 'acid', scene: 'acid', duration: 7,
    title: '弱酸弱碱与 pH', subtitle: '强弱描述电离程度，不等同于浓度高低',
    prerequisites: ['solution-electrolyte', 'reaction-direction'], tags: ['弱酸', 'Ka', 'pH'],
    question: '0.1 mol/L 醋酸的 pH 是否等于 1？',
    concept: '弱酸在水中只部分电离。平衡时 HA、H₃O⁺ 和 A⁻ 同时存在；pH 由平衡组成决定，而不是把弱酸总浓度直接当成氢离子浓度。',
    equation: 'HA + H₂O ⇌ H₃O⁺ + A⁻',
    task: '改变弱酸浓度和 pKa，比较 pH、电离度以及各物种的相对数量。',
    modelNote: '采用单一弱酸、25 °C、稀溶液近似，求解含水的自耦电离的电荷平衡；不含活度与其他副反应。',
    defaults: { concentration: 0.1, pKa: 4.76 },
    controls: [
      range('concentration', '弱酸总浓度', 0.001, 1, 0.001, 'mol/L'),
      range('pKa', 'pKa', 2, 7, 0.01, ''),
    ],
    prediction: {
      prompt: '0.1 mol/L、Ka 约 1.8×10⁻⁵ 的醋酸，pH 更接近哪个值？',
      options: ['1.0', '2.9', '7.0'], answer: 1,
      why: '醋酸只部分电离，[H₃O⁺] 约为 1.3×10⁻³ mol/L，pH 约 2.9。',
    },
    lenses: lenses(
      '只有部分 HA 给出质子，因此分子和离子共存；电离度会随浓度改变。',
      'Ka 固定时，改变初始浓度会移动平衡组成；pKa 越小，酸给出质子的趋势通常越强。',
      '常见水溶液酸碱反应通常很快，本模型关注平衡组成而非达到平衡的时间。',
    ),
  },
  {
    id: 'titration', module: 'acids', model: 'titration', scene: 'titration', duration: 10,
    title: '酸碱滴定', subtitle: '一条曲线，串起中和、计量点与过量',
    prerequisites: ['weak-acid'], tags: ['滴定', '化学计量点'],
    question: '弱酸—强碱滴定的化学计量点，pH 为什么不是 7？',
    concept: '滴定曲线记录加入滴定剂时 pH 的变化。弱酸在化学计量点主要转化为 A⁻，A⁻ 水解使溶液呈碱性；化学计量点与指示剂变色达到的滴定终点不是同一概念。',
    equation: '等物质的量点：Vᵦ = cₐVₐ/cᵦ',
    task: '选择酸类型并逐段加入 NaOH，生成 pH 曲线，比较化学计量点附近的斜率。',
    modelNote: '强酸用强酸强碱电荷平衡；弱酸用包含 HA/A⁻ 与水的电荷平衡。暂不含活度、温度漂移和指示剂副反应。',
    defaults: { acidType: 'weak', acidConcentration: 0.1, baseConcentration: 0.1, addedBase: 0 },
    controls: [
      select('acidType', '被滴定酸', [
        { value: 'weak', label: '弱酸（pKa=4.76）' },
        { value: 'strong', label: '强酸' },
      ]),
      range('acidConcentration', '酸初始浓度', 0.05, 0.2, 0.01, 'mol/L'),
      range('baseConcentration', 'NaOH 浓度', 0.05, 0.2, 0.01, 'mol/L'),
      range('addedBase', '加入 NaOH', 0, 50, 0.5, 'mL'),
    ],
    prediction: {
      prompt: '25 mL、0.10 mol/L 的酸用 0.10 mol/L NaOH 滴定，理论等物质的量体积是？',
      options: ['12.5 mL', '25.0 mL', '50.0 mL'], answer: 1,
      why: '一元酸与 NaOH 按 1:1 反应，因此 Vᵦ=cₐVₐ/cᵦ=25.0 mL。',
    },
    lenses: lenses(
      '加入 OH⁻ 后，HA 转化为 A⁻；化学计量点附近少量强碱就会引起明显的 pH 变化。',
      '整条曲线由电荷平衡和物料平衡共同决定；弱酸滴定计量点因 A⁻ 水解而呈碱性。',
      '滴定曲线默认每次读数前已近似达到平衡，不模拟局部混合与响应延迟。',
    ),
  },
  {
    id: 'buffer', module: 'acids', model: 'buffer', scene: 'buffer', duration: 10,
    title: '缓冲溶液', subtitle: '不是 pH 不变，而是能在一定范围内抵抗变化',
    prerequisites: ['weak-acid', 'titration'], tags: ['缓冲液', 'pH 曲线'],
    question: '缓冲液为什么能抵抗少量强酸强碱，又为什么会失效？',
    concept: 'HA/A⁻ 缓冲对利用两种组分分别消耗外加的 OH⁻ 和 H₃O⁺。当比例接近 1 时常有较好的缓冲表现；持续加入酸碱使某组分耗尽后，Henderson–Hasselbalch 近似不再适用。',
    equation: 'pH = pKa + lg([A⁻]/[HA])',
    task: '调节总浓度、A⁻/HA 比例和强碱加入量，比较缓冲体系与纯水的 pH 响应。',
    modelNote: '使用 Henderson–Hasselbalch 教学近似。加入量以 mol/L 表示，负值表示强酸；任一组分耗尽时明确标记，不给出伪精确 pH。',
    defaults: { total: 0.2, ratio: 1, addedBase: 0 },
    controls: [
      range('total', '缓冲组分总浓度', 0.05, 1, 0.05, 'mol/L'),
      range('ratio', '初始 A⁻/HA', 0.1, 10, 0.1, ''),
      range('addedBase', '加入强碱', -0.05, 0.05, 0.001, 'mol/L'),
    ],
    prediction: {
      prompt: '醋酸缓冲液中加入少量 NaOH，主要消耗 OH⁻ 的组分是？',
      options: ['HA', 'A⁻', 'Na⁺'], answer: 0,
      why: 'HA 与 OH⁻ 反应生成 A⁻ 和水，使强碱不会全部以自由 OH⁻ 留在溶液中。',
    },
    lenses: lenses(
      '加碱时 HA 减少、A⁻ 增加；加酸时方向相反。缓冲作用来自两种组分的相互转化。',
      'pH 随 lg([A⁻]/[HA]) 改变，而不是完全不变；任一组分耗尽就超出本近似模型。',
      '本模型假定混合与酸碱反应足够快，曲线描述平衡响应而非瞬时局部 pH。',
    ),
  },
  {
    id: 'precipitation', module: 'precipitation', model: 'precipitation', scene: 'precipitation', duration: 8,
    title: '沉淀溶解平衡', subtitle: '难溶不是绝对不溶',
    prerequisites: ['solution-electrolyte', 'reaction-direction'], tags: ['Ksp', '沉淀'],
    question: '混合后 Qsp<Ksp 时，为什么不会出现新的沉淀？',
    concept: '对 1:1 难溶盐 MA，Qsp=[M⁺][A⁻]。Qsp<Ksp 时溶液未饱和，Qsp=Ksp 时处于饱和平衡，Qsp>Ksp 时有沉淀生成并降低自由离子浓度。',
    equation: 'MA(s) ⇌ M⁺ + A⁻　Ksp = [M⁺][A⁻]',
    task: '选择盐并改变两种离子的初始浓度，比较 Qsp、Ksp、沉淀量和平衡离子浓度。',
    modelNote: '仅处理单一 1:1 盐，忽略活度、离子对、水解和配位等副反应；沉淀质量由简化计量关系展示。',
    defaults: { salt: 'agcl', cation: 0.01, anion: 0.01 },
    controls: [
      select('salt', '难溶盐（1:1 模型）', [
        { value: 'agcl', label: 'AgCl · Ksp=1.8×10⁻¹⁰' },
        { value: 'caso4', label: 'CaSO₄ · Ksp=2.4×10⁻⁵' },
        { value: 'baso4', label: 'BaSO₄ · Ksp=1.1×10⁻¹⁰' },
      ]),
      range('cation', '初始阳离子浓度', 0.001, 0.2, 0.001, 'mol/L'),
      range('anion', '初始阴离子浓度', 0.001, 0.2, 0.001, 'mol/L'),
    ],
    prediction: {
      prompt: '若 Qsp>Ksp，体系将怎样变化？',
      options: ['生成沉淀并使 Qsp 下降', '继续溶解沉淀', '自由离子浓度完全变为零'], answer: 0,
      why: '析出沉淀会降低自由离子浓度，直到重新满足平衡；离子浓度不会全部归零。',
    },
    lenses: lenses(
      '固体表面的离子进入溶液，同时溶液中的离子也可能沉积；饱和时是动态平衡。',
      'Qsp>Ksp 促使沉淀生成；平衡后自由离子浓度的乘积回到 Ksp。',
      '本模型计算最终趋势，不模拟成核诱导期、晶体生长和沉淀颗粒大小。',
    ),
  },
  {
    id: 'coordination', module: 'coordination', model: 'coordination', scene: 'coordination', duration: 8,
    title: '配位平衡', subtitle: '中心离子与配体形成新的溶液物种',
    prerequisites: ['precipitation', 'reaction-direction'], tags: ['配体', '形成常数'],
    question: '加入更多配体，为什么常使金属离子更多地以配位个体存在？',
    concept: '中心离子与配体可形成配位个体。用 M+L⇌ML 的简化模型可以看到：形成常数和配体浓度都会影响平衡组成，但原料比例仍会限制产物的量。',
    equation: 'M + L ⇌ ML　Kf = [ML]/([M][L])',
    task: '改变金属离子、配体和 Kf，观察自由离子与配位个体的分配。',
    modelNote: '采用单一 1:1 配位平衡，不代表 Fe³⁺/SCN⁻ 实际体系的全部物种；颜色只用于表达配位个体相对含量。',
    defaults: { metal: 0.01, ligand: 0.02, formationConstant: 200 },
    controls: [
      range('metal', '金属离子总浓度', 0.001, 0.1, 0.001, 'mol/L'),
      range('ligand', '配体总浓度', 0.001, 0.3, 0.001, 'mol/L'),
      range('formationConstant', '形成常数 Kf', 10, 1000, 10, 'L/mol'),
    ],
    prediction: {
      prompt: '其他条件不变，增加配体总浓度通常会使哪项增加？',
      options: ['配位个体 ML 的平衡量', '自由金属离子必然全部归零', 'Kf 本身'], answer: 0,
      why: '增加配体会推动形成 ML，但物料守恒仍成立，Kf 在温度不变时不随浓度改变。',
    },
    lenses: lenses(
      '配体向中心离子提供电子对，形成配位个体；自由离子和配位个体在溶液中共同存在。',
      'Kf 越大通常越有利于 ML；改变浓度造成 Q 与 K 的偏离，从而发生净变化。',
      '颜色变化还受显色与仪器响应影响，本模型不计算配位反应的建立速率。',
    ),
  },
  {
    id: 'redox-cell', module: 'redox', model: 'redox', scene: 'redox', duration: 10,
    title: '氧化还原与原电池', subtitle: '把电子转移转化为可测量的电势差',
    prerequisites: ['gibbs-energy', 'solution-electrolyte'], tags: ['原电池', 'Nernst'],
    question: '铜锌原电池中，改变离子浓度为什么能改变电压？',
    concept: '锌失去电子发生氧化，Cu²⁺ 得到电子发生还原。外电路传导电子，盐桥维持电中性；能斯特方程把电势差与反应商联系起来。',
    equation: 'Zn + Cu²⁺ ⇌ Zn²⁺ + Cu',
    task: '改变 Zn²⁺、Cu²⁺ 浓度与温度，观察电池电压和电子流动方向。',
    modelNote: '采用标准电动势 1.10 V 的 Daniell 电池模型，活度以浓度近似，不含内阻、过电位和电极动力学。',
    defaults: { zinc: 1, copper: 1, temperature: 298 },
    controls: [
      range('zinc', 'Zn²⁺ 浓度', 0.01, 2, 0.01, 'mol/L'),
      range('copper', 'Cu²⁺ 浓度', 0.01, 2, 0.01, 'mol/L'),
      range('temperature', '温度', 273, 323, 1, 'K'),
    ],
    prediction: {
      prompt: '标准 Daniell 电池放电时，外电路电子从哪边流向哪边？',
      options: ['Zn 电极 → Cu 电极', 'Cu 电极 → Zn 电极', '通过盐桥由阴离子运送电子'], answer: 0,
      why: '锌被氧化并释放电子，电子经外电路到达铜电极；盐桥传导的是离子。',
    },
    lenses: lenses(
      'Zn 失去电子，Cu²⁺ 在另一电极得到电子；盐桥通过离子迁移维持两侧电中性。',
      'E=E°−(RT/2F)lnQ，Q=[Zn²⁺]/[Cu²⁺]；浓度改变会改变电池电压。',
      '实际电流和功率还受内阻及电极动力学影响，本实验只计算平衡电势差。',
    ),
  },
  {
    id: 'coupled-equilibria', module: 'coordination', model: 'coupled', scene: 'coupled', duration: 10,
    title: '综合：沉淀与配位', subtitle: '一个自由离子，可以连接两个平衡',
    prerequisites: ['precipitation', 'coordination'], tags: ['综合实验', 'AgCl'],
    question: '加入氨水后，AgCl 固体为什么可能逐渐溶解？',
    concept: 'AgCl 溶解产生少量 Ag⁺，氨与 Ag⁺ 形成 [Ag(NH₃)₂]⁺，降低自由 Ag⁺ 浓度，使沉淀溶解平衡继续向溶解方向移动。这是两个平衡通过同一物种耦合的结果。',
    equation: 'AgCl(s) + 2NH₃ ⇌ [Ag(NH₃)₂]⁺ + Cl⁻',
    task: '改变游离氨浓度，比较自由 Ag⁺、配位个体和总溶解银的变化。',
    modelNote: '输入是“游离 NH₃ 平衡浓度”，不是初始总氨浓度；假定 AgCl 固体足量，仅含 Ag⁺ 与二氨合银两种溶解银物种。',
    defaults: { freeAmmonia: 0.1 },
    controls: [
      range('freeAmmonia', '游离 NH₃ 平衡浓度', 0, 1, 0.01, 'mol/L'),
    ],
    prediction: {
      prompt: '氨促进 AgCl 溶解的直接原因是什么？',
      options: ['氨把所有 Cl⁻ 移除', '形成配位个体并降低自由 Ag⁺', '氨使 Ksp 本身变大'], answer: 1,
      why: '配位反应消耗自由 Ag⁺，促使更多 AgCl 溶解；温度不变时 Ksp 不因加入氨而改变。',
    },
    lenses: lenses(
      '固体溶解、银离子与氨配位同时发生；粒子数量变化相互关联，而不是两段独立动画。',
      '耦合后总溶解银来自沉淀溶解和配位两个平衡的共同约束；Ksp 与 Kf 在温度不变时保持定值。',
      '模型只给平衡结果；真实溶解速度还受搅拌、颗粒大小和传质影响。',
    ),
  },
];

const LESSON_PRESENTATION = {
  'atom-ion': { visualMode: 'scene', lensKeys: ['micro'] },
  'molecule-geometry': { visualMode: 'scene', lensKeys: ['micro'] },
  'crystal-lattice': { visualMode: 'scene', lensKeys: ['micro'] },
  'solution-electrolyte': { visualMode: 'scene', lensKeys: ['micro'] },
  enthalpy: { visualMode: 'chart', lensKeys: ['thermo'] },
  'gibbs-energy': { visualMode: 'chart', lensKeys: ['thermo'] },
  'reaction-direction': { visualMode: 'chart', lensKeys: ['thermo'] },
  'reaction-rate': { visualMode: 'chart', lensKeys: ['micro', 'kinetics'] },
  catalysis: { visualMode: 'chart', lensKeys: ['kinetics', 'thermo'] },
  'dynamic-equilibrium': { visualMode: 'chart', lensKeys: ['micro', 'kinetics', 'thermo'] },
  'weak-acid': { visualMode: 'chart', lensKeys: ['micro', 'thermo'] },
  titration: { visualMode: 'chart', lensKeys: ['micro', 'thermo'] },
  buffer: { visualMode: 'chart', lensKeys: ['micro', 'thermo'] },
  precipitation: { visualMode: 'chart', lensKeys: ['micro', 'thermo'] },
  coordination: { visualMode: 'chart', lensKeys: ['micro', 'thermo'] },
  'redox-cell': { visualMode: 'scene', lensKeys: ['micro', 'thermo'] },
  'coupled-equilibria': { visualMode: 'chart', lensKeys: ['micro', 'thermo'] },
};

for (const lesson of EXTENDED_LESSONS) {
  LESSON_PRESENTATION[lesson.id] = {
    visualMode: lesson.visualMode,
    lensKeys: lesson.lensKeys,
  };
}

const ORIGINAL_LESSON_MAP = new Map(LESSON_CONTENT.map((lesson) => [lesson.id, lesson]));
const original = (ids) => ids.map((id) => ORIGINAL_LESSON_MAP.get(id));
// 课程顺序与教材章一致；每章内的小节按教材的讲述顺序排列。
const CHAPTER_LESSON_IDS = [
  ['mole-stoichiometry', 'limiting-reagent'],
  ['ideal-gas'],
  ['phase-equilibrium'],
  ['solution-electrolyte'],
  ['first-law', 'enthalpy', 'gibbs-energy'],
  ['reaction-direction'],
  ['reaction-rate', 'catalysis', 'dynamic-equilibrium'],
  ['weak-acid', 'titration', 'buffer'],
  ['precipitation'],
  ['redox-cell'],
  ['atom-ion', 'electron-configuration', 'periodic-trends'],
  ['chemical-bonding', 'molecule-geometry', 'intermolecular-forces'],
  ['crystal-lattice', 'crystal-cells'],
  ['coordination', 'coupled-equilibria'],
  ['hydrogen-s-block', 'carbon-nitrogen-oxygen', 'halogens-nonmetals', 'transition-metals'],
];
const ALL_LESSON_SOURCE = [...EXTENDED_LESSONS, ...LESSON_CONTENT];
const ALL_LESSON_CONTENT = CHAPTER_LESSON_IDS.flat().map((id) => {
  const lesson = ALL_LESSON_SOURCE.find((item) => item.id === id);
  if (!lesson) throw new Error(`找不到课程 ${id}`);
  return lesson;
});

// 合并版笔记按课程顺序与 CHAPTER_LESSON_IDS 一一对应。
const DOC_BY_ID = new Map(CHAPTER_LESSON_IDS.flat().map((id, index) => [id, MERGED_LESSONS[index]]));

export const LESSONS = ALL_LESSON_CONTENT.map((lesson) => {
  const doc = DOC_BY_ID.get(lesson.id);
  if (!doc) throw new Error(`合并版笔记缺少课程 ${lesson.id}`);
  return {
    ...lesson,
    ...LESSON_PRESENTATION[lesson.id],
    lenses: Object.fromEntries(LESSON_PRESENTATION[lesson.id].lensKeys.map((key) => [key, lesson.lenses[key]])),
    title: doc.title,
    question: doc.question,
    intro: doc.intro,
    sections: doc.sections.map((section, index) => ({ ...section, id: `s${index + 1}` })),
    example: doc.example,
    comprehensive: doc.comprehensive,
    pitfalls: doc.pitfalls,
    practice: getBank(lesson.id),
  };
});

export const LESSON_MAP = new Map(LESSONS.map((lesson) => [lesson.id, lesson]));
export const MODULE_MAP = new Map(MODULES.map((module) => [module.id, module]));

export function getLesson(id) {
  return LESSON_MAP.get(id) ?? LESSONS[0];
}

export function getPracticeQuestions(lesson, session = null) {
  if (!session?.questionIds?.length) return lesson.practice;

  const pool = new Map(lesson.practice.map((question) => [question.id, question]));
  return session.questionIds.map((id) => pool.get(id)).filter(Boolean).map((question) => {
    const order = session.optionOrders?.[question.id];
    if (!Array.isArray(order) || order.length !== question.options.length) return { ...question };
    return {
      ...question,
      options: order.map((index) => question.options[index]),
      answer: order.indexOf(question.answer),
      optionOrder: [...order],
    };
  });
}

