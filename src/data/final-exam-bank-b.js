// 终极考题库 B 组：第 06–09 章（化学平衡、化学反应速率、酸碱平衡、沉淀溶解平衡）
// 风格与难度参照北京大学《普通化学》课堂测验真卷；所有数值答案均经 node 实算验证。

export const FINAL_EXAM_BANK_B = [
  // ==================== 单选 ====================
  {
    id: 'feb-s1',
    chapter: '06',
    type: 'single',
    prompt: '密封玻璃球中存在平衡 2NO₂(g) ⇌ N₂O₄(g)，ΔrH⊖ < 0。NO₂ 为红棕色，N₂O₄ 无色。将该球浸入热水中，球内气体颜色将',
    options: [
      '变浅，因升温使 N₂O₄ 分解速率降低',
      '变深，因平衡向吸热的逆反应方向移动，c(NO₂) 增大',
      '不变，因升温不改变平衡组成',
      '先变深后变浅，因正逆反应速率先后占优',
    ],
    answer: 1,
    explanation:
      '该反应正方向放热，逆方向（N₂O₄ 解离为 NO₂）吸热。升高温度平衡向吸热方向移动，即向生成 NO₂ 的方向移动，c(NO₂) 增大，红棕色加深。A 项错误：升温使正、逆反应速率都加快；C 项错误：温度改变必然改变 K⊖ 与平衡组成；D 项无依据。故选 B。',
    points: 3,
  },
  {
    id: 'feb-s2',
    chapter: '06',
    type: 'single',
    prompt: '关于标准平衡常数 K⊖，下列说法正确的是',
    options: [
      'K⊖ 只是温度的函数，与反应物起始浓度、总压及是否使用催化剂均无关',
      '增大反应物浓度，K⊖ 随之增大',
      '加入合适催化剂可增大 K⊖',
      '恒温下增大体系总压力，K⊖ 增大',
    ],
    answer: 0,
    explanation:
      'K⊖ 由 ΔrG⊖ = −RT ln K⊖ 决定，而 ΔrG⊖ 只与温度和物质本性（标准态）有关，故 K⊖ 仅是温度的函数。改变浓度、压力只能移动平衡位置而不能改变 K⊖；催化剂同等加快正逆反应速率，缩短到达平衡的时间，但不改变 K⊖。B、C、D 均错误，选 A。',
    points: 3,
  },
  {
    id: 'feb-s3',
    chapter: '07',
    type: 'single',
    prompt: '某一级反应的速率常数 k 的单位是',
    options: ['mol·L⁻¹·s⁻¹', 's⁻¹', 'L·mol⁻¹·s⁻¹', 'L²·mol⁻²·s⁻¹'],
    answer: 1,
    explanation:
      '速率方程 v = k·c(A)，v 的单位为 mol·L⁻¹·s⁻¹，c(A) 的单位为 mol·L⁻¹，故一级反应 k 的单位为 s⁻¹（时间⁻¹）。零级反应 k 单位为 mol·L⁻¹·s⁻¹，二级反应为 L·mol⁻¹·s⁻¹。选 B。',
    points: 3,
  },
  {
    id: 'feb-s4',
    chapter: '07',
    type: 'single',
    prompt: '下列关于化学反应速率的说法，正确的是',
    options: [
      '任何反应的反应级数都等于化学方程式中各反应物化学计量数之和',
      '速率常数 k 与反应物浓度和温度均无关',
      '对于基元反应，其反应级数与反应分子数一致',
      '催化剂通过增大反应的活化能来加快反应速率',
    ],
    answer: 2,
    explanation:
      'A 错误：只有基元反应的级数才等于计量数之和，总包反应的级数须由实验（如初速法）确定；B 错误：k 与浓度无关但强烈依赖温度（Arrhenius 方程 k = A·e^(−Ea/RT)）；C 正确：基元反应一步完成，其分子数即级数（单分子—一级，双分子—二级）；D 错误：催化剂通过改变反应途径、降低活化能加快反应。选 C。',
    points: 3,
  },
  {
    id: 'feb-s5',
    chapter: '08',
    type: 'single',
    prompt: '液氨中存在自耦电离 2NH₃ ⇌ NH₄⁺ + NH₂⁻。关于其中微粒的共轭关系，下列说法正确的是',
    options: [
      'NH₄⁺ 是 NH₃ 的共轭酸',
      'NH₄⁺ 与 NH₂⁻ 互为共轭酸碱对',
      'NH₂⁻ 是 NH₃ 的共轭酸',
      'NH₃ 是 NH₄⁺ 的共轭酸',
    ],
    answer: 0,
    explanation:
      '共轭酸碱对之间只相差一个 H⁺。NH₃ 得一个质子成 NH₄⁺，故 NH₄⁺ 是 NH₃ 的共轭酸，NH₄⁺/NH₃ 为一对；NH₃ 失一个质子成 NH₂⁻，NH₃/NH₂⁻ 为另一对，NH₂⁻ 是 NH₃ 的共轭碱（C 错）。NH₄⁺ 与 NH₂⁻ 相差两个质子，不构成共轭对（B 错）。NH₃ 是 NH₄⁺ 的共轭碱而非共轭酸（D 错）。选 A。',
    points: 3,
  },
  {
    id: 'feb-s6',
    chapter: '08',
    type: 'single',
    prompt: '将 HAc–NaAc 缓冲溶液加水适度稀释，其 pH 将（HAc 的 Ka = 1.8×10⁻⁵）',
    options: ['明显增大', '明显减小', '基本不变', '先减小后增大'],
    answer: 2,
    explanation:
      '缓冲溶液 pH = pKa + lg(c(Ac⁻)/c(HAc))。适度稀释时共轭酸碱两者浓度同倍数减小，比值不变，故 pH 基本不变（仅在稀释度很大时需考虑活度与水的电离的修正）。选 C。',
    points: 3,
  },
  {
    id: 'feb-s7',
    chapter: '09',
    type: 'single',
    prompt: '下列试剂中，能使 Mg(OH)₂ 沉淀溶解的是',
    options: ['水', 'NaOH 溶液', 'NH₄Cl 溶液', 'Na₂SO₄ 溶液'],
    answer: 2,
    explanation:
      'Mg(OH)₂(s) ⇌ Mg²⁺ + 2OH⁻。NH₄Cl 中 NH₄⁺ 与 OH⁻ 结合生成弱电解质 NH₃·H₂O（NH₄⁺ + OH⁻ ⇌ NH₃·H₂O），使 c(OH⁻) 降低，Q < Ksp，沉淀溶解。加 NaOH 因同离子效应使溶解度更小；水与 Na₂SO₄ 对此平衡基本无影响（加水只能多溶解极微量，溶解度不变）。选 C。',
    points: 3,
  },
  {
    id: 'feb-s8',
    chapter: '09',
    type: 'single',
    prompt: '关于溶度积 Ksp⊖ 与溶解度 s 的关系，下列说法正确的是',
    options: [
      '任何难溶电解质，Ksp⊖ 越大其溶解度一定越大',
      '同温下，同类型（如均为 AB 型）难溶电解质，Ksp⊖ 越小溶解度越小',
      '溶解度只与温度有关，与 Ksp⊖ 无关',
      'AB₂ 型与 AB 型电解质可直接用 Ksp⊖ 大小比较溶解度',
    ],
    answer: 1,
    explanation:
      'AB 型：s = √Ksp⊖；AB₂ 型：s = ∛(Ksp⊖/4)。同一类型时 Ksp⊖ 与 s 单调对应，Ksp⊖ 越小 s 越小，B 正确。类型不同时（如 AgCl 的 Ksp 大于 Ag₂CrO₄，但溶解度反而更小）不能直接比较，A、D 错误。s 与 Ksp⊖ 在一定温度下一一对应，C 错误。选 B。',
    points: 3,
  },

  // ==================== 多选 ====================
  {
    id: 'feb-m1',
    chapter: '06',
    type: 'multi',
    prompt: '针对放热反应 A(s) + B(g) ⇌ 2C(g)（ΔrH⊖ < 0），下列说法不正确的有',
    options: [
      '加入催化剂，逆反应速率变快',
      '升高温度，正反应速率降低',
      '恒温下降低体系总压力，B 的平衡转化率降低',
      '降低温度，B 的平衡转化率提高',
      '恒温恒容下再加入少量固体 A，平衡向正反应方向移动',
    ],
    answer: [1, 2, 4],
    explanation:
      'A 项正确（不选）：催化剂同等加快正、逆反应速率。B 项错误（选）：升温使正、逆反应速率都加快，只是逆反应加快更多。C 项错误（选）：该反应气体分子数增大（1→2），降低总压力平衡向正方向移动，B 的转化率升高。D 项正确（不选）：放热反应降温平衡正移，转化率提高。E 项错误（选）：纯固体的"浓度"（活度）为 1，增加 A(s) 的量不改变 Q，平衡不移动。故不正确的是 B、C、E。',
    points: 4,
  },
  {
    id: 'feb-m2',
    chapter: '06',
    type: 'multi',
    prompt: '下列关于化学平衡与平衡常数的说法，正确的有',
    options: [
      'K⊖ 只是温度的函数，与反应物起始浓度无关',
      '对吸热反应，升高温度 K⊖ 增大',
      '加入合适的催化剂可使 K⊖ 增大',
      '升高温度，任何反应的 K⊖ 都增大',
      '对反应前后气体分子数不变的反应，恒温下改变总压力平衡不移动',
    ],
    answer: [0, 1, 4],
    explanation:
      'A 正确：K⊖ 仅取决于温度与标准态。B 正确：由 van\u2019t Hoff 方程 d(ln K⊖)/dT = ΔrH⊖/(RT²)，ΔrH⊖ > 0 时升温 K⊖ 增大。C 错误：催化剂不改变 ΔrG⊖，故不改变 K⊖。D 错误：放热反应升温 K⊖ 减小。E 正确：Δn(g) = 0 时压力项在 Q 与 K⊖ 中同倍数变化，Q 仍等于 K⊖，平衡不移动。',
    points: 4,
  },
  {
    id: 'feb-m3',
    chapter: '07',
    type: 'multi',
    prompt: '下列关于化学反应动力学的说法，正确的有',
    options: [
      '速率常数 k 的单位随反应级数变化，一级反应的 k 单位为 s⁻¹',
      '反应级数一定等于化学方程式中各反应物化学计量数之和',
      '速率常数 k 与反应物浓度、温度均无关',
      '对于基元反应，其反应分子数与反应级数必然相同',
      '催化剂通过改变反应途径、降低活化能而加快反应速率',
    ],
    answer: [0, 3, 4],
    explanation:
      'A 正确：n 级反应 k 的单位为 (mol·L⁻¹)^(1−n)·s⁻¹，一级即 s⁻¹。B 错误：总包反应级数由实验测定，可以不是整数，也不一定等于计量数之和（仅基元反应满足质量作用定律）。C 错误：k 与浓度无关，但随温度按 Arrhenius 方程指数变化。D 正确：基元反应一步完成，分子数（1、2、3）即级数。E 正确：催化剂提供低活化能途径，不改变始终态。',
    points: 4,
  },
  {
    id: 'feb-m4',
    chapter: '08',
    type: 'multi',
    prompt: '下列关于缓冲溶液的说法，正确的有（HAc 的 Ka = 1.8×10⁻⁵）',
    options: [
      '缓冲溶液适度稀释时，pH 基本保持不变',
      '共轭酸碱总浓度一定时，两组分浓度比为 1:1 的缓冲容量最大',
      'HAc–NaAc 缓冲体系的有效缓冲范围约为 pH = pKa ± 1',
      '缓冲溶液在加入大量强酸后仍能保持 pH 基本不变',
      'NH₃·H₂O–NH₄Cl 缓冲中，抵抗外加少量强酸的组分是 NH₃',
    ],
    answer: [0, 1, 2, 4],
    explanation:
      'A 正确：pH = pKa + lg(c碱/c酸)，稀释时比值不变。B 正确：c酸 = c碱 时缓冲容量 β 最大（β ≈ 2.303·c酸·c碱/c总）。C 正确：缓冲比在 0.1～10 之间（即 pKa±1）才有足够缓冲能力。D 错误：缓冲容量有限，加入大量强酸会耗尽共轭碱组分，pH 显著变化。E 正确：外加 H⁺ 由 NH₃ 消耗（NH₃ + H⁺ → NH₄⁺）。',
    points: 4,
  },
  {
    id: 'feb-m5',
    chapter: '09',
    type: 'multi',
    prompt: '下列关于沉淀溶解平衡的说法，正确的有',
    options: [
      '当 Q > Ksp⊖ 时溶液为过饱和溶液，将有沉淀析出',
      'BaSO₄ 在 Na₂SO₄ 溶液中的溶解度比在纯水中的小',
      '向 AgCl 饱和溶液中加水，AgCl 的溶解度增大',
      'Mg(OH)₂ 沉淀可溶于 NH₄Cl 溶液',
      '向 AgCl 沉淀中加入 Na₂S 溶液可转化为 Ag₂S，因为 Ag₂S 更难溶',
    ],
    answer: [0, 1, 3, 4],
    explanation:
      'A 正确：Q 与 Ksp⊖ 比较是沉淀生成的判据。B 正确：SO₄²⁻ 的同离子效应使 BaSO₄ 溶解度减小。C 错误：溶解度是温度的函数，加水只是多溶解一些 AgCl，溶解度 s = √Ksp⊖ 不变。D 正确：NH₄⁺ 结合 OH⁻ 生成 NH₃·H₂O，降低 c(OH⁻) 使 Q < Ksp⊖。E 正确：Ksp⊖(Ag₂S) ≪ Ksp⊖(AgCl)，转化反应 2AgCl + S²⁻ ⇌ Ag₂S + 2Cl⁻ 的 K 极大，转化完全。',
    points: 4,
  },

  // ==================== 数值填空 ====================
  {
    id: 'feb-n1',
    chapter: '06',
    type: 'number',
    prompt: '某气相反应在 300 K 时 K⊖₁ = 0.100，在 350 K 时 K⊖₂ = 0.400。设该温度区间内 ΔrH⊖ 为常数，用 van\u2019t Hoff 方程计算此反应的 ΔrH⊖（单位 kJ·mol⁻¹，R = 8.314 J·mol⁻¹·K⁻¹）。',
    unit: 'kJ·mol⁻¹',
    answer: 24.2,
    tolerance: 0.02,
    explanation:
      'van\u2019t Hoff 方程：ln(K₂/K₁) = −(ΔrH⊖/R)(1/T₂ − 1/T₁)。ln(0.400/0.100) = ln 4 = 1.3863；1/T₁ − 1/T₂ = 1/300 − 1/350 = 4.762×10⁻⁴ K⁻¹。ΔrH⊖ = R·ln(K₂/K₁)/(1/T₁ − 1/T₂) = 8.314 × 1.3863 / 4.762×10⁻⁴ = 2.42×10⁴ J·mol⁻¹ ≈ 24.2 kJ·mol⁻¹。K 随温度升高而增大，符合吸热反应特征。',
    points: 3,
  },
  {
    id: 'feb-n2',
    chapter: '06',
    type: 'number',
    prompt: '在 300 K、总压 100 kPa 下，将纯 N₂O₄(g) 充入容器发生解离 N₂O₄(g) ⇌ 2NO₂(g)，达平衡时 K⊖ = 0.50（p⊖ = 100 kPa）。求 N₂O₄ 的平衡解离度 α。',
    unit: '',
    answer: 0.333,
    tolerance: 0.02,
    explanation:
      '设起始 1 mol N₂O₄，解离度 α，则平衡时 n(N₂O₄) = 1−α，n(NO₂) = 2α，总量 1+α。分压：p(N₂O₄) = (1−α)/(1+α)·p总，p(NO₂) = 2α/(1+α)·p总。K⊖ = [p(NO₂)/p⊖]²/[p(N₂O₄)/p⊖] = 4α²·(p总/p⊖)/(1−α²)。p总 = p⊖ = 100 kPa，故 4α²/(1−α²) = 0.50，α² = 0.5/4.5 = 0.1111，α = 0.333。',
    points: 3,
  },
  {
    id: 'feb-n3',
    chapter: '06',
    type: 'number',
    prompt: '某反应在 298 K 时 ΔrG⊖ = −10.0 kJ·mol⁻¹。求该温度下的标准平衡常数 K⊖（R = 8.314 J·mol⁻¹·K⁻¹）。',
    unit: '',
    answer: 56.5,
    tolerance: 0.02,
    explanation:
      'ΔrG⊖ = −RT ln K⊖，故 ln K⊖ = −ΔrG⊖/(RT) = 10000/(8.314 × 298) = 4.036，K⊖ = e^4.036 ≈ 56.5。ΔrG⊖ < 0，K⊖ > 1，标准态下反应自发正向进行。',
    points: 3,
  },
  {
    id: 'feb-n4',
    chapter: '07',
    type: 'number',
    prompt: '某反应的速率常数在 300 K 时为 k₁ = 2.0×10⁻⁴ s⁻¹，在 320 K 时为 k₂ = 2.0×10⁻³ s⁻¹。用 Arrhenius 方程的两点式求该反应的活化能 Ea（单位 kJ·mol⁻¹，R = 8.314 J·mol⁻¹·K⁻¹）。',
    unit: 'kJ·mol⁻¹',
    answer: 91.9,
    tolerance: 0.02,
    explanation:
      'ln(k₂/k₁) = (Ea/R)(1/T₁ − 1/T₂)。k₂/k₁ = 10，ln 10 = 2.3026；1/300 − 1/320 = 2.083×10⁻⁴ K⁻¹。Ea = R·ln(k₂/k₁)/(1/T₁ − 1/T₂) = 8.314 × 2.3026 / 2.083×10⁻⁴ = 9.19×10⁴ J·mol⁻¹ ≈ 91.9 kJ·mol⁻¹。',
    points: 3,
  },
  {
    id: 'feb-n5',
    chapter: '07',
    type: 'number',
    prompt: '某一级反应的速率常数 k = 3.47×10⁻² min⁻¹。求反应物转化率达到 90% 所需的时间（单位 min）。',
    unit: 'min',
    answer: 66.4,
    tolerance: 0.02,
    explanation:
      '一级反应积分式：t = (1/k)·ln[c₀/(c₀−x)] = (1/k)·ln[1/(1−转化率)]。转化率 90% 时 ln(1/0.10) = ln 10 = 2.3026，t = 2.3026/(3.47×10⁻²) = 66.4 min。（对照：t½ = ln2/k = 20.0 min，90% 转化约需 3.32 个半衰期。）',
    points: 3,
  },
  {
    id: 'feb-n6',
    chapter: '07',
    type: 'number',
    prompt: '某一级反应中，反应物浓度由 0.500 mol·L⁻¹ 降到 0.400 mol·L⁻¹ 用了 10.0 min。求该反应的速率常数 k（单位 min⁻¹）。',
    unit: 'min⁻¹',
    answer: 0.0223,
    tolerance: 0.02,
    explanation:
      '一级反应：k = (1/t)·ln(c₀/c) = (1/10.0)·ln(0.500/0.400) = (1/10.0)·ln 1.25 = 0.2231/10.0 = 2.23×10⁻² min⁻¹。对应半衰期 t½ = ln2/k = 31.1 min。',
    points: 3,
  },
  {
    id: 'feb-n7',
    chapter: '08',
    type: 'number',
    prompt: '计算 0.10 mol·L⁻¹ HAc 溶液的 pH（Ka = 1.8×10⁻⁵，Kw = 1.0×10⁻¹⁴）。',
    unit: '',
    answer: 2.87,
    tolerance: 0.005,
    explanation:
      'c/Ka = 0.10/(1.8×10⁻⁵) ≈ 5.6×10³ ≫ 500，可用最简式：c(H⁺) = √(Ka·c) = √(1.8×10⁻⁵ × 0.10) = √(1.8×10⁻⁶) = 1.34×10⁻³ mol·L⁻¹。pH = −lg(1.34×10⁻³) = 2.87。',
    points: 3,
  },
  {
    id: 'feb-n8',
    chapter: '08',
    type: 'number',
    prompt: '计算 0.10 mol·L⁻¹ NH₄Cl 溶液的 pH（NH₃ 的 Kb = 1.8×10⁻⁵，Kw = 1.0×10⁻¹⁴）。',
    unit: '',
    answer: 5.13,
    tolerance: 0.005,
    explanation:
      'NH₄⁺ 为弱酸：Ka = Kw/Kb = 1.0×10⁻¹⁴/(1.8×10⁻⁵) = 5.56×10⁻¹⁰。c/Ka ≫ 500，用最简式：c(H⁺) = √(Ka·c) = √(5.56×10⁻¹⁰ × 0.10) = √(5.56×10⁻¹¹) = 7.45×10⁻⁶ mol·L⁻¹，pH = 5.13。溶液显酸性，符合强酸弱碱盐的水解规律。',
    points: 3,
  },
  {
    id: 'feb-n9',
    chapter: '09',
    type: 'number',
    prompt: '已知 Ksp⊖(AgCl) = 1.8×10⁻¹⁰。求 AgCl 在 0.10 mol·L⁻¹ NaCl 溶液中的溶解度 s（单位 mol·L⁻¹，用科学计数法如 1.8e-9 的形式填写）。',
    unit: 'mol·L⁻¹',
    answer: 1.8e-9,
    tolerance: 0.02,
    explanation:
      '设溶解度为 s，则 c(Ag⁺) = s，c(Cl⁻) = 0.10 + s ≈ 0.10（s ≪ 0.10）。Ksp⊖ = c(Ag⁺)·c(Cl⁻) = s × 0.10 = 1.8×10⁻¹⁰，s = 1.8×10⁻⁹ mol·L⁻¹。与纯水中 s₀ = √Ksp⊖ = 1.34×10⁻⁵ mol·L⁻¹ 相比缩小约 7500 倍，体现同离子效应。',
    points: 3,
  },
  {
    id: 'feb-n10',
    chapter: '09',
    type: 'number',
    prompt: '已知 Ksp⊖(BaSO₄) = 1.1×10⁻¹⁰，Ksp⊖(BaCO₃) = 2.6×10⁻⁹。求沉淀转化反应 BaSO₄(s) + CO₃²⁻ ⇌ BaCO₃(s) + SO₄²⁻ 的平衡常数 K⊖。',
    unit: '',
    answer: 0.0423,
    tolerance: 0.02,
    explanation:
      'K⊖ = c(SO₄²⁻)/c(CO₃²⁻) = [c(SO₄²⁻)·c(Ba²⁺)]/[c(CO₃²⁻)·c(Ba²⁺)] = Ksp⊖(BaSO₄)/Ksp⊖(BaCO₃) = 1.1×10⁻¹⁰/(2.6×10⁻⁹) = 0.0423。K⊖ < 1，说明转化不完全，需用浓 Na₂CO₃ 溶液并多次更换（移走 SO₄²⁻）才能把 BaSO₄ 较完全地转化为 BaCO₃。',
    points: 3,
  },

  // ==================== 排序 ====================
  {
    id: 'feb-o1',
    chapter: '09',
    type: 'order',
    prompt: '已知 25 ℃ 时：Ksp⊖(AgCl) = 1.8×10⁻¹⁰，Ksp⊖(AgBr) = 5.35×10⁻¹³，Ksp⊖(AgI) = 8.5×10⁻¹⁷，Ksp⊖(Ag₂CrO₄) = 1.1×10⁻¹²。下列物质在纯水中的溶解度（mol·L⁻¹）由小到大的顺序是',
    items: ['AgCl', 'AgBr', 'AgI', 'Ag₂CrO₄'],
    answer: [2, 1, 0, 3],
    explanation:
      'AB 型：s = √Ksp⊖。AgCl：s = √(1.8×10⁻¹⁰) = 1.34×10⁻⁵；AgBr：s = √(5.35×10⁻¹³) = 7.3×10⁻⁷；AgI：s = √(8.5×10⁻¹⁷) = 9.2×10⁻⁹。AB₂ 型：Ag₂CrO₄ 的 s = ∛(Ksp⊖/4) = ∛(2.75×10⁻¹³) = 6.5×10⁻⁵。比较得 AgI(9.2×10⁻⁹) < AgBr(7.3×10⁻⁷) < AgCl(1.34×10⁻⁵) < Ag₂CrO₄(6.5×10⁻⁵)。注意 Ag₂CrO₄ 的 Ksp⊖ 最小（除 AgI 外）却溶解度最大——不同类型不能直接比较 Ksp⊖。',
    points: 4,
  },
  {
    id: 'feb-o2',
    chapter: '08',
    type: 'order',
    prompt: '浓度均为 0.10 mol·L⁻¹ 的下列溶液，pH 由小到大的顺序是（HAc 的 Ka = 1.8×10⁻⁵，NH₃ 的 Kb = 1.8×10⁻⁵，Kw = 1.0×10⁻¹⁴）',
    items: ['NaCl', 'HAc', 'HCl', 'NH₄Cl'],
    answer: [2, 1, 3, 0],
    explanation:
      'HCl 为强酸完全电离，pH = −lg0.10 = 1.00。HAc 为弱酸：c(H⁺) = √(Ka·c) = 1.34×10⁻³，pH = 2.87。NH₄Cl 为强酸弱碱盐：Ka(NH₄⁺) = Kw/Kb = 5.56×10⁻¹⁰，c(H⁺) = √(Ka·c) = 7.45×10⁻⁶，pH = 5.13。NaCl 为强酸强碱盐不水解，pH = 7.00。故 pH 由小到大：HCl(1.00) < HAc(2.87) < NH₄Cl(5.13) < NaCl(7.00)。',
    points: 4,
  },
  {
    id: 'feb-o3',
    chapter: '09',
    type: 'order',
    prompt: '某溶液中 c(Cl⁻) = c(Br⁻) = c(I⁻) = c(CrO₄²⁻) = 0.010 mol·L⁻¹。向其中逐滴加入 AgNO₃ 溶液（忽略体积变化）。已知 Ksp⊖(AgI) = 8.5×10⁻¹⁷，Ksp⊖(AgBr) = 5.35×10⁻¹³，Ksp⊖(AgCl) = 1.8×10⁻¹⁰，Ksp⊖(Ag₂CrO₄) = 1.1×10⁻¹²。各阴离子开始沉淀的先后顺序（由先到后）是',
    items: ['Cl⁻', 'Br⁻', 'I⁻', 'CrO₄²⁻'],
    answer: [2, 1, 0, 3],
    explanation:
      '开始沉淀所需 c(Ag⁺)：AgI：Ksp⊖/c(I⁻) = 8.5×10⁻¹⁷/0.010 = 8.5×10⁻¹⁵ mol·L⁻¹；AgBr：5.35×10⁻¹³/0.010 = 5.35×10⁻¹¹；AgCl：1.8×10⁻¹⁰/0.010 = 1.8×10⁻⁸；Ag₂CrO₄：√(Ksp⊖/c(CrO₄²⁻)) = √(1.1×10⁻¹²/0.010) = 1.05×10⁻⁵。所需 c(Ag⁺) 越小越先沉淀，故顺序为 I⁻ → Br⁻ → Cl⁻ → CrO₄²⁻（分步沉淀；这也是莫尔法用 K₂CrO₄ 作指示剂的原理）。',
    points: 4,
  },

  // ==================== 计算大题 ====================
  {
    id: 'feb-c1',
    chapter: '08',
    type: 'calc',
    prompt:
      '欲用 HAc–NaAc 体系配制 pH = 5.00 的缓冲溶液，要求缓冲对中 c(HAc) + c(Ac⁻) = 0.20 mol·L⁻¹。已知 HAc 的 Ka = 1.8×10⁻⁵（pKa = 4.74），Kw = 1.0×10⁻¹⁴，lg 1.8 = 0.26。',
    parts: [
      {
        id: 'feb-c1-p1',
        label: '(1) 求缓冲比 c(Ac⁻)/c(HAc)（保留两位小数）',
        unit: '',
        answer: 1.8,
        tolerance: 0.02,
        explanation:
          '由 Henderson–Hasselbalch 方程：pH = pKa + lg[c(Ac⁻)/c(HAc)]，pKa = −lg(1.8×10⁻⁵) = 4.74。lg[c(Ac⁻)/c(HAc)] = 5.00 − 4.74 = 0.26，故缓冲比 = 10^0.26 = 1.8。',
        points: 5,
      },
      {
        id: 'feb-c1-p2',
        label: '(2) 求 c(HAc)（单位 mol·L⁻¹）',
        unit: 'mol·L⁻¹',
        answer: 0.0714,
        tolerance: 0.02,
        explanation:
          '设 c(HAc) = x，则 c(Ac⁻) = 1.8x。x + 1.8x = 0.20，x = 0.20/2.8 = 0.0714 mol·L⁻¹（相应 c(Ac⁻) = 0.129 mol·L⁻¹）。',
        points: 5,
      },
      {
        id: 'feb-c1-p3',
        label: '(3) 向 1.0 L 该缓冲溶液中加入 0.010 mol NaOH 固体（忽略体积变化），求新溶液的 pH',
        unit: '',
        answer: 5.1,
        tolerance: 0.005,
        explanation:
          'OH⁻ 与 HAc 反应：HAc + OH⁻ → Ac⁻ + H₂O。新 c(HAc) = 0.0714 − 0.010 = 0.0614 mol·L⁻¹，c(Ac⁻) = 0.1286 + 0.010 = 0.1386 mol·L⁻¹。pH = 4.74 + lg(0.1386/0.0614) = 4.74 + lg 2.257 = 4.74 + 0.354 = 5.10。加入 0.010 mol 强碱 pH 仅升高约 0.10，体现缓冲作用（若加入纯水 1 L，pH 将升高约 5 个单位）。',
        points: 5,
      },
    ],
  },
  {
    id: 'feb-c2',
    chapter: '09',
    type: 'calc',
    prompt:
      '25 ℃ 下，饱和 CO₂ 水溶液中 c(H₂CO₃) = 0.040 mol·L⁻¹。已知 H₂CO₃ 的 Ka₁ = 4.3×10⁻⁷，Ka₂ = 5.6×10⁻¹¹，Ksp⊖(CaCO₃) = 4.9×10⁻⁹，Kw = 1.0×10⁻¹⁴。',
    parts: [
      {
        id: 'feb-c2-p1',
        label: '(1) 求该饱和碳酸溶液的 pH',
        unit: '',
        answer: 3.88,
        tolerance: 0.005,
        explanation:
          'Ka₁ ≫ Ka₂，按一元弱酸处理；c/Ka₁ = 0.040/(4.3×10⁻⁷) ≈ 9.3×10⁴ ≫ 500，用最简式：c(H⁺) = √(Ka₁·c) = √(4.3×10⁻⁷ × 0.040) = √(1.72×10⁻⁸) = 1.31×10⁻⁴ mol·L⁻¹，pH = −lg(1.31×10⁻⁴) = 3.88。',
        points: 5,
      },
      {
        id: 'feb-c2-p2',
        label: '(2) 求该溶液中 c(CO₃²⁻)（单位 mol·L⁻¹，用科学计数法如 5.6e-11 的形式填写）',
        unit: 'mol·L⁻¹',
        answer: 5.6e-11,
        tolerance: 0.02,
        explanation:
          '二级电离：HCO₃⁻ ⇌ H⁺ + CO₃²⁻，Ka₂ = c(H⁺)·c(CO₃²⁻)/c(HCO₃⁻)。由第一级电离 c(H⁺) ≈ c(HCO₃⁻) = 1.31×10⁻⁴，两者相消，故 c(CO₃²⁻) ≈ Ka₂ = 5.6×10⁻¹¹ mol·L⁻¹。这是多元弱酸的重要结论：c(A²⁻) 近似等于 Ka₂，与酸的总浓度关系不大。',
        points: 5,
      },
      {
        id: 'feb-c2-p3',
        label: '(3) 向该溶液中加入 CaCl₂ 固体使 c(Ca²⁺) = 0.10 mol·L⁻¹（忽略体积与 pH 变化），求此时的离子积 Q = c(Ca²⁺)·c(CO₃²⁻)（用科学计数法如 5.6e-12 的形式填写），并据 Q 与 Ksp⊖ 的关系判断有无 CaCO₃ 沉淀生成',
        unit: '',
        answer: 5.6e-12,
        tolerance: 0.02,
        explanation:
          'Q = c(Ca²⁺)·c(CO₃²⁻) = 0.10 × 5.6×10⁻¹¹ = 5.6×10⁻¹² ≪ Ksp⊖(CaCO₃) = 4.9×10⁻⁹，故无 CaCO₃ 沉淀生成。这说明在酸性的饱和碳酸溶液中 c(CO₃²⁻) 极小，加 CaCl₂ 不能生成沉淀；若改加 Ca(OH)₂ 或氨水，OH⁻ 中和 H⁺ 使 pH 升高，CO₃²⁻ 浓度随之增大，Q 超过 Ksp⊖ 即可生成 CaCO₃ 沉淀。',
        points: 5,
      },
    ],
  },
  {
    id: 'feb-c3',
    chapter: '06',
    type: 'calc',
    prompt:
      '反应 N₂O₄(g) ⇌ 2NO₂(g)。在 300 K 时 K⊖ = 0.50；在 350 K 时 K⊖ = 2.0。p⊖ = 100 kPa，R = 8.314 J·mol⁻¹·K⁻¹。设 300–350 K 区间内 ΔrH⊖ 为常数。起始只充入纯 N₂O₄。',
    parts: [
      {
        id: 'feb-c3-p1',
        label: '(1) 300 K、平衡总压 100 kPa 时，求 N₂O₄ 的解离度 α₁',
        unit: '',
        answer: 0.333,
        tolerance: 0.02,
        explanation:
          '设起始 1 mol，解离度 α：n(N₂O₄) = 1−α，n(NO₂) = 2α，总量 1+α。K⊖ = 4α²(p总/p⊖)/(1−α²) = 4α²/(1−α²) = 0.50（p总 = p⊖）。解得 α² = 0.5/4.5 = 0.1111，α₁ = 0.333。',
        points: 5,
      },
      {
        id: 'feb-c3-p2',
        label: '(2) 300 K、平衡总压降为 50 kPa 时，求解离度 α₂，并说明减压对解离的影响',
        unit: '',
        answer: 0.447,
        tolerance: 0.02,
        explanation:
          '同法：K⊖ = 4α²(p总/p⊖)/(1−α²) = 4α² × 0.50/(1−α²) = 0.50，即 2α²/(1−α²) = 0.50，α² = 0.5/2.5 = 0.20，α₂ = 0.447 > α₁ = 0.333。该反应气体分子数增大，降低总压力平衡向正（解离）方向移动，解离度升高，与 Le Chatelier 原理一致。',
        points: 5,
      },
      {
        id: 'feb-c3-p3',
        label: '(3) 用 van\u2019t Hoff 方程由 300 K、350 K 两个 K⊖ 求 ΔrH⊖（单位 kJ·mol⁻¹）',
        unit: 'kJ·mol⁻¹',
        answer: 24.2,
        tolerance: 0.02,
        explanation:
          'ln(K₂/K₁) = −(ΔrH⊖/R)(1/T₂ − 1/T₁)，ln(2.0/0.50) = ln 4 = 1.3863，1/300 − 1/350 = 4.762×10⁻⁴ K⁻¹。ΔrH⊖ = 8.314 × 1.3863/4.762×10⁻⁴ = 2.42×10⁴ J·mol⁻¹ ≈ 24.2 kJ·mol⁻¹ > 0，解离为吸热反应，升温 K⊖ 增大（0.50→2.0），自洽。',
        points: 5,
      },
    ],
  },
  {
    id: 'feb-c4',
    chapter: '07',
    type: 'calc',
    prompt:
      '某药物在体内按一级动力学分解。300 K 下测得其浓度由 0.500 mol·L⁻¹ 降至 0.400 mol·L⁻¹ 用时 20.0 h；在 310 K 下测得速率常数 k₂ = 0.0314 h⁻¹。R = 8.314 J·mol⁻¹·K⁻¹，ln 1.25 = 0.223。',
    parts: [
      {
        id: 'feb-c4-p1',
        label: '(1) 求 300 K 下的速率常数 k₁（单位 h⁻¹）',
        unit: 'h⁻¹',
        answer: 0.0112,
        tolerance: 0.02,
        explanation:
          '一级反应积分式：k₁ = (1/t)·ln(c₀/c) = (1/20.0)·ln(0.500/0.400) = 0.223/20.0 = 1.12×10⁻² h⁻¹。',
        points: 5,
      },
      {
        id: 'feb-c4-p2',
        label: '(2) 求 300 K 下该分解反应的半衰期 t½（单位 h）',
        unit: 'h',
        answer: 62.1,
        tolerance: 0.02,
        explanation:
          '一级反应半衰期与初始浓度无关：t½ = ln2/k₁ = 0.693/(1.116×10⁻²) = 62.1 h。',
        points: 5,
      },
      {
        id: 'feb-c4-p3',
        label: '(3) 用 Arrhenius 方程两点式求分解反应的活化能 Ea（单位 kJ·mol⁻¹）',
        unit: 'kJ·mol⁻¹',
        answer: 80.0,
        tolerance: 0.02,
        explanation:
          'ln(k₂/k₁) = (Ea/R)(1/T₁ − 1/T₂)。k₂/k₁ = 0.0314/0.011157 = 2.814，ln 2.814 = 1.0346；1/300 − 1/310 = 1.075×10⁻⁴ K⁻¹。Ea = 8.314 × 1.0346/1.075×10⁻⁴ = 8.00×10⁴ J·mol⁻¹ ≈ 80.0 kJ·mol⁻¹。温度仅升高 10 K，k 增大约 2.8 倍，符合"温度每升高 10 K 速率约增至 2–4 倍"的经验规则。',
        points: 5,
      },
    ],
  },
];
