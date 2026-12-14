import { describe, expect, it } from 'vitest';
import { sanitizeMono } from '../src/core/monolayerWorkbench.js';
import { sanitizeTitration, TITRATION_INSTRUMENTS } from '../src/core/titrationWorkbench.js';
import { renderMonolayerWorkbench } from '../src/ui/monolayerWorkbench.js';
import { renderTitrationWorkbench } from '../src/ui/titrationWorkbench.js';

describe('旧存档器材缺字段时渲染不出 NaN 坐标', () => {
  it('滴定台：缺容量、缺 contents、缺坐标的器材都能补全后渲染', () => {
    const stale = {
      objects: [
        { id: 'o1', type: 'beaker' },
        { id: 'o2', type: 'flask', contents: {} },
        { id: 'o3', type: 'buret', contents: { ml: '2' } },
      ],
      selectedId: 'o1',
      nextId: 4,
    };
    const html = renderTitrationWorkbench(stale);
    expect(html).not.toContain('NaN');
    const clean = sanitizeTitration(stale);
    const beaker = clean.objects.find((item) => item.id === 'o1');
    expect(beaker.capacity).toBe(TITRATION_INSTRUMENTS.beaker.capacity);
    expect(beaker.contents.ml).toBe(0);
    expect(Number.isFinite(beaker.x)).toBe(true);
    expect(clean.objects.find((item) => item.id === 'o2').contents.ml).toBe(0);
  });

  it('单分子膜台：旧器材缺容量和试剂信息也能渲染', () => {
    const stale = {
      objects: [
        { id: 'm1', type: 'tray' },
        { id: 'm2', type: 'bottle', reagent: 'water', contents: { reagent: 'water' } },
      ],
      selectedId: 'm2',
      nextId: 3,
    };
    const html = renderMonolayerWorkbench(stale);
    expect(html).not.toContain('NaN');
    const clean = sanitizeMono(stale);
    expect(clean.objects.find((item) => item.id === 'm1').capacity).toBeGreaterThan(0);
    expect(clean.objects.find((item) => item.id === 'm2').contents.ml).toBe(0);
  });

  it('完全没有存档时回落到空台面', () => {
    expect(renderTitrationWorkbench(undefined)).toContain('实验台还是空的');
    expect(renderMonolayerWorkbench(undefined)).not.toContain('NaN');
  });
});
