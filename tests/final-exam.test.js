import { describe, expect, it } from 'vitest';
import {
  EXAM_DRAW,
  EXAM_SECONDS,
  buildPaper,
  createExamSession,
  examRemainingSeconds,
  gradePaper,
  gradeQuestion,
  paperQuestions,
  submitExamSession,
} from '../src/core/finalExam.js';

function makeBank() {
  const bank = [];
  for (let i = 0; i < EXAM_DRAW.single; i += 1) {
    bank.push({ id: `s${i}`, type: 'single', prompt: `单选 ${i}`, options: ['A', 'B', 'C', 'D'], answer: i % 4, explanation: '解析', points: 3 });
  }
  for (let i = 0; i < EXAM_DRAW.multi; i += 1) {
    bank.push({ id: `m${i}`, type: 'multi', prompt: `多选 ${i}`, options: ['A', 'B', 'C', 'D'], answer: [0, 2], explanation: '解析', points: 4 });
  }
  for (let i = 0; i < EXAM_DRAW.number; i += 1) {
    bank.push({ id: `n${i}`, type: 'number', prompt: `填空 ${i}`, unit: 'kJ', answer: 100, tolerance: 0.02, explanation: '解析', points: 3 });
  }
  for (let i = 0; i < EXAM_DRAW.order; i += 1) {
    bank.push({ id: `o${i}`, type: 'order', prompt: `排序 ${i}`, items: ['甲', '乙', '丙'], answer: [2, 0, 1], explanation: '解析', points: 4 });
  }
  for (let i = 0; i < EXAM_DRAW.calc; i += 1) {
    bank.push({
      id: `c${i}`,
      type: 'calc',
      prompt: `计算 ${i}`,
      parts: [
        { id: `c${i}-p1`, label: '(1)', unit: 'mol', answer: 2, tolerance: 0.02, explanation: '解析一', points: 5 },
        { id: `c${i}-p2`, label: '(2)', unit: 'kJ', answer: -50, tolerance: 0.02, explanation: '解析二', points: 5 },
      ],
    });
  }
  return bank;
}

describe('终极考题组卷机', () => {
  it('同一 seed 组出同一张卷，不同 seed 抽题不同', () => {
    const bank = makeBank();
    const a = buildPaper(42, bank);
    const b = buildPaper(42, bank);
    expect(paperQuestions(a).map((q) => q.id)).toEqual(paperQuestions(b).map((q) => q.id));
    const c = buildPaper(43, bank);
    expect(paperQuestions(c).map((q) => q.id)).not.toEqual(paperQuestions(a).map((q) => q.id));
  });

  it('卷面分三大节，抽题量与 EXAM_DRAW 一致', () => {
    const paper = buildPaper(7, makeBank());
    expect(paper.sections).toHaveLength(3);
    const byType = {};
    for (const question of paperQuestions(paper)) byType[question.type] = (byType[question.type] ?? 0) + 1;
    expect(byType).toEqual(EXAM_DRAW);
  });

  it('题池不够时直接报错而不是少出题', () => {
    expect(() => buildPaper(1, makeBank().filter((q) => q.type !== 'calc'))).toThrow(/题量不足/);
  });
});

describe('终极考题判分', () => {
  it('单选、多选、数值容差、排序按规则判分', () => {
    expect(gradeQuestion({ type: 'single', answer: 2 }, 2)).toBe(true);
    expect(gradeQuestion({ type: 'single', answer: 2 }, 1)).toBe(false);
    expect(gradeQuestion({ type: 'multi', answer: [0, 2] }, [2, 0])).toBe(true);
    expect(gradeQuestion({ type: 'multi', answer: [0, 2] }, [0])).toBe(false);
    expect(gradeQuestion({ type: 'number', answer: 100, tolerance: 0.02 }, 101.9)).toBe(true);
    expect(gradeQuestion({ type: 'number', answer: 100, tolerance: 0.02 }, 102.1)).toBe(false);
    expect(gradeQuestion({ type: 'number', answer: 7.00, tolerance: 0.005 }, '7.02')).toBe(true);
    expect(gradeQuestion({ type: 'order', answer: [2, 0, 1] }, [2, 0, 1])).toBe(true);
    expect(gradeQuestion({ type: 'order', answer: [2, 0, 1] }, [0, 2, 1])).toBe(false);
  });

  it('计算大题按小问给分，总分四舍五入到百分制', () => {
    const paper = buildPaper(5, makeBank());
    const answers = {};
    for (const question of paperQuestions(paper)) {
      if (question.type === 'calc') {
        answers[question.parts[0].id] = question.parts[0].answer;
      } else if (question.type === 'multi') {
        answers[question.id] = question.answer;
      } else if (question.type === 'single') {
        answers[question.id] = question.answer;
      } else if (question.type === 'number') {
        answers[question.id] = question.answer;
      } else {
        answers[question.id] = question.answer;
      }
    }
    const results = gradePaper(paper, answers);
    const calcPoints = EXAM_DRAW.calc * 5;
    expect(results.earned).toBe(results.total - calcPoints);
    expect(results.score).toBe(Math.round((results.earned / results.total) * 100));
    const partEntries = results.perQuestion.filter((entry) => entry.parentId);
    expect(partEntries).toHaveLength(EXAM_DRAW.calc * 2);
    expect(partEntries.filter((entry) => entry.correct).every((entry) => entry.label === '(1)')).toBe(true);
    expect(partEntries.find((entry) => !entry.correct).explanation).toBeTruthy();
  });

  it('留空交卷得 0 分且不报错', () => {
    const paper = buildPaper(9, makeBank());
    const results = gradePaper(paper, {});
    expect(results.earned).toBe(0);
    expect(results.score).toBe(0);
  });
});

describe('考试会话与限时', () => {
  it('限时两小时，剩余时间随 now 递减，超时归零', () => {
    const start = new Date('2026-12-13T10:00:00Z');
    const session = createExamSession(1, start);
    expect(EXAM_SECONDS).toBe(7200);
    expect(examRemainingSeconds(session, start)).toBe(EXAM_SECONDS);
    expect(examRemainingSeconds(session, new Date(start.getTime() + 3600_000))).toBe(3600);
    expect(examRemainingSeconds(session, new Date(start.getTime() + 7300_000))).toBe(0);
  });

  it('交卷幂等：重复提交不会改分', () => {
    const start = new Date('2026-12-13T10:00:00Z');
    const paper = buildPaper(3, makeBank());
    const session = createExamSession(3, start);
    session.answers.s0 = 0;
    const first = submitExamSession(session, paper, new Date(start.getTime() + 60_000));
    expect(first.submittedAt).toBeTruthy();
    expect(first.results).toBeTruthy();
    const second = submitExamSession(first, paper, new Date(start.getTime() + 120_000));
    expect(second).toBe(first);
  });
});
