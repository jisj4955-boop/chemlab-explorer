const normalize = (value) => String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

import { getChapterQuiz } from '../data/quizzes.js';

function excerpt(text, terms) {
  const compact = normalize(text);
  const first = terms.map((term) => compact.indexOf(term)).filter((index) => index >= 0).sort((a, b) => a - b)[0] ?? 0;
  const original = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (original.length <= 92) return original;
  const start = Math.max(0, Math.min(first - 24, original.length - 88));
  return `${start ? '…' : ''}${original.slice(start, start + 88)}…`;
}

/** 将每节学习、推导、实验和练习分别编入索引，搜索结果能回到具体内容。 */
export function buildLessonSearchEntries(lesson) {
  const entries = [];
  const add = (view, targetId, title, type, text) => entries.push({
    lessonId: lesson.id, view, targetId, title, type, text: normalize(text),
  });
  add('learn', 'lesson-intro', lesson.question, '核心问题', `${lesson.title} ${lesson.subtitle} ${lesson.question} ${lesson.intro} ${lesson.tags.join(' ')}`);
  for (const [index, section] of lesson.sections.entries()) {
    add('learn', `knowledge-${index + 1}`, section.title, '知识与推导', `${section.title} ${section.paragraphs.join(' ')} ${section.formula} ${section.derivation.join(' ')} ${section.note}`);
  }
  add('learn', 'worked-example', '例题', '例题', `${lesson.example.problem} ${lesson.example.steps.join(' ')} ${lesson.example.answer}`);
  add('learn', 'comprehensive-example', '综合例题', '综合例题', `${lesson.comprehensive.problem} ${lesson.comprehensive.steps.join(' ')} ${lesson.comprehensive.answer}`);
  add('learn', 'lesson-intro', '易错点与难点', '易错点', lesson.pitfalls.join(' '));
  add('experiment', 'experiment-task', lesson.task, '模型探究', `${lesson.task} ${lesson.equation} ${lesson.modelNote} ${lesson.prediction.prompt} ${lesson.prediction.options.join(' ')} ${lesson.prediction.why}`);
  for (const question of lesson.practice) add('practice', `practice-${question.id}`, question.skill, question.hard ? '难点练习' : '巩固练习', `${question.skill} ${question.prompt} ${question.options.join(' ')} ${question.why}`);
  for (const question of getChapterQuiz(lesson.module)) {
    if (!entries.some((entry) => entry.targetId === `quiz-${question.id}`)) {
      add('quiz', `quiz-${question.id}`, `本章小测 · ${lesson.module}`, '本章小测', `${question.stem} ${question.options?.join(' ') ?? ''} ${question.why}`);
    }
  }
  return entries;
}

export function buildSearchIndex(lessons) {
  return lessons.flatMap(buildLessonSearchEntries);
}

export function searchLessons(lessons, query, limit = 40) {
  const terms = normalize(query).split(' ').filter(Boolean);
  if (!terms.length) return lessons.map((lesson) => ({
    lessonId: lesson.id, view: 'learn', targetId: 'lesson-intro', title: lesson.title,
    type: '课程', snippet: lesson.subtitle,
  }));
  return buildSearchIndex(lessons)
    .filter((entry) => terms.every((term) => entry.text.includes(term) || normalize(entry.title).includes(term)))
    .slice(0, limit)
    .map((entry) => ({ ...entry, snippet: excerpt(entry.text, terms) }));
}
