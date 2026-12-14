export const QUIZ = [
  {
    id: 'quiz-elements-01', type: 'choice',
    stem: '等质量的 Na、Mg、Al、Ca 分别与足量稀盐酸完全反应，产生 H₂ 由多到少的顺序为（课27）',
    options: ['Al＞Mg＞Ca＞Na', 'Na＞Ca＞Mg＞Al', 'Ca＞Na＞Mg＞Al', 'Mg＞Al＞Na＞Ca'], answer: 0,
    why: 'n(H₂)=zm/(2M)，每克产氢 z/(2M)：Al 3/54≈0.0556、Mg 2/48.6≈0.0412、Ca 2/80.2≈0.0249、Na 1/46≈0.0217 mol/g；失电子数多而摩尔质量小者每克产氢多，与金属活动顺序无关。',
  },
  {
    id: 'quiz-elements-02', type: 'multi',
    stem: '（多选，课27）关于焰色试验，下列说法正确的有',
    options: [
      '焰色是元素性质，钠盐与钾盐含相应离子即显对应颜色',
      '钾的紫色易被钠黄光掩盖，须透过蓝色钴玻璃观察',
      '焰色只能证明元素存在，不能区分 NaCl 与 Na₂CO₃',
      '焰色呈黄色证明样品为钠单质',
    ], answer: [0, 1, 2],
    why: '焰色源于外层电子受激跃迁 ΔE=hν=hc/λ，只与元素种类有关：含钠即黄、含钾即紫（钴玻璃滤黄光）；不给含量与价态，不能区分同元素化合物，更不能证明单质，末项错。',
  },
  {
    id: 'quiz-elements-03', type: 'numeric',
    stem: '钠与钙的混合物 0.172 g 与足量水完全反应，标准状况下得 H₂ 89.6 mL。取 M(Na)=23.0、M(Ca)=40.0 g/mol，求混合物中钠的质量（g）。（课27）',
    answer: { value: 0.092, tolerance: 0.02, unit: 'g' },
    why: '设 n(Na)=a、n(Ca)=b：23.0a+40.0b=0.172；电子守恒 0.5a+b=0.0896/22.4=4.00×10⁻³ mol。联立解得 a=4.00×10⁻³、b=2.00×10⁻³ mol，m(Na)=23.0×4.00×10⁻³=0.092 g。',
  },
  {
    id: 'quiz-elements-04', type: 'choice',
    stem: '0.030 mol CO₂ 通入含 0.050 mol OH⁻ 的溶液，反应完全后溶液中主要含碳物种为（课28）',
    options: ['CO₃²⁻ 0.020 mol 与 HCO₃⁻ 0.010 mol', 'CO₃²⁻ 0.030 mol', 'HCO₃⁻ 0.030 mol', 'CO₃²⁻ 0.010 mol 与 HCO₃⁻ 0.020 mol'], answer: 0,
    why: 'n(CO₂):n(OH⁻)=1:1.67 介于 1:2 与 1:1 之间两者共存：设 CO₃²⁻ a、HCO₃⁻ b，碳守恒 a+b=0.030、耗碱 2a+b=0.050，解得 a=0.020、b=0.010 mol；先比物质的量再定物种。',
  },
  {
    id: 'quiz-elements-05', type: 'numeric',
    stem: '0.100 mol H₂O₂ 完全歧化分解（2H₂O₂→2H₂O+O₂↑），求转移电子的物质的量（mol）。（课28）',
    answer: { value: 0.1, tolerance: 0.02, unit: 'mol' },
    why: '歧化中一半氧由 −1 降为 −2、一半升为 0：每 2 mol H₂O₂ 转移 2 mol 电子，即每 mol H₂O₂ 转移 1 mol 电子；0.100 mol 转移 0.100 mol，此时 n(O₂)=0.050 mol，勿与氧气量混淆。',
  },
  {
    id: 'quiz-elements-06', type: 'multi',
    stem: '（多选，课28）下列反应中属于氧化还原反应的有',
    options: [
      'N₂+3H₂⇌2NH₃',
      '2H₂O₂→2H₂O+O₂↑',
      'NH₃(g)+HCl(g)→NH₄Cl(s)',
      'CO₂+2OH⁻→CO₃²⁻+H₂O',
    ], answer: [0, 1],
    why: '合成氨中 N 0→−3、H 0→+1；H₂O₂ 分解中氧 −1 歧化为 0 与 −2，氧化态均变化。白烟反应各元素氧化态不变（N −3、H +1、Cl −1），CO₂ 与碱为质子转移，均非氧化还原。',
  },
  {
    id: 'quiz-elements-07', type: 'numeric',
    stem: '反应 Br₂+2I⁻→2Br⁻+I₂ 的 E⊖(cell)=0.53 V、n=2。若沉淀剂使自由 [Br⁻] 降为原来的 0.01 倍而其余浓度不变，求 E(cell)（V）。（课29）',
    answer: { value: 0.648, tolerance: 0.02, unit: 'V' },
    why: 'Q=[Br⁻]²[I₂]/([Br₂][I⁻]²) 变为原来 1×10⁻⁴ 倍：E=E⊖−(0.05916/2)lgQ，ΔE=−(0.05916/2)×(−4)=+0.118 V，E=0.53+0.118≈0.648 V；E⊖ 不随浓度改变仍为 0.53 V。',
  },
  {
    id: 'quiz-elements-08', type: 'multi',
    stem: '（多选，课29）关于氯的含氧酸，下列说法正确的有',
    options: [
      '酸性 HClO＜HClO₂＜HClO₃＜HClO₄，随非羟基氧增多而增强',
      '酸性介质中 HClO 的氧化性强于 ClO₄⁻',
      '碱性介质中 Cl₂ 歧化为 Cl⁻ 与 ClO⁻ 自发（E⊖(cell)=1.36−0.40=0.96 V）',
      '酸性越强氧化性越强，故 HClO₄ 氧化性最强',
    ], answer: [0, 1, 2],
    why: '非羟基氧 0、1、2、3 个使酸性递增；氧化性看电势：HClO/Cl₂ 1.61 V＞ClO₄⁻/ClO₃⁻ 1.19 V，低价态反而强；碱中歧化 E⊖(cell)=0.96 V＞0 自发。酸性与氧化性是两套判据，末项互推错误。',
  },
  {
    id: 'quiz-elements-09', type: 'choice',
    stem: '下列物种的颜色来源于电荷转移跃迁而非 d-d 跃迁的是（课30）',
    options: ['MnO₄⁻ 的紫色', '[Cu(H₂O)₆]²⁺ 的蓝色', '[Fe(H₂O)₆]³⁺ 的黄棕色', '[Cu(NH₃)₄]²⁺ 的深蓝色'], answer: 0,
    why: 'MnO₄⁻ 中 Mn(+7) 为 3d⁰，d 轨道全空无 d-d 跃迁，紫色来自配体到金属的电荷转移；其余三者中心离子 d 轨道部分填充（d⁹、d⁵、d⁹），颜色源于分裂能级间的 d-d 跃迁。',
  },
  {
    id: 'quiz-elements-10', type: 'numeric',
    stem: 'β₄([Cu(NH₃)₄]²⁺)=2.1×10¹³，平衡游离 [NH₃]=0.010 mol/L，只考虑 Cu²⁺ 与 [Cu(NH₃)₄]²⁺ 两种铜物种。求自由铜分数 [Cu²⁺]/C(Cu)。（课30）',
    answer: { value: 4.8e-6, tolerance: 0.05, unit: '' },
    why: 'β₄[L]⁴=2.1×10¹³×(0.010)⁴=2.1×10⁵；自由分数=1/(1+β₄[L]⁴)=1/(1+2.1×10⁵)≈4.8×10⁻⁶；计入中间级（β₃[L]³≈1.0×10⁵）后约 3×10⁻⁶，同数量级，铜几乎全部配位但自由离子非零。',
  },
];
