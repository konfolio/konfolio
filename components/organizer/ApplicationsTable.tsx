"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import useClickOutside from "@/components/hooks/useClickOutside";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  ChevronsLeftRightEllipsis,
  CopyPlus,
  CornerDownRight,
  Eye,
  EyeOff,
  ExternalLink,
  Highlighter,
  ListPlus,
  Lock,
  LockOpen,
  Pencil,
  SeparatorVertical,
  StickyNote,
  Trash2,
} from "lucide-react";
import ThreeDotsIcon from "@/components/icons/ThreeDotsIcon";
import PlusIcon from "@/components/icons/PlusIcon";
import ArrowDown from "@/components/icons/ArrowDown";
import { Checkbox } from "@/components/checkout/ui";

import StatusSelect, {
  customStatusPresets,
  defaultStatusKey,
  readStatusOptions,
  useStatusOptions,
} from "./StatusSelect";
import CustomStatusSelect from "./CustomStatusSelect";
import type { HistoryEntryInput } from "@/hooks/useUndoHistory";
import { HIGHLIGHT_COLORS } from "./highlightColors";
import {
  answerText,
  columnsStorageKeyFor,
  COLUMNS_SYNC_EVENT,
  useAnswerOverrides,
} from "./answerOverrides";
import {
  cellClass,
  cellText,
  CopyCellButton,
  EditableAnswer,
  EditableNotes,
  formatTimeSubmitted,
  linkHref,
  OpenLinkButton,
} from "./tableCells";
import type { ApplicationTab } from "@/hooks/useApplicationTabs";

// Kept so older imports from "./ApplicationsTable" keep working
export { formatTimeSubmitted, linkHref, OpenLinkButton } from "./tableCells";

export type Field = {
  id: string;
  label: string;
  field_key: string;
  type: string;
  required: boolean;
  options: any;
  sort_order: number;
  page?: number | null;
};

export type StatusFilter = string;
export type Order = "time_submitted" | "alphabetical";

export type AppRow = {
  id: string;
  createdAt: string;
  answers: Record<string, any>;
  organizerNotes?: string;
  tagUsage?: { tag: string; percentage: number }[];
  status: string;

  applicant: {
    id: string;
    role?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    displayName?: string | null;
    businessName?: string | null;
    businessSlug?: string | null;
    business_slug?: string | null;
    location?: string | null;
    avatarUrl?: string | null;
    email?: string | null;
    links?: Record<string, string> | null;
    tags?: string[] | null;
  };
  konfolio: {
    id: string;
    template: "square" | "portrait" | "shared";
    thumbnailUrl: string | null;
    thumbnail_url?: string | null;
    portfolioSlug?: string | null;
    portfolio_slug?: string | null;
    content?: any;
  };
};

type ColumnKind = "field" | "builtin" | "notes" | "dropdown" | "divider";

type BuiltinKey =
  | "notes"
  | "status"
  | "first"
  | "last"
  | "preferred"
  | "business"
  | "email"
  | "location"
  | "konfolio";

export type ColumnConfig = {
  id: string;
  kind: ColumnKind;
  fieldKey?: string;
  builtinKey?: BuiltinKey;
  label: string;
  hidden: boolean;
  locked: boolean;
  /** Taken off the table (Notes/Status only); can be added back from "+" */
  removed?: boolean;
  options?: string[];
  optionsId?: string;
  page?: number;
};

/** New columns start unlocked */
const defaultLocked = (_kind: ColumnKind) => false;

/**
 * Keeps question columns in the form's order. Adds columns for new questions;
 * when `reorder` is set, question columns are re-sorted into the slots they
 * already occupy, so built-in, notes and divider columns stay where they are.
 */
export function syncFieldColumns(cols: ColumnConfig[], fields: Field[], reorder: boolean): ColumnConfig[] {
  const known = new Set(cols.filter((c) => c.kind === "field").map((c) => c.fieldKey));
  const missing: ColumnConfig[] = fields
    .filter((f) => !known.has(f.field_key))
    .map((f) => ({
      id: `field-${f.field_key}`,
      kind: "field",
      fieldKey: f.field_key,
      label: f.label,
      hidden: false,
      locked: false,
    }));
  const next = missing.length > 0 ? [...cols, ...missing] : cols;
  if (!reorder) return next;

  const rank = new Map(fields.map((f, i) => [f.field_key, i]));
  const slots = next.flatMap((c, i) => (c.kind === "field" ? [i] : []));
  const sorted = slots
    .map((i, pos) => ({ c: next[i], pos }))
    .sort(
      (a, b) =>
        (rank.get(a.c.fieldKey ?? "") ?? Infinity) - (rank.get(b.c.fieldKey ?? "") ?? Infinity) ||
        a.pos - b.pos, // copies stay after their original; removed questions keep their place at the end
    )
    .map(({ c }) => c);

  if (sorted.every((c, k) => c === next[slots[k]])) return next;
  const out = [...next];
  slots.forEach((slot, k) => {
    out[slot] = sorted[k];
  });
  return out;
}

/**
 * Keeps one divider before each form page after the first. Dividers added by hand
 * aren't touched, and page dividers the organizer deleted stay deleted.
 */
export function syncPageDividers(
  cols: ColumnConfig[],
  fields: Field[],
  reposition: boolean,
): ColumnConfig[] {
  const pageOf = new Map(fields.map((f) => [f.field_key, f.page ?? 1]));
  const pages = Array.from(new Set(pageOf.values()))
    .filter((p) => p > 1)
    .sort((a, b) => a - b);

  const existing = new Map<number, ColumnConfig>();
  for (const c of cols) if (c.page) existing.set(c.page, c);

  const samePages = pages.length === existing.size && pages.every((p) => existing.has(p));
  if (samePages && !reposition) return cols;

  const out = cols.filter((c) => !c.page);
  for (const page of pages) {
    const divider: ColumnConfig = existing.get(page) ?? {
      id: `page-${page}`,
      kind: "divider",
      page,
      label: `Page ${page} divider`,
      hidden: false,
      locked: false,
    };
    const at = out.findIndex((c) => c.kind === "field" && pageOf.get(c.fieldKey ?? "") === page);
    out.splice(at === -1 ? out.length : at, 0, divider);
  }
  return out;
}

export const valuesStorageKeyFor = (formId: string) => `konfolio_app_column_values_${formId}`;

/** Built-in columns, in their default order */
const BUILTIN_COLUMNS: { key: BuiltinKey; label: string; width: number }[] = [
  { key: "notes", label: "Notes", width: 220 },
  { key: "status", label: "Status", width: 180 },
  { key: "first", label: "First", width: 140 },
  { key: "last", label: "Last", width: 140 },
  { key: "preferred", label: "Preferred", width: 170 },
  { key: "business", label: "Business", width: 200 },
  { key: "email", label: "Email", width: 260 },
  { key: "location", label: "Location", width: 200 },
  { key: "konfolio", label: "Konfolio", width: 140 },
];

/** Built-ins the organizer edits directly (and can delete) */
const EDITABLE_BUILTINS = new Set<BuiltinKey>(["notes", "status"]);

/** Built-ins that start locked (none: every column starts unlocked) */
const LOCKED_BY_DEFAULT_BUILTINS = new Set<BuiltinKey>();

/** Original profile built-ins can only be hidden; Notes/Status and any copies can be deleted */
const isUndeletable = (c: ColumnConfig) =>
  c.kind === "builtin" &&
  c.id === c.builtinKey &&
  !EDITABLE_BUILTINS.has(c.builtinKey as BuiltinKey);

/**
 * Adds any missing built-in columns to the front, in default order.
 * Ids match the old fixed ids, so saved widths carry over; `labels` carries over
 * names given to the old fixed Notes/Status headers.
 */
export function withBuiltins(cols: ColumnConfig[], labels: Record<string, string> = {}): ColumnConfig[] {
  const have = new Set(
    cols.filter((c) => c.kind === "builtin").map((c) => c.builtinKey),
  );
  const missing: ColumnConfig[] = BUILTIN_COLUMNS.filter((b) => !have.has(b.key)).map((b) => ({
    id: b.key,
    kind: "builtin",
    builtinKey: b.key,
    label: labels[b.key] ?? b.label,
    hidden: false,
    locked: LOCKED_BY_DEFAULT_BUILTINS.has(b.key),
  }));
  return [...missing, ...cols];
}

const thHover =
  "hover:rounded-[5px] hover:[background-image:linear-gradient(rgba(0,0,0,0.04),rgba(0,0,0,0.04))] has-[[role=separator]:hover]:!rounded-none has-[[role=separator]:hover]:![background-image:none]";

/** Column ⋯ menu, right-aligned under the ⋯ button */
const menuPanel =
  "absolute right-[12px] top-[33px] z-40 w-[190px] rounded-xl bg-white p-1 text-left font-normal shadow-[0_4px_25px_rgba(0,0,0,0.08)]";
const selectedTint =
  "![background-image:linear-gradient(#EDEDED,#EDEDED)]";
const menuItem =
  "flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 disabled:hover:bg-transparent";

/** Columns that stay fixed at the start, with their default widths */
const FIXED_COLUMNS = [
  { id: "num", width: 56 },
  { id: "time", width: 210 },
] as const;
const ACTIONS_COL_W = 44;
const MIN_COL_W = 80;
const NUM_COL_MIN = 32;
const NUM_COL_PAD = 16; // px-2 on both sides

function uid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `col_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

/** choose an answer key by looking at form field labels/keys */
function pickFieldKey(
  fields: Field[],
  labelMatchers: RegExp[],
  keyFallbacks: string[],
) {
  const byLabel = fields.find((f) =>
    labelMatchers.some((re) => re.test(f.label)),
  );
  if (byLabel?.field_key) return byLabel.field_key;

  const byKey = fields.find((f) => keyFallbacks.includes(f.field_key));
  if (byKey?.field_key) return byKey.field_key;

  return null;
}

/** Form questions shown by a built-in column instead of their own column (field_key → built-in key) */
export function builtinKeyByField(fields: Field[]): Map<string, string> {
  const map = new Map<string, string>([
    ["first_name", "first"],
    ["last_name", "last"],
    ["preferred_name", "preferred"],
    ["business_name", "business"],
  ]);
  const preferred = fields.find((f) => f.label.trim().toLowerCase() === "preferred name");
  if (preferred) map.set(preferred.field_key, "preferred");
  const emailKey = pickFieldKey(fields, [/email/i], ["email", "Email"]);
  if (emailKey) map.set(emailKey, "email");
  const locationKey = pickFieldKey(
    fields,
    [/location/i, /city/i, /state/i, /where.*based/i],
    ["location", "Location"],
  );
  if (locationKey) map.set(locationKey, "location");
  return map;
}

/** Built-in columns that only show while the form asks for them */
const QUESTION_BUILTINS = new Set<string>([
  "first",
  "last",
  "preferred",
  "business",
  "email",
  "location",
]);

/** Leaves out columns whose question was deleted from the form (the saved layout keeps them) */
export function columnsOnForm(cols: ColumnConfig[], fields: Field[]): ColumnConfig[] {
  if (fields.length === 0) return cols; // questions haven't loaded yet
  const keys = new Set(fields.map((f) => f.field_key));
  const builtins = new Set<string>();
  builtinKeyByField(fields).forEach((builtin, key) => {
    if (keys.has(key)) builtins.add(builtin);
  });
  return cols.filter((c) => {
    if (c.kind === "field") return keys.has(c.fieldKey ?? "");
    if (c.kind === "builtin" && QUESTION_BUILTINS.has(c.builtinKey ?? "")) {
      return builtins.has(c.builtinKey ?? "");
    }
    return true;
  });
}

/** Shows its number (or "#"), and swaps to a checkbox on hover, keyboard focus or while selecting */
function NumCheckbox({
  show,
  checked,
  onChange,
  label,
  children,
}: {
  show: boolean;
  checked: boolean;
  onChange: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <span className="group/swap relative inline-grid h-5 min-w-[20px] place-items-center">
      <span
        className={
          show
            ? "invisible"
            : "group-hover/num:invisible group-has-[:focus-visible]/swap:invisible"
        }
      >
        {children}
      </span>
      <span
        className={`absolute inset-0 grid place-items-center ${show
          ? ""
          : "opacity-0 group-hover/num:opacity-100 group-has-[:focus-visible]/swap:opacity-100"
          }`}
      >
        <Checkbox
          checked={checked}
          onChange={onChange}
          label={label}
          className={`!size-[15px] [&>svg]:!size-[11px] ${checked ? "!bg-[#737373]" : "!border-[1.5px] !border-[#737373]"}`}
        />
      </span>
    </span>
  );
}

export default function ApplicationsTable({
  formId,
  apps,
  fields,
  loading,
  errorMsg,
  updatingId,
  onStatusChange,
  onSelectApplicant,
  onDelete,
  onHistory,
  viewOnly = false,
  onNotesChange,
  addToTabs = [],
  onAddToTab,
  tabId,
}: {
  formId: string;
  apps: AppRow[];
  fields: Field[];
  loading: boolean;
  errorMsg: string | null;
  updatingId: string | null;
  onStatusChange: (id: string, status: string) => void;
  onSelectApplicant: (app: AppRow) => void;
  onDelete: (ids: string[]) => void;
  onHistory?: (entry: HistoryEntryInput) => void;
  viewOnly?: boolean;
  onNotesChange?: (id: string, notes: string) => void;
  addToTabs?: ApplicationTab[];
  onAddToTab?: (tabId: string, appIds: string[]) => void;
  tabId?: string;
}) {
  // ---- Column configuration (built-in / question / notes / dropdown / divider columns) ----
  const [columns, setColumns] = useState<ColumnConfig[]>([]);
  const [customValues, setCustomValues] = useState<
    Record<string, Record<string, string>>
  >({});
  const columnsHydrated = useRef(false);
  const [columnsReady, setColumnsReady] = useState(false);
  const fieldOrderStorageKey = `konfolio_app_field_order_${formId}`;
  const columnsStorageKey = columnsStorageKeyFor(formId);
  const valuesStorageKey = valuesStorageKeyFor(formId);
  /** Names given to the old fixed Notes/Status headers (read once, to carry them over) */
  const legacyLabelsStorageKey = `konfolio_app_fixed_labels_${formId}`;
  const [statusOptions, saveStatusOptions] = useStatusOptions(formId);
  const { overrides: answerOverrides, editAnswer } = useAnswerOverrides(formId, onHistory);

  useEffect(() => {
    if (columnsHydrated.current || !formId) return;
    columnsHydrated.current = true;
    let saved: ColumnConfig[] = [];
    let legacyLabels: Record<string, string> = {};
    try {
      const rawColumns = localStorage.getItem(columnsStorageKey);
      if (rawColumns) saved = JSON.parse(rawColumns);
      const rawLabels = localStorage.getItem(legacyLabelsStorageKey);
      if (rawLabels) legacyLabels = JSON.parse(rawLabels);
      const rawValues = localStorage.getItem(valuesStorageKey);
      // localStorage isn't available during SSR, so this has to hydrate
      // post-mount rather than via a useState initializer.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (rawValues) setCustomValues(JSON.parse(rawValues));
    } catch {
      // ignore malformed local storage
    }
    // Added columns used to be called "Dropdown"
    const renamed = saved.map((c) =>
      c.kind === "dropdown" ? { ...c, label: c.label.replace(/^Dropdown\b/, "Status") } : c,
    );
    setColumns(withBuiltins(renamed, legacyLabels));
    setColumnsReady(true);
  }, [formId, columnsStorageKey, valuesStorageKey, legacyLabelsStorageKey]);

  useEffect(() => {
    if (!columnsHydrated.current) return;
    try {
      localStorage.setItem(columnsStorageKey, JSON.stringify(columns));
    } catch {
      // ignore storage errors (e.g. private browsing quota)
    }
    window.dispatchEvent(new CustomEvent(COLUMNS_SYNC_EVENT, { detail: columnsStorageKey }));
  }, [columns, columnsStorageKey]);

  useEffect(() => {
    if (!columnsHydrated.current) return;
    try {
      localStorage.setItem(valuesStorageKey, JSON.stringify(customValues));
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent(COLUMNS_SYNC_EVENT, { detail: valuesStorageKey }));
  }, [customValues, valuesStorageKey]);

  /** Columns drawn in the table (removed ones stay in the saved layout only) */
  const shownColumns = useMemo(
    () => columnsOnForm(columns.filter((c) => !c.removed), fields),
    [columns, fields],
  );
  const removedColumns = useMemo(() => columns.filter((c) => c.removed), [columns]);

  const [columnPickerOpen, setColumnPickerOpen] = useState(false);
  const columnPickerRef = useRef<HTMLDivElement | null>(null);
  useClickOutside(columnPickerRef, () => setColumnPickerOpen(false), {
    enabled: columnPickerOpen,
    closeOnEsc: true,
  });

  const [columnMenuOpenId, setColumnMenuOpenId] = useState<string | null>(
    null,
  );
  const columnMenuRef = useRef<HTMLDivElement | null>(null);
  useClickOutside(columnMenuRef, () => setColumnMenuOpenId(null), {
    enabled: columnMenuOpenId !== null,
    closeOnEsc: true,
  });

  const [copyToast, setCopyToast] = useState<string | null>(null);
  const copyToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copyToastTimer.current) clearTimeout(copyToastTimer.current);
    },
    [],
  );

  const [editingColumnId, setEditingColumnId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");

  const [rowMenuOpenId, setRowMenuOpenId] = useState<string | null>(null);
  const [rowMenuPos, setRowMenuPos] = useState<{ left: number; top: number } | null>(null);
  const rowMenuRef = useRef<HTMLDivElement | null>(null);
  useClickOutside(rowMenuRef, () => setRowMenuOpenId(null), {
    enabled: rowMenuOpenId !== null,
    closeOnEsc: true,
  });
  const [highlightSubmenuOpen, setHighlightSubmenuOpen] = useState(false);

  // ---- Row state (highlight / hide) ----
  const [rowHighlights, setRowHighlights] = useState<Record<string, string>>(
    {},
  );
  const [hiddenRowIds, setHiddenRowIds] = useState<Record<string, boolean>>(
    {},
  );
  const [showHiddenRows, setShowHiddenRows] = useState(false);
  const rowStateHydrated = useRef(false);
  const rowStateStorageKey = `konfolio_app_row_state_${formId}`;

  useEffect(() => {
    if (rowStateHydrated.current || !formId) return;
    rowStateHydrated.current = true;
    try {
      const raw = localStorage.getItem(rowStateStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        // localStorage isn't available during SSR, so this has to hydrate
        // post-mount rather than via a useState initializer.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setRowHighlights(parsed.highlights ?? {});
        setHiddenRowIds(parsed.hidden ?? {});
      }
    } catch {
      // ignore malformed local storage
    }
  }, [formId, rowStateStorageKey]);

  useEffect(() => {
    if (!rowStateHydrated.current) return;
    try {
      localStorage.setItem(
        rowStateStorageKey,
        JSON.stringify({ highlights: rowHighlights, hidden: hiddenRowIds }),
      );
    } catch {
      // ignore storage errors
    }
  }, [rowHighlights, hiddenRowIds, rowStateStorageKey]);

  // ---- "#" column: sized to its widest cell (row number + hidden icon) ----
  const tableRef = useRef<HTMLTableElement | null>(null);
  const [numColW, setNumColW] = useState(NUM_COL_MIN);

  // ---- Column widths (drag to resize) ----
  const [colWidths, setColWidths] = useState<Record<string, number>>({});
  const [resizing, setResizing] = useState(false);
  const widthsHydrated = useRef(false);
  const widthsStorageKey = `konfolio_app_col_widths_${formId}`;

  useEffect(() => {
    if (widthsHydrated.current || !formId) return;
    widthsHydrated.current = true;
    try {
      const raw = localStorage.getItem(widthsStorageKey);
      // localStorage only exists after mount
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setColWidths(JSON.parse(raw));
    } catch {
      // ignore malformed local storage
    }
  }, [formId, widthsStorageKey]);

  useEffect(() => {
    if (!widthsHydrated.current) return;
    try {
      localStorage.setItem(widthsStorageKey, JSON.stringify(colWidths));
    } catch {
      // ignore storage errors
    }
  }, [colWidths, widthsStorageKey]);

  // ---- Time Submitted can be hidden (it stays fixed at the start) ----
  const [timeHidden, setTimeHidden] = useState(false);
  const timeHiddenHydrated = useRef(false);
  const timeHiddenStorageKey = `konfolio_app_time_hidden_${formId}`;

  useEffect(() => {
    if (timeHiddenHydrated.current || !formId) return;
    timeHiddenHydrated.current = true;
    try {
      // localStorage only exists after mount
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTimeHidden(localStorage.getItem(timeHiddenStorageKey) === "1");
    } catch {
      // ignore storage errors
    }
  }, [formId, timeHiddenStorageKey]);

  useEffect(() => {
    if (!timeHiddenHydrated.current) return;
    try {
      localStorage.setItem(timeHiddenStorageKey, timeHidden ? "1" : "0");
    } catch {
      // ignore storage errors
    }
  }, [timeHidden, timeHiddenStorageKey]);

  // ---- Undo history: snapshot of everything the organizer can edit ----
  type TableSnapshot = {
    columns: ColumnConfig[];
    customValues: Record<string, Record<string, string>>;
    rowHighlights: Record<string, string>;
    hiddenRowIds: Record<string, boolean>;
    colWidths: Record<string, number>;
    timeHidden: boolean;
  };
  const snapshotRef = useRef<TableSnapshot | null>(null);
  useLayoutEffect(() => {
    snapshotRef.current = { columns, customValues, rowHighlights, hiddenRowIds, colWidths, timeHidden };
  });

  function restore(s: TableSnapshot) {
    setColumns(s.columns);
    setCustomValues(s.customValues);
    setRowHighlights(s.rowHighlights);
    setHiddenRowIds(s.hiddenRowIds);
    setColWidths(s.colWidths);
    setTimeHidden(s.timeHidden);
  }

  /** Call right before a user edit; the "after" state is captured when it's undone */
  function record(key?: string) {
    const before = snapshotRef.current;
    if (!before || !onHistory) return;
    let after: TableSnapshot | null = null;
    onHistory({
      key,
      undo: () => {
        after = snapshotRef.current;
        restore(before);
      },
      redo: () => {
        if (after) restore(after);
      },
    });
  }

  function setRowHighlight(appIds: string[], colorKey: string | null) {
    record();
    setRowHighlights((prev) => {
      const next = { ...prev };
      for (const id of appIds) {
        if (colorKey) next[id] = colorKey;
        else delete next[id];
      }
      return next;
    });
  }

  function setRowHidden(appIds: string[], hidden: boolean) {
    record();
    setHiddenRowIds((prev) => {
      const next = { ...prev };
      for (const id of appIds) {
        if (hidden) next[id] = true;
        else delete next[id];
      }
      return next;
    });
  }

  // Columns changed elsewhere (e.g. unlocked from the applicant drawer): reload them
  useEffect(() => {
    const onSync = (e: Event) => {
      if ((e as CustomEvent).detail !== columnsStorageKey) return;
      let raw: string | null = null;
      try {
        raw = localStorage.getItem(columnsStorageKey);
      } catch {
        return;
      }
      // The table's own saves match its current columns, so they're skipped
      if (!raw || raw === JSON.stringify(snapshotRef.current?.columns ?? [])) return;
      try {
        setColumns(withBuiltins(JSON.parse(raw)));
      } catch {
        // ignore malformed storage
      }
    };
    window.addEventListener(COLUMNS_SYNC_EVENT, onSync);
    return () => window.removeEventListener(COLUMNS_SYNC_EVENT, onSync);
  }, [columnsStorageKey]);

  // Notes/dropdown values edited in the applicant drawer: reload them
  useEffect(() => {
    const onSync = (e: Event) => {
      if ((e as CustomEvent).detail !== valuesStorageKey) return;
      try {
        const raw = localStorage.getItem(valuesStorageKey);
        if (!raw || raw === JSON.stringify(snapshotRef.current?.customValues ?? {})) return;
        setCustomValues(JSON.parse(raw));
      } catch {
        // ignore malformed storage
      }
    };
    window.addEventListener(COLUMNS_SYNC_EVENT, onSync);
    return () => window.removeEventListener(COLUMNS_SYNC_EVENT, onSync);
  }, [valuesStorageKey]);

  function handleDelete(ids: string[]) {
    setRowMenuOpenId(null);
    const what = ids.length === 1 ? "this application" : `these ${ids.length} applications`;
    if (!window.confirm(`Delete ${what}? This can't be undone.`)) return;
    onDelete(ids);
  }

  // Where the pointer went down, to tell a click from a drag-to-select
  const rowPointerDown = useRef<{ x: number; y: number } | null>(null);

  function handleRowClick(e: React.MouseEvent, a: AppRow) {
    const start = rowPointerDown.current;
    const dragged = start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5;
    const selecting = Boolean(window.getSelection()?.toString().trim());
    if (dragged || selecting) return;
    onSelectApplicant(a);
  }

  const defaultWidth = (id: string) => {
    const fixed = FIXED_COLUMNS.find((c) => c.id === id);
    if (fixed) return fixed.width;
    const custom = columns.find((c) => c.id === id);
    if (custom?.hidden) return 36;
    if (custom?.kind === "divider") return 101;
    if (custom?.kind === "builtin") {
      return BUILTIN_COLUMNS.find((b) => b.key === custom.builtinKey)?.width ?? 200;
    }
    return 200;
  };

  const widthOf = (id: string) => {
    if (id === "num") return numColW;
    if (id === "time" && timeHidden) return 36;
    const custom = columns.find((c) => c.id === id);
    // Hidden columns and dividers keep their fixed size
    if (custom?.hidden || custom?.kind === "divider") return defaultWidth(id);
    return colWidths[id] ?? defaultWidth(id);
  };

  function startResize(id: string, e: React.PointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = widthOf(id);
    setResizing(true);

    let recorded = false;
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(MIN_COL_W, Math.round(startW + ev.clientX - startX));
      if (!recorded) {
        record();
        recorded = true;
      }
      setColWidths((prev) => (prev[id] === next ? prev : { ...prev, [id]: next }));
    };

    const onUp = () => {
      setResizing(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }

  function resetWidth(id: string) {
    record();
    setColWidths((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  const resizeHandle = (id: string) => (
    <span
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize column"
      title="Drag to resize · double-click to reset"
      onPointerDown={(e) => startResize(id, e)}
      onDoubleClick={() => resetWidth(id)}
      onClick={(e) => e.stopPropagation()}
      className="absolute right-0 top-[8px] bottom-[8px] z-10 w-[8px] cursor-col-resize after:absolute after:inset-y-0 after:right-[3px] after:w-px after:bg-transparent after:content-[''] hover:after:bg-[#A5A5A5]"
    />
  );

  const tableWidth =
    FIXED_COLUMNS.reduce((sum, c) => sum + widthOf(c.id), 0) +
    shownColumns.reduce((sum, c) => sum + widthOf(c.id), 0) +
    ACTIONS_COL_W;

  // Find the real answer keys for email/location based on the form definition
  const emailKey = useMemo(
    () => pickFieldKey(fields, [/email/i], ["email", "Email"]),
    [fields],
  );

  const locationKey = useMemo(
    () =>
      pickFieldKey(
        fields,
        [/location/i, /city/i, /state/i, /where.*based/i],
        ["location", "Location"],
      ),
    [fields],
  );

  const preferredField = useMemo(
    () =>
      fields.find(
        (field) =>
          field.field_key === "preferred_name" ||
          field.label.trim().toLowerCase() === "preferred name",
      ),
    [fields],
  );

  function getAppEmail(a: AppRow) {
    return (
      a.applicant.email ??
      (emailKey ? (a.answers?.[emailKey] as string | undefined) : undefined)
    );
  }

  const statusLabelOf = (key: string) =>
    statusOptions.find((o) => o.key === key)?.label ?? key;

  /** The applicant's own value for a built-in column ("" when empty) */
  function builtinOriginal(a: AppRow, key: BuiltinKey): string {
    switch (key) {
      case "notes":
        return a.organizerNotes ?? "";
      case "status":
        return statusLabelOf(a.status);
      case "first":
        return a.applicant.firstName ?? "";
      case "last":
        return a.applicant.lastName ?? "";
      case "preferred": {
        const answers = a.answers ?? {};
        const v =
          preferredField &&
            Object.prototype.hasOwnProperty.call(answers, preferredField.id)
            ? answers[preferredField.id]
            : answers[preferredField?.field_key ?? "preferred_name"];
        if (Array.isArray(v)) return v.join(", ");
        return v === null || v === undefined ? "" : String(v);
      }
      case "business":
        return a.applicant.businessName ?? "";
      case "email":
        return getAppEmail(a) ?? "";
      case "location":
        return (
          a.applicant.location ??
          (locationKey ? (a.answers?.[locationKey] as string | undefined) : undefined) ??
          ""
        );
      default:
        return "";
    }
  }

  /** Key used to store organizer edits for a field / built-in column */
  const overrideKeyOf = (c: ColumnConfig) =>
    c.kind === "builtin" ? `@${c.builtinKey}` : (c.fieldKey as string);

  /** Current text of a cell (organizer edits win) */
  function columnText(c: ColumnConfig, a: AppRow): string {
    if (c.kind === "field") {
      return answerText(answerOverrides, a.id, c.fieldKey as string, a.answers?.[c.fieldKey as string]);
    }
    if (c.kind === "builtin") {
      // Notes and Status are saved on the application itself, not as overrides
      if (c.builtinKey === "notes" || c.builtinKey === "status") {
        return builtinOriginal(a, c.builtinKey);
      }
      return answerText(answerOverrides, a.id, `@${c.builtinKey}`, builtinOriginal(a, c.builtinKey as BuiltinKey));
    }
    if (c.kind === "dropdown") {
      // Saved as a key; copy the label people see
      const presets = customStatusPresets(c.options);
      const options = readStatusOptions(`${formId}_${c.optionsId ?? c.id}`, presets);
      const key = customValues[c.id]?.[a.id] || defaultStatusKey(options, presets);
      return options.find((o) => o.key === key)?.label ?? key;
    }
    return customValues[c.id]?.[a.id] ?? "";
  }

  /** Answer-style text columns (Notes, Status and Konfolio render their own cells) */
  const isTextColumn = (c: ColumnConfig) =>
    c.kind === "field" ||
    (c.kind === "builtin" &&
      c.builtinKey !== "konfolio" &&
      c.builtinKey !== "notes" &&
      c.builtinKey !== "status");

  // Fields already surfaced as their own built-in column — excluded from the
  // "add column" picker so a question can't be shown twice.
  const fixedFieldKeys = useMemo(
    () =>
      new Set(
        [
          "first_name",
          "last_name",
          "preferred_name",
          "business_name",
          emailKey,
          locationKey,
        ].filter(Boolean) as string[],
      ),
    [emailKey, locationKey],
  );

  const pickableFields = useMemo(
    () =>
      [...fields]
        .filter((f) => f.field_key && !fixedFieldKeys.has(f.field_key))
        .sort((a, b) => (a.page ?? 1) - (b.page ?? 1) || a.sort_order - b.sort_order),
    [fields, fixedFieldKeys],
  );

  // Question columns follow the form: new questions get a column, and when the
  // form's question order changes, question columns are re-sorted to match.
  // Waits for the saved layout to load, so the result isn't overwritten by it.
  // Done during render (React's "adjust state from props" pattern), guarded by
  // state so it only runs when the form's questions or their order change.
  const [mergedSignature, setMergedSignature] = useState("");
  const pickableFieldKeysSignature = pickableFields.map((f) => f.field_key).join("|");
  const pagesSignature = pickableFields.map((f) => `${f.field_key}@${f.page ?? 1}`).join("|");
  if (columnsReady && pickableFields.length > 0 && mergedSignature !== pagesSignature) {
    setMergedSignature(pagesSignature);

    // Only re-sort when the form's order differs from the last one applied, so
    // question columns moved by hand stay put until the form itself is reordered
    const pagesStorageKey = `konfolio_app_field_pages_${formId}`;
    let lastAppliedOrder: string | null = null;
    let lastAppliedPages: string | null = null;
    try {
      lastAppliedOrder = localStorage.getItem(fieldOrderStorageKey);
      lastAppliedPages = localStorage.getItem(pagesStorageKey);
      localStorage.setItem(fieldOrderStorageKey, pickableFieldKeysSignature);
      localStorage.setItem(pagesStorageKey, pagesSignature);
    } catch {
      // ignore storage errors
    }
    const formOrderChanged = lastAppliedOrder !== pickableFieldKeysSignature;
    const pagesChanged = lastAppliedPages !== pagesSignature;

    setColumns((prev) =>
      syncPageDividers(
        syncFieldColumns(prev, pickableFields, formOrderChanged),
        pickableFields,
        formOrderChanged || pagesChanged,
      ),
    );
  }

  const hiddenColumns = useMemo(
    () => shownColumns.filter((c) => c.hidden),
    [shownColumns],
  );

  // Existing questions not yet turned into a column at all (visible or hidden).
  const addableFields = useMemo(() => {
    const known = new Set(columns.map((c) => c.fieldKey).filter(Boolean));
    return pickableFields.filter((f) => !known.has(f.field_key));
  }, [pickableFields, columns]);

  function addFieldColumn(field: Field) {
    record();
    setColumns((prev) => [
      ...prev,
      {
        id: `field-${field.field_key}`,
        kind: "field",
        fieldKey: field.field_key,
        label: field.label,
        hidden: false,
        locked: false,
      },
    ]);
    setColumnPickerOpen(false);
  }

  function addCustomColumn(kind: "notes" | "dropdown" | "divider", afterId?: string) {
    record();
    const newColumn: ColumnConfig = {
      id: uid(),
      kind,
      label: kind === "notes" ? "Notes" : kind === "dropdown" ? "Status" : "",
      hidden: false,
      locked: defaultLocked(kind),
    };
    setColumns((prev) => {
      if (!afterId) return [...prev, newColumn];
      const idx = prev.findIndex((c) => c.id === afterId);
      if (idx === -1) return [...prev, newColumn];
      const next = [...prev];
      next.splice(idx + 1, 0, newColumn);
      return next;
    });
    setColumnPickerOpen(false);
    setColumnMenuOpenId(null);
  }

  function toggleColumnHidden(id: string) {
    record();
    setColumns((prev) =>
      prev.map((c) => (c.id === id ? { ...c, hidden: !c.hidden } : c)),
    );
  }

  function toggleTimeHidden() {
    record();
    setTimeHidden((v) => !v);
    setColumnMenuOpenId(null);
  }

  function toggleColumnLocked(id: string) {
    record();
    setColumns((prev) =>
      prev.map((c) => (c.id === id ? { ...c, locked: !c.locked } : c)),
    );
    setColumnMenuOpenId(null);
  }

  function copyColumn(id: string) {
    const source = columns.find((c) => c.id === id);
    if (!source) return;
    record();
    const copyId = uid();
    const copy: ColumnConfig = {
      ...source,
      id: copyId,
      optionsId: source.kind === "dropdown" ? source.optionsId ?? source.id : undefined,
      label: `${source.label} (copy)`,
      locked:
        source.kind === "builtin"
          ? LOCKED_BY_DEFAULT_BUILTINS.has(source.builtinKey as BuiltinKey)
          : defaultLocked(source.kind),
    };
    setColumns((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx === -1) return prev;
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    // Notes / dropdown copies start with the same values
    if (source.kind === "notes" || source.kind === "dropdown") {
      setCustomValues((prev) => ({
        ...prev,
        [copyId]: { ...(prev[source.id] ?? {}) },
      }));
    }
    setColumnMenuOpenId(null);
  }

  function moveColumn(id: string, direction: -1 | 1) {
    record();
    const onScreen = new Set(shownColumns.map((c) => c.id));
    setColumns((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx === -1) return prev;
      // Step over columns that aren't on screen
      let swapWith = idx + direction;
      while (swapWith >= 0 && swapWith < prev.length && !onScreen.has(prev[swapWith].id)) {
        swapWith += direction;
      }
      if (swapWith < 0 || swapWith >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[swapWith]] = [next[swapWith], next[idx]];
      return next;
    });
  }

  function deleteColumn(id: string) {
    const column = columns.find((c) => c.id === id);
    if (!column || isUndeletable(column)) return;

    if (column.kind === "builtin") {
      record();
      if (column.id === column.builtinKey) {
        // Original Notes/Status: data lives on the applications, so just take the column off
        setColumns((prev) => prev.map((c) => (c.id === id ? { ...c, removed: true } : c)));
      } else {
        // A copy of a built-in: just another view of the same data
        setColumns((prev) => prev.filter((c) => c.id !== id));
      }
      setColumnMenuOpenId(null);
      return;
    }

    // Page dividers are remembered as removed, so they don't come back on reload
    if (column.page) {
      record();
      setColumns((prev) => prev.map((c) => (c.id === id ? { ...c, removed: true } : c)));
      setColumnMenuOpenId(null);
      return;
    }

    // Dividers hold no data, so there's nothing to confirm losing.
    if (
      column.kind !== "divider" &&
      !window.confirm(
        "Delete this column? Any notes or statuses entered in it will be lost.",
      )
    ) {
      return;
    }
    record();
    setColumns((prev) => prev.filter((c) => c.id !== id));
    setCustomValues((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setColumnMenuOpenId(null);
  }

  /** Puts a removed Notes/Status column back where it was */
  function restoreColumn(id: string) {
    record();
    setColumns((prev) => prev.map((c) => (c.id === id ? { ...c, removed: false } : c)));
    setColumnPickerOpen(false);
  }

  function startRename(id: string, label: string) {
    setEditingColumnId(id);
    setEditingLabel(label);
    setColumnMenuOpenId(null);
  }

  function commitRename() {
    const id = editingColumnId;
    const label = editingLabel.trim();
    if (id && label) {
      const currentLabel = columns.find((c) => c.id === id)?.label;
      if (label !== currentLabel) {
        record(`rename:${id}`);
        setColumns((prev) => prev.map((c) => (c.id === id ? { ...c, label } : c)));
      }
    }
    setEditingColumnId(null);
  }

  function setCustomValue(columnId: string, appId: string, value: string) {
    record(`cell:${columnId}:${appId}`);
    setCustomValues((prev) => ({
      ...prev,
      [columnId]: { ...(prev[columnId] ?? {}), [appId]: value },
    }));
  }

  const totalColumnCount = FIXED_COLUMNS.length + shownColumns.length + 1;

  const visibleApps = useMemo(
    () => (showHiddenRows ? apps : apps.filter((a) => !hiddenRowIds[a.id])),
    [apps, hiddenRowIds, showHiddenRows],
  );
  const hiddenRowCount = apps.filter((a) => hiddenRowIds[a.id]).length;

  // ---- Row selection ----
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [selectionTabId, setSelectionTabId] = useState(tabId);
  if (selectionTabId !== tabId) {
    setSelectionTabId(tabId);
    setSelectedIds(new Set());
  }

  // Only rows on screen count, so filtered-out or deleted rows are never included
  const selectedApps = visibleApps.filter((a) => selectedIds.has(a.id));
  const selecting = selectedApps.length > 0;
  const allSelected = selecting && selectedApps.length === visibleApps.length;

  const tabIdRef = useRef(tabId);
  useLayoutEffect(() => {
    tabIdRef.current = tabId;
  });

  /** Changes the selection and adds it to undo history */
  function changeSelection(next: Set<string>) {
    const before = selectedIds;
    // Don't bring back a selection from a different tab
    const apply = (ids: Set<string>) => {
      if (tabIdRef.current === tabId) setSelectedIds(ids);
    };
    setSelectedIds(next);
    onHistory?.({ undo: () => apply(before), redo: () => apply(next) });
  }

  function toggleRowSelected(id: string) {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    changeSelection(next);
  }

  function toggleAllSelected() {
    changeSelection(allSelected ? new Set() : new Set(visibleApps.map((a) => a.id)));
  }

  // Nothing left hidden: leave "show hidden rows" so the next hide actually hides
  if (showHiddenRows && hiddenRowCount === 0) {
    setShowHiddenRows(false);
  }

  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    let max = 0;
    table.querySelectorAll<HTMLElement>("[data-num-cell]").forEach((el) => {
      max = Math.max(max, el.offsetWidth);
    });
    const next = Math.max(NUM_COL_MIN, Math.ceil(max) + NUM_COL_PAD);
    // Needs the rendered DOM to measure, so it runs after layout
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNumColW((prev) => (prev === next ? prev : next));
  }, [visibleApps, hiddenRowIds, hiddenRowCount, showHiddenRows, loading]);

  function showCopyToast(message: string) {
    setCopyToast(message);
    if (copyToastTimer.current) clearTimeout(copyToastTimer.current);
    copyToastTimer.current = setTimeout(() => setCopyToast(null), 2500);
  }

  // Copies a column's values for the currently visible rows to the clipboard,
  // comma-separated so they can be pasted straight into an email's To/BCC.
  async function copyValuesToClipboard(
    label: string,
    values: (string | undefined)[],
  ) {
    const unique = Array.from(
      new Set(
        values
          .map((v) => v?.trim())
          .filter((v): v is string => !!v && v !== "—"),
      ),
    );
    if (unique.length === 0) {
      showCopyToast(`No ${label} values to copy`);
      return;
    }
    try {
      await navigator.clipboard.writeText(unique.join(", "));
      showCopyToast(`Copied ${unique.length} ${label} value${unique.length === 1 ? "" : "s"}`);
    } catch {
      showCopyToast("Couldn't copy to clipboard");
    }
  }

  function copyColumnValues(c: ColumnConfig) {
    setColumnMenuOpenId(null);
    void copyValuesToClipboard(c.label, visibleApps.map((a) => columnText(c, a)));
  }

  // ---- Header pieces ----
  const renameInput = () => (
    <input
      autoFocus
      value={editingLabel}
      onChange={(e) => setEditingLabel(e.target.value)}
      onBlur={commitRename}
      onKeyDown={(e) => {
        if (e.key === "Enter") commitRename();
        if (e.key === "Escape") setEditingColumnId(null);
      }}
      className="w-full rounded-md border border-zinc-300 px-1.5 py-0.5 text-[13px] font-medium text-zinc-800 outline-none"
    />
  );

  const dotsButton = (id: string, label: string) => (
    <button
      type="button"
      aria-label={`${label} column options`}
      aria-expanded={columnMenuOpenId === id}
      onClick={() => setColumnMenuOpenId((prev) => (prev === id ? null : id))}
      className={`absolute right-[12px] top-1/2 flex -translate-y-1/2 items-center rounded-full p-[2px] transition-opacity hover:bg-black/5 focus-visible:opacity-100 ${columnMenuOpenId === id ? "opacity-100" : "opacity-0 group-hover/th:opacity-100"
        }`}
    >
      <ThreeDotsIcon className="h-[18px] w-[18px]" />
    </button>
  );

  return (
    <>
      <div className="isolate flex min-h-0 flex-1 flex-col">
        {errorMsg && (
          <div className="mb-2 shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {errorMsg}
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[15px] rounded-tl-none group-data-[overflow=true]/tabs:rounded-tr-none bg-white shadow-[2px_4px_25px_rgba(165,165,165,0.2)]">
          <div className="min-h-0 flex-1 overflow-auto" onScroll={() => { if (rowMenuPos) setRowMenuOpenId(null); }} >
            <table
              ref={tableRef}
              className={`table-fixed border-separate border-spacing-0 text-[14px] ${resizing ? "[&_th]:!rounded-none [&_th]:![background-image:none]" : ""
                }`}
              style={{ width: tableWidth }}
            >
              <colgroup>
                {FIXED_COLUMNS.map((c) => (
                  <col key={c.id} style={{ width: widthOf(c.id) }} />
                ))}
                {shownColumns.map((c) => (
                  <col key={c.id} style={{ width: widthOf(c.id) }} />
                ))}
                <col style={{ width: ACTIONS_COL_W }} />
              </colgroup>

              <thead className="sticky top-0 z-20 whitespace-nowrap">
                <tr className="h-[40px] bg-[#F7F7F7] text-[#262626]">
                  <th className={`group/num sticky left-0 z-30 h-[40px] bg-[#F7F7F7] px-2 text-center font-normal text-[#A5A5A5] ${thHover}`}>
                    <div data-num-cell className="inline-flex w-max items-center gap-[6px]">
                      {visibleApps.length > 0 ? (
                        <NumCheckbox
                          show={selecting}
                          checked={allSelected}
                          onChange={toggleAllSelected}
                          label="Select all rows"
                        >
                          #
                        </NumCheckbox>
                      ) : (
                        <span>#</span>
                      )}
                      {hiddenRowCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowHiddenRows((v) => !v)}
                          title={
                            showHiddenRows
                              ? "Hide hidden rows"
                              : `Show ${hiddenRowCount} hidden row${hiddenRowCount === 1 ? "" : "s"}`
                          }
                          className="flex items-center gap-[2px] rounded-md px-1 text-[12px] text-black/40 hover:bg-zinc-100 hover:text-zinc-700"
                        >
                          {showHiddenRows ? <Eye size={13} /> : <EyeOff size={13} />}
                          {hiddenRowCount}
                        </button>
                      )}
                    </div>
                  </th>
                  {timeHidden ? (
                    <th className={`h-[40px] px-0 text-center ${thHover}`}>
                      <button
                        type="button"
                        aria-label="Show column Time Submitted"
                        title="Show Time Submitted"
                        onClick={toggleTimeHidden}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-black/25 hover:bg-zinc-200 hover:text-zinc-800"
                      >
                        <ChevronsLeftRightEllipsis size={14} strokeWidth={1.5} />
                      </button>
                    </th>
                  ) : (
                    <th className={`group/th relative h-[40px] px-2 text-left font-normal ${thHover}`}>
                      <div
                        className={`flex min-w-0 items-center ${columnMenuOpenId === "time" ? "pr-[26px]" : "group-hover/th:pr-[26px]"
                          }`}
                      >
                        <span className="truncate">Time Submitted</span>
                      </div>
                      {dotsButton("time", "Time Submitted")}

                      {columnMenuOpenId === "time" && (
                        <div ref={columnMenuRef} className={menuPanel}>
                          <button type="button" onClick={toggleTimeHidden} className={menuItem}>
                            <EyeOff size={14} className="shrink-0 text-black/40" />
                            Hide
                          </button>
                        </div>
                      )}

                      {resizeHandle("time")}
                    </th>
                  )}

                  {shownColumns.map((c, colIndex) => {
                    if (c.hidden) {
                      return (
                        <th key={c.id} className={`h-[40px] px-0 text-center ${thHover}`}>
                          <button
                            type="button"
                            aria-label={`Show column ${c.label || "divider"}`}
                            title={`Show ${c.label || "divider"}`}
                            onClick={() => toggleColumnHidden(c.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-black/25 hover:bg-zinc-200 hover:text-zinc-800"
                          >
                            <ChevronsLeftRightEllipsis size={14} strokeWidth={1.5} />
                          </button>
                        </th>
                      );
                    }

                    const isKonfolio = c.kind === "builtin" && c.builtinKey === "konfolio";

                    return (
                      <th
                        key={c.id}
                        className={`group/th relative h-[40px] text-left font-normal ${thHover} ${c.kind === "divider" ? "group px-[10px]" : "px-2"
                          }`}
                      >
                        {c.kind === "divider" ? (
                          <>
                            <span
                              aria-hidden
                              className={`absolute inset-y-[10px] left-1/2 w-px -translate-x-1/2 bg-black/10 ${c.locked || viewOnly ? "" : "group-hover:invisible"
                                }`}
                            />
                            {!c.locked && !viewOnly && (
                              <button
                                type="button"
                                aria-label="Delete divider"
                                title="Delete divider"
                                onClick={() => deleteColumn(c.id)}
                                className="absolute inset-0 m-auto flex h-5 w-5 items-center justify-center rounded-md text-black/40 opacity-0 hover:bg-rose-50 hover:text-rose-600 focus-visible:opacity-100 group-hover:opacity-100"
                              >
                                ×
                              </button>
                            )}
                          </>
                        ) : editingColumnId === c.id ? (
                          renameInput()
                        ) : (
                          <>
                            <div
                              className={`flex min-w-0 items-center gap-[6px] ${columnMenuOpenId === c.id ? "pr-[26px]" : "group-hover/th:pr-[26px]"
                                }`}
                            >
                              <span className="truncate" title={c.label}>{c.label}</span>
                            </div>
                            {dotsButton(c.id, c.label)}
                          </>
                        )}

                        {columnMenuOpenId === c.id && (
                          <div ref={columnMenuRef} className={menuPanel}>
                            <button
                              type="button"
                              disabled={c.locked || viewOnly}
                              onClick={() => startRename(c.id, c.label)}
                              className={menuItem}
                            >
                              <Pencil size={14} className="shrink-0 text-black/40" />
                              Rename
                            </button>
                            <button
                              type="button"
                              disabled={c.locked}
                              onClick={() => {
                                toggleColumnHidden(c.id);
                                setColumnMenuOpenId(null);
                              }}
                              className={menuItem}
                            >
                              <EyeOff size={14} className="shrink-0 text-black/40" />
                              Hide
                            </button>
                            <button
                              type="button"
                              disabled={viewOnly}
                              onClick={() => toggleColumnLocked(c.id)}
                              className={menuItem}
                            >
                              {c.locked ? (
                                <LockOpen size={14} className="shrink-0 text-black/40" />
                              ) : (
                                <Lock size={14} className="shrink-0 text-black/40" />
                              )}
                              {c.locked ? "Unlock" : "Lock"}
                            </button>
                            <button
                              type="button"
                              disabled={isKonfolio}
                              onClick={() => copyColumnValues(c)}
                              className={menuItem}
                            >
                              <Copy size={14} className="shrink-0 text-black/40" />
                              Copy Fields
                            </button>
                            <button
                              type="button"
                              disabled={c.locked || viewOnly || isKonfolio}
                              onClick={() => copyColumn(c.id)}
                              className={menuItem}
                            >
                              <CopyPlus size={14} className="shrink-0 text-black/40" />
                              Duplicate Column
                            </button>

                            <div className="my-1 border-t border-zinc-100" />

                            <button
                              type="button"
                              disabled={c.locked || colIndex === 0}
                              onClick={() => moveColumn(c.id, -1)}
                              className={menuItem}
                            >
                              <ArrowLeft size={14} className="shrink-0 text-black/40" />
                              Move Left
                            </button>
                            <button
                              type="button"
                              disabled={c.locked || colIndex === shownColumns.length - 1}
                              onClick={() => moveColumn(c.id, 1)}
                              className={menuItem}
                            >
                              <ArrowRight size={14} className="shrink-0 text-black/40" />
                              Move Right
                            </button>
                            <button
                              type="button"
                              disabled={viewOnly}
                              onClick={() => addCustomColumn("notes", c.id)}
                              className={menuItem}
                            >
                              <StickyNote size={14} className="shrink-0 text-black/40" />
                              Add Notes
                            </button>
                            <button
                              type="button"
                              disabled={viewOnly}
                              onClick={() => addCustomColumn("dropdown", c.id)}
                              className={menuItem}
                            >
                              <ListPlus size={14} className="shrink-0 text-black/40" />
                              Add Status
                            </button>
                            <button
                              type="button"
                              disabled={viewOnly}
                              onClick={() => addCustomColumn("divider", c.id)}
                              className={menuItem}
                            >
                              <SeparatorVertical size={14} className="shrink-0 text-black/40" />
                              Add Divider
                            </button>

                            <div className="my-1 border-t border-zinc-100" />

                            <button
                              type="button"
                              disabled={isUndeletable(c) || viewOnly}
                              title={isUndeletable(c) ? "Built-in columns can be hidden, not deleted" : undefined}
                              onClick={() => deleteColumn(c.id)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:hover:bg-transparent"
                            >
                              <Trash2 size={14} className="shrink-0" />
                              Delete
                            </button>
                          </div>
                        )}

                        {c.kind !== "divider" && resizeHandle(c.id)}
                      </th>
                    );
                  })}

                  <th className={`sticky right-0 z-30 h-[40px] bg-[#F7F7F7] px-2 text-center ${thHover}`}>
                    {!viewOnly && (
                      <button
                        className="mx-auto flex h-8 w-8 items-center justify-center rounded-full text-[#262626] hover:bg-black/5"
                        aria-label="Add column"
                        onClick={() => setColumnPickerOpen((v) => !v)}
                      >
                        <PlusIcon />
                      </button>
                    )}

                    {columnPickerOpen && !viewOnly && (
                      <div
                        ref={columnPickerRef}
                        className="absolute right-0 top-[38px] z-40 w-[240px] rounded-xl border border-zinc-200 bg-white p-2 text-left font-normal shadow-lg"
                      >
                        {/* Hidden columns (only when something is hidden) */}
                        {(timeHidden || hiddenColumns.length > 0) && (
                          <>
                            <p className="px-2 py-1.5 text-xs text-black/40">
                              Hidden columns
                            </p>
                            <div className="max-h-[160px] overflow-y-auto">
                              {timeHidden && (
                                <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm text-black/40">
                                  <span className="truncate">Time Submitted</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      toggleTimeHidden();
                                      setColumnPickerOpen(false);
                                    }}
                                    className="shrink-0 text-xs text-black/40 underline hover:text-zinc-800"
                                  >
                                    Show
                                  </button>
                                </div>
                              )}
                              {hiddenColumns.map((c) => (
                                <div
                                  key={c.id}
                                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm text-black/40"
                                >
                                  <span className="truncate">{c.label || "Divider"}</span>
                                  <button
                                    type="button"
                                    onClick={() => toggleColumnHidden(c.id)}
                                    className="shrink-0 text-xs text-black/40 underline hover:text-zinc-800"
                                  >
                                    Show
                                  </button>
                                </div>
                              ))}
                            </div>
                            <div className="my-2 border-t border-zinc-100" />
                          </>
                        )}

                        {/* Removed Notes/Status and questions without a column (only when there are any) */}
                        {(removedColumns.length > 0 || addableFields.length > 0) && (
                          <>
                            <p className="px-2 py-1.5 text-xs text-black/40">
                              Show as column
                            </p>
                            <div className="max-h-[200px] overflow-y-auto">
                              {removedColumns.map((c) => (
                                <button
                                  type="button"
                                  key={c.id}
                                  onClick={() => restoreColumn(c.id)}
                                  className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                                >
                                  {c.label}
                                </button>
                              ))}
                              {addableFields.map((f) => (
                                <button
                                  type="button"
                                  key={f.id}
                                  onClick={() => addFieldColumn(f)}
                                  className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                                >
                                  {f.label}
                                </button>
                              ))}
                            </div>
                            <div className="my-2 border-t border-zinc-100" />
                          </>
                        )}

                        <p className="px-3 py-1.5 text-xs text-black/40">
                          New column
                        </p>
                        <button type="button" onClick={() => addCustomColumn("notes")} className={menuItem}>
                          <StickyNote size={14} className="shrink-0 text-black/40" />
                          Notes
                        </button>
                        <button type="button" onClick={() => addCustomColumn("dropdown")} className={menuItem}>
                          <ListPlus size={14} className="shrink-0 text-black/40" />
                          Status
                        </button>
                        <button type="button" onClick={() => addCustomColumn("divider")} className={menuItem}>
                          <SeparatorVertical size={14} className="shrink-0 text-black/40" />
                          Divider
                        </button>
                      </div>
                    )}
                  </th>
                </tr>
              </thead>

              <tbody className="text-[#262626]">
                {loading && (
                  <tr>
                    <td colSpan={totalColumnCount} className="px-2 py-10 text-black/40">
                      Loading…
                    </td>
                  </tr>
                )}

                {!loading && visibleApps.length === 0 && (
                  <tr>
                    <td colSpan={totalColumnCount} className="px-2 py-10 text-black/40">
                      No applications yet.
                    </td>
                  </tr>
                )}

                {visibleApps.map((a, idx) => {
                  const thumb = a.konfolio.thumbnailUrl ?? a.konfolio.thumbnail_url ?? null;

                  const applicantBusinessSlug =
                    a.applicant.businessSlug ?? a.applicant.business_slug ?? null;
                  const konfolioPortfolioSlug =
                    a.konfolio.portfolioSlug ?? a.konfolio.portfolio_slug ?? null;
                  const publicKonfolioHref =
                    applicantBusinessSlug && konfolioPortfolioSlug
                      ? `/${applicantBusinessSlug}/${konfolioPortfolioSlug}`
                      : null;

                  const highlightKey = rowHighlights[a.id];
                  const highlight = HIGHLIGHT_COLORS.find((h) => h.key === highlightKey);
                  const isHidden = Boolean(hiddenRowIds[a.id]);
                  const isSelected = selectedIds.has(a.id);
                  const menuIds = isSelected ? selectedApps.map((s) => s.id) : [a.id];
                  const menuCount = menuIds.length;

                  return (
                    <tr
                      key={a.id}
                      onMouseDown={(e) => {
                        rowPointerDown.current = { x: e.clientX, y: e.clientY };
                      }}
                      onClick={(e) => handleRowClick(e, a)}
                      onContextMenu={(e) => {
                        const inTextBox = (e.target as HTMLElement).closest("input, textarea");
                        if (!isSelected || inTextBox) return;
                        e.preventDefault();
                        setHighlightSubmenuOpen(false);
                        // Keep the menu on screen
                        setRowMenuPos({
                          left: Math.max(8, Math.min(e.clientX, window.innerWidth - 208)),
                          top: Math.max(8, Math.min(e.clientY, window.innerHeight - 380)),
                        });
                        setRowMenuOpenId(a.id);
                      }}
                      style={highlight ? { backgroundColor: highlight.tint } : undefined}
                      className={`group/row cursor-default ${idx % 2 === 0 ? "bg-white" : "bg-[#F7F7F7]"} ${isSelected && !highlight ? selectedTint : ""} hover:[background-image:linear-gradient(rgba(0,0,0,0.02),rgba(0,0,0,0.02))] active:[background-image:linear-gradient(rgba(0,0,0,0.04),rgba(0,0,0,0.04))] ${isHidden ? "[&>td:not(:first-child):not(:last-child)]:opacity-50" : ""
                        }`}
                    >
                      <td onClick={(e) => e.stopPropagation()} className={`group/num sticky left-0 z-10 bg-inherit px-2 py-2 text-center text-black/40 group-hover/row:[background-image:linear-gradient(rgba(0,0,0,0.02),rgba(0,0,0,0.02))] group-active/row:[background-image:linear-gradient(rgba(0,0,0,0.04),rgba(0,0,0,0.04))] ${isSelected && !highlight ? selectedTint : ""}`}>
                        <span
                          data-num-cell
                          className={`inline-flex w-max items-center gap-[6px] tabular-nums ${isHidden ? "opacity-50" : ""}`}
                        >
                          <NumCheckbox
                            show={selecting}
                            checked={isSelected}
                            onChange={() => toggleRowSelected(a.id)}
                            label={`Select row ${idx + 1}`}
                          >
                            {idx + 1}
                          </NumCheckbox>
                          {isHidden && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation(); // don't open the drawer
                                setRowHidden([a.id], false);
                              }}
                              aria-label={`Unhide row ${idx + 1}`}
                              title="Unhide"
                              className="group/unhide grid place-items-center rounded-[4px] hover:text-[#262626]"
                            >
                              <EyeOff size={12} aria-hidden className="group-hover/unhide:hidden" />
                              <Eye size={12} aria-hidden className="hidden group-hover/unhide:block" />
                            </button>
                          )}
                        </span>
                      </td>

                      {timeHidden ? (
                        <td className="px-0 py-2" />
                      ) : (
                        <td className="whitespace-nowrap px-2 py-2 text-black/40">
                          {formatTimeSubmitted(a.createdAt)}
                        </td>
                      )}

                      {shownColumns.map((c) =>
                        c.hidden ? (
                          <td key={c.id} className="px-0 py-2" />
                        ) : (
                          <td
                            key={c.id}
                            className={
                              c.kind === "divider"
                                ? "relative px-[10px] py-2"
                                : c.builtinKey === "email"
                                  ? "group/copy relative px-2 py-2"
                                  : "px-2 py-2"
                            }
                            onClick={
                              c.kind === "notes" ||
                                c.kind === "dropdown" ||
                                (c.kind === "builtin" &&
                                  (c.builtinKey === "konfolio" || c.builtinKey === "status"))
                                ? (e) => e.stopPropagation()
                                : undefined
                            }
                          >
                            {isTextColumn(c) &&
                              (() => {
                                const text = columnText(c, a);

                                // Unlocked (and in editing mode): click the text to edit
                                if (!c.locked && !viewOnly) {
                                  return (
                                    <EditableAnswer
                                      value={text}
                                      label={`${c.label} for row ${idx + 1}`}
                                      onChange={(v) => editAnswer(a.id, overrideKeyOf(c), v)}
                                    />
                                  );
                                }

                                const value = text || "—";
                                const href = linkHref(value);
                                if (!href) return <div className={cellClass(value)}>{value}</div>;

                                return (
                                  <div className="group/link relative">
                                    <a
                                      href={href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className={`${cellText} text-[#262626] underline-offset-2 group-hover/link:underline`}
                                    >
                                      {value}
                                    </a>
                                    <OpenLinkButton href={href} />
                                  </div>
                                );
                              })()}

                            {/* Email: copy button on hover */}
                            {c.builtinKey === "email" && columnText(c, a) && (
                              <CopyCellButton text={columnText(c, a)} label={`Copy email for row ${idx + 1}`} />
                            )}

                            {/* Notes: editable while unlocked (in both modes) */}
                            {c.kind === "builtin" &&
                              c.builtinKey === "notes" &&
                              (() => {
                                const notes = a.organizerNotes || "—";
                                if (!c.locked && onNotesChange) {
                                  return (
                                    <EditableNotes
                                      value={a.organizerNotes ?? ""}
                                      label={`${c.label} for row ${idx + 1}`}
                                      onSave={(v) => onNotesChange(a.id, v)}
                                    />
                                  );
                                }
                                return <div className={cellClass(notes)}>{notes}</div>;
                              })()}

                            {/* Status: editable while unlocked (in both modes) */}
                            {c.kind === "builtin" && c.builtinKey === "status" && (
                              <StatusSelect
                                value={a.status}
                                options={statusOptions}
                                onSaveOptions={saveStatusOptions}
                                onChange={(s) => onStatusChange(a.id, s)}
                                disabled={c.locked || updatingId === a.id}
                                ariaLabel={`${c.label} for row ${idx + 1}`}
                                className="w-full text-[14px]"
                              />
                            )}

                            {c.kind === "builtin" &&
                              c.builtinKey === "konfolio" &&
                              (publicKonfolioHref ? (
                                <Link
                                  href={publicKonfolioHref}
                                  className="group/thumb inline-flex"
                                  aria-label="Open applicant konfolio"
                                >
                                  <div className="relative h-12 w-[65px] overflow-hidden rounded-lg bg-zinc-200 shadow-sm">
                                    {thumb ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={thumb}
                                        alt=""
                                        className="h-full w-full object-cover transition-[filter] duration-150 group-hover/thumb:grayscale"
                                        onError={(e) => {
                                          (e.currentTarget as HTMLImageElement).style.display = "none";
                                        }}
                                      />
                                    ) : (
                                      <div className="grid h-full w-full place-items-center text-[11px] text-black/40">
                                        —
                                      </div>
                                    )}

                                    {/* Hover overlay */}
                                    <div className="pointer-events-none absolute inset-0 grid place-items-center bg-white/60 opacity-0 transition-opacity duration-150 group-hover/thumb:opacity-100 group-focus-visible/thumb:opacity-100">
                                      <ExternalLink size={20} strokeWidth={2} className="text-[#262626]" />
                                    </div>
                                  </div>
                                </Link>
                              ) : (
                                <div className="grid h-12 w-[55px] place-items-center overflow-hidden rounded-lg bg-zinc-200 text-[11px] text-black/40 shadow-sm">
                                  —
                                </div>
                              ))}

                            {c.kind === "notes" && (
                              <input
                                type="text"
                                value={customValues[c.id]?.[a.id] ?? ""}
                                disabled={c.locked || viewOnly}
                                onChange={(e) => setCustomValue(c.id, a.id, e.target.value)}
                                placeholder="—"
                                className="w-full bg-transparent text-[14px] text-zinc-700 placeholder:text-[#A5A5A5] outline-none disabled:opacity-60"
                              />
                            )}

                            {c.kind === "dropdown" && (
                              <CustomStatusSelect
                                formId={formId}
                                optionsId={c.optionsId ?? c.id}
                                presets={c.options}
                                value={customValues[c.id]?.[a.id] ?? ""}
                                onChange={(v) => setCustomValue(c.id, a.id, v)}
                                disabled={c.locked || viewOnly}
                                ariaLabel={`${c.label} for row ${idx + 1}`}
                                className="w-full text-[14px]"
                              />
                            )}

                            {c.kind === "divider" && (
                              <span
                                aria-hidden
                                className="absolute inset-y-[10px] left-1/2 w-px -translate-x-1/2 bg-black/10"
                              />
                            )}
                          </td>
                        ),
                      )}

                      <td
                        className={`sticky right-0 bg-inherit px-2 py-2 text-right group-hover/row:[background-image:linear-gradient(rgba(0,0,0,0.02),rgba(0,0,0,0.02))] group-active/row:[background-image:linear-gradient(rgba(0,0,0,0.04),rgba(0,0,0,0.04))] ${rowMenuOpenId === a.id ? "z-30" : "z-10"} ${isSelected && !highlight ? selectedTint : ""}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5 ${isHidden ? "opacity-50" : ""}`}
                          aria-label="More actions"
                          onClick={() => {
                            setHighlightSubmenuOpen(false);
                            setRowMenuPos(null);
                            setRowMenuOpenId((prev) => (prev === a.id ? null : a.id));
                          }}
                        >
                          <ThreeDotsIcon />
                        </button>

                        {rowMenuOpenId === a.id && (
                          <div
                            ref={rowMenuRef}
                            style={rowMenuPos ?? undefined}
                            onContextMenu={(e) => e.stopPropagation()}
                            className={`${rowMenuPos ? "fixed" : "absolute right-2 top-[44px]"} z-40 w-[200px] rounded-xl border border-zinc-200 bg-white p-1 text-left shadow-lg`}
                          >
                            {publicKonfolioHref ? (
                              <Link
                                href={publicKonfolioHref}
                                target="_blank"
                                onClick={() => setRowMenuOpenId(null)}
                                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
                              >
                                <ExternalLink size={14} className="shrink-0 text-black/40" />
                                Open Konfolio
                              </Link>
                            ) : (
                              <span className="flex items-center gap-2 px-3 py-2 text-sm text-black/40">
                                <ExternalLink size={14} className="shrink-0" />
                                Open Konfolio
                              </span>
                            )}

                            <button
                              type="button"
                              aria-expanded={highlightSubmenuOpen}
                              onClick={() => setHighlightSubmenuOpen((v) => !v)}
                              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-zinc-700 outline-none hover:bg-zinc-50 focus-visible:bg-zinc-50"
                            >
                              <span className="flex items-center gap-2">
                                <Highlighter size={14} className="shrink-0 text-black/40" />
                                {menuCount > 1 ? `Highlight ${menuCount} rows` : "Highlight"}
                              </span>
                              <ArrowDown
                                className={`shrink-0 text-black/40 transition-transform ${highlightSubmenuOpen ? "rotate-180" : ""
                                  }`}
                              />
                            </button>
                            {highlightSubmenuOpen && (
                              <div className="pb-1">
                                {HIGHLIGHT_COLORS.map((h) => (
                                  <button
                                    key={h.key}
                                    type="button"
                                    onClick={() => {
                                      setRowHighlight(menuIds, h.key);
                                      setRowMenuOpenId(null);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 pl-6 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                                  >
                                    <span
                                      className="h-3 w-3 rounded-full border"
                                      style={{
                                        backgroundColor: h.tint,
                                        borderColor: `color-mix(in srgb, ${h.swatch} 50%, ${h.tint})`,
                                      }}
                                    />
                                    {h.label}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRowHighlight(menuIds, null);
                                    setRowMenuOpenId(null);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 pl-6 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                                >
                                  <span className="h-3 w-3 rounded-full border border-zinc-300" />
                                  None
                                </button>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setRowHidden(menuIds, !isHidden);
                                setRowMenuOpenId(null);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                            >
                              {isHidden ? (
                                <Eye size={14} className="shrink-0 text-black/40" />
                              ) : (
                                <EyeOff size={14} className="shrink-0 text-black/40" />
                              )}
                              {isHidden ? "Unhide" : "Hide"}
                              {menuCount > 1 && ` ${menuCount} rows`}
                            </button>

                            {onAddToTab && addToTabs.length > 0 && (
                              <div className="max-h-[180px] overflow-y-auto">
                                {addToTabs.map((t) => {
                                  const inTab = new Set(Array.isArray(t.appIds) ? t.appIds : []);
                                  const added = menuIds.every((id) => inTab.has(id));
                                  return (
                                    <button
                                      key={t.id}
                                      type="button"
                                      disabled={viewOnly || added}
                                      title={t.name}
                                      onClick={() => {
                                        onAddToTab(t.id, menuIds);
                                        setRowMenuOpenId(null);
                                        showCopyToast(menuCount > 1 ? `Added ${menuCount} applications to ${t.name}` : `Added to ${t.name}`,);
                                      }}
                                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 disabled:hover:bg-transparent"
                                    >
                                      <CornerDownRight size={14} className="shrink-0 text-black/40" />
                                      <span className="truncate">
                                        {added ? `Added to ${t.name}` : `Add ${menuCount > 1 ? `${menuCount} ` : ""}to ${t.name}`}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            <div className="my-1 border-t border-zinc-100" />

                            <button
                              type="button"
                              disabled={viewOnly}
                              onClick={() => handleDelete(menuIds)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:hover:bg-transparent"
                            >
                              <Trash2 size={14} className="shrink-0" />
                              {menuCount > 1 ? `Delete ${menuCount} applications` : "Delete application"}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      {copyToast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm text-white shadow-lg"
        >
          {copyToast}
        </div>
      )}
    </>
  );
}