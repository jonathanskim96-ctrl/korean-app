import { checkFor, taughtTexts } from '../../course2/session';
import type { Curriculum } from '../../course2/types';
import { compose, VOWELS } from '../../hangul/jamo';
import { SOUND_SETS } from '../../hangul/sounds';

/** Everything a sitting of the course might play, so that a flagged sound can be named. */
export function courseTexts(curriculum: Curriculum): Set<string> {
  // Words, letter syllables, lesson syllables, and the stage checks' questions.
  const texts = new Set(taughtTexts(curriculum));
  for (const item of curriculum.items) if (item.kind !== 'letter') texts.add(item.korean);
  for (const lesson of curriculum.lessons) {
    // Each lesson's own check, and the Korean on its pages.
    for (const part of checkFor(curriculum, lesson).parts) for (const q of part.pool) texts.add(q.korean);
    for (const word of lesson.pages.join(' ').match(/[가-힣]+/g) ?? []) texts.add(word);
  }
  // Ear training puts a set's letters on a few plain syllables.
  for (const letters of Object.values(SOUND_SETS)) {
    const vowels = VOWELS.includes(letters[0]!);
    for (const letter of letters) {
      for (const base of vowels ? 'ㅇㄴㅁㄱㄷ' : 'ㅏㅣㅗㅜ') {
        texts.add((vowels ? compose(base, letter) : compose(letter, base))!);
      }
    }
  }
  return texts;
}
