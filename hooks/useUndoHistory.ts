"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type HistoryEntryInput = {
  /** Entries with the same key pushed within GROUP_MS merge into one step (typing, etc.) */
  key?: string;
  undo: () => void;
  redo: () => void;
};

type HistoryEntry = HistoryEntryInput & { at: number };

const GROUP_MS = 1500;

export default function useUndoHistory(limit = 100, enabled = true) {
  const undoStack = useRef<HistoryEntry[]>([]);
  const redoStack = useRef<HistoryEntry[]>([]);
  const [counts, setCounts] = useState({ undo: 0, redo: 0 });

  const sync = () =>
    setCounts({ undo: undoStack.current.length, redo: redoStack.current.length });

  const push = useCallback(
    (entry: HistoryEntryInput) => {
      const now = Date.now();
      const last = undoStack.current[undoStack.current.length - 1];
      if (entry.key && last?.key === entry.key && now - last.at < GROUP_MS) {
        // Same action continuing: keep the original "before" state
        last.at = now;
        return;
      }
      undoStack.current.push({ ...entry, at: now });
      if (undoStack.current.length > limit) undoStack.current.shift();
      redoStack.current = [];
      sync();
    },
    [limit],
  );

  const undo = useCallback(() => {
    const entry = undoStack.current.pop();
    if (!entry) return;
    entry.undo();
    redoStack.current.push(entry);
    sync();
  }, []);

  const redo = useCallback(() => {
    const entry = redoStack.current.pop();
    if (!entry) return;
    entry.redo();
    undoStack.current.push({ ...entry, at: 0 }); // at: 0 so it never merges with the next push
    sync();
  }, []);

  // ⌘Z / Ctrl+Z undo · ⌘⇧Z / Ctrl+Shift+Z / Ctrl+Y redo
  useEffect(() => {
    if (!enabled) return;

    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;

      const k = e.key.toLowerCase();
      const isUndo = k === "z" && !e.shiftKey;
      const isRedo = (k === "z" && e.shiftKey) || (k === "y" && e.ctrlKey && !e.metaKey);
      if (!isUndo && !isRedo) return;

      // Editable text fields keep the browser's own text undo
      const t = e.target as HTMLElement | null;
      const typing =
        !!t &&
        (t.isContentEditable ||
          ((t.tagName === "INPUT" || t.tagName === "TEXTAREA") &&
            !(t as HTMLInputElement).readOnly &&
            !(t as HTMLInputElement).disabled));
      if (typing) return;

      e.preventDefault();
      if (isUndo) undo();
      else redo();
    };

    // Capture phase, so nothing that stops propagation can swallow it
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [undo, redo, enabled]);

  return { push, undo, redo, canUndo: counts.undo > 0, canRedo: counts.redo > 0 };
}