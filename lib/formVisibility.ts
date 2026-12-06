import type { Field } from "@/components/FieldRenderer";

const fieldKeyOf = (f: any): string | undefined => f.field_key ?? f.fieldKey;

/** Ids of fields hidden because their condition (or a parent's condition) isn't met */
export function getHiddenFieldIds(fields: Field[], responses: Record<string, any>): Set<string> {
  const byKey = new Map<string, Field>();
  for (const f of fields) {
    const key = fieldKeyOf(f);
    if (key) byKey.set(key, f);
  }

  const isVisible = (field: Field, trail = new Set<string>()): boolean => {
    if (!field.conditional) return true;
    if (trail.has(field.id)) return true; // ignore circular conditions
    const parent = byKey.get(field.conditional.fieldKey);
    if (!parent) return true;
    trail.add(field.id);
    // Hidden if the answer doesn't match OR the parent itself is hidden
    return responses[parent.id] === field.conditional.value && isVisible(parent, trail);
  };

  const hidden = new Set<string>();
  for (const f of fields) if (!isVisible(f)) hidden.add(f.id);
  return hidden;
}

/** Removes answers for fields that are currently hidden */
export function withoutHiddenAnswers(fields: Field[], responses: Record<string, any>) {
  const hidden = getHiddenFieldIds(fields, responses);
  let changed = false;
  const next = { ...responses };
  for (const id of hidden) {
    if (id in next) {
      delete next[id];
      changed = true;
    }
  }
  return changed ? next : responses;
}