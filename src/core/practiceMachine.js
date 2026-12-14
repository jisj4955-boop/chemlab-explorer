import { createPracticeSession } from './practiceSession.js';

export function createPracticeState(lesson = null, previousState = null) {
  return {
    index: 0,
    answers: {},
    ...(lesson ? createPracticeSession(lesson, previousState) : {}),
  };
}

/** 练习状态与 DOM、化学计算和本地存储分离，便于独立验证。 */
export function practiceReducer(state, action, questions) {
  switch (action.type) {
    case 'GOTO':
      return Number.isInteger(action.index) && action.index >= 0 && action.index < questions.length
        ? { ...state, index: action.index }
        : state;
    case 'NEXT':
      return { ...state, index: Math.min(questions.length - 1, state.index + 1) };
    case 'PREVIOUS':
      return { ...state, index: Math.max(0, state.index - 1) };
    case 'ANSWER': {
      const question = questions.find((item) => item.id === action.questionId);
      if (!question || !Number.isInteger(action.choice) || action.choice < 0 || action.choice >= question.options.length) return state;
      return {
        ...state,
        answers: {
          ...state.answers,
          [question.id]: { selected: action.choice, correct: action.choice === question.answer },
        },
      };
    }
    case 'CLEAR_ANSWER': {
      if (!state.answers[action.questionId]) return state;
      const answers = { ...state.answers };
      delete answers[action.questionId];
      return { ...state, answers };
    }
    case 'RESET':
      return createPracticeState();
    default:
      return state;
  }
}
