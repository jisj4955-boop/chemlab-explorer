function assessmentMap(progress) {
  return progress?.assessments && typeof progress.assessments === 'object'
    ? progress.assessments
    : {};
}

function completedSet(progress) {
  return progress?.completed instanceof Set ? progress.completed : new Set();
}

/** 实验完成与课后检验分开统计，避免把“点过完成”误当成“已经理解”。 */
export function diagnoseLearning(lessons, progress = {}) {
  const completed = completedSet(progress);
  const assessments = assessmentMap(progress);
  const assessed = lessons.filter((lesson) => typeof assessments[lesson.id]?.correct === 'boolean');
  const passed = assessed.filter((lesson) => assessments[lesson.id].correct);
  const weakLessons = assessed
    .filter((lesson) => !assessments[lesson.id].correct)
    .sort((a, b) => String(assessments[b.id].updatedAt).localeCompare(String(assessments[a.id].updatedAt)));
  return {
    completedCount: lessons.filter((lesson) => completed.has(lesson.id)).length,
    assessedCount: assessed.length,
    passedCount: passed.length,
    firstTryCount: passed.filter((lesson) => assessments[lesson.id].firstTryCorrect).length,
    reviewCount: weakLessons.length,
    passRate: assessed.length ? Math.round((passed.length / assessed.length) * 100) : null,
    weakLessons,
  };
}

/**
 * 返回尚未完成或检验未通过的前置知识，再接入目标课。
 * 这是依赖图上的 DFS 拓扑排序；已完成且检验通过的子树不必重复加入。
 */
export function buildReviewPath(lessons, targetId, progress = {}) {
  const lessonMap = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  if (!lessonMap.has(targetId)) return [];
  const completed = completedSet(progress);
  const assessments = assessmentMap(progress);
  const visited = new Set();
  const visiting = new Set();
  const path = [];

  function visit(id) {
    const lesson = lessonMap.get(id);
    if (!lesson || visited.has(id)) return;
    const needsWork = id === targetId || !completed.has(id) || assessments[id]?.correct === false;
    if (!needsWork) return;
    if (visiting.has(id)) throw new Error('课程前置关系存在循环。');
    visiting.add(id);
    for (const prerequisite of lesson.prerequisites ?? []) visit(prerequisite);
    visiting.delete(id);
    visited.add(id);
    path.push(id);
  }

  visit(targetId);
  return path;
}

/** 给出修复、主线、跨模块或变式练习等不同路线，最多三条且路径不重复。 */
export function recommendLearningRoutes(lessons, progress = {}) {
  if (!lessons.length) return [];
  const completed = completedSet(progress);
  const diagnostics = diagnoseLearning(lessons, progress);
  const lessonMap = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const routes = [];
  const pathKeys = new Set();

  function addRoute(route) {
    if (!route.lessonIds.length) return;
    const key = route.lessonIds.join('→');
    if (pathKeys.has(key)) return;
    pathKeys.add(key);
    routes.push(route);
  }

  for (const lesson of diagnostics.weakLessons.slice(0, 2)) {
    addRoute({
      id: `repair-${lesson.id}`,
      kind: 'repair',
      title: `先补强：${lesson.title}`,
      reason: `巩固练习未达标，“${lesson.title}”仍需加强；先补齐前置，再回来重试。`,
      lessonIds: buildReviewPath(lessons, lesson.id, progress),
      targetId: lesson.id,
      action: '开始补强',
    });
  }

  const next = lessons.find((lesson) => !completed.has(lesson.id)
    && (lesson.prerequisites ?? []).every((id) => completed.has(id)))
    ?? lessons.find((lesson) => !completed.has(lesson.id));
  if (next) {
    addRoute({
      id: `main-${next.id}`,
      kind: 'main',
      title: `继续主线：${next.title}`,
      reason: '优先选择前置已经准备好的新课，同时保留尚未完成的衔接知识。',
      lessonIds: buildReviewPath(lessons, next.id, progress),
      targetId: next.id,
      action: '继续学习',
    });
  }

  const records = Array.isArray(progress?.records) ? progress.records : [];
  const recentLesson = [...records].reverse().map((record) => lessonMap.get(record.lessonId)).find(Boolean);
  if (recentLesson) {
    addRoute({
      id: `practice-${recentLesson.id}`,
      kind: 'practice',
      title: `变式巩固：${recentLesson.title}`,
      reason: '换一组参数再做对照，并说明结果是否符合预测，避免只记住检验题答案。',
      lessonIds: [recentLesson.id],
      targetId: recentLesson.id,
      action: '再做一次对照',
    });
  }

  const modules = [...new Set(lessons.map((lesson) => lesson.module))];
  for (const module of modules) {
    const candidates = lessons.filter((lesson) => lesson.module === module);
    const target = candidates.find((lesson) => !completed.has(lesson.id)
      || assessmentMap(progress)[lesson.id]?.correct === false) ?? candidates[0];
    if (!target) continue;
    addRoute({
      id: `module-${module}-${target.id}`,
      kind: 'explore',
      title: `另一条知识线：${target.title}`,
      reason: '从不同问题进入课程；缺少的前置知识会自动排在目标之前。',
      lessonIds: buildReviewPath(lessons, target.id, progress),
      targetId: target.id,
      action: '查看这条路线',
    });
    if (routes.length >= 3) break;
  }

  return routes.slice(0, 3);
}
