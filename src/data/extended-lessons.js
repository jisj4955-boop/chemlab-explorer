import { FOUNDATION_LESSONS } from './extended-foundations.js';
import { PHASE_LESSONS } from './extended-phase.js';
import { STRUCTURE_LESSONS } from './extended-structure.js';
import { ELEMENT_LESSONS } from './extended-elements.js';

export const EXTENDED_LESSONS = [...FOUNDATION_LESSONS, ...PHASE_LESSONS, ...STRUCTURE_LESSONS, ...ELEMENT_LESSONS];

// 课程分组与《普通化学原理》（第 4 版）的章一致：index 是教材章号，顺序也是教材顺序。
// 十五章均设知识学习、章末小测与一个跨节使用的综合实验。
export const COURSE_MODULES = [
  {
    id: 'stoichiometry', index: '01', title: '绪论', english: 'INTRODUCTION', icon: 'book',
    subtitle: '化学计量与有效数字',
    description: '用物质的量、反应进度和限量试剂把化学反应写成可以计算的关系。',
    accent: '#278f84', lab: 'stoichiometry',
  },
  {
    id: 'gases', index: '02', title: '气体', english: 'GASES', icon: 'flask',
    subtitle: '状态方程、分压与实际气体',
    description: '用理想气体方程处理压力、体积、温度和分压，并说明实际气体偏离理想模型时的修正。',
    accent: '#2a9d8f', lab: 'gases',
  },
  {
    id: 'phase', index: '03', title: '相变·液态', english: 'PHASE CHANGES & LIQUIDS', icon: 'flask',
    subtitle: '表面张力、蒸气压与相平衡',
    description: '从毛细上升和气液平衡出发，测量蒸气压与汽化焓，并用减压沸腾、过冷凝固和相图辨析相变条件。',
    accent: '#438ea6', lab: 'phase',
  },
  {
    id: 'solutions', index: '04', title: '溶液', english: 'SOLUTIONS', icon: 'flask',
    subtitle: '浓度、溶解度与电解质',
    description: '分清各种浓度表示法，理解溶解平衡、电离平衡和电导测量怎样互相印证。',
    accent: '#3f8fbf', lab: 'solutions',
  },
  {
    id: 'thermo', index: '05', title: '化学热力学', english: 'THERMODYNAMICS', icon: 'energy',
    subtitle: '焓、熵与 Gibbs 自由能',
    description: '从第一定律、焓变和熵到自由能，区分状态与路径，并判断反应的方向和限度。',
    accent: '#d47443', lab: 'thermo',
  },
  {
    id: 'equilibrium', index: '06', title: '化学平衡', english: 'CHEMICAL EQUILIBRIUM', icon: 'equilibrium',
    subtitle: '平衡常数与平衡的移动',
    description: '用平衡常数和反应商判断反应进行到哪一步，以及浓度、压力、温度怎样移动平衡。',
    accent: '#c9823f', lab: 'equilibrium',
  },
  {
    id: 'kinetics', index: '07', title: '化学反应速率', english: 'REACTION KINETICS', icon: 'kinetics',
    subtitle: '速率、活化能与催化',
    description: '把浓度、温度、活化能和催化剂放进同一个可以检验的框架，并说明反应机理。',
    accent: '#a8780b', lab: 'kinetics',
  },
  {
    id: 'acids', index: '08', title: '酸碱平衡', english: 'ACID–BASE EQUILIBRIA', icon: 'equilibrium',
    subtitle: '电离、缓冲与滴定',
    description: '从弱酸电离和缓冲溶液到滴定曲线，用同一套电离平衡计算溶液的酸度。',
    accent: '#5f8fc9', lab: 'acids',
  },
  {
    id: 'precipitation', index: '09', title: '沉淀溶解平衡', english: 'SOLUBILITY EQUILIBRIUM', icon: 'flask',
    subtitle: '溶度积与分步沉淀',
    description: '用溶度积判断沉淀的生成、溶解和转化，并利用溶解度差别分离离子。',
    accent: '#4f8fa8', lab: 'precipitation',
  },
  {
    id: 'redox', index: '10', title: '氧化还原·电化学', english: 'REDOX & ELECTROCHEMISTRY', icon: 'energy',
    subtitle: '电极电势与电池',
    description: '用电极电势衡量氧化还原能力，把自发反应组成电池，并讨论电解和化学电源。',
    accent: '#7d74c4', lab: 'redox',
  },
  {
    id: 'atomic-structure', index: '11', title: '原子结构', english: 'ATOMIC STRUCTURE', icon: 'atom',
    subtitle: '电子排布与周期律',
    description: '从氢原子模型到多电子原子的排布，用屏蔽和有效核电荷解释周期性变化。',
    accent: '#168b7d', lab: 'atomic-structure',
  },
  {
    id: 'bonding', index: '12', title: '化学键与分子结构', english: 'CHEMICAL BONDING', icon: 'atom',
    subtitle: '共价键、构型与分子间作用力',
    description: '连接 Lewis 结构、价键理论、分子构型、极性和分子间作用力，并用到溶解性上。',
    accent: '#2f7f6f', lab: 'bonding',
  },
  {
    id: 'crystals', index: '13', title: '晶体与晶体结构', english: 'CRYSTALS', icon: 'atom',
    subtitle: '晶胞、堆积与晶体类型',
    description: '从晶胞参数和圆球堆积到四类晶体，用计数和密度数据反推晶体结构。',
    accent: '#3c8f5a', lab: 'crystals',
  },
  {
    id: 'coordination', index: '14', title: '配位化合物', english: 'COORDINATION COMPOUNDS', icon: 'equilibrium',
    subtitle: '构型、成键与配位平衡',
    description: '说明配合物的异构、价键理论和晶体场理论，并计算配位平衡与其他平衡的耦合。',
    accent: '#6479ce', lab: 'coordination',
  },
  {
    id: 'elements', index: '15', title: '元素化学', english: 'ELEMENT CHEMISTRY', icon: 'atom',
    subtitle: '结构—性质—反应—现象—检验',
    description: '用周期律、热力学、动力学和平衡组织主族与过渡金属的代表反应，不做百科卡片。',
    accent: '#8874b8', lab: 'elements',
  },
];
