import {
  arrheniusRateConstant,
  bufferAfterAddition,
  complexation1To1,
  daniellCellVoltage,
  diamminesilverDissolution,
  gibbsFreeEnergy,
  hydroniumWeakAcid,
  KW_25C,
  pHFromHydronium,
  precipitation1To1,
  reactionQuotient,
  reversibleFirstOrder,
  strongAcidBasePH,
  titrationPH,
} from './chemistry.js';
import { linspace } from './numerics.js';
import { ELEMENTS, MOLECULES } from '../data/molecules.js';
import { simulateExtendedLesson } from './extended-models.js';

export function formatNumber(value, digits = 3) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const absolute = Math.abs(value);
  if ((absolute > 0 && absolute < 0.001) || absolute >= 10000) {
    return value.toExponential(2).replace('e-', '×10⁻').replace('e+', '×10');
  }
  return Number(value.toFixed(digits)).toString();
}

const pointSeries = (name, color, points) => ({ name, color, points });
const lineCurve = (title, xLabel, yLabel, series, markers = []) => ({
  title, xLabel, yLabel, series, markers,
});

function resultFor(lesson, result) {
  return {
    equation: lesson.equation,
    analysis: lesson.lenses,
    curve: null,
    visual: {},
    ...result,
  };
}

const atomChoices = {
  hydrogen: { symbol: 'H', name: '氢', atomicNumber: 1 },
  sodium: { symbol: 'Na', name: '钠', atomicNumber: 11 },
  chlorine: { symbol: 'Cl', name: '氯', atomicNumber: 17 },
};

const salts = {
  agcl: { name: 'AgCl', ksp: 1.8e-10, cation: 'Ag⁺', anion: 'Cl⁻', color: '#e8eee9' },
  caso4: { name: 'CaSO₄', ksp: 2.4e-5, cation: 'Ca²⁺', anion: 'SO₄²⁻', color: '#ede8d8' },
  baso4: { name: 'BaSO₄', ksp: 1.1e-10, cation: 'Ba²⁺', anion: 'SO₄²⁻', color: '#edf2f4' },
};

export function simulateLesson(lesson, values) {
  switch (lesson.model) {
    case 'atom': {
      const atom = atomChoices[values.element];
      const electrons = atom.atomicNumber - values.charge;
      const charge = values.charge;
      const chargeText = charge === 0 ? '0（中性原子）' : `${charge > 0 ? '+' : '−'}${Math.abs(charge)}`;
      return resultFor(lesson, {
        metrics: [
          { label: '质子数', value: atom.atomicNumber },
          { label: '电子数', value: electrons },
          { label: '净电荷', value: chargeText },
        ],
        equation: charge === 0
          ? `${atom.symbol}（中性原子）`
          : `${atom.symbol}${charge > 0 ? '⁺' : '⁻'}　${atom.atomicNumber} 个质子 · ${electrons} 个电子`,
        visual: { ...atom, electrons, charge },
      });
    }
    case 'molecule': {
      const molecule = MOLECULES[values.molecule];
      return resultFor(lesson, {
        metrics: [
          { label: '化学式', value: molecule.formula },
          { label: '分子构型', value: molecule.geometry },
          { label: '典型键角', value: molecule.angle },
        ],
        equation: molecule.note,
        visual: { molecule, showBonds: values.showBonds },
      });
    }
    case 'crystal': {
      const ions = (values.layers + 1) ** 3;
      return resultFor(lesson, {
        metrics: [
          { label: '模型粒子', value: `${ions} 个离子` },
          { label: '排列方式', value: 'Na⁺ / Cl⁻ 交替' },
          { label: '独立 NaCl 分子', value: '0 个' },
        ],
        visual: { layers: values.layers, separation: values.separation },
      });
    }
    case 'solution': {
      const finalVolume = 50 + values.water;
      const finalConcentration = (values.concentration * 50) / finalVolume;
      let particles;
      let conductivity;
      let degree = null;
      if (values.solute === 'nacl') {
        particles = 'Na⁺、Cl⁻ 与大量 H₂O';
        conductivity = '较强（同浓度定性比较）';
      } else if (values.solute === 'glucose') {
        particles = '葡萄糖分子与 H₂O';
        conductivity = '很弱（模型近似不导电）';
      } else {
        const h = hydroniumWeakAcid({ concentration: finalConcentration, pKa: 4.76 });
        degree = Math.max(0, (h - KW_25C / h) / finalConcentration);
        particles = '大量 CH₃COOH、少量 H₃O⁺ 与 CH₃COO⁻';
        conductivity = '较弱（部分电离）';
      }
      return resultFor(lesson, {
        metrics: [
          { label: '最终浓度', value: `${formatNumber(finalConcentration)} mol/L` },
          { label: '总体积', value: `${finalVolume} mL` },
          { label: '定性导电能力', value: conductivity },
          ...(degree === null ? [] : [{ label: '近似电离度', value: `${formatNumber(degree * 100, 2)}%` }]),
        ],
        equation: particles,
        visual: {
          concentration: finalConcentration,
          dilution: values.water / 100,
          solute: values.solute,
          conductivity,
        },
      });
    }
    case 'enthalpy': {
      const exothermic = values.deltaH < 0;
      return resultFor(lesson, {
        metrics: [
          { label: '焓变 ΔH', value: `${values.deltaH} kJ/mol` },
          { label: '能量方向', value: exothermic ? '体系 → 环境' : values.deltaH > 0 ? '环境 → 体系' : '无净焓变' },
          { label: '能否判断速率', value: '不能' },
        ],
        visual: { energy: values.deltaH, temperature: values.temperature },
        curve: lineCurve('反应前后焓的相对变化', '反应进程', '相对焓 / kJ·mol⁻¹', [
          pointSeries('体系能量', exothermic ? '#d47443' : '#168b7d', [
            { x: 0, y: 0 }, { x: 0.35, y: 0 }, { x: 0.65, y: values.deltaH }, { x: 1, y: values.deltaH },
          ]),
        ]),
      });
    }
    case 'gibbs': {
      const deltaG = gibbsFreeEnergy(values);
      const direction = Math.abs(deltaG) < 1e-9 ? '平衡边界' : deltaG < 0 ? '正向有自发趋势' : '逆向有自发趋势';
      const crossover = values.deltaS === 0 ? null : (1000 * values.deltaH) / values.deltaS;
      const points = linspace(250, 450, 70).map((temperature) => ({
        x: temperature,
        y: gibbsFreeEnergy({ ...values, temperature }),
      }));
      return resultFor(lesson, {
        metrics: [
          { label: 'ΔG', value: `${formatNumber(deltaG)} kJ/mol`, tone: deltaG < 0 ? 'mint' : 'coral' },
          { label: '判断', value: direction },
          { label: 'ΔG = 0 温度', value: crossover > 0 ? `${formatNumber(crossover)} K` : '不在正温区' },
        ],
        visual: { energy: deltaG, temperature: values.temperature },
        curve: lineCurve('温度改变时，能量项与熵项的竞争', 'T / K', 'ΔG / kJ·mol⁻¹', [
          pointSeries('ΔG(T)', '#d47443', points),
        ], [{ x: values.temperature, y: deltaG, label: '当前' }]),
      });
    }
    case 'direction': {
      const K = 10 ** values.logK;
      const Q = reactionQuotient({ reactant: values.reactant, product: values.product });
      const direction = Math.abs(Q - K) < K * 1e-9 ? '已达到平衡' : Q < K ? '正向净反应' : '逆向净反应';
      const total = values.reactant + values.product;
      const equilibriumB = (K / (1 + K)) * total;
      return resultFor(lesson, {
        metrics: [
          { label: '当前 Q', value: formatNumber(Q) },
          { label: '平衡常数 K', value: formatNumber(K) },
          { label: '净变化方向', value: direction, tone: Q < K ? 'mint' : 'coral' },
        ],
        equation: `Q=${formatNumber(Q)}　K=${formatNumber(K)}　→　${direction}`,
        visual: { ratio: equilibriumB / total, direction },
        curve: lineCurve('从当前组成到平衡组成', '归一化进程', '浓度占比', [
          pointSeries('A', '#168b7d', [
            { x: 0, y: values.reactant / total }, { x: 1, y: 1 / (1 + K) },
          ]),
          pointSeries('B', '#d47443', [
            { x: 0, y: values.product / total }, { x: 1, y: K / (1 + K) },
          ]),
        ]),
      });
    }
    case 'rate': {
      const energy = values.activationEnergy * 1000;
      const k = arrheniusRateConstant({ activationEnergy: energy, temperature: values.temperature });
      const reference = arrheniusRateConstant({ activationEnergy: energy, temperature: 298.15 });
      const relativeK = k / reference;
      const points = linspace(0, 10, 80).map((time) => ({
        x: time,
        y: values.concentration * Math.exp(-relativeK * time),
      }));
      return resultFor(lesson, {
        metrics: [
          { label: '相对速率常数', value: `${formatNumber(relativeK)} ×` },
          { label: '相对初速率', value: formatNumber(relativeK * values.concentration) },
          { label: '10 s 后剩余', value: `${formatNumber((points.at(-1).y / values.concentration) * 100, 1)}%` },
        ],
        visual: { rate: relativeK, temperature: values.temperature },
        curve: lineCurve('一级模型中的反应物衰减', 't / s', '[A] / mol·L⁻¹', [
          pointSeries('A', '#a8780b', points),
        ]),
      });
    }
    case 'catalysis': {
      const activationEnergy = values.catalyst ? 35000 : 65000;
      const k = arrheniusRateConstant({ activationEnergy, temperature: values.temperature });
      const reference = arrheniusRateConstant({ activationEnergy: 65000, temperature: 298.15 });
      const relativeK = k / reference;
      const profile = (barrier) => [
        { x: 0, y: 0 }, { x: 0.28, y: 0 }, { x: 0.5, y: barrier },
        { x: 0.72, y: -20 }, { x: 1, y: -20 },
      ];
      return resultFor(lesson, {
        metrics: [
          { label: '模型活化能', value: `${activationEnergy / 1000} kJ/mol` },
          { label: '相对速率常数', value: `${formatNumber(relativeK)} ×` },
          { label: '同温下 K', value: '不因催化改变' },
        ],
        visual: { rate: relativeK, catalyst: values.catalyst, temperature: values.temperature },
        curve: lineCurve('催化剂提供较低能垒的路径（示意）', '反应进程', '相对能量 / kJ·mol⁻¹', [
          pointSeries('无催化剂', '#d47443', profile(65)),
          ...(values.catalyst ? [pointSeries('有催化剂', '#168b7d', profile(35))] : []),
        ]),
      });
    }
    case 'dynamic': {
      const current = reversibleFirstOrder({ ...values, time: values.time });
      const equilibriumA = values.reverse / (values.forward + values.reverse);
      const samples = linspace(0, 10, 80);
      const aPoints = samples.map((time) => ({ x: time, y: reversibleFirstOrder({ ...values, time }).a }));
      const bPoints = samples.map((time) => ({ x: time, y: reversibleFirstOrder({ ...values, time }).b }));
      const forwardRate = values.forward * current.a;
      const reverseRate = values.reverse * current.b;
      return resultFor(lesson, {
        metrics: [
          { label: '当前 A / B', value: `${formatNumber(current.a, 2)} / ${formatNumber(current.b, 2)}` },
          { label: 'v₊ / v₋', value: `${formatNumber(forwardRate, 2)} / ${formatNumber(reverseRate, 2)}` },
          { label: '平衡 A / B', value: `${formatNumber(equilibriumA, 2)} / ${formatNumber(1 - equilibriumA, 2)}` },
        ],
        visual: { ratio: current.b, rate: values.forward + values.reverse },
        curve: lineCurve('正逆反应共同推动组成趋于平衡', 't / s', '归一化浓度', [
          pointSeries('A', '#168b7d', aPoints),
          pointSeries('B', '#d47443', bPoints),
        ], [{ x: values.time, y: current.a, label: 'A 当前' }]),
      });
    }
    case 'acid': {
      const h = hydroniumWeakAcid(values);
      const pH = pHFromHydronium(h);
      const ionized = Math.max(0, h - KW_25C / h);
      const degree = ionized / values.concentration;
      const points = linspace(-3, 0, 70).map((logC) => {
        const concentration = 10 ** logC;
        return { x: concentration, y: pHFromHydronium(hydroniumWeakAcid({ concentration, pKa: values.pKa })) };
      });
      return resultFor(lesson, {
        metrics: [
          { label: 'pH', value: formatNumber(pH, 2), tone: 'coral' },
          { label: '[H₃O⁺]', value: `${formatNumber(h)} mol/L` },
          { label: '电离度', value: `${formatNumber(degree * 100, 2)}%` },
        ],
        visual: { pH, ionization: degree, concentration: values.concentration },
        curve: lineCurve('弱酸总浓度与平衡 pH', 'c / mol·L⁻¹（对数样点）', 'pH', [
          pointSeries('弱酸', '#91aaff', points),
        ], [{ x: values.concentration, y: pH, label: '当前' }]),
      });
    }
    case 'titration': {
      const settings = {
        acidType: values.acidType,
        acidConcentration: values.acidConcentration,
        acidVolumeMl: 25,
        baseConcentration: values.baseConcentration,
        addedBaseMl: values.addedBase,
        pKa: 4.76,
      };
      const pH = titrationPH(settings);
      const equivalence = (values.acidConcentration * 25) / values.baseConcentration;
      const region = values.addedBase < equivalence * 0.995
        ? '计量点前'
        : values.addedBase > equivalence * 1.005 ? '碱过量区' : '计量点附近';
      const end = Math.min(50, Math.max(10, equivalence * 1.8));
      const points = linspace(0, end, 100).map((addedBaseMl) => ({
        x: addedBaseMl,
        y: titrationPH({ ...settings, addedBaseMl }),
      }));
      return resultFor(lesson, {
        metrics: [
          { label: '当前 pH', value: formatNumber(pH, 2), tone: pH < 7 ? 'mint' : 'coral' },
          { label: '理论计量点', value: `${formatNumber(equivalence, 1)} mL` },
          { label: '当前区段', value: region },
        ],
        visual: { pH, added: values.addedBase / 50, region },
        curve: lineCurve('25 mL 酸的 NaOH 滴定曲线', 'V(NaOH) / mL', 'pH', [
          pointSeries(values.acidType === 'weak' ? '弱酸—强碱' : '强酸—强碱', '#91aaff', points),
        ], [
          { x: values.addedBase, y: pH, label: '当前' },
          ...(equivalence <= end ? [{ x: equivalence, y: titrationPH({ ...settings, addedBaseMl: equivalence }), label: '计量点', dashed: true }] : []),
        ]),
      });
    }
    case 'buffer': {
      const current = bufferAfterAddition({
        totalConcentration: values.total,
        ratio: values.ratio,
        strongBase: values.addedBase,
        pKa: 4.76,
      });
      const lower = -0.95 * current.initialAcid;
      const upper = 0.95 * current.initialBase;
      const bufferPoints = linspace(lower, upper, 80).map((strongBase) => ({
        x: strongBase,
        y: bufferAfterAddition({ totalConcentration: values.total, ratio: values.ratio, strongBase }).pH,
      }));
      const waterPoints = linspace(lower, upper, 80).map((amount) => ({
        x: amount,
        y: strongAcidBasePH({
          acidMoles: Math.max(-amount, 0), baseMoles: Math.max(amount, 0), volumeL: 1,
        }),
      }));
      return resultFor(lesson, {
        metrics: [
          { label: '当前 pH', value: current.depleted ? '超出近似范围' : formatNumber(current.pH, 2), tone: current.depleted ? 'coral' : 'mint' },
          { label: 'HA 当前浓度', value: `${formatNumber(Math.max(0, current.acidConcentration))} mol/L` },
          { label: 'A⁻ 当前浓度', value: `${formatNumber(Math.max(0, current.baseConcentration))} mol/L` },
        ],
        equation: current.depleted
          ? '至少一种缓冲组分已耗尽：Henderson–Hasselbalch 近似停止使用。'
          : `pH = 4.76 + lg(${formatNumber(current.baseConcentration)} / ${formatNumber(current.acidConcentration)})`,
        visual: { pH: current.pH, ratio: current.baseConcentration / (current.acidConcentration + current.baseConcentration), depleted: current.depleted },
        curve: lineCurve('缓冲液与纯水加入强碱的响应对比', '强碱加入量 / mol·L⁻¹（负值为强酸）', 'pH', [
          pointSeries('缓冲液', '#168b7d', bufferPoints),
          pointSeries('纯水对照', '#d47443', waterPoints),
        ], current.depleted ? [] : [{ x: values.addedBase, y: current.pH, label: '当前' }]),
      });
    }
    case 'precipitation': {
      const salt = salts[values.salt];
      const current = precipitation1To1({ ...values, ksp: salt.ksp });
      const points = linspace(0.001, 0.2, 80).map((anion) => ({
        x: anion,
        y: precipitation1To1({ cation: values.cation, anion, ksp: salt.ksp }).precipitated,
      }));
      return resultFor(lesson, {
        metrics: [
          { label: '当前 Qsp', value: formatNumber(current.quotient) },
          { label: `${salt.name} 的 Ksp`, value: formatNumber(salt.ksp) },
          { label: '沉淀析出', value: `${formatNumber(current.precipitated)} mol/L` },
        ],
        equation: `${salt.cation} + ${salt.anion} ⇌ ${salt.name}(s)　Qsp ${current.quotient > salt.ksp ? '>' : '≤'} Ksp`,
        visual: { precipitate: current.precipitated, color: salt.color, saturation: current.quotient / salt.ksp },
        curve: lineCurve(`固定 ${salt.cation} 浓度，改变 ${salt.anion}`, `${salt.anion} 初始浓度 / mol·L⁻¹`, '沉淀析出量 / mol·L⁻¹', [
          pointSeries(salt.name, '#d7e0e5', points),
        ], [{ x: values.anion, y: current.precipitated, label: '当前' }]),
      });
    }
    case 'coordination': {
      const current = complexation1To1(values);
      const fraction = values.metal > 0 ? current.complex / values.metal : 0;
      const points = linspace(0, 0.3, 80).map((ligand) => ({
        x: ligand,
        y: complexation1To1({ ...values, ligand }).complex,
      }));
      return resultFor(lesson, {
        metrics: [
          { label: 'ML 平衡浓度', value: `${formatNumber(current.complex)} mol/L` },
          { label: '自由 M 浓度', value: `${formatNumber(current.metal)} mol/L` },
          { label: '金属配位比例', value: `${formatNumber(fraction * 100, 1)}%` },
        ],
        visual: { fraction, complex: current.complex },
        curve: lineCurve('配体总浓度与配位个体生成量', '配体总浓度 / mol·L⁻¹', '[ML] / mol·L⁻¹', [
          pointSeries('ML', '#ff7d86', points),
        ], [{ x: values.ligand, y: current.complex, label: '当前' }]),
      });
    }
    case 'redox': {
      const current = daniellCellVoltage({
        zincConcentration: values.zinc,
        copperConcentration: values.copper,
        temperature: values.temperature,
      });
      const points = linspace(0.01, 2, 80).map((copperConcentration) => ({
        x: copperConcentration,
        y: daniellCellVoltage({ zincConcentration: values.zinc, copperConcentration, temperature: values.temperature }).voltage,
      }));
      return resultFor(lesson, {
        metrics: [
          { label: '电池电压', value: `${formatNumber(current.voltage)} V`, tone: current.voltage > 0 ? 'mint' : 'coral' },
          { label: '反应商 Q', value: formatNumber(current.quotient) },
          { label: '电子方向', value: current.voltage > 0 ? 'Zn → Cu' : '模型中反向' },
        ],
        visual: { voltage: current.voltage, flow: current.voltage >= 0 ? 1 : -1 },
        curve: lineCurve('Cu²⁺ 浓度对 Daniell 电池电压的影响', '[Cu²⁺] / mol·L⁻¹', 'E / V', [
          pointSeries('E', '#91aaff', points),
        ], [{ x: values.copper, y: current.voltage, label: '当前' }]),
      });
    }
    case 'coupled': {
      const current = diamminesilverDissolution(values);
      const points = linspace(0, 1, 80).map((freeAmmonia) => ({
        x: freeAmmonia,
        y: diamminesilverDissolution({ freeAmmonia }).dissolvedSilver,
      }));
      return resultFor(lesson, {
        metrics: [
          { label: '总溶解银', value: `${formatNumber(current.dissolvedSilver)} mol/L` },
          { label: '自由 Ag⁺', value: `${formatNumber(current.freeSilver)} mol/L` },
          { label: '[Ag(NH₃)₂]⁺', value: `${formatNumber(current.complex)} mol/L` },
        ],
        visual: { dissolution: current.dissolvedSilver, freeAmmonia: values.freeAmmonia },
        curve: lineCurve('游离氨浓度与 AgCl 溶解量', '游离 NH₃ / mol·L⁻¹', '总溶解银 / mol·L⁻¹', [
          pointSeries('AgCl 溶解', '#91aaff', points),
        ], [{ x: values.freeAmmonia, y: current.dissolvedSilver, label: '当前' }]),
      });
    }
    default:
      return simulateExtendedLesson(lesson, values);
  }
}
