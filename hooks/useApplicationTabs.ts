"use client";

import { useEffect, useState } from "react";
import type { AppRow, Order } from "@/components/organizer/ApplicationsTable";
import type { HistoryEntryInput } from "@/hooks/useUndoHistory";

export const ALL_TAB_ID = "all";

export type ApplicationTab = {
  id: string;
  name: string;
  hidden: boolean;
  order: Order;
  /** "all" = every submission (live), list = picked applications, null = not set up yet */
  appIds: "all" | string[] | null;
};

const DEFAULT_TABS: ApplicationTab[] = [
  {
    id: ALL_TAB_ID,
    name: "All Submissions",
    hidden: false,
    order: "time_submitted",
    appIds: "all",
  },
];

const newId = () => `tab_${Date.now()}_${Math.random().toString(36).slice(2)}`;

export function appsInTab(tab: ApplicationTab, apps: AppRow[]): AppRow[] {
  if (tab.appIds === "all") return apps;
  const ids = new Set(tab.appIds ?? []);
  return apps.filter((a) => ids.has(a.id));
}

export default function useApplicationTabs(
  formId: string,
  onHistory: (entry: HistoryEntryInput) => void,
) {
  const storageKey = `konfolio_app_tabs_${formId}`;
  const [tabs, setTabs] = useState<ApplicationTab[]>(DEFAULT_TABS);
  const [activeId, setActiveId] = useState(ALL_TAB_ID);

  useEffect(() => {
    let loaded = DEFAULT_TABS;
    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey) ?? "null");
      if (Array.isArray(parsed) && parsed.some((t) => t?.id === ALL_TAB_ID)) {
        loaded = parsed;
      }
    } catch {
      // ignore malformed local storage
    }
    // localStorage only exists after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTabs(loaded);
  }, [storageKey]);

  const active =
    tabs.find((t) => t.id === activeId && !t.hidden) ??
    tabs.find((t) => !t.hidden) ??
    tabs[0];

  function save(next: ApplicationTab[]) {
    setTabs(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  /** Save + add to undo history */
  function commit(next: ApplicationTab[]) {
    const before = tabs;
    save(next);
    onHistory({ undo: () => save(before), redo: () => save(next) });
  }

  function update(id: string, patch: Partial<ApplicationTab>) {
    commit(tabs.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  /** Sort order is a view setting, so it stays out of undo history */
  function setOrder(order: Order) {
    save(tabs.map((t) => (t.id === active.id ? { ...t, order } : t)));
  }

  function add() {
    const names = new Set(tabs.map((t) => t.name));
    let n = tabs.length + 1;
    while (names.has(`Tab ${n}`)) n++;
    const tab: ApplicationTab = {
      id: newId(),
      name: `Tab ${n}`,
      hidden: false,
      order: "time_submitted",
      appIds: null,
    };
    commit([...tabs, tab]);
    setActiveId(tab.id);
    return tab;
  }

  function duplicate(id: string) {
    const i = tabs.findIndex((t) => t.id === id);
    if (i === -1) return;
    const copy = { ...tabs[i], id: newId(), name: `${tabs[i].name} (copy)` };
    commit([...tabs.slice(0, i + 1), copy, ...tabs.slice(i + 1)]);
    setActiveId(copy.id);
  }

  function move(id: string, direction: -1 | 1) {
    const i = tabs.findIndex((t) => t.id === id);
    const j = i + direction;
    if (i === -1 || j < 0 || j >= tabs.length) return;
    const next = [...tabs];
    [next[i], next[j]] = [next[j], next[i]];
    commit(next);
  }

  function remove(id: string) {
    if (id === ALL_TAB_ID) return;
    let next = tabs.filter((t) => t.id !== id);
    // Always leave at least one tab showing
    if (next.every((t) => t.hidden)) {
      next = next.map((t) => (t.id === ALL_TAB_ID ? { ...t, hidden: false } : t));
    }
    commit(next);
  }

  return { tabs, active, setActiveId, setOrder, update, add, duplicate, move, remove };
}