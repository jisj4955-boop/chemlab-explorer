import { clamp } from './numerics.js';

export const EXPERIMENT_PHASES = Object.freeze({
  PREDICT: 'predict',
  OBSERVE: 'observe',
  EXPLAIN: 'explain',
  COMPLETE: 'complete',
});

export function createExperimentState(lesson) {
  return {
    lessonId: lesson.id,
    values: { ...lesson.defaults },
    appliedValues: { ...lesson.defaults },
    phase: EXPERIMENT_PHASES.PREDICT,
    prediction: null,
    predictionCorrect: null,
    activeLens: 'micro',
    playing: true,
    runCount: 0,
    observations: [],
  };
}

export function hasPendingChanges(state, lesson) {
  return lesson.controls.some((control) => state.values[control.key] !== state.appliedValues[control.key]);
}

function normalizeControlValue(control, value) {
  if (control.type === 'range') {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return control.min;
    const stepped = Math.round((numeric - control.min) / control.step) * control.step + control.min;
    return Number(clamp(stepped, control.min, control.max).toFixed(6));
  }
  if (control.type === 'select') {
    return control.options.some((option) => option.value === value)
      ? value
      : control.options[0].value;
  }
  if (control.type === 'toggle') return Boolean(value);
  return value;
}

/** 单一 reducer 管理实验状态，界面不能直接修改内部字段。 */
export function experimentReducer(state, action, lesson) {
  switch (action.type) {
    case 'SET_PARAMETER': {
      const control = lesson.controls.find((item) => item.key === action.key);
      if (!control) return state;
      return {
        ...state,
        values: {
          ...state.values,
          [action.key]: normalizeControlValue(control, action.value),
        },
      };
    }
    case 'SET_LENS':
      return ['micro', 'thermo', 'kinetics'].includes(action.lens)
        ? { ...state, activeLens: action.lens }
        : state;
    case 'TOGGLE_PLAY':
      return { ...state, playing: !state.playing };
    case 'PREDICT': {
      if (state.phase !== EXPERIMENT_PHASES.PREDICT) return state;
      const valid = action.choice >= 0 && action.choice < lesson.prediction.options.length;
      if (!valid) return state;
      return {
        ...state,
        prediction: action.choice,
        predictionCorrect: action.choice === lesson.prediction.answer,
        phase: EXPERIMENT_PHASES.OBSERVE,
      };
    }
    case 'RUN': {
      if (state.phase === EXPERIMENT_PHASES.PREDICT) return state;
      const observation = {
        id: state.runCount + 1,
        values: { ...state.values },
        result: action.result,
        time: new Date().toISOString(),
      };
      return {
        ...state,
        appliedValues: { ...state.values },
        runCount: state.runCount + 1,
        observations: [...state.observations.slice(-11), observation],
        phase: EXPERIMENT_PHASES.EXPLAIN,
      };
    }
    case 'COMPLETE':
      if (state.runCount === 0) return state;
      return { ...state, phase: EXPERIMENT_PHASES.COMPLETE };
    case 'RESET':
      return createExperimentState(lesson);
    default:
      return state;
  }
}
