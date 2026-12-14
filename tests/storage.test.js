import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadProgress, saveProgress } from '../src/core/storage.js';

const store = new Map();

beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('学习进度存储', () => {
  it('保存并恢复实验完成、记录和课后检验', () => {
    const progress = {
      completed: new Set(['atom-ion']),
      records: [{ lessonId: 'atom-ion', values: { charge: 1 } }],
      assessments: {
        'atom-ion': {
          selected: 1,
          correct: true,
          attempts: 1,
          firstTryCorrect: true,
          updatedAt: '2026-12-08T00:00:00.000Z',
        },
      },
      capstoneLabs: {
        foundations: {
          moduleId: 'foundations', values: { weighed: true }, activeStage: 1,
          completedStages: ['prepare'], log: [], reports: {}, attempts: 0,
        },
      },
    };
    expect(saveProgress(progress)).toBe(true);
    const restored = loadProgress();
    expect(restored.completed).toEqual(new Set(['atom-ion']));
    expect(restored.records).toHaveLength(1);
    expect(restored.assessments['atom-ion'].firstTryCorrect).toBe(true);
    // 旧版把实验记在 foundations 名下，现在按教材章搬到 gases，记录不丢。
    expect(restored.capstoneLabs.foundations).toBeUndefined();
    expect(restored.capstoneLabs.gases).toMatchObject({ moduleId: 'gases', values: { weighed: true }, activeStage: 1 });
  });

  it('独立保存化学平衡与酸碱实验，不再误迁移新平衡存档', () => {
    const progress = {
      completed: new Set(),
      records: [],
      capstoneLabs: {
        equilibrium: { moduleId: 'equilibrium', values: { cuvetteCare: 'rinsed', standardPoints: { 0: { absorbance: 0.094 } } } },
        acids: { moduleId: 'acids', values: { eqBuretRinse: 'naoh' } },
      },
    };
    expect(saveProgress(progress)).toBe(true);
    const restored = loadProgress();
    expect(restored.capstoneLabs.equilibrium).toMatchObject({ moduleId: 'equilibrium', values: { cuvetteCare: 'rinsed' } });
    expect(restored.capstoneLabs.acids).toMatchObject({ moduleId: 'acids', values: { eqBuretRinse: 'naoh' } });
  });

  it('只把带旧滴定数据的 equilibrium 存档迁到 acids', () => {
    store.set('chemlab-progress-v1', JSON.stringify({
      capstoneLabs: {
        equilibrium: { moduleId: 'equilibrium', values: { titration: { deliveredMl: 20 }, eqBuretRinse: 'naoh' } },
      },
    }));
    const restored = loadProgress();
    expect(restored.capstoneLabs.equilibrium).toBeUndefined();
    expect(restored.capstoneLabs.acids).toMatchObject({ moduleId: 'acids', values: { eqBuretRinse: 'naoh' } });
  });

  it('兼容没有 assessments 的旧版本记录', () => {
    store.set('chemlab-progress-v1', JSON.stringify({ completed: ['buffer'], records: [] }));
    expect(loadProgress()).toEqual({ completed: new Set(['buffer']), experiments: new Set(), records: [], assessments: {}, capstoneLabs: {}, quizScores: {}, achievements: { unlocked: {} }, exam: { best: null, attempts: [], session: null } });
  });

  it('损坏 JSON 和非法检验数据安全回退', () => {
    store.set('chemlab-progress-v1', '{bad json');
    expect(loadProgress().assessments).toEqual({});
    store.set('chemlab-progress-v1', JSON.stringify({
      assessments: {
        valid: { selected: 0, correct: false, attempts: 1, updatedAt: 'now' },
        badChoice: { selected: 99, correct: false, attempts: 1, updatedAt: 'now' },
        badAttempts: { selected: 0, correct: false, attempts: -1, updatedAt: 'now' },
      },
    }));
    expect(Object.keys(loadProgress().assessments)).toEqual(['valid']);
  });

  it('忽略模块不匹配或缺少实验值的综合实验存档', () => {
    store.set('chemlab-progress-v1', JSON.stringify({
      capstoneLabs: {
        valid: { moduleId: 'valid', values: { reading: 1 } },
        wrongModule: { moduleId: 'other', values: {} },
        missingValues: { moduleId: 'missingValues' },
      },
    }));
    expect(Object.keys(loadProgress().capstoneLabs)).toEqual(['valid']);
  });

  it('存储不可用时返回 false，不中断学习', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    });
    expect(loadProgress()).toEqual({ completed: new Set(), experiments: new Set(), records: [], assessments: {}, capstoneLabs: {}, quizScores: {}, achievements: { unlocked: {} }, exam: { best: null, attempts: [], session: null } });
    expect(saveProgress({ completed: new Set(), records: [], assessments: {}, capstoneLabs: {} })).toBe(false);
  });

  it('课后检验的选项记录与实验标记都能落盘并恢复', () => {
    saveProgress({
      completed: new Set(['buffer']),
      experiments: new Set(['buffer']),
      records: [],
      assessments: { buffer: { correct: true, attempts: 2, picks: [0, 2, 3, 1, 0, 2], updatedAt: 'now' } },
      capstoneLabs: {},
      quizScores: {},
      achievements: { unlocked: {} },
      exam: { best: null, attempts: [], session: null },
    });
    const restored = loadProgress();
    expect([...restored.experiments]).toEqual(['buffer']);
    expect(restored.assessments.buffer).toMatchObject({ correct: true, attempts: 2, picks: [0, 2, 3, 1, 0, 2] });
  });
});
