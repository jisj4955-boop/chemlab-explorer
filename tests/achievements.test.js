import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  allChapterAchievementsUnlocked,
  chapterAchievementIds,
  evaluateAchievements,
} from '../src/core/achievements.js';
import { COURSE_MODULES } from '../src/data/extended-lessons.js';
import { LESSONS } from '../src/data/curriculum.js';

function emptyProgress() {
  return {
    completed: new Set(),
    records: [],
    assessments: {},
    capstoneLabs: {},
    quizScores: {},
    achievements: { unlocked: {} },
    exam: { best: null, attempts: [], session: null },
  };
}

describe('成就清单', () => {
  it('十四个有讲义的章各一枚章节成就，另有奇怪成就与考试成就', () => {
    const taughtModules = COURSE_MODULES.filter((module) => LESSONS.some((lesson) => lesson.module === module.id));
    expect(chapterAchievementIds()).toHaveLength(taughtModules.length);
    expect(chapterAchievementIds()).toEqual(taughtModules.map((module) => `chapter-${module.id}`));
    const categories = new Set(ACHIEVEMENTS.map((item) => item.category));
    expect([...categories].sort()).toEqual(['chapter', 'exam', 'quirk']);
    expect(new Set(ACHIEVEMENTS.map((item) => item.id)).size).toBe(ACHIEVEMENTS.length);
    for (const item of ACHIEVEMENTS) {
      expect(item.name).toBeTruthy();
      expect(item.hint).toBeTruthy();
      expect(typeof item.detail).toBe('string');
    }
  });
});

describe('章节成就解锁条件', () => {
  it('课读完但小测不及格不解锁，及格才解锁', () => {
    const progress = emptyProgress();
    LESSONS.filter((lesson) => lesson.module === 'gases').forEach((lesson) => progress.completed.add(lesson.id));
    progress.quizScores.gases = 59;
    expect(evaluateAchievements(progress)).not.toContain('chapter-gases');
    progress.quizScores.gases = 60;
    expect(evaluateAchievements(progress)).toContain('chapter-gases');
  });

  it('小测及格但还有课没读完不解锁', () => {
    const progress = emptyProgress();
    const lessons = LESSONS.filter((lesson) => lesson.module === 'acids');
    lessons.slice(0, -1).forEach((lesson) => progress.completed.add(lesson.id));
    progress.quizScores.acids = 100;
    expect(evaluateAchievements(progress)).not.toContain('chapter-acids');
    progress.completed.add(lessons.at(-1).id);
    expect(evaluateAchievements(progress)).toContain('chapter-acids');
  });

  it('全部章节成就点亮后考场闸门才打开', () => {
    const progress = emptyProgress();
    expect(allChapterAchievementsUnlocked(progress)).toBe(false);
    for (const id of chapterAchievementIds()) progress.achievements.unlocked[id] = new Date().toISOString();
    expect(allChapterAchievementsUnlocked(progress)).toBe(true);
  });
});

describe('奇怪成就与考试成就', () => {
  it('就多滴一滴：overshoot 记进数据才解锁', () => {
    const progress = emptyProgress();
    expect(evaluateAchievements(progress)).not.toContain('one-drop-more');
    progress.capstoneLabs.stoichiometry = { moduleId: 'stoichiometry', values: { mono: { overshootDrops: 1 } } };
    expect(evaluateAchievements(progress)).toContain('one-drop-more');
  });

  it('夜猫子：只在本地凌晨 1–4 点解锁', () => {
    const progress = emptyProgress();
    expect(evaluateAchievements(progress, new Date(2026, 11, 13, 2, 30))).toContain('night-owl');
    expect(evaluateAchievements(progress, new Date(2026, 11, 13, 14, 0))).not.toContain('night-owl');
  });

  it('满分强迫症与考试成就按分数分档', () => {
    const progress = emptyProgress();
    progress.capstoneLabs.gases = { moduleId: 'gases', values: {}, reportResults: { score: 100 } };
    expect(evaluateAchievements(progress)).toContain('perfect-report');
    progress.exam.best = 80;
    const ids = evaluateAchievements(progress);
    expect(ids).toContain('exam-pass');
    expect(ids).toContain('exam-good');
    expect(ids).not.toContain('exam-top');
    expect(ids).not.toContain('exam-full');
    progress.exam.best = 100;
    const full = evaluateAchievements(progress);
    expect(full).toContain('exam-top');
    expect(full).toContain('exam-full');
  });

  it('空进度不解锁任何东西也不抛错', () => {
    expect(evaluateAchievements(emptyProgress(), new Date(2026, 11, 13, 12, 0))).toEqual([]);
  });
});
