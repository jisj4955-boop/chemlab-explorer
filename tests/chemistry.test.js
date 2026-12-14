import { describe, expect, it } from 'vitest';
import {
  arrheniusRateConstant,
  bufferAfterAddition,
  bufferPH,
  complexation1To1,
  daniellCellVoltage,
  diamminesilverDissolution,
  gibbsFreeEnergy,
  hydroniumWeakAcid,
  pHFromHydronium,
  precipitation1To1,
  reactionQuotient,
  reversibleFirstOrder,
  strongAcidBasePH,
  titrationPH,
  weakAcidPH,
} from '../src/core/chemistry.js';
import { bisect } from '../src/core/numerics.js';

const close = (actual, expected, precision = 6) => expect(actual).toBeCloseTo(expected, precision);

describe('数值求根', () => {
  it('求出单调函数的根', () => close(bisect((x) => x * x - 2, 0, 2), Math.SQRT2, 10));
  it('端点未夹住根时明确报错', () => expect(() => bisect((x) => x * x + 1, -1, 1)).toThrow(/夹住根/));
  it('拒绝无效区间', () => expect(() => bisect((x) => x, 1, 1)).toThrow(RangeError));
});

describe('酸碱计算', () => {
  it('强酸 pH', () => close(strongAcidBasePH({ acidMoles: 0.1, baseMoles: 0, volumeL: 1 }), 1, 10));
  it('强碱 pH', () => close(strongAcidBasePH({ acidMoles: 0, baseMoles: 0.1, volumeL: 1 }), 13, 10));
  it('等量强酸强碱在 25°C 为中性', () => close(strongAcidBasePH({ acidMoles: 1, baseMoles: 1, volumeL: 1 }), 7, 10));
  it('极稀强酸不会得到碱性 pH', () => {
    const pH = strongAcidBasePH({ acidMoles: 1e-8, baseMoles: 0, volumeL: 1 });
    expect(pH).toBeGreaterThan(6.9);
    expect(pH).toBeLessThan(7);
  });
  it('0.1 M、pKa=4.76 的弱酸精确模型 pH 约 2.883', () => close(weakAcidPH({ concentration: 0.1, pKa: 4.76 }), 2.88286, 4));
  it('弱酸平衡满足近似 Ka 表达式', () => {
    const h = hydroniumWeakAcid({ concentration: 0.1, pKa: 4.76 });
    const Ka = 10 ** -4.76;
    close((h * h) / (0.1 - h), Ka, 9);
  });
  it('强酸强碱滴定计量点为中性', () => close(titrationPH({
    acidType: 'strong', acidConcentration: 0.1, acidVolumeMl: 25,
    baseConcentration: 0.1, addedBaseMl: 25,
  }), 7, 8));
  it('弱酸强碱滴定计量点呈碱性', () => {
    const pH = titrationPH({ addedBaseMl: 25 });
    expect(pH).toBeGreaterThan(8);
    expect(pH).toBeLessThan(10);
  });
  it('弱酸滴定过量后 pH 继续升高', () => {
    expect(titrationPH({ addedBaseMl: 40 })).toBeGreaterThan(titrationPH({ addedBaseMl: 25 }));
  });
});

describe('缓冲液', () => {
  it('HA/A− 相等时 pH=pKa', () => close(bufferPH({ acidConcentration: 0.1, baseConcentration: 0.1 }), 4.76, 10));
  it('共轭碱比例为 10 时 pH 增加 1', () => close(bufferPH({ acidConcentration: 0.1, baseConcentration: 1 }), 5.76, 10));
  it('加入强碱后 pH 升高', () => {
    const result = bufferAfterAddition({ strongBase: 0.02 });
    expect(result.pH).toBeGreaterThan(4.76);
    expect(result.depleted).toBe(false);
  });
  it('支持负值表示加入强酸', () => {
    expect(bufferAfterAddition({ strongBase: -0.02 }).pH).toBeLessThan(4.76);
  });
  it('缓冲组分耗尽时拒绝输出伪精确 pH', () => {
    const result = bufferAfterAddition({ totalConcentration: 0.2, ratio: 1, strongBase: 0.11 });
    expect(result.depleted).toBe(true);
    expect(result.pH).toBeNull();
  });
});

describe('沉淀与配位平衡', () => {
  it('Q<Ksp 时不生成沉淀', () => {
    const result = precipitation1To1({ cation: 1e-6, anion: 1e-6 });
    expect(result.precipitated).toBe(0);
  });
  it('Q>Ksp 时沉淀并恢复 Ksp', () => {
    const result = precipitation1To1({ cation: 0.01, anion: 0.01 });
    expect(result.precipitated).toBeGreaterThan(0);
    close(result.cation * result.anion, 1.8e-10, 15);
  });
  it('沉淀量不会超过限量离子', () => {
    const result = precipitation1To1({ cation: 0.001, anion: 0.2 });
    expect(result.precipitated).toBeLessThanOrEqual(0.001);
    expect(result.anion).toBeGreaterThan(0.19);
  });
  it('1:1 配位满足物料守恒与形成常数', () => {
    const result = complexation1To1({ metal: 0.01, ligand: 0.02, formationConstant: 200 });
    close(result.metal + result.complex, 0.01, 12);
    close(result.ligand + result.complex, 0.02, 12);
    close(result.complex / (result.metal * result.ligand), 200, 5);
  });
  it('没有配体时不生成配位个体', () => {
    expect(complexation1To1({ metal: 0.1, ligand: 0 }).complex).toBe(0);
  });
});

describe('热力学、动力学与电化学', () => {
  it('计算 ΔG=ΔH−TΔS', () => close(gibbsFreeEnergy({ deltaH: -40, deltaS: 60, temperature: 298 }), -57.88, 2));
  it('Arrhenius 速率常数随温度升高', () => {
    const low = arrheniusRateConstant({ activationEnergy: 50000, temperature: 280 });
    const high = arrheniusRateConstant({ activationEnergy: 50000, temperature: 320 });
    expect(high).toBeGreaterThan(low);
  });
  it('活化能升高使速率常数降低', () => {
    expect(arrheniusRateConstant({ activationEnergy: 80000, temperature: 298 })).toBeLessThan(
      arrheniusRateConstant({ activationEnergy: 40000, temperature: 298 }),
    );
  });
  it('可逆一级反应趋于正确平衡组成', () => {
    const result = reversibleFirstOrder({ forward: 0.8, reverse: 0.4, time: 100 });
    close(result.a, 1 / 3, 8);
    close(result.b, 2 / 3, 8);
    close(0.8 * result.a, 0.4 * result.b, 8);
  });
  it('反应商使用产物与反应物之比', () => expect(reactionQuotient({ reactant: 2, product: 0.5 })).toBe(0.25));
  it('标准浓度下 Daniell 电池为 1.10 V', () => close(daniellCellVoltage({}).voltage, 1.1, 10));
  it('提高 Cu2+ 浓度提高电压', () => {
    expect(daniellCellVoltage({ copperConcentration: 2 }).voltage).toBeGreaterThan(1.1);
    expect(daniellCellVoltage({ zincConcentration: 2 }).voltage).toBeLessThan(1.1);
  });
  it('无氨时 AgCl 溶解量满足简单 Ksp', () => {
    close(diamminesilverDissolution({ freeAmmonia: 0 }).dissolvedSilver, Math.sqrt(1.8e-10), 14);
  });
  it('氨通过配位提高总溶解银并降低自由银比例', () => {
    const result = diamminesilverDissolution({ freeAmmonia: 0.1 });
    expect(result.dissolvedSilver).toBeGreaterThan(Math.sqrt(1.8e-10));
    expect(result.complex).toBeGreaterThan(result.freeSilver);
  });
  it('非法输入有明确异常', () => {
    expect(() => pHFromHydronium(0)).toThrow(RangeError);
    expect(() => daniellCellVoltage({ copperConcentration: 0 })).toThrow(RangeError);
  });
});
