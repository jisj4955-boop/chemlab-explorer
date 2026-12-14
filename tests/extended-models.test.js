import { describe, expect, it } from 'vitest';
import { getLesson } from '../src/data/curriculum.js';
import { simulateLesson } from '../src/core/models.js';

function run(id, values = {}) {
  const lesson = getLesson(id);
  return simulateLesson(lesson, { ...lesson.defaults, ...values });
}

describe('新增普通化学模型的定量结果', () => {
  it('物质的量与反应进度使用摩尔质量和系数', () => {
    const result = run('mole-stoichiometry');
    expect(result.metrics[0].value).toBe('0.125 mol');
    expect(result.metrics[2].value).toBe('0.063 mol');
  });

  it('限量试剂同时约束两种投料并计算实际产量', () => {
    const result = run('limiting-reagent');
    expect(result.metrics[0].value).toBe('A 限量');
    expect(result.metrics[1].value).toBe('15 g');
    expect(result.metrics[2].value).toBe('12.75 g');
    expect(result.metrics[3].value).toBe('0 / 0.15 mol');
  });

  it('混合气体总压等于两种气体分压之和', () => {
    const result = run('ideal-gas');
    const total = 0.6 * 8.314462618 * 298 / 10;
    expect(result.metrics[0].value).toBe(`${Number(total.toFixed(3))} kPa`);
    const [a, b] = result.metrics[1].value.split(' / ').map((part) => Number.parseFloat(part));
    expect(a + b).toBeCloseTo(total, 2);
  });

  it('第一定律保留热量和功的符号约定', () => {
    expect(run('first-law').metrics[0].value).toBe('25 kJ');
    expect(run('first-law', { heat: -30, work: 12 }).metrics[0].value).toBe('-18 kJ');
  });

  it('过渡金属阳离子先移去 4s 电子', () => {
    expect(run('electron-configuration').metrics[0].value).toBe('[Ar]3d⁶4s²');
    expect(run('electron-configuration', { charge: 2 }).metrics[0].value).toBe('[Ar]3d⁶');
    expect(run('electron-configuration', { atomicNumber: 24, charge: 3 }).metrics[0].value).toBe('[Ar]3d³');
  });

  it('偶极矢量在对称分子中抵消，在角形分子中保留', () => {
    expect(run('chemical-bonding', { molecule: 'co2' }).metrics[1].value).toBe('0');
    expect(Number.parseFloat(run('chemical-bonding', { molecule: 'water' }).metrics[1].value)).toBeGreaterThan(0);
    expect(run('chemical-bonding', { molecule: 'methane' }).metrics[1].value).toBe('0');
  });

  it('典型晶胞给出独立计数、配位和空间利用率', () => {
    expect(run('crystal-cells', { packing: 'sc' }).metrics[0].value).toBe('1 个原子');
    expect(run('crystal-cells', { packing: 'bcc' }).metrics[0].value).toBe('2 个原子');
    expect(run('crystal-cells', { packing: 'fcc' }).metrics[2].value).toBe('74.0%');
    expect(run('crystal-cells', { packing: 'nacl' }).metrics[0].value).toBe('4 个 NaCl');
    expect(run('crystal-cells', { packing: 'cscl' }).metrics[1].value).toBe('Cs⁺、Cl⁻ 均为 8');
  });

  it('s 区金属产氢量符合电子守恒', () => {
    const sodium = run('hydrogen-s-block');
    const calcium = run('hydrogen-s-block', { metal: 'ca' });
    const expectedNa = (0.1 / 22.99 / 2) * 8.314462618 * 298 / 100;
    const expectedCa = (0.1 / 40.078) * 8.314462618 * 298 / 100;
    expect(Number.parseFloat(sodium.metrics[1].value)).toBeCloseTo(expectedNa, 3);
    expect(Number.parseFloat(calcium.metrics[1].value)).toBeCloseTo(expectedCa, 3);
  });

  it('代表非金属反应保留限量关系，催化剂不改变理论产量', () => {
    expect(run('carbon-nitrogen-oxygen').metrics[0].value).toBe('0.015 mol');
    const plain = run('carbon-nitrogen-oxygen', { system: 'peroxide' });
    const catalysed = run('carbon-nitrogen-oxygen', { system: 'peroxide', catalyst: true });
    expect(plain.metrics[0].value).toBe('0.01 mol');
    expect(catalysed.metrics[0].value).toBe(plain.metrics[0].value);
  });

  it('卤素置换使用电势方向与 1:2 电子计量', () => {
    const favorable = run('halogens-nonmetals');
    expect(favorable.metrics[0].value).toBe('0.29 V');
    expect(favorable.metrics[1].value).toBe('0.01 mol');
    const reverse = run('halogens-nonmetals', { halogen: 'br2', halide: 'nacl' });
    expect(reverse.metrics[0].value).toBe('-0.29 V');
    expect(reverse.metrics[1].value).toBe('0 mol');
  });

  it('累积稳定常数正确分配自由金属和配合物', () => {
    const result = run('transition-metals');
    const term = 8.9e2 * 0.02;
    const expectedFraction = term / (1 + term) * 100;
    expect(Number.parseFloat(result.metrics[2].value)).toBeCloseTo(expectedFraction, 2);
    expect(result.visual.freeMetal + result.visual.complex).toBeCloseTo(0.01, 12);
  });
});
