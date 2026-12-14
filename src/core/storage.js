const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
export const TEST_MODE = params.get('test') === '1';
const STORAGE_KEY = TEST_MODE ? 'chemlab-progress-test-v1' : 'chemlab-progress-v1';

if (TEST_MODE && params.get('fresh') === '1') {
  localStorage.removeItem(STORAGE_KEY);
  params.delete('fresh');
  const query = params.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
}

export function resetTestProgress() {
  if (TEST_MODE) localStorage.removeItem(STORAGE_KEY);
}

/**
 * 一次课后检验的结果。`picks` 记录每题选中的选项下标（0..3），用于错题回看；
 * 早期存档只有 `selected` 一个数字，这里兼容读取。
 */
function isValidPicks(picks) {
  return Array.isArray(picks)
    && picks.length > 0
    && picks.length <= 12
    && picks.every((index) => Number.isInteger(index) && index >= 0 && index <= 7);
}

function sanitizeAssessments(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([id, attempt]) => (
    /^[\w-]+$/.test(id)
    && attempt
    && (isValidPicks(attempt.picks)
      || (Number.isInteger(attempt.selected) && attempt.selected >= 0 && attempt.selected <= 7))
    && typeof attempt.correct === 'boolean'
    && Number.isInteger(attempt.attempts)
    && attempt.attempts > 0
    && typeof attempt.updatedAt === 'string'
  )).slice(-100));
}

// 综合实验按教材章重新归位后，旧存档里的实验记录跟着搬到新的章，进度不丢。
const RENAMED_LAB_MODULES = { foundations: 'gases', micro: 'crystals', equilibrium: 'acids' };

function sanitizeCapstoneLabs(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const moved = Object.entries(value).map(([moduleId, state]) => {
    const renamed = moduleId === 'equilibrium' && !state?.values?.titration
      ? null
      : RENAMED_LAB_MODULES[moduleId];
    if (renamed && state && !value[renamed]) return [renamed, { ...state, moduleId: renamed }];
    if (renamed) return null;
    return [moduleId, state];
  }).filter(Boolean);
  return Object.fromEntries(moved.filter(([moduleId, state]) => (
    /^[\w-]+$/.test(moduleId)
    && state
    && state.moduleId === moduleId
    && state.values
    && typeof state.values === 'object'
    && !Array.isArray(state.values)
  )).slice(-15));
}

function sanitizeQuizScores(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([id, score]) => (
    /^[\w-]+$/.test(id) && typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 100
  )));
}

function sanitizeAchievements(value) {
  const unlocked = value?.unlocked;
  if (!unlocked || typeof unlocked !== 'object' || Array.isArray(unlocked)) return { unlocked: {} };
  return {
    unlocked: Object.fromEntries(Object.entries(unlocked).filter(([id, at]) => /^[\w-]+$/.test(id) && typeof at === 'string')),
  };
}

function sanitizeExam(value) {
  const raw = value?.session;
  const session = raw && typeof raw === 'object' && typeof raw.seed === 'number' && typeof raw.startedAt === 'string'
    ? {
      seed: raw.seed,
      startedAt: raw.startedAt,
      answers: raw.answers && typeof raw.answers === 'object' && !Array.isArray(raw.answers) ? raw.answers : {},
      submittedAt: typeof raw.submittedAt === 'string' ? raw.submittedAt : null,
      results: raw.results && typeof raw.results === 'object' ? raw.results : null,
    }
    : null;
  return {
    best: typeof value?.best === 'number' && Number.isFinite(value.best) ? value.best : null,
    attempts: Array.isArray(value?.attempts)
      ? value.attempts.filter((item) => item && typeof item.score === 'number' && typeof item.at === 'string').slice(-20)
      : [],
    session,
  };
}

export function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    return {
      completed: new Set(Array.isArray(saved.completed) ? saved.completed : []),
      experiments: new Set(Array.isArray(saved.experiments) ? saved.experiments : []),
      records: Array.isArray(saved.records) ? saved.records.slice(-50) : [],
      assessments: sanitizeAssessments(saved.assessments),
      capstoneLabs: sanitizeCapstoneLabs(saved.capstoneLabs),
      quizScores: sanitizeQuizScores(saved.quizScores),
      achievements: sanitizeAchievements(saved.achievements),
      exam: sanitizeExam(saved.exam),
    };
  } catch {
    return { completed: new Set(), experiments: new Set(), records: [], assessments: {}, capstoneLabs: {}, quizScores: {}, achievements: { unlocked: {} }, exam: { best: null, attempts: [], session: null } };
  }
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        completed: [...progress.completed],
        experiments: [...(progress.experiments ?? [])],
        records: progress.records.slice(-50),
        assessments: sanitizeAssessments(progress.assessments),
        capstoneLabs: sanitizeCapstoneLabs(progress.capstoneLabs),
        quizScores: sanitizeQuizScores(progress.quizScores),
        achievements: sanitizeAchievements(progress.achievements),
        exam: sanitizeExam(progress.exam),
      }),
    );
    return true;
  } catch {
    return false;
  }
}
