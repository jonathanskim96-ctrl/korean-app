import type { Curriculum, Item, StagePart } from './types';

/** The parts in teaching order as one course, with each part's added forms put on their words. */
export function joinParts(parts: readonly StagePart[]): Curriculum {
  const added = new Map<string, string[]>();
  for (const part of parts) {
    for (const [id, forms] of Object.entries(part.forms ?? {})) added.set(id, [...(added.get(id) ?? []), ...forms]);
  }
  const withForms = (item: Item): Item => {
    const more = added.get(item.id);
    return more && item.kind === 'word' ? { ...item, forms: [...new Set([...(item.forms ?? []), ...more])] } : item;
  };
  return {
    items: parts.flatMap((p) => p.items).map(withForms),
    lessons: parts.flatMap((p) => p.lessons),
    checks: parts.flatMap((p) => p.checks),
  };
}
