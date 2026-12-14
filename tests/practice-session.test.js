import { describe, expect, it } from 'vitest';
import { LESSONS, getPracticeQuestions } from '../src/data/curriculum.js';
import { getBank } from '../src/data/banks.js';
import { createPracticeState, practiceReducer } from '../src/core/practiceMachine.js';
import { PRACTICE_DRAW_SIZE, createPracticeSession } from '../src/core/practiceSession.js';

function seededRandom(seed = 123456) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

describe('题库结构', () => {
  it('31 节课各有 20 题，难度配比 4/6/10 且 advanced 中至少 4 题难点', () => {
    for (const lesson of LESSONS) {
      const bank = getBank(lesson.id);
      expect(bank.length, lesson.id).toBe(20);
      expect(lesson.practice.length, lesson.id).toBe(20);
      const count = (difficulty) => bank.filter((question) => question.difficulty === difficulty).length;
      expect(count('foundation'), lesson.id).toBe(4);
      expect(count('application'), lesson.id).toBe(6);
      expect(count('advanced'), lesson.id).toBe(10);
      expect(bank.filter((question) => question.hard).length, lesson.id).toBeGreaterThanOrEqual(4);
    }
  });

  it('每题 id 唯一、四个选项、答案下标合法、解析有实质内容', () => {
    for (const lesson of LESSONS) {
      const bank = getBank(lesson.id);
      expect(new Set(bank.map((question) => question.id)).size, lesson.id).toBe(20);
      for (const question of bank) {
        expect(question.options, question.id).toHaveLength(4);
        expect(new Set(question.options).size, question.id).toBe(4);
        expect(Number.isInteger(question.answer), question.id).toBe(true);
        expect(question.answer, question.id).toBeGreaterThanOrEqual(0);
        expect(question.answer, question.id).toBeLessThan(4);
        expect(question.skill, question.id).toBeTruthy();
        expect(question.prompt.length, question.id).toBeGreaterThan(5);
        expect(question.why.length, question.id).toBeGreaterThan(30);
        // sourceType 记录题干文字的来源：original = 自行撰写，adapted = 由教材课后题改写。
        // 两种都允许；若标 adapted，必须给出出处，便于评阅核对。
        expect(['original', 'adapted'], question.id).toContain(question.sourceType);
        if (question.sourceType === 'adapted') {
          expect(question.adaptedFrom, question.id).toMatch(/普通化学原理|第\s*\d+\s*章/);
        }
      }
    }
  });
});

describe('随机抽题会话', () => {
  it('每次抽 6 题，配比 1 基础 + 2 应用 + 3 进阶，同一次会话内不重复', () => {
    const lesson = LESSONS.find((item) => item.id === 'ideal-gas');
    const session = createPracticeSession(lesson, null, seededRandom());
    expect(session.questionIds).toHaveLength(PRACTICE_DRAW_SIZE);
    expect(new Set(session.questionIds).size).toBe(PRACTICE_DRAW_SIZE);
    const difficultyOf = (id) => getBank(lesson.id).find((question) => question.id === id).difficulty;
    const counts = session.questionIds.map(difficultyOf).reduce((acc, difficulty) => {
      acc[difficulty] = (acc[difficulty] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({ foundation: 1, application: 2, advanced: 3 });
  });

  it('render 重取结果不变，不反复换题', () => {
    const lesson = LESSONS.find((item) => item.id === 'titration');
    const state = createPracticeState(lesson);
    expect(getPracticeQuestions(lesson, state)).toEqual(getPracticeQuestions(lesson, state));
    expect(state.questionIds).toHaveLength(6);
  });

  it('选项乱序后正确答案跟随原选项，不把答案留在旧下标', () => {
    const lesson = LESSONS.find((item) => item.id === 'ideal-gas');
    const pool = getBank(lesson.id);
    const original = pool[0];
    const session = { questionIds: [original.id], optionOrders: { [original.id]: [3, 1, 0, 2] } };
    const question = getPracticeQuestions(lesson, session)[0];
    expect(question.options[question.answer]).toBe(original.options[original.answer]);
    expect(question.answer).toBe([3, 1, 0, 2].indexOf(original.answer));
    expect(question.optionOrder).toEqual([3, 1, 0, 2]);
  });

  it('重新打开练习页时创建新会话，清空作答并尽量避开上一组', () => {
    const lesson = LESSONS.find((item) => item.id === 'weak-acid');
    const state = createPracticeState(lesson);
    const answered = practiceReducer(state, { type: 'ANSWER', questionId: state.questionIds[0], choice: 0 }, getPracticeQuestions(lesson, state));
    const next = createPracticeState(lesson, answered);
    expect(next.index).toBe(0);
    expect(next.answers).toEqual({});
    expect(next.questionIds.filter((id) => !state.questionIds.includes(id)).length).toBeGreaterThan(0);
  });

  it('相同随机序列可复现同一套题，便于排查题目错误', () => {
    const lesson = LESSONS.find((item) => item.id === 'crystal-cells');
    expect(createPracticeSession(lesson, null, seededRandom(42)))
      .toEqual(createPracticeSession(lesson, null, seededRandom(42)));
  });
});
