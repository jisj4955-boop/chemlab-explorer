import { QUIZ as stoichiometry } from './quiz-stoichiometry.js';
import { QUIZ as gases } from './quiz-gases.js';
import { QUIZ as phase } from './quiz-phase.js';
import { QUIZ as solutions } from './quiz-solutions.js';
import { QUIZ as thermo } from './quiz-thermo.js';
import { QUIZ as equilibrium } from './quiz-equilibrium.js';
import { QUIZ as kinetics } from './quiz-kinetics.js';
import { QUIZ as acids } from './quiz-acids.js';
import { QUIZ as precipitation } from './quiz-precipitation.js';
import { QUIZ as redox } from './quiz-redox.js';
import { QUIZ as atomicStructure } from './quiz-atomic-structure.js';
import { QUIZ as bonding } from './quiz-bonding.js';
import { QUIZ as crystals } from './quiz-crystals.js';
import { QUIZ as coordination } from './quiz-coordination.js';
import { QUIZ as elements } from './quiz-elements.js';

export const CHAPTER_QUIZZES = {
  stoichiometry, gases, phase, solutions, thermo, equilibrium, kinetics,
  acids, precipitation, redox, 'atomic-structure': atomicStructure,
  bonding, crystals, coordination, elements,
};

export const getChapterQuiz = (moduleId) => CHAPTER_QUIZZES[moduleId] ?? [];
