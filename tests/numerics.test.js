import { describe, expect, it } from 'vitest';
import { clamp, linspace } from '../src/core/numerics.js';

describe('通用数值工具', () => {
  it('clamp 限制上下界', () => {
    expect(clamp(-1, 0, 2)).toBe(0);
    expect(clamp(3, 0, 2)).toBe(2);
    expect(clamp(1, 0, 2)).toBe(1);
  });
  it('linspace 包含两端并均匀采样', () => {
    expect(linspace(0, 1, 5)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
  it('linspace 拒绝不足两个点', () => expect(() => linspace(0, 1, 1)).toThrow(RangeError));
});
