import { describe, expect, it } from 'vitest';
import { createCapstoneState, hydrateCapstoneState, capstoneReducer } from '../src/core/capstoneMachine.js';

const lab = {
  module: 'foundations',
  initial: { volume: 20, mode: 'rough', measured: false, wet: false },
  stages: [
    {
      id: 'prepare',
      operations: [
        { id: 'rinse', type: 'action', label: '润洗' },
        { id: 'volume', type: 'number', key: 'volume', label: '体积', min: 10, max: 50 },
        { id: 'mode', type: 'select', key: 'mode', label: '模式', options: [{ value: 'rough' }, { value: 'fine' }] },
      ],
      done: (values) => values.wet,
    },
    {
      id: 'measure',
      operations: [{ id: 'read', type: 'action', label: '读数' }],
      done: (values) => values.measured,
    },
  ],
  operate(values, stageId, operation) {
    if (operation.id === 'rinse') return { values: { ...values, wet: true }, message: '已润洗' };
    if (operation.id === 'read') return { values: { ...values, measured: true }, message: `读数为 ${values.volume}` };
    return { values, message: stageId };
  },
  report: [
    { id: 'result', type: 'number', expected: (values) => values.volume * 2, tolerance: 0.1, category: 'calculation' },
    { id: 'reason', type: 'select', options: [{ value: 'high' }, { value: 'low' }], expected: 'high', category: 'interpretation' },
  ],
  scores: { operation: (values) => values.wet ? 100 : 60, data: (values) => values.measured ? 100 : 50 },
};

const operate = (state, stageId, operationId, payload) => capstoneReducer(state, {
  type: 'OPERATE', stageId, operationId, payload, time: '2026-12-09T00:00:00.000Z',
}, lab);

describe('章末综合实验状态机', () => {
  it('按顺序解锁阶段，完成阶段不代表报告正确', () => {
    const initial = createCapstoneState(lab);
    expect(operate(initial, 'measure', 'read')).toEqual(initial);
    expect(capstoneReducer(initial, { type: 'COMPLETE_STAGE', stageId: 'prepare' }, lab)).toEqual(initial);
    let state = operate(initial, 'prepare', 'rinse');
    state = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'prepare' }, lab);
    expect(state.completedStages).toEqual(['prepare']);
    expect(state.activeStage).toBe(1);
    expect(state.reportResults).toBeNull();
    state = operate(state, 'measure', 'read');
    state = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'measure' }, lab);
    expect(state.completedStages).toEqual(['prepare', 'measure']);
    expect(state.values.measured).toBe(true);
  });

  it('校验数字范围和选项，操作保留不可变状态与可追溯日志', () => {
    const initial = createCapstoneState(lab);
    let state = operate(initial, 'prepare', 'volume', 200);
    expect(state.values.volume).toBe(50);
    expect(initial.values.volume).toBe(20);
    state = operate(state, 'prepare', 'volume', 'not-a-number');
    expect(state.values.volume).toBe(50);
    state = operate(state, 'prepare', 'mode', 'fine');
    expect(state.values.mode).toBe('fine');
    expect(operate(state, 'prepare', 'mode', 'invalid').values.mode).toBe('fine');
    expect(state.log.at(-1)).toMatchObject({ operationId: 'mode', label: '模式' });
    expect(operate(state, 'prepare', 'missing')).toEqual(state);
  });

  it('只有取得全部数据且报告完整时才能评分', () => {
    let state = createCapstoneState(lab);
    state = operate(state, 'prepare', 'rinse');
    state = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'prepare' }, lab);
    state = operate(state, 'measure', 'read');
    state = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'measure' }, lab);
    expect(capstoneReducer(state, { type: 'SUBMIT_REPORT' }, lab)).toEqual(state);
    state = capstoneReducer(state, { type: 'SET_REPORT', fieldId: 'result', value: '40' }, lab);
    state = capstoneReducer(state, { type: 'SET_REPORT', fieldId: 'reason', value: 'high' }, lab);
    state = capstoneReducer(state, { type: 'SUBMIT_REPORT', time: '2026-12-09T01:00:00.000Z' }, lab);
    expect(state.reportResults).toMatchObject({ operation: 100, data: 100, calculation: 100, interpretation: 100, score: 100 });
    expect(state.reportResults.fields.result).toEqual({ correct: true, answer: 40, expected: 40 });
    expect(state.attempts).toBe(1);
    expect(state.submittedAt).toBe('2026-12-09T01:00:00.000Z');
  });

  it('实际数据改变时按新数据评分，新操作使旧提交失效', () => {
    let state = createCapstoneState(lab);
    state = operate(state, 'prepare', 'rinse');
    state = operate(state, 'prepare', 'volume', 30);
    state = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'prepare' }, lab);
    state = operate(state, 'measure', 'read');
    state = capstoneReducer(state, { type: 'COMPLETE_STAGE', stageId: 'measure' }, lab);
    for (const [fieldId, value] of [['result', 40], ['reason', 'low']]) {
      state = capstoneReducer(state, { type: 'SET_REPORT', fieldId, value }, lab);
    }
    state = capstoneReducer(state, { type: 'SUBMIT_REPORT' }, lab);
    expect(state.reportResults.score).toBe(50);
    expect(state.reportResults.fields.result.expected).toBe(60);
    const changed = capstoneReducer(state, { type: 'SET_REPORT', fieldId: 'result', value: 60 }, lab);
    expect(changed.reportResults).toBeNull();
    expect(changed.submittedAt).toBeNull();
    expect(capstoneReducer(changed, { type: 'RESET' }, lab)).toEqual(createCapstoneState(lab));
  });

  it('恢复存档时保留有效数据并约束阶段与日志', () => {
    const saved = {
      moduleId: 'foundations', values: { volume: 35, extra: 'kept' }, activeStage: 99,
      completedStages: ['prepare', 'unknown'], log: [{ label: '读数' }], attempts: 2,
    };
    const restored = hydrateCapstoneState(lab, saved);
    expect(restored.values).toMatchObject({ volume: 35, mode: 'rough', extra: 'kept' });
    expect(restored.activeStage).toBe(1);
    expect(restored.completedStages).toEqual(['prepare']);
    expect(restored.attempts).toBe(2);
    expect(hydrateCapstoneState(lab, { moduleId: 'wrong', values: {} })).toEqual(createCapstoneState(lab));
  });
});
