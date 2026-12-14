import { describe, expect, it } from 'vitest';
import { FINAL_EXAM_BANK } from '../src/data/final-exam-bank.js';
import { EXAM_DRAW, buildPaper, gradePaper } from '../src/core/finalExam.js';

const TYPES = ['single', 'multi', 'number', 'order', 'calc'];

describe('终极考题库完整性', () => {
  it('题量足够轮换，且每类都远超单场抽题量', () => {
    expect(FINAL_EXAM_BANK.length).toBeGreaterThanOrEqual(80);
    const byType = {};
    for (const question of FINAL_EXAM_BANK) byType[question.type] = (byType[question.type] ?? 0) + 1;
    for (const type of TYPES) {
      expect(byType[type] ?? 0, `${type} 题量`).toBeGreaterThanOrEqual(EXAM_DRAW[type] * 3);
    }
  });

  it('id 全库唯一，题干与解析都不为空', () => {
    const ids = FINAL_EXAM_BANK.map((question) => question.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const question of FINAL_EXAM_BANK) {
      expect(question.prompt?.length, `${question.id} 题干`).toBeGreaterThan(10);
      expect(TYPES).toContain(question.type);
      if (question.type !== 'calc') {
        expect(question.explanation?.length, `${question.id} 解析`).toBeGreaterThan(5);
        expect(question.points, `${question.id} 分值`).toBeGreaterThan(0);
      }
    }
  });

  it('选择题四到五个选项、答案下标合法，多选答案升序且 2–4 项', () => {
    for (const question of FINAL_EXAM_BANK.filter((item) => item.type === 'single' || item.type === 'multi')) {
      expect(question.options.length, question.id).toBeGreaterThanOrEqual(4);
      expect(question.options.length, question.id).toBeLessThanOrEqual(5);
      question.options.forEach((option) => expect(option.length, question.id).toBeGreaterThan(0));
      if (question.type === 'single') {
        expect(Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length, question.id).toBe(true);
      } else {
        expect(Array.isArray(question.answer), question.id).toBe(true);
        expect(question.answer.length, question.id).toBeGreaterThanOrEqual(2);
        expect(question.answer.length, question.id).toBeLessThanOrEqual(4);
        expect([...question.answer].sort((a, b) => a - b), question.id).toEqual(question.answer);
        expect(new Set(question.answer).size, question.id).toBe(question.answer.length);
        question.answer.forEach((index) => expect(index >= 0 && index < question.options.length, question.id).toBe(true));
      }
    }
  });

  it('数值填空题带单位、容差与有限答案', () => {
    for (const question of FINAL_EXAM_BANK.filter((item) => item.type === 'number')) {
      expect(Number.isFinite(question.answer), question.id).toBe(true);
      expect(question.tolerance ?? 0.02, question.id).toBeGreaterThan(0);
      expect(question.tolerance ?? 0.02, question.id).toBeLessThan(0.2);
    }
  });

  it('排序题的正确答案是完整排列', () => {
    for (const question of FINAL_EXAM_BANK.filter((item) => item.type === 'order')) {
      expect(question.items.length, question.id).toBeGreaterThanOrEqual(3);
      expect([...question.answer].sort((a, b) => a - b), question.id)
        .toEqual(question.items.map((_, index) => index));
    }
  });

  it('计算大题每道 2–3 个小问，小问答案有限、解析非空', () => {
    for (const question of FINAL_EXAM_BANK.filter((item) => item.type === 'calc')) {
      expect(question.parts.length, question.id).toBeGreaterThanOrEqual(2);
      expect(question.parts.length, question.id).toBeLessThanOrEqual(3);
      const partIds = new Set();
      for (const part of question.parts) {
        expect(Number.isFinite(part.answer), `${question.id}/${part.id}`).toBe(true);
        expect(part.explanation?.length, `${question.id}/${part.id}`).toBeGreaterThan(5);
        expect(part.points, `${question.id}/${part.id}`).toBeGreaterThan(0);
        expect(partIds.has(part.id), `${question.id}/${part.id} 重复`).toBe(false);
        partIds.add(part.id);
      }
    }
  });

  it('任意 seed 都能组卷并判分', () => {
    for (const seed of [1, 12345, 987654321]) {
      const paper = buildPaper(seed, FINAL_EXAM_BANK);
      expect(paper.sections).toHaveLength(3);
      const results = gradePaper(paper, {});
      expect(results.total).toBeGreaterThan(0);
      expect(results.score).toBe(0);
      const full = {};
      for (const question of paper.sections.flatMap((section) => section.questions)) {
        if (question.type === 'calc') question.parts.forEach((part) => { full[part.id] = part.answer; });
        else full[question.id] = question.answer;
      }
      expect(gradePaper(paper, full).score).toBe(100);
    }
  });
});
