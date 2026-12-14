const clone = (value) => JSON.parse(JSON.stringify(value));
const asTime = (value) => typeof value === 'string' ? value : new Date().toISOString();

export function createCapstoneState(lab) {
  return {
    moduleId: lab.module,
    values: clone(lab.initial),
    activeStage: 0,
    completedStages: [],
    log: [],
    reports: {},
    reportResults: null,
    submittedAt: null,
    attempts: 0,
  };
}

export function hydrateCapstoneState(lab, saved) {
  const initial = createCapstoneState(lab);
  if (!saved || saved.moduleId !== lab.module || !saved.values || typeof saved.values !== 'object') return initial;
  return {
    ...initial,
    values: { ...initial.values, ...clone(saved.values) },
    activeStage: Number.isInteger(saved.activeStage)
      ? Math.max(0, Math.min(saved.activeStage, lab.stages.length - 1)) : 0,
    completedStages: Array.isArray(saved.completedStages)
      ? saved.completedStages.filter((id) => lab.stages.some((stage) => stage.id === id)) : [],
    log: Array.isArray(saved.log) ? saved.log.slice(-100) : [],
    reports: saved.reports && typeof saved.reports === 'object' ? clone(saved.reports) : {},
    reportResults: saved.reportResults && typeof saved.reportResults === 'object' ? clone(saved.reportResults) : null,
    submittedAt: typeof saved.submittedAt === 'string' ? saved.submittedAt : null,
    attempts: Number.isInteger(saved.attempts) && saved.attempts >= 0 ? saved.attempts : 0,
  };
}

function stageUnlocked(state, index) {
  return index >= 0 && index <= state.completedStages.length && index < 100;
}

function findOperation(lab, stageId, operationId) {
  const stageIndex = lab.stages.findIndex((stage) => stage.id === stageId);
  if (stageIndex < 0) return null;
  const operation = lab.stages[stageIndex].operations.find((item) => item.id === operationId);
  return operation ? { stage: lab.stages[stageIndex], stageIndex, operation } : null;
}

function inputValue(operation, payload, previous) {
  if (operation.type === 'number') {
    if (payload === '' || payload === null || payload === undefined) return previous;
    const value = Number(payload);
    if (!Number.isFinite(value)) return previous;
    return Math.max(operation.min ?? -Infinity, Math.min(operation.max ?? Infinity, value));
  }
  if (operation.type === 'select') {
    const selected = operation.options.find((option) => String(option.value) === String(payload));
    return selected ? selected.value : previous;
  }
  return previous;
}

function evaluateReport(field, answer, values) {
  const expected = typeof field.expected === 'function' ? field.expected(values) : field.expected;
  if (field.type === 'number') {
    const numeric = Number(answer);
    const tolerance = typeof field.tolerance === 'function' ? field.tolerance(values) : field.tolerance ?? 0.01;
    return Number.isFinite(numeric) && Math.abs(numeric - expected) <= tolerance;
  }
  return answer === expected;
}

export function capstoneReducer(state, action, lab) {
  if (!state || state.moduleId !== lab.module) return state;
  switch (action.type) {
    case 'OPERATE': {
      const located = findOperation(lab, action.stageId, action.operationId);
      if (!located || !stageUnlocked(state, located.stageIndex)) return state;
      const { stage, operation } = located;
      let values = clone(state.values);
      let message = `${operation.label}已更新。`;
      if (operation.type === 'action') {
        const outcome = lab.operate(clone(state.values), stage.id, operation, action.payload);
        if (!outcome?.values) return state;
        values = outcome.values;
        message = outcome.message ?? message;
      } else {
        values[operation.key] = inputValue(operation, action.payload, values[operation.key]);
        for (const key of operation.resetOnChange ?? []) {
          if (Object.prototype.hasOwnProperty.call(lab.initial, key)) values[key] = clone(lab.initial[key]);
        }
      }
      const log = [...state.log, {
        time: asTime(action.time), stageId: stage.id, operationId: operation.id,
        label: operation.label, message,
      }].slice(-100);
      return { ...state, values, log, reportResults: null, submittedAt: null };
    }
    case 'COMPLETE_STAGE': {
      const index = lab.stages.findIndex((stage) => stage.id === action.stageId);
      if (index !== state.activeStage || !stageUnlocked(state, index)) return state;
      const stage = lab.stages[index];
      if (!stage.done(state.values) || state.completedStages.includes(stage.id)) return state;
      const completedStages = [...state.completedStages, stage.id];
      return { ...state, completedStages, activeStage: Math.min(index + 1, lab.stages.length - 1), reportResults: null, submittedAt: null };
    }
    case 'GOTO_STAGE': {
      if (!Number.isInteger(action.index) || !stageUnlocked(state, action.index) || action.index >= lab.stages.length) return state;
      return { ...state, activeStage: action.index };
    }
    case 'SET_REPORT': {
      const field = lab.report.find((item) => item.id === action.fieldId);
      if (!field) return state;
      let value = action.value;
      if (field.type === 'number') {
        if (value === '') return { ...state, reports: { ...state.reports, [field.id]: '' }, reportResults: null, submittedAt: null };
        value = Number(value);
        if (!Number.isFinite(value)) return state;
      } else {
        const selected = field.options.find((option) => String(option.value) === String(value));
        if (!selected) return state;
        value = selected.value;
      }
      return { ...state, reports: { ...state.reports, [field.id]: value }, reportResults: null, submittedAt: null };
    }
    case 'SUBMIT_REPORT': {
      if (state.completedStages.length !== lab.stages.length) return state;
      if (lab.report.some((field) => state.reports[field.id] === undefined || state.reports[field.id] === '')) return state;
      const fields = Object.fromEntries(lab.report.map((field) => [field.id, {
        correct: evaluateReport(field, state.reports[field.id], state.values),
        answer: state.reports[field.id],
        expected: typeof field.expected === 'function' ? field.expected(state.values) : field.expected,
      }]));
      const operation = lab.scores?.operation?.(state.values) ?? 100;
      const data = lab.scores?.data?.(state.values) ?? 100;
      const groups = ['calculation', 'interpretation'];
      const groupScores = groups.map((category) => {
        const entries = lab.report.filter((field) => field.category === category);
        if (!entries.length) return 100;
        return Math.round(entries.filter((field) => fields[field.id].correct).length / entries.length * 100);
      });
      const score = Math.round((operation + data + groupScores[0] + groupScores[1]) / 4);
      return {
        ...state,
        reportResults: { fields, operation, data, calculation: groupScores[0], interpretation: groupScores[1], score },
        submittedAt: asTime(action.time),
        attempts: state.attempts + 1,
      };
    }
    case 'RESET': return createCapstoneState(lab);
    default: return state;
  }
}
