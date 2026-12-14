/**
 * 终极考题题库 A 组：第 01–05 章（绪论与化学计量、气体、溶液、化学热力学、化学平衡）。
 * 难度与出题风格仿北京大学《普通化学》课堂测验真卷，限时自动判分用。
 * 题型：single 单选 / multi 多选 / number 数值填空 / order 排序 / calc 计算大题（多小问）。
 * 所有数值答案均经 node 实际演算核对，explanation 含推导过程。
 */
export const FINAL_EXAM_BANK_A = [
  // ─────────────────────────── 单选（9 题） ───────────────────────────
  {
    id: 'fea-s1', chapter: '01', type: 'single',
    prompt: '称量记录 0.01010 g，该数值含有的有效数字位数为',
    options: ['2 位', '3 位', '4 位', '5 位'],
    answer: 2,
    explanation: '前导零只起定位作用、不计入有效数字；从小数点后第一个非零数字起 1、0、1、0 共 4 位，末尾的 0 位于小数点后必须计入，故为 4 位有效数字。',
    points: 3,
  },
  {
    id: 'fea-s2', chapter: '01', type: 'single',
    prompt: '用标准 NaOH 溶液滴定未知浓度盐酸，若碱式滴定管尖嘴在滴定前留有气泡、滴定结束后气泡消失，则测得的盐酸浓度',
    options: ['偏高', '偏低', '无影响', '偏高或偏低取决于气泡大小'],
    answer: 0,
    explanation: '气泡排出后占据的体积被计入读数，使 V(NaOH) 读数偏大；按 c(HCl)=c(NaOH)·V(NaOH)/V(HCl)，分子偏大则结果偏高。系统误差方向判断的关键是"读数体积大于实际反应体积"。',
    points: 3,
  },
  {
    id: 'fea-s3', chapter: '02', type: 'single',
    prompt: '在相同温度和压强下，下列气体偏离理想气体行为最显著的是',
    options: ['H₂', 'N₂', 'CO₂', 'NH₃'],
    answer: 3,
    explanation: '偏离程度取决于分子间引力与分子自身体积：NH₃ 为强极性分子且能形成氢键，分子间作用力最大、最易液化，偏离最显著（其范德华常数 a 最大）；H₂、N₂ 为非极性小分子，偏离最小；CO₂ 分子量大但为非极性分子，偏离小于 NH₃。',
    points: 3,
  },
  {
    id: 'fea-s4', chapter: '02', type: 'single',
    prompt: '理想气体混合物中，某组分 B 的分压 p(B) 等于',
    options: ['总压乘以 B 的摩尔分数', '总压乘以 B 的质量分数', 'B 单独存在时的压强与总压之比', '总压除以 B 的物质的量'],
    answer: 0,
    explanation: '道尔顿分压定律：p(B)=y(B)·p(总)，y(B) 为 B 的摩尔分数；分压与质量分数、物质的量均无上述其他关系。',
    points: 3,
  },
  {
    id: 'fea-s5', chapter: '03', type: 'single',
    prompt: '下列水溶液的质量摩尔浓度均为 0.10 mol·kg⁻¹，其中凝固点最低的是',
    options: ['葡萄糖溶液', 'NaCl 溶液', 'CaCl₂ 溶液', '蔗糖溶液'],
    answer: 2,
    explanation: '依数性取决于溶质粒子总浓度：葡萄糖、蔗糖不解离（i≈1），NaCl i≈2，CaCl₂ i≈3；CaCl₂ 溶液粒子浓度最大，凝固点降低最多，即凝固点最低。',
    points: 3,
  },
  {
    id: 'fea-s6', chapter: '03', type: 'single',
    prompt: '欲配制 pH≈4.7 的缓冲溶液，应选用的缓冲对是（HAc 的 pKa=4.75，H₂CO₃ 的 pKa₁=6.37，NH₃·H₂O 的 pKb=4.75）',
    options: ['HAc–NaAc', 'NaHCO₃–Na₂CO₃', 'NH₃·H₂O–NH₄Cl', 'NaOH–NaAc'],
    answer: 0,
    explanation: '缓冲对有效缓冲范围为 pKa±1，所需 pH≈4.7 与 HAc 的 pKa=4.75 最接近，选 HAc–NaAc；NaHCO₃–Na₂CO₃ 对应 pKa₂≈10 附近、NH₃–NH₄⁺ 对应 pKa=9.25（14−4.75），均远离 4.7；NaOH–NaAc 不构成共轭酸碱缓冲对。',
    points: 3,
  },
  {
    id: 'fea-s7', chapter: '04', type: 'single',
    prompt: '关于焓（H=U+pV），下列说法正确的是',
    options: ['焓是状态函数，其增量只取决于始态和终态', '焓就是体系与环境交换的热量', '任何过程中 ΔH 都等于 qp', '焓有明确的物理意义，即体系含有的热'],
    answer: 0,
    explanation: 'H 由状态函数 U、p、V 组合而成，是状态函数，ΔH 只取决于始末态；仅在恒压且只做体积功时 qp=ΔH，B、C 均把焓变与反应热无条件等同，错误；焓是人为定义的组合函数，并无"体系含热"的直观物理意义，D 错误。',
    points: 3,
  },
  {
    id: 'fea-s8', chapter: '04', type: 'single',
    prompt: '298 K 时下列单质中，标准摩尔生成焓 ΔfHm⊖ 和标准摩尔熵 Sm⊖ 都等于零的是',
    options: ['不存在这样的单质', 'O₂(g)', 'C(石墨)', 'Br₂(l)'],
    answer: 0,
    explanation: '规定稳定单质的 ΔfHm⊖=0，如 O₂(g)、C(石墨)、Br₂(l) 皆是；但热力学第三定律规定完美晶体在 0 K 时熵为零，任何物质在 298 K 的 Sm⊖>0，稳定单质熵不为零。故两者同时为零的单质不存在。',
    points: 3,
  },
  {
    id: 'fea-s9', chapter: '05', type: 'single',
    prompt: '对已达平衡的可逆反应 N₂(g)+3H₂(g) ⇌ 2NH₃(g)，恒温下加入催化剂，下列说法正确的是',
    options: ['正、逆反应速率同等程度增大，平衡不移动', '平衡向正反应方向移动，NH₃ 产率提高', '平衡向逆反应方向移动', '标准平衡常数 K⊖ 增大'],
    answer: 0,
    explanation: '催化剂等倍数降低正、逆反应活化能，使正逆速率同增，只缩短到达平衡的时间，不改变平衡组成；K⊖ 只与温度有关，恒温加催化剂 K⊖ 不变，B、C、D 均错。',
    points: 3,
  },

  // ─────────────────────────── 多选（5 题） ───────────────────────────
  {
    id: 'fea-m1', chapter: '04', type: 'multi',
    prompt: '以下关于化学热力学的说法中，正确的有',
    options: [
      '恒温恒压且只做体积功时，ΔrGm<0 的反应能自发进行',
      '化学反应的焓变在数值上一定等于该反应的反应热',
      '温度对 ΔH 的影响较小，但对 ΔG 的影响却比较大',
      '已知各物质的标准生成焓和标准熵数据，可以计算反应的标准摩尔生成自由能变',
    ],
    answer: [0, 2, 3],
    explanation: 'A 正确：恒温恒压只做体积功时 ΔG 是自发方向的判据。B 错误：只有恒压（只做体积功）过程的反应热 qp=ΔH，恒容过程 qv=ΔU，焓变并非与任何反应热都相等。C 正确：由基尔霍夫定律 ΔH 随温度变化很小，而 ΔG=ΔH−TΔS 中 T 直接进入，温度影响显著。D 正确：ΔrGm⊖=ΔrHm⊖−TΔrSm⊖，ΔrHm⊖ 由标准生成焓、ΔrSm⊖ 由标准熵求出。',
    points: 4,
  },
  {
    id: 'fea-m2', chapter: '02', type: 'multi',
    prompt: '下列关于理想气体与实际气体的说法中，正确的有',
    options: [
      '理想气体的分子间无相互作用力，分子本身不占体积',
      '高温低压条件下，实际气体的行为更接近理想气体',
      '实际气体在任何温度和压强下都严格服从 pV=nRT',
      '范德华方程对压强和体积分别引入修正项，以描述实际气体',
    ],
    answer: [0, 1, 3],
    explanation: 'A 正确：这是理想气体的两个基本假设。B 正确：高温使分子动能远大于引力势能、低压使分子间距大、自身体积可忽略。C 错误：实际气体只在高温低压近似服从 pV=nRT，低温高压显著偏离。D 正确：范德华方程 (p+an²/V²)(V−nb)=nRT 分别修正分子间引力与分子体积。',
    points: 4,
  },
  {
    id: 'fea-m3', chapter: '03', type: 'multi',
    prompt: '关于稀溶液的依数性，下列说法正确的有',
    options: [
      '难挥发非电解质稀溶液的依数性只取决于溶质粒子数目，与溶质本性无关',
      '相同质量摩尔浓度的 NaCl 溶液与葡萄糖溶液相比，前者沸点升高约为后者 2 倍',
      '渗透压的大小只取决于溶质的种类，与温度无关',
      '凝固点降低的微观原因是溶质使溶剂蒸气压下降，固液平衡需在更低温度建立',
    ],
    answer: [0, 1, 3],
    explanation: 'A 正确：蒸气压下降、沸点升高、凝固点降低、渗透压统称依数性，本质是粒子数效应。B 正确：NaCl 近似完全解离 i≈2，ΔTb=i·Kb·b 约为葡萄糖（i=1）的 2 倍。C 错误：π=icRT，与浓度和温度均有关、与溶质种类无关，恰好说反。D 正确：蒸气压下降使溶液蒸气压曲线与冰线交点移向低温。',
    points: 4,
  },
  {
    id: 'fea-m4', chapter: '01', type: 'multi',
    prompt: '下列关于化学计量与有效数字的说法中，正确的有',
    options: [
      '限量试剂是完全消耗、决定理论产量上限的试剂',
      '0.005030 有 4 位有效数字',
      '理论产量可以超过按限量试剂计算出的最大值',
      '滴定管读数应估读至 0.01 mL',
    ],
    answer: [0, 1, 3],
    explanation: 'A 正确：限量试剂耗尽后反应停止，理论产量由它决定。B 正确：前导零不计，5、0、3、0 共 4 位，末尾零在小数点后须计入。C 错误：理论产量是按限量试剂化学计量关系算出的最大值，实际产量只能小于或（理想情况下）等于它。D 正确：滴定管最小分度 0.1 mL，应估读到下一位 0.01 mL。',
    points: 4,
  },
  {
    id: 'fea-m5', chapter: '05', type: 'multi',
    prompt: '关于化学平衡，下列说法正确的有',
    options: [
      '催化剂同等程度加快正、逆反应速率，不改变平衡组成',
      '升高温度，化学平衡向吸热反应方向移动',
      '增大压强，平衡一定向气体分子数减少的方向移动',
      '标准平衡常数 K⊖ 只与温度有关，与浓度和总压无关',
    ],
    answer: [0, 1, 3],
    explanation: 'A 正确：催化剂不改 ΔG，平衡位置不变。B 正确：范特霍夫方程表明升温使 K⊖ 增大（吸热反应），平衡吸热方向移动。C 错误："一定"过于绝对：仅当 Δν(g)≠0 时改变压强才移动平衡；若 Δν(g)=0（如 H₂+I₂⇌2HI），等温压缩平衡不移动。D 正确：K⊖ 只是温度的函数，浓度、总压改变的是反应商 Q 与平衡组成而非 K⊖。',
    points: 4,
  },

  // ─────────────────────────── 数值填空（9 题） ───────────────────────────
  {
    id: 'fea-n1', chapter: '04', type: 'number',
    prompt: '室温下测得某反应在等容过程吸热 37.5 kJ·mol⁻¹、等压过程吸热 26.8 kJ·mol⁻¹（只做体积功）。该反应的焓变 ΔrHm 为',
    unit: 'kJ·mol⁻¹', answer: 26.8, tolerance: 0.02,
    explanation: '焓是状态函数，ΔH 只由反应始末态决定。等容热 qv=ΔU=37.5 kJ·mol⁻¹；恒压且只做体积功时 qp=ΔH，故 ΔrHm=26.8 kJ·mol⁻¹。本题反应 ΔH<ΔU，说明 Δ(pV)<0，气体分子数减少、体系被压缩。',
    points: 3,
  },
  {
    id: 'fea-n2', chapter: '04', type: 'number',
    prompt: '接上题（fea-n1 数据：等容吸热 37.5 kJ·mol⁻¹，等压吸热 26.8 kJ·mol⁻¹，只做体积功）。该反应等压过程的体积功 W 为（按 ΔU=q+W、环境对体系做功为正的约定）',
    unit: 'kJ·mol⁻¹', answer: 10.7, tolerance: 0.02,
    explanation: 'ΔU 是状态函数增量，两过程相同：ΔU=37.5 kJ·mol⁻¹。等压过程 ΔU=qp+W，故 W=ΔU−ΔH=37.5−26.8=+10.7 kJ·mol⁻¹。又 W=−pΔV=−(ΔH−ΔU)，W>0 表示环境对体系做功，反应中气体体积缩小（Δn(g)<0）。',
    points: 3,
  },
  {
    id: 'fea-n3', chapter: '04', type: 'number',
    prompt: '已知某分解反应 ΔrHm⊖=+178.0 kJ·mol⁻¹、ΔrSm⊖=+160.0 J·mol⁻¹·K⁻¹，且两者随温度变化可忽略。标准态下该反应能自发进行的最低温度约为',
    unit: 'K', answer: 1112.5, tolerance: 0.02,
    explanation: '自发条件 ΔrGm⊖=ΔrHm⊖−TΔrSm⊖<0。ΔH>0、ΔS>0 时为高温自发，转变温度 T=ΔrHm⊖/ΔrSm⊖=178000/160.0=1112.5 K；T 高于此值反应自发，故最低温度约 1112.5 K（约 839 ℃）。',
    points: 3,
  },
  {
    id: 'fea-n4', chapter: '02', type: 'number',
    prompt: '排水集气法在 25 ℃、大气压 99.0 kPa 下收集某难溶气体 500 mL，25 ℃ 水的饱和蒸气压为 3.17 kPa。该干燥气体换算到标准状况（0 ℃、100 kPa）下的体积为',
    unit: 'mL', answer: 439, tolerance: 0.02,
    explanation: '干气分压 p₁=99.0−3.17=95.83 kPa，V₁=500 mL，T₁=298.15 K；标准状况 p₂=100 kPa，T₂=273.15 K。由 p₁V₁/T₁=p₂V₂/T₂ 得 V₂=p₁V₁T₂/(T₁p₂)=95.83×500×273.15/(298.15×100)=439 mL。若不扣除水蒸气压会得 453 mL，偏大约 3%。',
    points: 3,
  },
  {
    id: 'fea-n5', chapter: '02', type: 'number',
    prompt: '水的摩尔蒸发焓 ΔvapHm=40.7 kJ·mol⁻¹（视为常数），正常沸点 100 ℃（对应 101.325 kPa），R=8.314 J·mol⁻¹·K⁻¹。用克劳修斯–克拉佩龙方程计算锅内压强达 200 kPa 时水的沸点为',
    unit: '℃', answer: 120.4, tolerance: 0.02,
    explanation: 'ln(p₂/p₁)=−(ΔvapHm/R)(1/T₂−1/T₁)。ln(200/101.325)=0.6800，ΔvapHm/R=40700/8.314=4895 K，故 1/T₂=1/373.15−0.6800/4895=2.680×10⁻³−1.389×10⁻⁴=2.541×10⁻³ K⁻¹，T₂=393.5 K=120.4 ℃。这就是高压锅提高沸点、加快烹煮的原理。',
    points: 3,
  },
  {
    id: 'fea-n6', chapter: '03', type: 'number',
    prompt: '计算 0.10 mol·L⁻¹ HAc 溶液的 pH（HAc 的 Ka=1.8×10⁻⁵，用近似式 [H⁺]=√(Ka·c)）',
    unit: '', answer: 2.87, tolerance: 0.02,
    explanation: 'c/Ka=0.10/(1.8×10⁻⁵)≈5.6×10³≫400，可用最简式：[H⁺]=√(Ka·c)=√(1.8×10⁻⁵×0.10)=√(1.8×10⁻⁶)=1.34×10⁻³ mol·L⁻¹，pH=−lg(1.34×10⁻³)=2.87。',
    points: 3,
  },
  {
    id: 'fea-n7', chapter: '03', type: 'number',
    prompt: '将 3.00 g 某非电解质溶于 200 g 水中，测得溶液凝固点降低 0.279 K（水的 Kf=1.86 K·kg·mol⁻¹）。该溶质的摩尔质量为',
    unit: 'g·mol⁻¹', answer: 100, tolerance: 0.02,
    explanation: '由 ΔTf=Kf·b 得 b=0.279/1.86=0.150 mol·kg⁻¹；溶质物质的量 n=b×m(水)=0.150×0.200=0.0300 mol；M=3.00/0.0300=100 g·mol⁻¹。凝固点降低法是测定未知物摩尔质量的经典依数性方法。',
    points: 3,
  },
  {
    id: 'fea-n8', chapter: '05', type: 'number',
    prompt: '某反应 298 K 时 ΔrGm⊖=−10.0 kJ·mol⁻¹（R=8.314 J·mol⁻¹·K⁻¹）。其标准平衡常数 K⊖ 为',
    unit: '', answer: 56.5, tolerance: 0.02,
    explanation: '由 ΔrGm⊖=−RT·lnK⊖ 得 lnK⊖=−ΔrGm⊖/(RT)=10000/(8.314×298)=4.036，K⊖=e^4.036=56.5。注意单位换算：ΔG 用 J·mol⁻¹ 代入；若误用 kJ 会得 e^4036 的荒谬结果。',
    points: 3,
  },
  {
    id: 'fea-n9', chapter: '01', type: 'number',
    prompt: '用 0.2000 mol·L⁻¹ NaOH 标准溶液滴定 25.00 mL 未知浓度盐酸，终点消耗 NaOH 22.50 mL。盐酸的浓度为',
    unit: 'mol·L⁻¹', answer: 0.180, tolerance: 0.02,
    explanation: 'HCl+NaOH→NaCl+H₂O 按 1:1 计量，c(HCl)=c(NaOH)·V(NaOH)/V(HCl)=0.2000×22.50/25.00=0.1800 mol·L⁻¹。按乘除运算规则保留 4 位有效数字。',
    points: 3,
  },

  // ─────────────────────────── 排序（4 题） ───────────────────────────
  {
    id: 'fea-o1', chapter: '02', type: 'order',
    prompt: '相同温度下，下列理想气体分子的平均速率（方均根速率）由大到小的顺序是（摩尔质量/g·mol⁻¹：H₂ 2.0、N₂ 28.0、O₂ 32.0、CO₂ 44.0）',
    items: ['O₂', 'H₂', 'CO₂', 'N₂'],
    answer: [1, 3, 0, 2],
    explanation: '方均根速率 u=√(3RT/M)，同温下 u∝1/√M，摩尔质量越小速率越大。M：H₂(2.0)<N₂(28.0)<O₂(32.0)<CO₂(44.0)，故速率 H₂>N₂>O₂>CO₂，对应 items 下标 [1,3,0,2]。',
    points: 4,
  },
  {
    id: 'fea-o2', chapter: '03', type: 'order',
    prompt: '浓度均为 0.10 mol·kg⁻¹ 的下列稀溶液（设强电解质完全解离），凝固点由高到低的顺序是',
    items: ['CaCl₂ 溶液', '葡萄糖溶液', 'AlCl₃ 溶液', 'NaCl 溶液'],
    answer: [1, 3, 0, 2],
    explanation: 'ΔTf=Kf·i·b，粒子总浓度越大凝固点越低。粒子浓度：葡萄糖 0.10(i=1)<NaCl 0.20(i=2)<CaCl₂ 0.30(i=3)<AlCl₃ 0.40(i=4)。凝固点由高到低即粒子数由少到多：葡萄糖>NaCl>CaCl₂>AlCl₃，对应下标 [1,3,0,2]。',
    points: 4,
  },
  {
    id: 'fea-o3', chapter: '04', type: 'order',
    prompt: '298 K 时下列物质的标准摩尔熵 Sm⊖ 由大到小的顺序是',
    items: ['H₂O(g)', 'H₂O(l)', 'H₂O(s)', 'CO₂(g)'],
    answer: [3, 0, 1, 2],
    explanation: '熵反映微观混乱度：气态≫液态>固态，故先分物态。CO₂(g) 分子含 3 个原子、摩尔质量大，Sm⊖=213.8 J·mol⁻¹·K⁻¹，高于 H₂O(g) 的 188.8；同物质三态中 H₂O(l)(69.9)>H₂O(s)(45.0，冰的氢键有序结构)。顺序：CO₂(g)>H₂O(g)>H₂O(l)>H₂O(s)，对应下标 [3,0,1,2]。',
    points: 4,
  },
  {
    id: 'fea-o4', chapter: '05', type: 'order',
    prompt: '浓度均为 0.10 mol·L⁻¹ 的下列溶液，pH 由大到小的顺序是（NH₃·H₂O 的 Kb=1.8×10⁻⁵）',
    items: ['NaOH', 'NaCl', 'HCl', 'NH₃·H₂O'],
    answer: [0, 3, 1, 2],
    explanation: 'NaOH 强碱完全解离，[OH⁻]=0.10，pH=13.00；NH₃·H₂O 弱碱，[OH⁻]=√(Kb·c)=√(1.8×10⁻⁶)=1.34×10⁻³，pH≈11.13；NaCl 强酸强碱盐不水解，pH=7.00；HCl 强酸，pH=1.00。由大到小：NaOH>NH₃·H₂O>NaCl>HCl，对应下标 [0,3,1,2]。',
    points: 4,
  },

  // ─────────────────────────── 计算大题（5 题） ───────────────────────────
  {
    id: 'fea-c1', chapter: '05', type: 'calc',
    prompt: '二氧化氮二聚反应 N₂O₄(g) ⇌ 2NO₂(g)。已知 298 K 数据：ΔfHm⊖(N₂O₄,g)=+9.16 kJ·mol⁻¹，ΔfHm⊖(NO₂,g)=+33.18 kJ·mol⁻¹，Sm⊖(N₂O₄,g)=304.29 J·mol⁻¹·K⁻¹，Sm⊖(NO₂,g)=240.06 J·mol⁻¹·K⁻¹；R=8.314 J·mol⁻¹·K⁻¹，p⊖=100 kPa，设 ΔrHm⊖ 与 ΔrSm⊖ 不随温度变化。',
    parts: [
      {
        id: 'fea-c1-p1', label: '(1) 计算 298 K 时反应的标准摩尔焓变 ΔrHm⊖',
        unit: 'kJ·mol⁻¹', answer: 57.2, tolerance: 0.02,
        explanation: 'ΔrHm⊖=Σν·ΔfHm⊖(产物)−Σν·ΔfHm⊖(反应物)=2×33.18−1×9.16=66.36−9.16=+57.20 kJ·mol⁻¹。强吸热，说明升温有利于 NO₂ 生成。',
        points: 5,
      },
      {
        id: 'fea-c1-p2', label: '(2) 计算 298 K 时反应的标准摩尔熵变 ΔrSm⊖',
        unit: 'J·mol⁻¹·K⁻¹', answer: 175.83, tolerance: 0.02,
        explanation: 'ΔrSm⊖=Σν·Sm⊖(产物)−Σν·Sm⊖(反应物)=2×240.06−304.29=480.12−304.29=+175.83 J·mol⁻¹·K⁻¹。1 mol 气体变 2 mol 气体，混乱度大增，ΔS 显著为正。注意熵变用单质标准熵计算，不能用"生成"。',
        points: 5,
      },
      {
        id: 'fea-c1-p3', label: '(3) 计算 350 K 时反应的标准平衡常数 K⊖',
        unit: '', answer: 4.44, tolerance: 0.02,
        explanation: 'ΔrGm⊖(350)=ΔrHm⊖−TΔrSm⊖=57200−350×175.83=57200−61540.5=−4340.5 J·mol⁻¹。lnK⊖=−ΔrGm⊖/(RT)=4340.5/(8.314×350)=1.4916，K⊖=e^1.4916=4.44。对比 298 K：ΔrGm⊖=57200−298×175.83=+4803 J·mol⁻¹，K⊖(298)=e^(−4803/2478)=0.144；升温使吸热反应 K⊖ 增大近 30 倍。',
        points: 5,
      },
    ],
  },
  {
    id: 'fea-c2', chapter: '03', type: 'calc',
    prompt: '室温下 CO₂ 饱和水溶液中 H₂CO₃ 总浓度约 0.040 mol·L⁻¹。已知 25 ℃：H₂CO₃ 的 Ka₁=4.3×10⁻⁷、Ka₂=5.6×10⁻¹¹，CaCO₃ 的 Ksp=3.4×10⁻⁹。向该饱和碳酸水溶液中滴加 CaCl₂ 溶液，设混合后 c(Ca²⁺)=0.010 mol·L⁻¹、溶液体积变化忽略。',
    parts: [
      {
        id: 'fea-c2-p1', label: '(1) 计算该饱和碳酸水溶液的 pH',
        unit: '', answer: 3.88, tolerance: 0.02,
        explanation: 'Ka₂≪Ka₁，二级解离对 [H⁺] 贡献可忽略，按一元弱酸处理：c/Ka₁≫400，[H⁺]=√(Ka₁·c)=√(4.3×10⁻⁷×0.040)=√(1.72×10⁻⁸)=1.31×10⁻⁴ mol·L⁻¹，pH=−lg(1.31×10⁻⁴)=3.88。',
        points: 5,
      },
      {
        id: 'fea-c2-p2', label: '(2) 计算溶液中 CO₃²⁻ 的平衡浓度',
        unit: 'mol·L⁻¹', answer: 5.6e-11, tolerance: 0.02,
        explanation: '二级解离 HCO₃⁻ ⇌ H⁺+CO₃²⁻ 的平衡常数 Ka₂=[H⁺][CO₃²⁻]/[HCO₃⁻]，故 [CO₃²⁻]=Ka₂·[HCO₃⁻]/[H⁺]。由一级解离 [H⁺]≈[HCO₃⁻]=1.31×10⁻⁴，两者约去得 [CO₃²⁻]≈Ka₂=5.6×10⁻¹¹ mol·L⁻¹。这是多元弱酸的重要结论：二元酸根浓度近似等于 Ka₂。',
        points: 5,
      },
      {
        id: 'fea-c2-p3', label: '(3) 计算离子积 Q 并判断能否生成 CaCO₃ 沉淀（本空填 Q 的数值，单位 mol²·L⁻²）',
        unit: 'mol²·L⁻²', answer: 5.6e-13, tolerance: 0.02,
        explanation: 'Q=c(Ca²⁺)·c(CO₃²⁻)=0.010×5.6×10⁻¹¹=5.6×10⁻¹³。Q=5.6×10⁻¹³<Ksp=3.4×10⁻⁹，故不能生成 CaCO₃ 沉淀。这就是碳酸水（溶有 CO₂ 的酸性溶液）中钙离子可稳定存在的原因；若溶液碱性增强使 [CO₃²⁻] 上升，Q 超过 Ksp 才会结垢。',
        points: 5,
      },
    ],
  },
  {
    id: 'fea-c3', chapter: '02', type: 'calc',
    prompt: '一密闭容器中充入 0.500 mol N₂ 和 0.300 mol O₂，恒温 300 K 时测得混合气体总压为 120.0 kPa。R=8.314 J·mol⁻¹·K⁻¹；摩尔质量：N₂ 28.02 g·mol⁻¹、O₂ 32.00 g·mol⁻¹。设气体为理想气体。',
    parts: [
      {
        id: 'fea-c3-p1', label: '(1) 计算 N₂ 的分压',
        unit: 'kPa', answer: 75.0, tolerance: 0.02,
        explanation: '总物质的量 n=0.500+0.300=0.800 mol，y(N₂)=0.500/0.800=0.625。道尔顿分压定律 p(N₂)=y(N₂)·p(总)=0.625×120.0=75.0 kPa（同理 p(O₂)=45.0 kPa，两者相加恰为总压）。',
        points: 5,
      },
      {
        id: 'fea-c3-p2', label: '(2) 计算容器的体积',
        unit: 'L', answer: 16.63, tolerance: 0.02,
        explanation: '由 pV=nRT：V=nRT/p=0.800×8.314×300/(120.0×10³)=1995.4/120000=0.01663 m³=16.63 L。注意 p 须换算为 Pa 才能得到以 m³ 计的体积，1 m³=1000 L。',
        points: 5,
      },
      {
        id: 'fea-c3-p3', label: '(3) 计算混合气体的平均摩尔质量',
        unit: 'g·mol⁻¹', answer: 29.51, tolerance: 0.02,
        explanation: 'M(平均)=Σy·M=y(N₂)·M(N₂)+y(O₂)·M(O₂)=0.625×28.02+0.375×32.00=17.51+12.00=29.51 g·mol⁻¹。也可用总质量/总物质的量验证：(0.500×28.02+0.300×32.00)/0.800=23.61/0.800=29.51。空气平均摩尔质量约 29，因空气中 N₂ 占绝对多数。',
        points: 5,
      },
    ],
  },
  {
    id: 'fea-c4', chapter: '04', type: 'calc',
    prompt: '甲烷燃烧反应 CH₄(g)+2O₂(g) → CO₂(g)+2H₂O(l)。298 K 数据：ΔfHm⊖：CH₄(g) −74.8、CO₂(g) −393.5、H₂O(l) −285.8 kJ·mol⁻¹，O₂(g) 为 0；Sm⊖：CH₄(g) 186.3、O₂(g) 205.2、CO₂(g) 213.8、H₂O(l) 69.9 J·mol⁻¹·K⁻¹。',
    parts: [
      {
        id: 'fea-c4-p1', label: '(1) 计算 298 K 时反应的标准摩尔焓变 ΔrHm⊖',
        unit: 'kJ·mol⁻¹', answer: -890.3, tolerance: 0.02,
        explanation: 'ΔrHm⊖=[ΔfHm⊖(CO₂)+2ΔfHm⊖(H₂O,l)]−[ΔfHm⊖(CH₄)+2ΔfHm⊖(O₂)]=[−393.5+2×(−285.8)]−[−74.8+0]=(−965.1)−(−74.8)=−890.3 kJ·mol⁻¹。这就是甲烷的燃烧焓（生成液态水的高热值），强放热。注意 O₂ 为稳定单质，ΔfHm⊖=0。',
        points: 5,
      },
      {
        id: 'fea-c4-p2', label: '(2) 计算 298 K 时反应的标准摩尔熵变 ΔrSm⊖',
        unit: 'J·mol⁻¹·K⁻¹', answer: -243.1, tolerance: 0.02,
        explanation: 'ΔrSm⊖=[213.8+2×69.9]−[186.3+2×205.2]=353.6−596.7=−243.1 J·mol⁻¹·K⁻¹。3 mol 气体变为 1 mol 气体（水为液态），气体分子数骤减使熵显著降低。',
        points: 5,
      },
      {
        id: 'fea-c4-p3', label: '(3) 计算 298 K 时反应的标准摩尔吉布斯自由能变 ΔrGm⊖，并判断标准态下反应能否自发',
        unit: 'kJ·mol⁻¹', answer: -817.9, tolerance: 0.02,
        explanation: 'ΔrGm⊖=ΔrHm⊖−TΔrSm⊖=−890.3−298×(−243.1×10⁻³)=−890.3+72.44=−817.9 kJ·mol⁻¹。ΔrGm⊖≪0，298 K 标准态下反应完全自发；且因 ΔH<0、ΔS<0，由 ΔG=ΔH−TΔS 可知任何低于 ΔH/ΔS≈890300/243.1≈3662 K 的温度下 ΔG 均为负、反应自发。',
        points: 5,
      },
    ],
  },
  {
    id: 'fea-c5', chapter: '05', type: 'calc',
    prompt: '五氯化磷分解反应 PCl₅(g) ⇌ PCl₃(g)+Cl₂(g)。473 K 时 K⊖=0.36。起始只充入 1.00 mol PCl₅，在 473 K、恒定总压 100 kPa 下达到平衡。p⊖=100 kPa（标准平衡常数以 p/p⊖ 表达）。',
    parts: [
      {
        id: 'fea-c5-p1', label: '(1) 计算 PCl₅ 的平衡解离度 α',
        unit: '', answer: 0.514, tolerance: 0.02,
        explanation: '设解离度 α，平衡时 n(PCl₅)=1−α，n(PCl₃)=n(Cl₂)=α，总物质的量 1+α。各组分摩尔分数 y(PCl₅)=(1−α)/(1+α)，y(PCl₃)=y(Cl₂)=α/(1+α)。K⊖=[(y·p/p⊖)(PCl₃)·(y·p/p⊖)(Cl₂)]/(y·p/p⊖)(PCl₅)，p=p⊖ 故 K⊖=α²/[(1+α)(1−α)]=α²/(1−α²)=0.36。解得 α²=0.36/1.36=0.2647，α=0.514，即解离度 51.4%。',
        points: 5,
      },
      {
        id: 'fea-c5-p2', label: '(2) 计算平衡时 PCl₃ 的分压',
        unit: 'kPa', answer: 34.0, tolerance: 0.02,
        explanation: 'y(PCl₃)=α/(1+α)=0.5145/1.5145=0.3397，p(PCl₃)=y×p(总)=0.3397×100=33.97≈34.0 kPa。Cl₂ 分压与之相同（计量数 1:1 且起始无产物）。',
        points: 5,
      },
      {
        id: 'fea-c5-p3', label: '(3) 计算平衡时 PCl₅ 的分压',
        unit: 'kPa', answer: 32.1, tolerance: 0.02,
        explanation: 'y(PCl₅)=(1−α)/(1+α)=0.4855/1.5145=0.3206，p(PCl₅)=32.06≈32.1 kPa。验证：34.0+34.0+32.1≈100 kPa 等于总压；且 (33.97/100)²/(32.06/100)=0.36=K⊖，自洽。',
        points: 5,
      },
    ],
  },
];
