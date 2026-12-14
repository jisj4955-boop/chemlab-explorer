/** 从课程先后关系构造邻接表，Map 查找为 O(1)。 */
export function buildPrerequisiteGraph(lessons) {
  const graph = new Map();
  for (const lesson of lessons) {
    if (graph.has(lesson.id)) throw new Error(`重复课程编号：${lesson.id}`);
    graph.set(lesson.id, []);
  }
  for (const lesson of lessons) {
    for (const prerequisite of lesson.prerequisites ?? []) {
      if (!graph.has(prerequisite)) {
        throw new Error(`未知前置课程：${prerequisite}`);
      }
      graph.get(prerequisite).push(lesson.id);
    }
  }
  return graph;
}

/** BFS 找最少学习步数的路径；找不到时返回空数组。 */
export function findLearningPath(lessons, startId, targetId) {
  const graph = buildPrerequisiteGraph(lessons);
  if (!graph.has(startId) || !graph.has(targetId)) return [];
  if (startId === targetId) return [startId];

  const queue = [startId];
  const visited = new Set([startId]);
  const previous = new Map();
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    for (const next of graph.get(current)) {
      if (visited.has(next)) continue;
      visited.add(next);
      previous.set(next, current);
      if (next === targetId) {
        const path = [targetId];
        let cursor = targetId;
        while (previous.has(cursor)) {
          cursor = previous.get(cursor);
          path.push(cursor);
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return [];
}

/** DFS 三色标记检查循环依赖，防止课程永远无法解锁。 */
export function findPrerequisiteCycle(lessons) {
  const ids = new Set(lessons.map((lesson) => lesson.id));
  const prerequisites = new Map(
    lessons.map((lesson) => [lesson.id, lesson.prerequisites ?? []]),
  );
  const state = new Map();
  const stack = [];

  function visit(id) {
    state.set(id, 1);
    stack.push(id);
    for (const next of prerequisites.get(id) ?? []) {
      if (!ids.has(next)) continue;
      if (state.get(next) === 1) {
        return [...stack.slice(stack.indexOf(next)), next];
      }
      if (!state.has(next)) {
        const cycle = visit(next);
        if (cycle) return cycle;
      }
    }
    stack.pop();
    state.set(id, 2);
    return null;
  }

  for (const id of ids) {
    if (!state.has(id)) {
      const cycle = visit(id);
      if (cycle) return cycle;
    }
  }
  return [];
}

export function isLessonUnlocked(lesson, completedIds) {
  return (lesson.prerequisites ?? []).every((id) => completedIds.has(id));
}
