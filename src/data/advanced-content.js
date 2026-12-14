import { MICRO_ADVANCED } from './advanced-micro.js';
import { THERMO_ADVANCED } from './advanced-thermo.js';
import { KINETICS_ADVANCED } from './advanced-kinetics.js';
import { EQUILIBRIA_A_ADVANCED } from './advanced-equilibria-a.js';
import { EQUILIBRIA_B_ADVANCED } from './advanced-equilibria-b.js';

export const ADVANCED_CONTENT = {
  ...MICRO_ADVANCED,
  ...THERMO_ADVANCED,
  ...KINETICS_ADVANCED,
  ...EQUILIBRIA_A_ADVANCED,
  ...EQUILIBRIA_B_ADVANCED,
};
