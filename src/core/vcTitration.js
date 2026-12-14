/** 维生素 C 碘量滴定共用模型：C₆H₈O₆ + I₂ → C₆H₆O₆ + 2I⁻ + 2H⁺（08 酸碱章与 10 电化学章共用）。 */
export const VC_MOLAR_MASS = 176.12;
export const I2_MOLARITY = 0.0500;

const round = (value, digits = 4) => Number(value.toFixed(digits));

export function createVcTitration(vcMmol) {
  return { vcMmol: round(vcMmol, 4), addedMl: 0, starch: false, recorded: false, recordMl: null };
}

export function vcEquivalenceMl(titration) {
  return round(titration.vcMmol / I2_MOLARITY, 3);
}

export function vcAddI2(titration, ml) {
  const step = Math.max(0.01, round(Number(ml) || 0, 2));
  return { ...titration, addedMl: round(titration.addedMl + step, 2) };
}

export function vcAddStarch(titration) {
  return { ...titration, starch: true };
}

export function vcOvershootMl(titration) {
  return Math.max(0, round(titration.addedMl - vcEquivalenceMl(titration), 3));
}

/** 液面颜色：加了淀粉到等当点即蓝黑；没加淀粉只能靠过量碘的浅黄判断，终点很难看准。 */
export function vcAppearance(titration) {
  if (titration.addedMl < vcEquivalenceMl(titration)) {
    return titration.starch ? '无色（淀粉已加，碘还未过量）' : '近无色';
  }
  return titration.starch ? '蓝黑色，不褪' : '浅黄色（碘已过量，但没有淀粉不好判断终点）';
}

export function vcRecord(titration) {
  return { ...titration, recorded: true, recordMl: titration.addedMl };
}

/** 按记录体积算 VC 质量（mg）= V(mL) × c(mol/L) × M(g/mol)。 */
export function vcMassMg(titration) {
  if (titration.recordMl === null) return null;
  return round(titration.recordMl * I2_MOLARITY * VC_MOLAR_MASS, 1);
}

export function vcTrueMassMg(titration) {
  return round(titration.vcMmol * VC_MOLAR_MASS, 1);
}
