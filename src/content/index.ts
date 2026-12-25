import type { Unit } from './types';
import u01 from './units/u01';
import u02 from './units/u02';
import u03 from './units/u03';
import u04 from './units/u04';
import u05 from './units/u05';
import u06 from './units/u06';
import u07 from './units/u07';
import u08 from './units/u08';
import u09 from './units/u09';
import u10 from './units/u10';

/** The season's units, in unit order. Each unit file has a default export of type Unit. */
export const UNITS: Unit[] = [u01, u02, u03, u04, u05, u06, u07, u08, u09, u10];
