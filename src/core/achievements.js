import { COURSE_MODULES } from '../data/extended-lessons.js';
import { LESSONS } from '../data/curriculum.js';

// 章节成就：本章每课都读完，且本章小测及格（≥60%）。
function chapterDone(progress, moduleId) {
  const lessons = LESSONS.filter((lesson) => lesson.module === moduleId);
  if (!lessons.length || !lessons.every((lesson) => progress.completed?.has(lesson.id))) return false;
  return (progress.quizScores?.[moduleId] ?? 0) >= 60;
}

function naRouteValues(labs) {
  const mono = labs?.stoichiometry;
  const redox = labs?.redox;
  const crystals = labs?.crystals;
  const monoNa = mono?.attempts > 0 ? Number(mono?.reports?.['mono-report-na']) : NaN;
  const xrdNa = crystals?.attempts > 0 ? Number(crystals?.reports?.['avogadro-xrd-density']) : NaN;
  const electrolysisNa = Number(redox?.values?.rdNaComputed23);
  return [monoNa, electrolysisNa, xrdNa];
}

function capstoneValues(labs, moduleId) {
  return labs?.[moduleId]?.values ?? {};
}

export const ACHIEVEMENTS = [
  ...COURSE_MODULES.filter((module) => LESSONS.some((lesson) => lesson.module === module.id)).map((module) => ({
    id: `chapter-${module.id}`,
    category: 'chapter',
    icon: 'book',
    name: `第 ${module.index} 章 · ${module.title}`,
    hint: '读完本章每一课，并通过本章小测。',
    detail: `${module.subtitle}：全章课程读完且小测及格。`,
    check: (ctx) => chapterDone(ctx.progress, module.id),
  })),
  {
    id: 'one-drop-more', category: 'quirk', icon: 'flask',
    name: '就多滴一滴',
    hint: '铺满以后，手别急着收。',
    detail: '在 01 章单分子膜实验里膜铺满后继续滴加， overshoot 被如实记进数据。',
    check: (ctx) => (capstoneValues(ctx.labs, 'stoichiometry').mono?.overshootDrops ?? 0) > 0,
  },
  {
    id: 'triad-na', category: 'quirk', icon: 'atom',
    name: '三路会师',
    hint: '同一个数，有人走过三条路。',
    detail: '01 单分子膜、10 电解、13 XRD—密度三条路线都测出了 Nₐ。',
    check: (ctx) => naRouteValues(ctx.labs).every((value) => Number.isFinite(value) && value > 1),
  },
  {
    id: 'airtight', category: 'quirk', icon: 'flask',
    name: '一滴不漏',
    hint: '有些气泡，本来可以不出现。',
    detail: '02 章气体实验全程无漏气完成。',
    check: (ctx) => ctx.labs?.gases?.completedStages?.length === 4 && capstoneValues(ctx.labs, 'gases').leaked === false,
  },
  {
    id: 'zero-offset', category: 'quirk', icon: 'kinetics',
    name: '零点干净',
    hint: '峰位准不准，先看原点。',
    detail: '13 章 XRD 扫描前完成校准，零点偏移为 0。',
    check: (ctx) => capstoneValues(ctx.labs, 'crystals').xrdOffsetApplied === 0 && (ctx.labs?.crystals?.completedStages?.length ?? 0) > 2,
  },
  {
    id: 'clock-prophet', category: 'quirk', icon: 'kinetics',
    name: '碘钟预言家',
    hint: '蓝色出现以前，先猜一次。',
    detail: '07 章碘钟预测变蓝时间与实测偏差 ≤5%。',
    check: (ctx) => {
      const prediction = capstoneValues(ctx.labs, 'kinetics').clockPrediction;
      return Boolean(prediction) && Math.abs(prediction.deviation ?? 1) <= 0.05;
    },
  },
  {
    id: 'perfect-report', category: 'quirk', icon: 'check',
    name: '满分强迫症',
    hint: '最整齐的那个整数，不喜欢任何涂改。',
    detail: '任意一章综合实验报告总分 100。',
    check: (ctx) => Object.values(ctx.labs ?? {}).some((state) => state?.reportResults?.score === 100),
  },
  {
    id: 'fourteen-labs', category: 'quirk', icon: 'flask',
    name: `${COURSE_MODULES.length} 章马拉松`,
    hint: '最后一枚章印，总在长跑尽头。',
    detail: `${COURSE_MODULES.length} 个章末综合实验全部提交过报告。`,
    check: (ctx) => COURSE_MODULES.every((module) => Boolean(ctx.labs?.[module.id]?.reportResults)),
  },
  {
    id: 'night-owl', category: 'quirk', icon: 'energy',
    name: '夜猫子',
    hint: '别人睡了，实验台还亮着。',
    detail: '在本地时间 01:00–04:59 使用平台。',
    check: (ctx) => {
      const hour = ctx.now.getHours();
      return hour >= 1 && hour <= 4;
    },
  },
  {
    id: 'full-course-practice', category: 'quirk', icon: 'notebook',
    name: '全课练习生',
    hint: '每一课，都留过一点痕迹。',
    detail: '31 节课程的节内练习全部有过作答记录。',
    check: (ctx) => LESSONS.every((lesson) => Boolean(ctx.progress.assessments?.[lesson.id])),
  },
  {
    id: 'exam-pass', category: 'exam', icon: 'check',
    name: '终极测验 · 及格',
    hint: '终极考题拿到 60 分。',
    detail: '终极考题总分 ≥60。',
    check: (ctx) => (ctx.progress.exam?.best ?? 0) >= 60,
  },
  {
    id: 'exam-good', category: 'exam', icon: 'check',
    name: '终极测验 · 优秀',
    hint: '终极考题拿到 80 分。',
    detail: '终极考题总分 ≥80。',
    check: (ctx) => (ctx.progress.exam?.best ?? 0) >= 80,
  },
  {
    id: 'exam-top', category: 'exam', icon: 'energy',
    name: '终极测验 · 顶尖',
    hint: '终极考题拿到 90 分。',
    detail: '终极考题总分 ≥90。',
    check: (ctx) => (ctx.progress.exam?.best ?? 0) >= 90,
  },
  {
    id: 'exam-full', category: 'exam', icon: 'atom',
    name: '满分传说',
    hint: '两小时、整张卷、一分不丢。',
    detail: '终极考题总分 100。',
    check: (ctx) => (ctx.progress.exam?.best ?? 0) >= 100,
  },
];

export function chapterAchievementIds() {
  return ACHIEVEMENTS.filter((item) => item.category === 'chapter').map((item) => item.id);
}

export function allChapterAchievementsUnlocked(progress) {
  return chapterAchievementIds().every((id) => Boolean(progress.achievements?.unlocked?.[id]));
}

export function evaluateAchievements(progress, now = new Date()) {
  const ctx = { progress, labs: progress.capstoneLabs ?? {}, now };
  return ACHIEVEMENTS.filter((item) => {
    try {
      return item.check(ctx);
    } catch {
      return false;
    }
  }).map((item) => item.id);
}
