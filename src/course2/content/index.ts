import { joinParts } from '../join';
import type { Curriculum, StagePart } from '../types';
import s1a from './s1a';
import s1b from './s1b';
import s2a from './s2a';
import s2b from './s2b';
import s3 from './s3';
import s4a from './s4-u01-02';
import s4b from './s4-u03-04';
import s4c from './s4-u05-06';
import s4d from './s4-u07-08';
import s4e from './s4-u09-10';

/** In teaching order. */
export const PARTS: readonly StagePart[] = [s1a, s1b, s2a, s2b, s3, s4a, s4b, s4c, s4d, s4e];

export const CURRICULUM: Curriculum = joinParts(PARTS); // the Stage 4 parts are still empty
