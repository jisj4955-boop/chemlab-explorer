import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/data/curriculum.js';
import { buildLessonSearchEntries, searchLessons } from '../src/core/search.js';

describe('课程全文检索', () => {
  it('每节都索引知识学习、实验、练习和章末小测', () => {
    for (const lesson of LESSONS) {
      const entries = buildLessonSearchEntries(lesson);
      expect(new Set(entries.map((entry) => entry.view))).toEqual(new Set(['learn', 'experiment', 'practice', 'quiz']));
      expect(entries.filter((entry) => entry.type === '知识与推导')).toHaveLength(3);
      expect(entries.some((entry) => entry.targetId === 'worked-example')).toBe(true);
      expect(entries.some((entry) => entry.targetId === 'comprehensive-example')).toBe(true);
      expect(entries.filter((entry) => entry.view === 'practice')).toHaveLength(20);
      expect(entries.filter((entry) => entry.view === 'quiz').length).toBeGreaterThanOrEqual(8);
    }
  });

  it('小测按章去重，同章多课不重复编入', () => {
    const first = LESSONS.find((lesson) => lesson.id === 'weak-acid');
    const second = LESSONS.find((lesson) => lesson.id === 'titration');
    const quizIds = (lesson) => buildLessonSearchEntries(lesson).filter((entry) => entry.view === 'quiz').map((entry) => entry.targetId);
    expect(quizIds(first)).toEqual(quizIds(second));
  });

  it('能定位讲义内部知识点并返回锚点', () => {
    const results = searchLessons(LESSONS, '勒夏特列');
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((entry) => ['learn', 'practice', 'quiz'].includes(entry.view))).toBe(true);
    expect(results.every((entry) => /^(lesson-intro|knowledge-\d|worked-example|comprehensive-example|practice-|quiz-)/.test(entry.targetId))).toBe(true);
  });

  it('能检索知识小节并回到对应知识点', () => {
    const results = searchLessons(LESSONS, '理想气体状态方程');
    expect(results.some((entry) => entry.lessonId === 'ideal-gas' && entry.view === 'learn' && entry.targetId === 'knowledge-1')).toBe(true);
  });

  it('支持多个关键词同时匹配和具体实验检索', () => {
    expect(searchLessons(LESSONS, '缓冲 容量').some((entry) => entry.lessonId === 'buffer')).toBe(true);
    expect(searchLessons(LESSONS, '浓差电池').every((entry) => entry.lessonId === 'redox-cell')).toBe(true);
  });

  it('无结果和空查询都有明确行为', () => {
    expect(searchLessons(LESSONS, '不存在的化学词条')).toEqual([]);
    expect(searchLessons(LESSONS, '')).toHaveLength(LESSONS.length);
  });
});
