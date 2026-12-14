import { describe, expect, it } from 'vitest';
import { createPracticeState, practiceReducer } from '../src/core/practiceMachine.js';

const questions = [
  { id: 'concept', options: ['甲', '乙', '丙'], answer: 1 },
  { id: 'application', options: ['甲', '乙', '丙'], answer: 2 },
  { id: 'reflection', options: ['甲', '乙', '丙'], answer: 0 },
];

describe('练习页状态机', () => {
  it('从第一题开始，并能在题目间前后移动', () => {
    const initial = createPracticeState();
    const second = practiceReducer(initial, { type: 'NEXT' }, questions);
    const third = practiceReducer(second, { type: 'NEXT' }, questions);
    expect(initial).toEqual({ index: 0, answers: {} });
    expect(second.index).toBe(1);
    expect(practiceReducer(third, { type: 'NEXT' }, questions).index).toBe(2);
    expect(practiceReducer(third, { type: 'PREVIOUS' }, questions)).toEqual(second);
    expect(practiceReducer(initial, { type: 'PREVIOUS' }, questions)).toEqual(initial);
  });

  it('只允许跳转到存在的题号', () => {
    const state = createPracticeState();
    expect(practiceReducer(state, { type: 'GOTO', index: 2 }, questions).index).toBe(2);
    expect(practiceReducer(state, { type: 'GOTO', index: -1 }, questions)).toEqual(state);
    expect(practiceReducer(state, { type: 'GOTO', index: 3 }, questions)).toEqual(state);
    expect(practiceReducer(state, { type: 'GOTO', index: 1.5 }, questions)).toEqual(state);
  });

  it('分别保存每题选项与正误，不用后一题覆盖前一题', () => {
    let state = createPracticeState();
    state = practiceReducer(state, { type: 'ANSWER', questionId: 'concept', choice: 0 }, questions);
    state = practiceReducer(state, { type: 'ANSWER', questionId: 'application', choice: 2 }, questions);
    expect(state.answers.concept).toEqual({ selected: 0, correct: false });
    expect(state.answers.application).toEqual({ selected: 2, correct: true });
  });

  it('清除指定答案用于重试，其他作答保持不变', () => {
    let state = createPracticeState();
    state = practiceReducer(state, { type: 'ANSWER', questionId: 'concept', choice: 1 }, questions);
    state = practiceReducer(state, { type: 'ANSWER', questionId: 'application', choice: 0 }, questions);
    const retried = practiceReducer(state, { type: 'CLEAR_ANSWER', questionId: 'concept' }, questions);
    expect(retried.answers.concept).toBeUndefined();
    expect(retried.answers.application).toEqual({ selected: 0, correct: false });
    expect(state.answers.concept).toBeDefined();
  });

  it('拒绝不存在的题目和无效选项', () => {
    const state = createPracticeState();
    for (const action of [
      { type: 'ANSWER', questionId: 'missing', choice: 0 },
      { type: 'ANSWER', questionId: 'concept', choice: -1 },
      { type: 'ANSWER', questionId: 'concept', choice: 3 },
      { type: 'ANSWER', questionId: 'concept', choice: 0.5 },
    ]) expect(practiceReducer(state, action, questions)).toEqual(state);
  });

  it('重置只清空练习页状态', () => {
    let state = practiceReducer(createPracticeState(), { type: 'ANSWER', questionId: 'concept', choice: 1 }, questions);
    state = practiceReducer(state, { type: 'NEXT' }, questions);
    expect(practiceReducer(state, { type: 'RESET' }, questions)).toEqual(createPracticeState());
  });
});
