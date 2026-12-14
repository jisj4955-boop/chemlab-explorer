import { describe, expect, it } from 'vitest';
import { LESSONS, MODULES } from '../src/data/curriculum.js';
import { CAPSTONE_LABS } from '../src/data/capstones.js';
import { CHAPTER_QUIZZES, getChapterQuiz } from '../src/data/quizzes.js';
import { simulateLesson } from '../src/core/models.js';

describe('课程结构', () => {
  it('覆盖三十一节，没有缺课或重复课程', () => {
    expect(LESSONS).toHaveLength(31);
    expect(new Set(LESSONS.map((lesson) => lesson.id)).size).toBe(31);
  });

  it('课程按教材章分组，章号递增，每章的课排在一起', () => {
    const indexes = MODULES.map((module) => Number(module.index));
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
    expect(new Set(indexes).size).toBe(indexes.length);
    for (const lesson of LESSONS) expect(MODULES.some((module) => module.id === lesson.module)).toBe(true);
    const seen = [];
    for (const lesson of LESSONS) {
      if (seen.at(-1) !== lesson.module) seen.push(lesson.module);
    }
    expect(new Set(seen).size).toBe(seen.length);
    const taughtModules = MODULES.filter((module) => LESSONS.some((lesson) => lesson.module === module.id));
    expect(seen).toEqual(taughtModules.map((module) => module.id));
    for (const module of taughtModules) expect(LESSONS.some((lesson) => lesson.module === module.id)).toBe(true);
  });

  it('计量与气体、溶液与微观结构不再混在同一章', () => {
    const moduleOf = (id) => LESSONS.find((lesson) => lesson.id === id).module;
    expect(moduleOf('mole-stoichiometry')).toBe(moduleOf('limiting-reagent'));
    expect(moduleOf('mole-stoichiometry')).not.toBe(moduleOf('ideal-gas'));
    expect(moduleOf('solution-electrolyte')).not.toBe(moduleOf('crystal-lattice'));
    expect(moduleOf('solution-electrolyte')).not.toBe(moduleOf('atom-ion'));
  });

  it('综合实验都挂在教材章上，一章最多一个', () => {
    const owners = CAPSTONE_LABS.map((lab) => lab.module);
    expect(owners.every((id) => MODULES.some((module) => module.id === id))).toBe(true);
    expect(new Set(owners).size).toBe(owners.length);
    for (const module of MODULES) expect(Boolean(module.lab)).toBe(owners.includes(module.id));
  });
});

describe('合并版知识学习内容', () => {
  it.each(LESSONS.map((lesson) => [lesson.id, lesson]))('%s 有核心问题、三小节讲解、例题与易错点', (_id, lesson) => {
    expect(lesson.question.length, lesson.id).toBeGreaterThan(8);
    expect(lesson.intro.length, lesson.id).toBeGreaterThan(40);
    expect(lesson.sections, lesson.id).toHaveLength(3);
    for (const section of lesson.sections) {
      expect(section.id, lesson.id).toMatch(/^s[123]$/);
      expect(section.title.length, lesson.id).toBeGreaterThan(3);
      expect(section.paragraphs.length, lesson.id).toBeGreaterThanOrEqual(2);
      expect(section.paragraphs.every((paragraph) => paragraph.length >= 45), lesson.id).toBe(true);
      expect(section.formula, lesson.id).toBeTruthy();
      expect(section.derivation.length, lesson.id).toBeGreaterThanOrEqual(3);
      expect(section.note.length, lesson.id).toBeGreaterThan(20);
    }
    for (const example of [lesson.example, lesson.comprehensive]) {
      expect(example.problem.length, lesson.id).toBeGreaterThan(10);
      expect(example.steps.length, lesson.id).toBeGreaterThanOrEqual(3);
      expect(example.answer, lesson.id).toBeTruthy();
    }
    expect(lesson.pitfalls, lesson.id).toHaveLength(2);
  });

  it('反应速率课的级数积分推导覆盖 0/1/2/3 级与判别方法', () => {
    const lesson = LESSONS.find((item) => item.id === 'reaction-rate');
    const derivation = lesson.sections.flatMap((section) => section.derivation).join(' ');
    for (const keyword of ['零级', '一级', '二级', '三级', '半衰期', 'ln2/k']) {
      expect(derivation, keyword).toContain(keyword);
    }
    expect(lesson.sections.flatMap((section) => section.derivation).join(' ')).toContain('1/[A]');
  });
});

describe('章末小测内容', () => {
  it('15 个有讲义的章都有小测', () => {
    const taughtModules = MODULES.filter((module) => LESSONS.some((lesson) => lesson.module === module.id));
    expect(Object.keys(CHAPTER_QUIZZES).sort()).toEqual(taughtModules.map((module) => module.id).sort());
    expect(getChapterQuiz('phase').length).toBeGreaterThanOrEqual(8);
    for (const module of taughtModules) {
      const quiz = getChapterQuiz(module.id);
      expect(quiz.length, module.id).toBeGreaterThanOrEqual(8);
      expect(quiz.length, module.id).toBeLessThanOrEqual(10);
      expect(quiz.filter((question) => question.type === 'multi').length, module.id).toBeGreaterThanOrEqual(2);
      expect(quiz.filter((question) => question.type === 'numeric').length, module.id).toBeGreaterThanOrEqual(3);
      expect(new Set(quiz.map((question) => question.id)).size, module.id).toBe(quiz.length);
    }
  });

  it('每题形状合法：单选四选项、多选至少两个正确项、数值题带容差', () => {
    for (const [moduleId, quiz] of Object.entries(CHAPTER_QUIZZES)) {
      for (const question of quiz) {
        expect(question.stem.length, question.id).toBeGreaterThan(10);
        expect(question.why.length, question.id).toBeGreaterThan(30);
        if (question.type === 'numeric') {
          expect(question.options, question.id).toBeUndefined();
          expect(Number.isFinite(question.answer.value), question.id).toBe(true);
          expect(question.answer.tolerance, question.id).toBeGreaterThan(0);
          expect(typeof question.answer.unit, question.id).toBe('string');
        } else {
          expect(question.options.length, question.id).toBeGreaterThanOrEqual(4);
          expect(question.options.length, question.id).toBeLessThanOrEqual(5);
          if (question.type === 'choice') {
            expect(Number.isInteger(question.answer), question.id).toBe(true);
            expect(question.answer, question.id).toBeGreaterThanOrEqual(0);
            expect(question.answer, question.id).toBeLessThan(question.options.length);
          } else {
            expect(Array.isArray(question.answer), question.id).toBe(true);
            expect(question.answer.length, question.id).toBeGreaterThanOrEqual(2);
            expect(question.answer, question.id).toEqual([...question.answer].sort((a, b) => a - b));
            expect(question.answer.every((index) => index >= 0 && index < question.options.length), question.id).toBe(true);
            expect(question.stem, question.id).toContain('多选');
          }
        }
        void moduleId;
      }
    }
  });
});

describe('课程呈现方式与解释视角', () => {
  it.each(LESSONS.map((lesson) => [lesson.id, lesson]))('%s 只使用声明过的适用视角', (_id, lesson) => {
    expect(['scene', 'chart']).toContain(lesson.visualMode);
    expect(lesson.lensKeys.length).toBeGreaterThan(0);
    expect(new Set(lesson.lensKeys).size).toBe(lesson.lensKeys.length);
    for (const key of lesson.lensKeys) {
      expect(['micro', 'thermo', 'kinetics']).toContain(key);
      expect(lesson.lenses[key]).toBeTruthy();
    }
  });

  it('微观结构课不硬套热力学或动力学', () => {
    for (const id of ['atom-ion', 'molecule-geometry', 'crystal-lattice', 'solution-electrolyte', 'electron-configuration', 'chemical-bonding', 'crystal-cells']) {
      const lesson = LESSONS.find((item) => item.id === id);
      expect(lesson.lensKeys).toEqual(['micro']);
      expect(lesson.visualMode).toBe('scene');
    }
  });

  it('坐标图课程都有实际可绘制的有限数据', () => {
    for (const lesson of LESSONS.filter((item) => item.visualMode === 'chart')) {
      const curve = simulateLesson(lesson, lesson.defaults).curve;
      expect(curve).toBeTruthy();
      expect(curve.series.length).toBeGreaterThan(0);
      expect(curve.series.every((series) => series.points.length > 1)).toBe(true);
      expect(curve.series.flatMap((series) => series.points).every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
    }
  });

  it('变量关系课采用主坐标图，空间结构与装置课保留三维', () => {
    const chartIds = LESSONS.filter((lesson) => lesson.visualMode === 'chart').map((lesson) => lesson.id);
    expect(chartIds).toEqual([
      'mole-stoichiometry', 'limiting-reagent', 'ideal-gas', 'phase-equilibrium',
      'first-law', 'enthalpy', 'gibbs-energy', 'reaction-direction',
      'reaction-rate', 'catalysis', 'dynamic-equilibrium',
      'weak-acid', 'titration', 'buffer', 'precipitation',
      'periodic-trends', 'intermolecular-forces',
      'coordination', 'coupled-equilibria',
      'hydrogen-s-block', 'carbon-nitrogen-oxygen', 'halogens-nonmetals', 'transition-metals',
    ]);
    const sceneIds = LESSONS.filter((lesson) => lesson.visualMode === 'scene').map((lesson) => lesson.id);
    expect(sceneIds).toEqual([
      'solution-electrolyte', 'redox-cell', 'atom-ion', 'electron-configuration',
      'chemical-bonding', 'molecule-geometry', 'crystal-lattice', 'crystal-cells',
    ]);
  });
});
