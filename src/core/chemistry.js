import { bisect } from './numerics.js';

export const KW_25C = 1e-14;
export const R = 8.314462618;
export const F = 96485.33212;

function requirePositive(value, name, { allowZero = false } = {}) {
  if (!Number.isFinite(value) || (allowZero ? value < 0 : value <= 0)) {
    throw new RangeError(`${name} 必须是${allowZero ? '非负' : '正'}的有限数。`);
  }
}

export function pHFromHydronium(hydronium) {
  requirePositive(hydronium, '水合氢离子浓度');
  return -Math.log10(hydronium);
}

/** 强酸强碱混合，保留极稀和近中性情况下的水的自耦电离。 */
export function strongAcidBasePH({ acidMoles, baseMoles, volumeL }) {
  requirePositive(acidMoles, '酸的物质的量', { allowZero: true });
  requirePositive(baseMoles, '碱的物质的量', { allowZero: true });
  requirePositive(volumeL, '溶液总体积');
  const netStrongAcid = (acidMoles - baseMoles) / volumeL;
  const root = Math.sqrt(netStrongAcid ** 2 + 4 * KW_25C);
  // 强碱过量时使用有理化形式，避免两个近似大数相减损失有效数字。
  const hydronium = netStrongAcid >= 0
    ? (netStrongAcid + root) / 2
    : (2 * KW_25C) / (root - netStrongAcid);
  return pHFromHydronium(hydronium);
}

/**
 * 单一弱酸 HA 在水中的电荷平衡：
 * h + B = Kw/h + Ka*Ct/(Ka+h)，B 为强碱阳离子浓度。
 * 用二分法求解，可同时覆盖纯弱酸及其被强碱滴定的各区段。
 */
export function hydroniumWeakAcid({
  concentration,
  pKa = 4.76,
  strongBaseConcentration = 0,
}) {
  requirePositive(concentration, '弱酸总浓度', { allowZero: true });
  requirePositive(strongBaseConcentration, '强碱浓度', { allowZero: true });
  requirePositive(pKa, 'pKa');
  const Ka = 10 ** -pKa;
  const residual = (h) =>
    h +
    strongBaseConcentration -
    KW_25C / h -
    (Ka * concentration) / (Ka + h);
  const upper = Math.max(
    1,
    concentration + strongBaseConcentration + Math.sqrt(KW_25C),
  );
  return bisect(residual, 1e-300, upper, {
    tolerance: 1e-13,
    maxIterations: 300,
  });
}

export function weakAcidPH({ concentration, pKa = 4.76 }) {
  return pHFromHydronium(hydroniumWeakAcid({ concentration, pKa }));
}

export function titrationPH({
  acidType = 'weak',
  acidConcentration = 0.1,
  acidVolumeMl = 25,
  baseConcentration = 0.1,
  addedBaseMl = 0,
  pKa = 4.76,
}) {
  requirePositive(acidConcentration, '酸浓度');
  requirePositive(acidVolumeMl, '酸体积');
  requirePositive(baseConcentration, '碱浓度');
  requirePositive(addedBaseMl, '加入碱体积', { allowZero: true });
  const totalVolumeMl = acidVolumeMl + addedBaseMl;
  const volumeL = totalVolumeMl / 1000;
  const baseMoles = (baseConcentration * addedBaseMl) / 1000;

  if (acidType === 'strong') {
    const acidMoles = (acidConcentration * acidVolumeMl) / 1000;
    return strongAcidBasePH({ acidMoles, baseMoles, volumeL });
  }
  if (acidType !== 'weak') throw new RangeError('未知酸类型。');

  const totalAcidConcentration =
    (acidConcentration * acidVolumeMl) / totalVolumeMl;
  const strongBaseConc = baseMoles / volumeL;
  return pHFromHydronium(
    hydroniumWeakAcid({
      concentration: totalAcidConcentration,
      pKa,
      strongBaseConcentration: strongBaseConc,
    }),
  );
}

/** Henderson–Hasselbalch 近似；两种缓冲组分都必须足量存在。 */
export function bufferPH({ acidConcentration, baseConcentration, pKa = 4.76 }) {
  requirePositive(acidConcentration, '弱酸组分浓度');
  requirePositive(baseConcentration, '共轭碱组分浓度');
  requirePositive(pKa, 'pKa');
  return pKa + Math.log10(baseConcentration / acidConcentration);
}

export function bufferAfterAddition({
  totalConcentration = 0.2,
  ratio = 1,
  strongBase = 0,
  pKa = 4.76,
}) {
  requirePositive(totalConcentration, '缓冲液总浓度');
  requirePositive(ratio, '共轭碱与弱酸比例');
  if (!Number.isFinite(strongBase)) {
    throw new RangeError('加入强碱量必须是有限数；负值表示加入强酸。');
  }
  const initialAcid = totalConcentration / (1 + ratio);
  const initialBase = totalConcentration - initialAcid;
  const acidConcentration = initialAcid - strongBase;
  const baseConcentration = initialBase + strongBase;
  const depleted = acidConcentration <= 0 || baseConcentration <= 0;
  return {
    pH: depleted
      ? null
      : bufferPH({ acidConcentration, baseConcentration, pKa }),
    initialAcid,
    initialBase,
    acidConcentration,
    baseConcentration,
    depleted,
  };
}

/** 1:1 难溶盐 MA；无初始沉淀且 Q≤Ksp 时保持不饱和。 */
export function precipitation1To1({ cation, anion, ksp = 1.8e-10 }) {
  requirePositive(cation, '阳离子浓度', { allowZero: true });
  requirePositive(anion, '阴离子浓度', { allowZero: true });
  requirePositive(ksp, 'Ksp');
  const quotient = cation * anion;
  if (quotient <= ksp) {
    return {
      quotient,
      precipitated: 0,
      cation,
      anion,
      saturated: Math.abs(quotient - ksp) <= ksp * 1e-9,
    };
  }
  const precipitated =
    (cation + anion - Math.sqrt((cation - anion) ** 2 + 4 * ksp)) / 2;
  return {
    quotient,
    precipitated,
    cation: cation - precipitated,
    anion: anion - precipitated,
    saturated: true,
  };
}

/** M + L ⇌ ML 的解析解，使用二次方程的稳定求根形式。 */
export function complexation1To1({ metal, ligand, formationConstant = 200 }) {
  requirePositive(metal, '金属离子总浓度', { allowZero: true });
  requirePositive(ligand, '配体总浓度', { allowZero: true });
  requirePositive(formationConstant, '形成常数');
  if (metal === 0 || ligand === 0) {
    return { metal, ligand, complex: 0 };
  }
  const k = formationConstant;
  const b = k * (metal + ligand) + 1;
  const c = k * metal * ligand;
  const discriminant = Math.max(0, b ** 2 - 4 * k * c);
  const complex = (2 * c) / (b + Math.sqrt(discriminant));
  return {
    metal: metal - complex,
    ligand: ligand - complex,
    complex,
  };
}

/**
 * AgCl(s) 与游离 NH3 的耦合平衡教学模型。
 * 游离 NH3 是模型输入而非总氨浓度；假定固体足量且无其他银物种。
 */
export function diamminesilverDissolution({
  freeAmmonia,
  ksp = 1.8e-10,
  formationConstant = 1.6e7,
}) {
  requirePositive(freeAmmonia, '游离氨浓度', { allowZero: true });
  requirePositive(ksp, 'Ksp');
  requirePositive(formationConstant, '累积形成常数');
  const dissolvedSilver = Math.sqrt(
    ksp * (1 + formationConstant * freeAmmonia ** 2),
  );
  const freeSilver = ksp / dissolvedSilver;
  const complex =
    formationConstant * freeSilver * freeAmmonia ** 2;
  return { dissolvedSilver, freeSilver, complex };
}

export function gibbsFreeEnergy({ deltaH, deltaS, temperature }) {
  if (![deltaH, deltaS].every(Number.isFinite)) {
    throw new RangeError('焓变和熵变必须是有限数。');
  }
  requirePositive(temperature, '热力学温度');
  return deltaH - (temperature * deltaS) / 1000;
}

export function reactionQuotient({ reactant, product }) {
  requirePositive(reactant, '反应物浓度');
  requirePositive(product, '产物浓度', { allowZero: true });
  return product / reactant;
}

export function arrheniusRateConstant({
  activationEnergy,
  temperature,
  preExponential = 1,
}) {
  requirePositive(activationEnergy, '活化能', { allowZero: true });
  requirePositive(temperature, '热力学温度');
  requirePositive(preExponential, '指前因子');
  return preExponential * Math.exp(-activationEnergy / (R * temperature));
}

/** A ⇌ B，正逆均为一级反应，总浓度归一化为 1。 */
export function reversibleFirstOrder({ forward, reverse, time, initialA = 1 }) {
  requirePositive(forward, '正向速率常数', { allowZero: true });
  requirePositive(reverse, '逆向速率常数', { allowZero: true });
  requirePositive(time, '时间', { allowZero: true });
  requirePositive(initialA, '初始 A 浓度', { allowZero: true });
  if (forward + reverse === 0) return { a: initialA, b: 1 - initialA };
  const equilibriumA = reverse / (forward + reverse);
  const a =
    equilibriumA +
    (initialA - equilibriumA) * Math.exp(-(forward + reverse) * time);
  return { a, b: 1 - a };
}

/** Zn + Cu²⁺ ⇌ Zn²⁺ + Cu，25 °C 附近采用能斯特方程。 */
export function daniellCellVoltage({
  zincConcentration = 1,
  copperConcentration = 1,
  temperature = 298.15,
}) {
  requirePositive(zincConcentration, '锌离子浓度');
  requirePositive(copperConcentration, '铜离子浓度');
  requirePositive(temperature, '热力学温度');
  const quotient = zincConcentration / copperConcentration;
  const voltage =
    1.1 - ((R * temperature) / (2 * F)) * Math.log(quotient);
  return { voltage, quotient };
}
