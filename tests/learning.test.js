import { describe, expect, it } from 'vitest';
import { LESSONS, getLesson } from '../src/data/curriculum.js';
import { buildReviewPath, diagnoseLearning, recommendLearningRoutes } from '../src/core/learning.js';

// recordAssessment（main.js）写入的形状：6 题答完后记 correct/attempts/firstTryCorrect/updatedAt。
function assessment(id, correct, attempts = 1, updatedAt = '2026-12-08T00:00:00.000Z') {
  return { [id]: { correct, attempts, firstTryCorrect: attempts === 1 && correct, updatedAt } };
}

describe('练习检验与学习诊断', () => {
  it('答错时记录具体课程和待巩固状态', () => {
    const result = diagnoseLearning(LESSONS, { assessments: assessment('buffer', false) });
    expect(result.assessedCount).toBe(1);
    expect(result.reviewCount).toBe(1);
    expect(result.weakLessons[0].id).toBe('buffer');
    expect(result.passRate).toBe(0);
  });

  it('重做答对后清除薄弱点，但保留尝试次数', () => {
    const assessments = {
      ...assessment('buffer', false),
      buffer: { correct: true, attempts: 2, firstTryCorrect: false, updatedAt: '2026-12-09T00:00:00.000Z' },
    };
    const result = diagnoseLearning(LESSONS, { assessments });
    expect(assessments.buffer.attempts).toBe(2);
    expect(assessments.buffer.firstTryCorrect).toBe(false);
    expect(result.reviewCount).toBe(0);
    expect(result.passedCount).toBe(1);
    expect(result.firstTryCount).toBe(0);
  });

  it('一次答对与实验完成分开统计', () => {
    const result = diagnoseLearning(LESSONS, { completed: new Set(), assessments: assessment('buffer', true) });
    expect(result.completedCount).toBe(0);
    expect(result.passedCount).toBe(1);
    expect(result.firstTryCount).toBe(1);
  });

  it('薄弱课程按最近作答时间排序', () => {
    const assessments = {
      ...assessment('weak-acid', false, 1, '2026-12-01T00:00:00.000Z'),
      ...assessment('buffer', false, 1, '2026-12-05T00:00:00.000Z'),
    };
    const result = diagnoseLearning(LESSONS, { assessments });
    expect(result.weakLessons.map((lesson) => lesson.id)).toEqual(['buffer', 'weak-acid']);
  });
});

describe('复习路径与多路线推荐', () => {
  it('新学习者也能得到三条不同的有效路线', () => {
    const routes = recommendLearningRoutes(LESSONS, { completed: new Set(), records: [], assessments: {} });
    expect(routes).toHaveLength(3);
    expect(new Set(routes.map((route) => route.lessonIds.join('→'))).size).toBe(3);
    for (const route of routes) {
      expect(route.lessonIds.length).toBeGreaterThan(0);
      expect(route.lessonIds.every((id) => LESSONS.some((lesson) => lesson.id === id))).toBe(true);
    }
  });

  it('补强路线优先指向最近答错的课程', () => {
    const routes = recommendLearningRoutes(LESSONS, {
      completed: new Set(LESSONS.map((item) => item.id)),
      records: [],
      assessments: assessment('buffer', false),
    });
    expect(routes[0].kind).toBe('repair');
    expect(routes[0].targetId).toBe('buffer');
    expect(routes[0].lessonIds.at(-1)).toBe('buffer');
    expect(routes[0].reason).toContain(getLesson('buffer').title);
  });

  it('复习路径按前置关系排序，并跳过已掌握子树', () => {
    const completed = new Set(LESSONS.map((lesson) => lesson.id));
    expect(buildReviewPath(LESSONS, 'buffer', { completed })).toEqual(['buffer']);
    const withPrerequisite = buildReviewPath(LESSONS, 'buffer', { completed, assessments: assessment('weak-acid', false) });
    expect(withPrerequisite).toEqual(['weak-acid', 'buffer']);
  });

  it('未知目标和空课程安全回退', () => {
    expect(buildReviewPath(LESSONS, 'missing')).toEqual([]);
    expect(recommendLearningRoutes([], {})).toEqual([]);
  });
});
