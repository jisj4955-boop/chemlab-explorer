import { getBank } from '../data/banks.js';

export const PRACTICE_DRAW_SIZE = 6;
// 每次进入练习页抽 6 题：1 基础 + 2 应用 + 3 进阶（含难点），不足时从其余难度补齐。
const DRAW_MIX = ['foundation', 'application', 'application', 'advanced', 'advanced', 'advanced'];

function shuffled(items, random) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

/** 抽题在创建会话时执行一次，render 不会反复换题、不重排。 */
export function createPracticeSession(lesson, previousState = null, random = Math.random) {
  const pool = getBank(lesson.id);
  const previousIds = new Set(previousState?.questionIds ?? []);
  const fresh = pool.filter((question) => !previousIds.has(question.id));
  const source = fresh.length >= PRACTICE_DRAW_SIZE ? fresh : pool;

  const selected = [];
  const take = (difficulty) => {
    const candidate = shuffled(source.filter((question) => question.difficulty === difficulty && !selected.includes(question)), random)[0];
    if (candidate) selected.push(candidate);
  };
  for (const difficulty of DRAW_MIX) take(difficulty);
  for (const question of shuffled(source, random)) {
    if (selected.length >= PRACTICE_DRAW_SIZE) break;
    if (!selected.includes(question)) selected.push(question);
  }

  const questions = shuffled(selected, random);
  const optionOrders = Object.fromEntries(questions.map((question) => [
    question.id,
    shuffled(question.options.map((_, index) => index), random),
  ]));
  return {
    questionIds: questions.map((question) => question.id),
    optionOrders,
  };
}
