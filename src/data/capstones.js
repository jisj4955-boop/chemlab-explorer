import { FOUNDATION_CAPSTONE, MICRO_CAPSTONE } from './capstone-foundations-micro.js';
import { THERMO_CAPSTONE } from './capstone-thermo-kinetics.js';
import { EQUILIBRIUM_CAPSTONE, ELEMENTS_CAPSTONE } from './capstone-equilibrium-elements.js';
import { INTRO_CAPSTONE } from './capstone-intro.js';
import { SOLUTIONS_CAPSTONE } from './capstone-solutions.js';
import { PHASE_CAPSTONE } from './capstone-phase.js';
import { FESCN_CAPSTONE } from './capstone-equilibrium-fe.js';
import { CLOCK_CAPSTONE } from './capstone-kinetics-clock.js';
import { PRECIP_CAPSTONE } from './capstone-precipitation.js';
import { REDOX_CAPSTONE } from './capstone-redox.js';
import { ATOMIC_CAPSTONE } from './capstone-atomic.js';
import { BONDING_CAPSTONE } from './capstone-bonding.js';
import { COORD_CAPSTONE } from './capstone-coordination.js';

/** 十五章各一个章末综合实验，顺序与课程模块一致。 */
export const CAPSTONE_LABS = [
  INTRO_CAPSTONE,
  FOUNDATION_CAPSTONE,
  PHASE_CAPSTONE,
  SOLUTIONS_CAPSTONE,
  THERMO_CAPSTONE,
  FESCN_CAPSTONE,
  CLOCK_CAPSTONE,
  EQUILIBRIUM_CAPSTONE,
  PRECIP_CAPSTONE,
  REDOX_CAPSTONE,
  ATOMIC_CAPSTONE,
  BONDING_CAPSTONE,
  MICRO_CAPSTONE,
  COORD_CAPSTONE,
  ELEMENTS_CAPSTONE,
];

export const CAPSTONE_MAP = new Map(CAPSTONE_LABS.map((lab) => [lab.module, lab]));

export function getCapstoneLab(moduleId) {
  return CAPSTONE_MAP.get(moduleId);
}
