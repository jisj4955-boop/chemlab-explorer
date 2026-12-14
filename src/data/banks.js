import { BANK as stoichiometry } from './bank-stoichiometry.js';
import { BANK as gases } from './bank-gases.js';
import { BANK as phase } from './bank-phase.js';
import { BANK as solutions } from './bank-solutions.js';
import { BANK as thermo } from './bank-thermo.js';
import { BANK as equilibrium } from './bank-equilibrium.js';
import { BANK as kinetics } from './bank-kinetics.js';
import { BANK as acids } from './bank-acids.js';
import { BANK as precipitation } from './bank-precipitation.js';
import { BANK as redox } from './bank-redox.js';
import { BANK as atomicStructure } from './bank-atomic-structure.js';
import { BANK as bonding } from './bank-bonding.js';
import { BANK as crystals } from './bank-crystals.js';
import { BANK as coordination } from './bank-coordination.js';
import { BANK as elements } from './bank-elements.js';

export const BANKS = {
  ...stoichiometry, ...gases, ...phase, ...solutions, ...thermo, ...equilibrium, ...kinetics,
  ...acids, ...precipitation, ...redox, ...atomicStructure, ...bonding, ...crystals,
  ...coordination, ...elements,
};

export const getBank = (lessonId) => BANKS[lessonId] ?? [];
