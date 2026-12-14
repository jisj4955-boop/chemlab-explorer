import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/data/curriculum.js';
import { createExperimentState, experimentReducer } from '../src/core/experimentMachine.js';
import { simulateLesson } from '../src/core/models.js';

function expectFiniteNumbers(value, path = 'result') {
  if (typeof value === 'number') {
    expect(Number.isFinite(value), `${path} must be finite`).toBe(true);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    expectFiniteNumbers(child, `${path}.${key}`);
  }
}

function expectUsableResult(lesson, values) {
  const result = simulateLesson(lesson, values);
  expect(result.metrics.length).toBeGreaterThan(0);
  expect(Object.keys(result.analysis)).toEqual(lesson.lensKeys);
  expectFiniteNumbers(result);
  for (const metric of result.metrics) {
    expect(metric.label).toBeTruthy();
    expect(String(metric.value)).not.toMatch(/NaN|undefined|Infinity/);
  }
}

describe('all lesson control boundaries', () => {
  it('computes usable results at every range minimum and maximum', () => {
    for (const lesson of LESSONS) {
      for (const control of lesson.controls.filter((item) => item.type === 'range')) {
        for (const boundary of [control.min, control.max]) {
          const initial = createExperimentState(lesson);
          const state = experimentReducer(initial, {
            type: 'SET_PARAMETER',
            key: control.key,
            value: boundary,
          }, lesson);
          expect(state.values[control.key]).toBe(boundary);
          expectUsableResult(lesson, state.values);
        }
      }
    }
  });

  it('computes usable results for every select option and toggle state', () => {
    for (const lesson of LESSONS) {
      for (const control of lesson.controls.filter((item) => item.type !== 'range')) {
        const choices = control.type === 'select'
          ? control.options.map((option) => option.value)
          : [false, true];
        for (const choice of choices) {
          const initial = createExperimentState(lesson);
          const state = experimentReducer(initial, {
            type: 'SET_PARAMETER',
            key: control.key,
            value: choice,
          }, lesson);
          expectUsableResult(lesson, state.values);
        }
      }
    }
  });
});
