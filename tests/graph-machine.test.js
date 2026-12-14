import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/data/curriculum.js';
import {
  buildPrerequisiteGraph,
  findLearningPath,
  findPrerequisiteCycle,
  isLessonUnlocked,
} from '../src/core/graph.js';
import {
  createExperimentState,
  experimentReducer,
  EXPERIMENT_PHASES,
  hasPendingChanges,
} from '../src/core/experimentMachine.js';
import { simulateLesson } from '../src/core/models.js';

describe('课程知识图谱', () => {
  it('实际课程无循环依赖', () => expect(findPrerequisiteCycle(LESSONS)).toEqual([]));
  it('所有前置课程均存在', () => expect(buildPrerequisiteGraph(LESSONS).size).toBe(LESSONS.length));
  it('BFS 返回前置学习路径', () => {
    const path = findLearningPath(LESSONS, 'atom-ion', 'molecule-geometry');
    expect(path).toEqual(['atom-ion', 'molecule-geometry']);
  });
  it('起点与终点相同时只有自身', () => {
    expect(findLearningPath(LESSONS, 'buffer', 'buffer')).toEqual(['buffer']);
  });
  it('未知节点返回空路径', () => expect(findLearningPath(LESSONS, 'none', 'buffer')).toEqual([]));
  it('检测循环依赖', () => {
    const cyclic = [
      { id: 'a', prerequisites: ['b'] },
      { id: 'b', prerequisites: ['a'] },
    ];
    expect(findPrerequisiteCycle(cyclic)).toEqual(['a', 'b', 'a']);
  });
  it('完成所有前置课后解锁', () => {
    const lesson = LESSONS.find((item) => item.id === 'molecule-geometry');
    expect(isLessonUnlocked(lesson, new Set())).toBe(false);
    expect(isLessonUnlocked(lesson, new Set(['atom-ion']))).toBe(true);
  });
});

describe('实验状态机', () => {
  const lesson = LESSONS.find((item) => item.id === 'atom-ion');
  it('从预测阶段开始', () => {
    expect(createExperimentState(lesson).phase).toBe(EXPERIMENT_PHASES.PREDICT);
  });
  it('未预测时不能运行', () => {
    const state = createExperimentState(lesson);
    expect(experimentReducer(state, { type: 'RUN' }, lesson).runCount).toBe(0);
  });
  it('预测后进入观察阶段并判定答案', () => {
    const state = experimentReducer(createExperimentState(lesson), { type: 'PREDICT', choice: 2 }, lesson);
    expect(state.phase).toBe(EXPERIMENT_PHASES.OBSERVE);
    expect(state.predictionCorrect).toBe(true);
  });
  it('调参不会改动已运行结果，运行后才应用参数快照', () => {
    let state = createExperimentState(lesson);
    state = experimentReducer(state, { type: 'PREDICT', choice: 2 }, lesson);
    state = experimentReducer(state, { type: 'SET_PARAMETER', key: 'charge', value: 1 }, lesson);
    expect(state.values.charge).toBe(1);
    expect(state.appliedValues.charge).toBe(0);
    state = experimentReducer(state, { type: 'RUN', result: { pH: 7 } }, lesson);
    expect(state.runCount).toBe(1);
    expect(state.appliedValues.charge).toBe(1);
    expect(state.observations[0].values.charge).toBe(1);
    expect(state.phase).toBe(EXPERIMENT_PHASES.EXPLAIN);
    state = experimentReducer(state, { type: 'SET_PARAMETER', key: 'charge', value: -1 }, lesson);
    expect(state.appliedValues.charge).toBe(1);
    expect(state.observations).toHaveLength(1);
  });
  it('只有草稿与已运行参数不同时才提示待运行', () => {
    let state = createExperimentState(lesson);
    expect(hasPendingChanges(state, lesson)).toBe(false);
    state = experimentReducer(state, { type: 'SET_PARAMETER', key: 'charge', value: 1 }, lesson);
    expect(hasPendingChanges(state, lesson)).toBe(true);
    state = experimentReducer(state, { type: 'PREDICT', choice: 2 }, lesson);
    state = experimentReducer(state, { type: 'RUN', result: { metrics: [] } }, lesson);
    expect(hasPendingChanges(state, lesson)).toBe(false);
    expect(state.observations[0].values.charge).toBe(1);
  });
  it('范围输入会被约束到合法步长', () => {
    const state = experimentReducer(createExperimentState(lesson), {
      type: 'SET_PARAMETER', key: 'charge', value: 99,
    }, lesson);
    expect(state.values.charge).toBe(1);
  });
  it('非法参数不会污染状态', () => {
    const initial = createExperimentState(lesson);
    const state = experimentReducer(initial, { type: 'SET_PARAMETER', key: 'charge', value: 'bad' }, lesson);
    expect(state.values.charge).toBe(-1);
    expect(initial.values.charge).toBe(0);
  });
  it('没有观察记录时不能完成', () => {
    const state = createExperimentState(lesson);
    expect(experimentReducer(state, { type: 'COMPLETE' }, lesson).phase).toBe(EXPERIMENT_PHASES.PREDICT);
  });
  it('重置清空本实验状态', () => {
    let state = experimentReducer(createExperimentState(lesson), { type: 'PREDICT', choice: 2 }, lesson);
    state = experimentReducer(state, { type: 'RUN', result: {} }, lesson);
    const reset = experimentReducer(state, { type: 'RESET' }, lesson);
    expect(reset).toEqual(createExperimentState(lesson));
  });
});

describe('全部课程模型', () => {
  it.each(LESSONS.map((lesson) => [lesson.id, lesson]))('%s 默认参数可计算', (_id, lesson) => {
    const result = simulateLesson(lesson, lesson.defaults);
    expect(result.metrics.length).toBeGreaterThanOrEqual(3);
    for (const key of lesson.lensKeys) expect(result.analysis[key]).toBeTruthy();
    expect(result.visual).toBeTypeOf('object');
  });

  it('缓冲液边界不会产生无效曲线点', () => {
    const lesson = LESSONS.find((item) => item.id === 'buffer');
    const result = simulateLesson(lesson, { ...lesson.defaults, addedBase: 0.05 });
    expect(result.visual.depleted).toBe(false);
    for (const series of result.curve.series) {
      expect(series.points.every((point) => Number.isFinite(point.y))).toBe(true);
    }
  });

  it('缓冲液耗尽会显示模型边界', () => {
    const lesson = LESSONS.find((item) => item.id === 'buffer');
    const result = simulateLesson(lesson, { ...lesson.defaults, total: 0.05, addedBase: 0.05 });
    expect(result.visual.depleted).toBe(true);
    expect(result.metrics[0].value).toBe('超出近似范围');
  });
});
