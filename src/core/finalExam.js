export const EXAM_SECONDS = 2 * 60 * 60;

// 每场抽题量：选择 6 单 + 4 多，填空 6 数值 + 2 排序，计算大题 3 道。
export const EXAM_DRAW = { single: 6, multi: 4, number: 6, order: 2, calc: 3 };

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(items, rng) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function buildPaper(seed, bank) {
  const rng = mulberry32(seed);
  const pool = (type) => shuffled(bank.filter((question) => question.type === type), rng);
  const pick = (type, count) => {
    const drawn = pool(type).slice(0, count);
    if (drawn.length < count) throw new Error(`题库 ${type} 题量不足：${drawn.length}/${count}`);
    return drawn;
  };
  return {
    seed,
    sections: [
      { title: '一、选择及填空题（多选标注"多选"，漏选错选均不得分）', questions: [...pick('single', EXAM_DRAW.single), ...pick('multi', EXAM_DRAW.multi)] },
      { title: '二、填空题（数值保留与题干一致的有效位数）', questions: [...pick('number', EXAM_DRAW.number), ...pick('order', EXAM_DRAW.order)] },
      { title: '三、计算题（分小问给分，只填最终数值）', questions: pick('calc', EXAM_DRAW.calc) },
    ],
  };
}

export function paperQuestions(paper) {
  return paper.sections.flatMap((section) => section.questions);
}

function numberCorrect(value, answer, tolerance = 0.02) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return false;
  const span = Math.abs(answer) > 1e-9 ? Math.abs(answer) * tolerance : tolerance;
  return Math.abs(parsed - answer) <= span;
}

export function gradeQuestion(question, answer) {
  if (question.type === 'single') return answer === question.answer;
  if (question.type === 'multi') {
    return Array.isArray(answer) && [...answer].sort((a, b) => a - b).join(',') === question.answer.join(',');
  }
  if (question.type === 'number') return numberCorrect(answer, question.answer, question.tolerance);
  if (question.type === 'order') {
    return Array.isArray(answer) && answer.join(',') === question.answer.join(',');
  }
  return false;
}

export function gradePaper(paper, answers) {
  const perQuestion = [];
  let earned = 0;
  let total = 0;
  for (const question of paperQuestions(paper)) {
    if (question.type === 'calc') {
      for (const part of question.parts) {
        const correct = gradeQuestion({ ...part, type: 'number' }, answers?.[part.id]);
        total += part.points;
        if (correct) earned += part.points;
        perQuestion.push({ id: part.id, parentId: question.id, label: part.label, correct, points: part.points, explanation: part.explanation, answer: part.answer, unit: part.unit });
      }
      continue;
    }
    const correct = gradeQuestion(question, answers?.[question.id]);
    total += question.points;
    if (correct) earned += question.points;
    perQuestion.push({ id: question.id, label: null, correct, points: question.points, explanation: question.explanation, answer: question.answer, unit: question.unit, options: question.options, items: question.items, type: question.type });
  }
  return { earned, total, score: total ? Math.round((earned / total) * 100) : 0, perQuestion };
}

export function createExamSession(seed, now = new Date()) {
  return { seed, startedAt: now.toISOString(), answers: {}, submittedAt: null, results: null };
}

export function examRemainingSeconds(session, now = new Date()) {
  if (!session?.startedAt) return EXAM_SECONDS;
  const elapsed = (now.getTime() - new Date(session.startedAt).getTime()) / 1000;
  return Math.max(0, Math.round(EXAM_SECONDS - elapsed));
}

export function submitExamSession(session, paper, now = new Date()) {
  if (session?.submittedAt) return session;
  return { ...session, submittedAt: now.toISOString(), results: gradePaper(paper, session.answers) };
}
