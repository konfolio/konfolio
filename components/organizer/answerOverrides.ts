"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { HistoryEntryInput } from "@/hooks/useUndoHistory";

/** appId → fieldKey → organizer-edited answer */
export type AnswerOverrides = Record<string, Record<string, string>>;

const ANSWERS_SYNC_EVENT = "konfolio-answer-overrides";
export const COLUMNS_SYNC_EVENT = "konfolio-app-columns";
export const columnsStorageKeyFor = (formId: string) => `konfolio_app_columns_${formId}`;

/** The answer to show: the organizer's edit if there is one, otherwise the applicant's */
export function answerText(
  overrides: AnswerOverrides,
  appId: string,
  fieldKey: string,
  original: unknown,
) {
  const edited = overrides[appId]?.[fieldKey];
  if (edited !== undefined) return edited;
  if (Array.isArray(original)) return original.join(", ");
  return original === null || original === undefined ? "" : String(original);
}

/** Organizer edits to answers, kept in sync between the table and the drawer */
export function useAnswerOverrides(
  formId: string,
  onHistory?: (entry: HistoryEntryInput) => void,
) {
  const storageKey = `konfolio_answer_overrides_${formId}`;
  const [overrides, setOverrides] = useState<AnswerOverrides>({});
  const latest = useRef<AnswerOverrides>({});

  useEffect(() => {
    const load = () => {
      try {
        const raw = localStorage.getItem(storageKey);
        const next: AnswerOverrides = raw ? JSON.parse(raw) : {};
        latest.current = next;
        setOverrides(next);
      } catch {
        // ignore malformed local storage
      }
    };
    // localStorage only exists after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const onSync = (e: Event) => {
      if ((e as CustomEvent).detail === storageKey) load();
    };
    window.addEventListener(ANSWERS_SYNC_EVENT, onSync);
    return () => window.removeEventListener(ANSWERS_SYNC_EVENT, onSync);
  }, [storageKey]);

  /** undefined clears the edit (back to the applicant's answer) */
  const write = useCallback(
    (appId: string, fieldKey: string, value: string | undefined) => {
      const cur = latest.current;
      const row = { ...(cur[appId] ?? {}) };
      if (value === undefined) delete row[fieldKey];
      else row[fieldKey] = value;
      const next = { ...cur, [appId]: row };
      latest.current = next;
      setOverrides(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new CustomEvent(ANSWERS_SYNC_EVENT, { detail: storageKey }));
    },
    [storageKey],
  );

  /** User edit: saved and added to undo history (typing in one cell groups into one step) */
  const editAnswer = useCallback(
    (appId: string, fieldKey: string, value: string) => {
      const before = latest.current[appId]?.[fieldKey];
      let after: string | undefined;
      onHistory?.({
        key: `answer:${appId}:${fieldKey}`,
        undo: () => {
          after = latest.current[appId]?.[fieldKey];
          write(appId, fieldKey, before);
        },
        redo: () => write(appId, fieldKey, after),
      });
      write(appId, fieldKey, value);
    },
    [onHistory, write],
  );

  return { overrides, editAnswer };
}

/** Question fields whose table column is unlocked */
export function useEditableFieldKeys(formId: string) {
  const storageKey = columnsStorageKeyFor(formId);
  const [keys, setKeys] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const load = () => {
      try {
        const raw = localStorage.getItem(storageKey);
        const cols: { kind: string; fieldKey?: string; locked: boolean }[] = raw ? JSON.parse(raw) : [];
        setKeys(
          new Set(
            cols
              .filter((c) => c.kind === "field" && !c.locked && c.fieldKey)
              .map((c) => c.fieldKey as string),
          ),
        );
      } catch {
        setKeys(new Set());
      }
    };
    // localStorage only exists after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const onSync = (e: Event) => {
      if ((e as CustomEvent).detail === storageKey) load();
    };
    window.addEventListener(COLUMNS_SYNC_EVENT, onSync);
    return () => window.removeEventListener(COLUMNS_SYNC_EVENT, onSync);
  }, [storageKey]);

  return keys;
}