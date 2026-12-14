import { linspace } from './numerics.js';
import { MOLECULES } from '../data/molecules.js';

const NA = 6.02214076e23;
const R = 8.314462618;
const pointSeries = (name, color, points) => ({ name, color, points });
const lineCurve = (title, xLabel, yLabel, series, markers = []) => ({ title, xLabel, yLabel, series, markers });

function format(value, digits = 3) {
  if (!Number.isFinite(value)) return '—';
  const absolute = Math.abs(value);
  if ((absolute > 0 && absolute < 0.001) || absolute >= 10000) return value.toExponential(2).replace('e-', '×10⁻').replace('e+', '×10');
  return Number(value.toFixed(digits)).toString();
}

function resultFor(lesson, result) {
  return { equation: lesson.equation, analysis: lesson.lenses, curve: null, visual: {}, ...result };
}

const ORBITALS = [
  { name: '1s', n: 1, l: 0, capacity: 2 },
  { name: '2s', n: 2, l: 0, capacity: 2 },
  { name: '2p', n: 2, l: 1, capacity: 6 },
  { name: '3s', n: 3, l: 0, capacity: 2 },
  { name: '3p', n: 3, l: 1, capacity: 6 },
  { name: '4s', n: 4, l: 0, capacity: 2 },
  { name: '3d', n: 3, l: 2, capacity: 10 },
  { name: '4p', n: 4, l: 1, capacity: 6 },
];
const SUPERSCRIPTS = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹', '¹⁰'];
const NOBLE_CORES = [{ z: 18, label: '[Ar]' }, { z: 10, label: '[Ne]' }, { z: 2, label: '[He]' }];

function neutralOccupancy(z) {
  let remaining = z;
  const occupancy = Object.fromEntries(ORBITALS.map((orbital) => [orbital.name, 0]));
  for (const orbital of ORBITALS) {
    const count = Math.min(remaining, orbital.capacity);
    occupancy[orbital.name] = count;
    remaining -= count;
  }
  if (z === 24) { occupancy['4s'] = 1; occupancy['3d'] = 5; }
  if (z === 29) { occupancy['4s'] = 1; occupancy['3d'] = 10; }
  return occupancy;
}

function ionOccupancy(z, charge) {
  const occupancy = neutralOccupancy(z);
  if (charge > 0) {
    let remove = charge;
    const removalOrder = [...ORBITALS].sort((a, b) => b.n - a.n || b.l - a.l);
    for (const orbital of removalOrder) {
      const count = Math.min(remove, occupancy[orbital.name]);
      occupancy[orbital.name] -= count;
      remove -= count;
    }
  } else if (charge < 0) {
    let add = -charge;
    for (const orbital of ORBITALS) {
      const count = Math.min(add, orbital.capacity - occupancy[orbital.name]);
      occupancy[orbital.name] += count;
      add -= count;
    }
  }
  return occupancy;
}

function configurationText(z, charge) {
  const occupancy = ionOccupancy(z, charge);
  const electrons = z - charge;
  let core = { z: 0, label: '' };
  for (const candidate of NOBLE_CORES) {
    if (candidate.z >= electrons) continue;
    const neutralCore = neutralOccupancy(candidate.z);
    const matches = ORBITALS.every((orbital) => {
      const coreCount = neutralCore[orbital.name] || 0;
      return occupancy[orbital.name] >= coreCount;
    });
    if (matches) { core = candidate; break; }
  }
  const coreOccupancy = core.z ? neutralOccupancy(core.z) : {};
  const displayOrder = [...ORBITALS].sort((a, b) => a.n - b.n || a.l - b.l);
  const suffix = displayOrder.map((orbital) => {
    const count = occupancy[orbital.name] - (coreOccupancy[orbital.name] || 0);
    return count > 0 ? `${orbital.name}${SUPERSCRIPTS[count]}` : '';
  }).join('');
  return `${core.label}${suffix}` || '1s⁰';
}

function unpairedElectrons(occupancy) {
  return ORBITALS.reduce((sum, orbital) => {
    const count = occupancy[orbital.name];
    return sum + Math.min(count, orbital.capacity - count);
  }, 0);
}

const IONIZATION_1_36 = [
  1312, 2372, 520, 900, 801, 1086, 1402, 1314, 1681, 2081,
  496, 738, 578, 787, 1012, 1000, 1251, 1521, 419, 590,
  633, 659, 651, 653, 717, 762, 760, 737, 745, 906,
  579, 762, 947, 941, 1140, 1351,
];
const SYMBOLS_1_36 = ['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr'];

const PERIODIC_DATA = {
  2: {
    z: [3, 4, 5, 6, 7, 8, 9, 10], symbols: ['Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne'],
    radius: [152, 112, 85, 77, 75, 73, 72, 69], ionization: [520, 900, 801, 1086, 1402, 1314, 1681, 2081], electronegativity: [0.98, 1.57, 2.04, 2.55, 3.04, 3.44, 3.98, 0],
  },
  3: {
    z: [11, 12, 13, 14, 15, 16, 17, 18], symbols: ['Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar'],
    radius: [186, 160, 143, 118, 110, 103, 99, 97], ionization: [496, 738, 578, 787, 1012, 1000, 1251, 1521], electronegativity: [0.93, 1.31, 1.61, 1.90, 2.19, 2.58, 3.16, 0],
  },
};

const INTERMOLECULAR = {
  water: { formula: 'H₂O', bp: 100, epsilon: 0.65, hydrogenBond: 12, force: '氢键网络、偶极作用与色散力' },
  hf: { formula: 'HF', bp: 19.5, epsilon: 0.8, hydrogenBond: 16, force: '氢键、偶极作用与色散力' },
  ammonia: { formula: 'NH₃', bp: -33.3, epsilon: 0.7, hydrogenBond: 8, force: '氢键、偶极作用与色散力' },
  methane: { formula: 'CH₄', bp: -161.5, epsilon: 0.15, hydrogenBond: 0, force: '色散力为主' },
  chlorine: { formula: 'Cl₂', bp: -34.0, epsilon: 1.2, hydrogenBond: 0, force: '较强色散力为主' },
};

const CELLS = {
  sc: { name: '简单立方', z: '1 个原子', cn: '6', efficiency: '52.4%', relation: 'a=2r' },
  bcc: { name: '体心立方', z: '2 个原子', cn: '8', efficiency: '68.0%', relation: '√3a=4r' },
  fcc: { name: '面心立方', z: '4 个原子', cn: '12', efficiency: '74.0%', relation: '√2a=4r' },
  nacl: { name: 'NaCl 型', z: '4 个 NaCl', cn: 'Na⁺、Cl⁻ 均为 6', efficiency: '离子硬球模型另行计算', relation: 'Cl⁻ FCC，Na⁺ 占八面体空隙' },
  cscl: { name: 'CsCl 型', z: '1 个 CsCl', cn: 'Cs⁺、Cl⁻ 均为 8', efficiency: '离子硬球模型另行计算', relation: '顶点与体心为不同离子' },
};

const METALS = {
  na: { symbol: 'Na', mass: 22.99, electrons: 1, enthalpyPerMol: -184.3, product: 'NaOH（溶液）', phenomenon: '放热、产生 H₂，溶液呈碱性；焰色黄色' },
  k: { symbol: 'K', mass: 39.10, electrons: 1, enthalpyPerMol: -196.6, product: 'KOH（溶液）', phenomenon: '反应剧烈、产生 H₂；焰色浅紫（注意钠干扰）' },
  mg: { symbol: 'Mg', mass: 24.305, electrons: 2, enthalpyPerMol: -353.0, product: 'Mg(OH)₂（难溶）', phenomenon: '冷水反应受氧化膜阻碍，理论产物不等于可见速率' },
  ca: { symbol: 'Ca', mass: 40.078, electrons: 2, enthalpyPerMol: -431.0, product: 'Ca(OH)₂（微溶）', phenomenon: '产生 H₂ 与碱性体系，可能有白色 Ca(OH)₂；焰色砖红' },
};

const P_BLOCK = {
  co2: { equation: 'CO₂+Ca(OH)₂→CaCO₃↓+H₂O', ratio: 1, product: 'CaCO₃', productLabel: '理论 CaCO₃', phenomenon: '白色沉淀；实际过量 CO₂ 可进一步使沉淀溶解', color: '#91aaff' },
  ammonia: { equation: 'NH₃+HCl→NH₄Cl(s)', ratio: 1, product: 'NH₄Cl', productLabel: '理论 NH₄Cl', phenomenon: '固体 NH₄Cl 微粒形成白烟，不属于氧化还原', color: '#66cdbc' },
  peroxide: { equation: '2H₂O₂→2H₂O+O₂↑', ratio: null, product: 'O₂', productLabel: '理论 O₂', phenomenon: '产生 O₂ 气泡；催化剂改变速率而不改变理论总量', color: '#d7a84b' },
};

const HALOGENS = {
  cl2: { formula: 'Cl₂', ion: 'Cl⁻', potential: 1.36, color: '#45bd78' },
  br2: { formula: 'Br₂', ion: 'Br⁻', potential: 1.07, color: '#d47443' },
  i2: { formula: 'I₂', ion: 'I⁻', potential: 0.54, color: '#8874df' },
};
const HALIDES = {
  nacl: { ion: 'Cl⁻', product: 'cl2' }, nabr: { ion: 'Br⁻', product: 'br2' }, nai: { ion: 'I⁻', product: 'i2' },
};

const COMPLEXES = {
  'fe-scn': { metal: 'Fe³⁺', ligand: 'SCN⁻', complex: 'FeSCN²⁺', n: 1, beta: 8.9e2, phenomenon: '血红色配位物种用于 Fe³⁺ 辅助检验' },
  'cu-nh3': { metal: 'Cu²⁺', ligand: 'NH₃', complex: '[Cu(NH₃)₄]²⁺', n: 4, beta: 5e12, phenomenon: '深蓝色溶液；少量氨水阶段还可能出现 Cu(OH)₂' },
  'ag-nh3': { metal: 'Ag⁺', ligand: 'NH₃', complex: '[Ag(NH₃)₂]⁺', n: 2, beta: 1.6e7, phenomenon: '形成二氨合银，可促进某些银盐沉淀溶解' },
};

export function simulateExtendedLesson(lesson, values) {
  switch (lesson.model) {
    case 'mole': {
      const moles = values.mass / values.molarMass;
      const particles = moles * NA;
      const extent = moles / values.coefficient;
      const points = linspace(0, 20, 80).map((mass) => ({ x: mass, y: mass / values.molarMass }));
      return resultFor(lesson, {
        metrics: [{ label: '物质的量', value: `${format(moles)} mol` }, { label: '指定基本单元数', value: `${format(particles)} 个` }, { label: '可支持反应进度 ξ', value: `${format(extent)} mol` }],
        equation: `n=${format(values.mass)}/${format(values.molarMass)}=${format(moles)} mol；ξ=n/a=${format(extent)} mol`,
        curve: lineCurve('质量与物质的量的线性关系', 'm / g', 'n / mol', [pointSeries(`M=${values.molarMass} g/mol`, '#168b7d', points)], [{ x: values.mass, y: moles, label: '当前样品' }]),
      });
    }
    case 'limiting': {
      const limitA = values.molesA / values.coefficientA;
      const limitB = values.molesB / values.coefficientB;
      const extent = Math.min(limitA, limitB);
      const theoreticalMass = extent * values.productMolarMass;
      const actualMass = theoreticalMass * values.yieldPercent / 100;
      const limiting = Math.abs(limitA - limitB) < 1e-10 ? 'A 与 B 恰好等量反应' : limitA < limitB ? 'A 限量' : 'B 限量';
      const points = linspace(0.05, 1, 90).map((molesB) => {
        const xi = Math.min(limitA, molesB / values.coefficientB);
        return { x: molesB, y: xi * values.productMolarMass * values.yieldPercent / 100 };
      });
      return resultFor(lesson, {
        metrics: [{ label: '限量判断', value: limiting }, { label: '理论产物质量', value: `${format(theoreticalMass)} g` }, { label: '实际产物质量', value: `${format(actualMass)} g` }, { label: 'A / B 剩余', value: `${format(values.molesA - values.coefficientA * extent)} / ${format(values.molesB - values.coefficientB * extent)} mol` }],
        equation: `ξmax=min(${format(limitA)}, ${format(limitB)})=${format(extent)} mol；m实际=${format(actualMass)} g`,
        curve: lineCurve('固定 A，改变 B 时的实际产物质量', 'n₀(B) / mol', 'm(P) / g', [pointSeries('产物 P', '#d47443', points)], [{ x: values.molesB, y: actualMass, label: '当前投料' }]),
      });
    }
    case 'gas': {
      const totalMoles = values.molesA + values.molesB;
      const pressure = totalMoles * R * values.temperature / values.volume;
      const pressureA = values.molesA * R * values.temperature / values.volume;
      const pressureB = values.molesB * R * values.temperature / values.volume;
      const fractionA = totalMoles ? values.molesA / totalMoles : 0;
      const points = linspace(2, 30, 90).map((volume) => ({ x: volume, y: totalMoles * R * values.temperature / volume }));
      return resultFor(lesson, {
        metrics: [{ label: '总压', value: `${format(pressure)} kPa` }, { label: 'A / B 分压', value: `${format(pressureA)} / ${format(pressureB)} kPa` }, { label: 'A 的摩尔分数', value: format(fractionA, 2) }],
        equation: `p总=${format(totalMoles)}×8.314×${values.temperature}/${values.volume}=${format(pressure)} kPa`,
        curve: lineCurve('等温、总物质的量固定时的 p—V 关系', 'V / L', 'p总 / kPa', [pointSeries('理想混合气体', '#168b7d', points)], [{ x: values.volume, y: pressure, label: '当前状态' }]),
      });
    }
    case 'vapor': {
      const saturationPressure = (temperature) => 10 ** (8.07131 - 1730.63 / (233.426 + temperature)) * 0.133322368;
      const pressure = saturationPressure(values.temperature);
      const difference = values.externalPressure - pressure;
      const state = Math.abs(difference) <= Math.max(0.05, pressure * 0.002)
        ? '气液平衡'
        : difference > 0 ? '液相稳定' : '气相稳定';
      const boilingPoint = 1730.63 / (8.07131 - Math.log10(values.externalPressure / 0.133322368)) - 233.426;
      const points = linspace(0, 120, 121).map((temperature) => ({ x: temperature, y: saturationPressure(temperature) }));
      const externalPoints = [{ x: 0, y: values.externalPressure }, { x: 120, y: values.externalPressure }];
      return resultFor(lesson, {
        metrics: [
          { label: '饱和蒸气压', value: `${format(pressure)} kPa` },
          { label: '当前状态判断', value: state },
          { label: '该外压下预计沸点', value: `${format(boilingPoint, 1)} ℃` },
        ],
        equation: `p*(${values.temperature} ℃)=${format(pressure)} kPa；p外=${format(values.externalPressure)} kPa → ${state}`,
        curve: lineCurve('水的饱和蒸气压与外界压力', 't / ℃', 'p / kPa', [
          pointSeries('饱和蒸气压', '#168b7d', points),
          pointSeries('外界压力', '#d47443', externalPoints),
        ], [{ x: values.temperature, y: pressure, label: '当前温度' }]),
      });
    }
    case 'electron-config': {
      const z = Math.round(values.atomicNumber);
      const charge = Math.round(values.charge);
      const electrons = z - charge;
      if (electrons < 0 || electrons > 36) throw new RangeError('本课程只处理 0—36 个电子的粒子。');
      const occupancy = ionOccupancy(z, charge);
      const config = configurationText(z, charge);
      const unpaired = unpairedElectrons(occupancy);
      const outerN = Math.max(...ORBITALS.filter((orbital) => occupancy[orbital.name] > 0).map((orbital) => orbital.n));
      const outerElectrons = ORBITALS.filter((orbital) => orbital.n === outerN).reduce((sum, orbital) => sum + occupancy[orbital.name], 0);
      const points = IONIZATION_1_36.map((energy, index) => ({ x: index + 1, y: energy }));
      return resultFor(lesson, {
        metrics: [{ label: '简化电子排布', value: config }, { label: '电子数 / 最高主层电子', value: `${electrons} / ${outerElectrons}` }, { label: '孤立原子模型未成对电子', value: `${unpaired} 个` }],
        equation: `${SYMBOLS_1_36[z - 1]}${charge ? `${charge > 0 ? '⁺' : '⁻'}${Math.abs(charge) === 1 ? '' : Math.abs(charge)}` : ''}：${config}`,
        visual: { atomicNumber: z, electrons, charge, symbol: SYMBOLS_1_36[z - 1] },
        curve: lineCurve('1—36 号元素的第一电离能', '原子序数 Z', 'I₁ / kJ·mol⁻¹', [pointSeries('实验数据', '#168b7d', points)], [{ x: z, y: IONIZATION_1_36[z - 1], label: '当前元素' }]),
      });
    }
    case 'polarity': {
      const molecule = MOLECULES[values.molecule];
      const center = molecule.atoms[0].position;
      const vector = [0, 0, 0];
      for (const [from, to] of molecule.bonds) {
        if (from !== 0) continue;
        const raw = molecule.atoms[to].position.map((coordinate, index) => coordinate - center[index]);
        const length = Math.hypot(...raw);
        raw.forEach((coordinate, index) => { vector[index] += coordinate / length; });
      }
      const vectorSum = Math.hypot(...vector);
      const relativeDipole = vectorSum / molecule.bonds.length * values.bondPolarity;
      const polar = relativeDipole > 0.01;
      return resultFor(lesson, {
        metrics: [{ label: '分子构型', value: molecule.geometry }, { label: '相对键偶极合量', value: format(relativeDipole, 2) }, { label: '键矢量模型判断', value: polar ? '存在非零合偶极' : '键偶极抵消' }],
        equation: `${molecule.formula}：Σμ键 的归一化合量=${format(relativeDipole, 2)}；真实分子还需考虑孤对电子与电子云。`,
        visual: { molecule, showBonds: values.showBonds },
      });
    }
    case 'intermolecular': {
      const substance = INTERMOLECULAR[values.substance];
      const potential = (distance) => {
        const lj = 4 * substance.epsilon * (distance ** -12 - distance ** -6);
        const directional = substance.hydrogenBond * Math.exp(-((distance - 1) ** 2) / 0.12);
        return lj - directional;
      };
      const points = linspace(0.85, 2.5, 100).map((distance) => ({ x: distance, y: potential(distance) }));
      return resultFor(lesson, {
        metrics: [{ label: '常压沸点参考', value: `${substance.bp} °C` }, { label: '主要作用组合', value: substance.force }, { label: '当前归一化势能', value: `${format(potential(values.distance))} kJ/mol` }],
        equation: `${substance.formula}：U(r)=LJ 色散项−方向性吸引示意；RT=${format(R * values.temperature / 1000)} kJ/mol`,
        curve: lineCurve(`${substance.formula} 的分子间作用势能示意`, '相对距离 r/σ', 'U / kJ·mol⁻¹', [pointSeries('作用势能', '#168b7d', points)], [{ x: values.distance, y: potential(values.distance), label: '当前距离' }]),
      });
    }
    case 'unit-cell': {
      const cell = CELLS[values.packing];
      return resultFor(lesson, {
        metrics: [{ label: '晶胞实际粒子数 Z', value: cell.z }, { label: '最近邻配位数', value: cell.cn }, { label: '理想空间利用率', value: cell.efficiency }],
        equation: `${cell.name}：${cell.relation}；ρ=ZM/(Nₐa³)`,
        visual: { packing: values.packing, layers: 1, separation: 0 },
      });
    }
    case 'first-law': {
      const deltaU = values.heat + values.work;
      const deltaT = values.heat / values.heatCapacity;
      const points = linspace(-100, 100, 90).map((heat) => ({ x: heat, y: heat + values.work }));
      return resultFor(lesson, {
        metrics: [{ label: '内能变化 ΔU', value: `${format(deltaU)} kJ`, tone: deltaU >= 0 ? 'mint' : 'coral' }, { label: '显热演示 ΔT=q/C', value: `${format(deltaT)} K` }, { label: '恒压热与焓', value: '满足限定条件时 qp=ΔH' }],
        equation: `ΔU=q+w=${values.heat}+(${values.work})=${format(deltaU)} kJ`,
        curve: lineCurve('固定功输入时，热量与内能变化', 'q / kJ', 'ΔU / kJ', [pointSeries(`w=${values.work} kJ`, '#d47443', points)], [{ x: values.heat, y: deltaU, label: '当前过程' }]),
      });
    }
    case 'periodic': {
      const data = PERIODIC_DATA[values.period];
      const propertyLabels = { radius: '原子半径 / pm', ionization: '第一电离能 / kJ·mol⁻¹', electronegativity: '电负性（Pauling）' };
      const valuesForProperty = data[values.property];
      const points = data.z.map((z, index) => ({ x: z, y: valuesForProperty[index] }));
      const latest = points.at(-1);
      const first = points[0];
      const trend = values.property === 'radius' ? '总体减小' : '总体增大，存在局部例外';
      return resultFor(lesson, {
        metrics: [{ label: '比较范围', value: `${data.symbols[0]}—${data.symbols.at(-1)}` }, { label: '总体趋势', value: trend }, { label: '首 / 末元素数值', value: `${format(first.y)} / ${format(latest.y)}` }],
        equation: values.property === 'electronegativity' ? '稀有气体 0 为无常用 Pauling 数值的图上占位，不参与大小比较。' : '总体趋势来自有效核电荷与排布；局部例外需写出相邻元素价层结构。',
        curve: lineCurve(`${values.period === '2' ? '第二' : '第三'}周期元素的${propertyLabels[values.property]}`, '原子序数 Z', propertyLabels[values.property], [pointSeries('周期数据', '#6479ce', points)]),
      });
    }
    case 's-block': {
      const metal = METALS[values.metal];
      const moles = values.mass / metal.mass;
      const hydrogenMoles = moles * metal.electrons / 2;
      const hydrogenVolume = hydrogenMoles * R * 298 / 100;
      const heat = moles * metal.enthalpyPerMol;
      const points = linspace(0.01, 1, 90).map((mass) => ({ x: mass, y: mass / metal.mass * metal.electrons / 2 * R * 298 / 100 }));
      return resultFor(lesson, {
        metrics: [{ label: '金属物质的量', value: `${format(moles)} mol` }, { label: '理论 H₂ 体积', value: `${format(hydrogenVolume)} L（298 K、100 kPa）` }, { label: '近似反应放热', value: `${format(-heat)} kJ` }],
        equation: `${metal.symbol} → ${metal.product} + H₂；${metal.phenomenon}`,
        curve: lineCurve(`${metal.symbol} 质量与理论产氢体积`, '金属质量 / g', 'V(H₂) / L', [pointSeries('298 K、100 kPa', '#d47443', points)], [{ x: values.mass, y: hydrogenVolume, label: '当前投料' }]),
      });
    }
    case 'p-block': {
      const system = P_BLOCK[values.system];
      let productAmount;
      let limiting;
      if (values.system === 'peroxide') {
        productAmount = values.amountA / 2;
        limiting = 'H₂O₂ 决定理论产量';
      } else {
        const extent = Math.min(values.amountA, values.amountB);
        productAmount = extent;
        limiting = Math.abs(values.amountA - values.amountB) < 1e-10 ? '两反应物恰好完全反应' : values.amountA < values.amountB ? '第一种反应物限量' : '第二种反应物限量';
      }
      const points = linspace(0.001, 0.1, 90).map((amountA) => ({ x: amountA, y: values.system === 'peroxide' ? amountA / 2 : Math.min(amountA, values.amountB) }));
      return resultFor(lesson, {
        metrics: [{ label: system.productLabel, value: `${format(productAmount)} mol` }, { label: '物料约束', value: limiting }, { label: '速率条件', value: values.system === 'peroxide' ? (values.catalyst ? '使用催化剂，达到结果更快' : '无催化剂，模型速率不作定量') : '按完全反应计算理论量' }],
        equation: `${system.equation}；${system.phenomenon}`,
        curve: lineCurve(`${system.product} 理论量与第一种反应物投料`, '第一种反应物 / mol', `${system.product} / mol`, [pointSeries('理论产量', system.color, points)], [{ x: values.amountA, y: productAmount, label: '当前投料' }]),
      });
    }
    case 'halogen': {
      const halogen = HALOGENS[values.halogen];
      const halide = HALIDES[values.halide];
      const displaced = HALOGENS[halide.product];
      const voltage = halogen.potential - displaced.potential;
      const favorable = voltage > 0;
      const extent = favorable ? Math.min(values.halogenMoles, values.halideMoles / 2) : 0;
      const points = linspace(0, 0.1, 90).map((halideMoles) => ({ x: halideMoles, y: favorable ? Math.min(values.halogenMoles, halideMoles / 2) : 0 }));
      return resultFor(lesson, {
        metrics: [{ label: '标准电势差 E°cell', value: `${format(voltage, 2)} V`, tone: favorable ? 'mint' : 'coral' }, { label: `理论 ${displaced.formula} 生成量`, value: `${format(extent)} mol` }, { label: '标准条件方向', value: favorable ? '正向置换有利' : voltage === 0 ? '无净置换' : '正向不利' }],
        equation: favorable ? `${halogen.formula}+2${halide.ion}→2${halogen.ion}+${displaced.formula}；E°=${format(voltage, 2)} V` : `${halogen.formula} 与 ${halide.ion}：标准条件下正向置换不利`,
        curve: lineCurve('卤离子投料与被置换单质理论量', '卤离子初始量 / mol', `${displaced.formula} / mol`, [pointSeries('完全反应近似', displaced.color, points)], [{ x: values.halideMoles, y: extent, label: '当前投料' }]),
      });
    }
    case 'transition': {
      const system = COMPLEXES[values.system];
      const formationTerm = system.beta * values.ligand ** system.n;
      const freeMetal = values.metal / (1 + formationTerm);
      const complex = values.metal - freeMetal;
      const fraction = formationTerm / (1 + formationTerm);
      const points = linspace(0.0001, 0.2, 100).map((ligand) => {
        const term = system.beta * ligand ** system.n;
        return { x: ligand, y: term / (1 + term) * 100 };
      });
      return resultFor(lesson, {
        metrics: [{ label: '自由金属浓度', value: `${format(freeMetal)} mol/L` }, { label: '目标配合物浓度', value: `${format(complex)} mol/L` }, { label: '金属配位比例', value: `${format(fraction * 100, 2)}%` }],
        equation: `${system.metal}+${system.n}${system.ligand}⇌${system.complex}；${system.phenomenon}`,
        visual: { freeMetal, complex, fraction },
        curve: lineCurve(`${system.complex} 的配位比例与游离配体`, `游离 ${system.ligand} / mol·L⁻¹`, '配位比例 / %', [pointSeries('单一配合物近似', '#8874df', points)], [{ x: values.ligand, y: fraction * 100, label: '当前条件' }]),
      });
    }
    default:
      throw new Error(`未实现的实验模型：${lesson.model}`);
  }
}
