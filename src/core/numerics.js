export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function linspace(start, end, count = 80) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || count < 2) {
    throw new RangeError('linspace 需要有限端点和至少两个采样点。');
  }
  return Array.from({ length: count }, (_, index) =>
    start + ((end - start) * index) / (count - 1),
  );
}

/**
 * 用二分法求单调连续函数的根。
 * 调用者必须提供异号端点；最多迭代次数有上限，避免异常函数导致死循环。
 */
export function bisect(
  fn,
  lower,
  upper,
  { tolerance = 1e-12, maxIterations = 256 } = {},
) {
  if (
    typeof fn !== 'function' ||
    ![lower, upper, tolerance].every(Number.isFinite) ||
    lower >= upper ||
    tolerance <= 0
  ) {
    throw new RangeError('二分求根需要有限且递增的区间和正容差。');
  }

  let low = lower;
  let high = upper;
  let fLow = fn(low);
  const fHigh = fn(high);
  if (!Number.isFinite(fLow) || !Number.isFinite(fHigh)) {
    throw new RangeError('求根端点必须得到有限函数值。');
  }
  if (Math.abs(fLow) < Number.EPSILON) return low;
  if (Math.abs(fHigh) < Number.EPSILON) return high;
  if (Math.sign(fLow) === Math.sign(fHigh)) {
    throw new RangeError('当前区间没有夹住根。');
  }

  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    const middle = low + (high - low) / 2;
    const fMiddle = fn(middle);
    if (!Number.isFinite(fMiddle)) {
      throw new RangeError('求根过程中出现了非有限函数值。');
    }
    if (
      fMiddle === 0 ||
      high - low <= tolerance * Math.max(Math.abs(middle), Number.EPSILON)
    ) {
      return middle;
    }
    if (Math.sign(fMiddle) === Math.sign(fLow)) {
      low = middle;
      fLow = fMiddle;
    } else {
      high = middle;
    }
  }
  throw new Error('二分求根在迭代上限内未收敛。');
}
