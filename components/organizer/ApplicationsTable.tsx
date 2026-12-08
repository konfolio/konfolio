"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import useClickOutside from "@/components/hooks/useClickOutside";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  ChevronsLeftRightEllipsis,
  CopyPlus,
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

import StatusSelect, { useStatusOptions } from "./StatusSelect";

export type Field = {
  id: string;
  label: string;
  field_key: string;
  type: string;
  required: boolean;
  options: any;
  sort_order: number;
};

export type StatusFilter = "pending" | "accepted" | "rejected" | "all";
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

type ColumnKind = "field" | "notes" | "dropdown" | "divider";

type ColumnConfig = {
  id: string;
  kind: ColumnKind;
  fieldKey?: string;
  label: string;
  hidden: boolean;
  locked: boolean;
  options?: string[];
};

const HIGHLIGHT_COLORS: { key: string; label: string; swatch: string; tint: string }[] = [
  { key: "red", label: "Red", swatch: "#F5A3A3", tint: "#FDEDED" },
  { key: "orange", label: "Orange", swatch: "#F3C08A", tint: "#FDF2E7" },
  { key: "yellow", label: "Yellow", swatch: "#EEE28C", tint: "#FCFAE6" },
  { key: "green", label: "Green", swatch: "#A6D9A6", tint: "#EEF8EE" },
  { key: "blue", label: "Blue", swatch: "#A9C7EE", tint: "#EBF2FC" },
  { key: "purple", label: "Purple", swatch: "#D2B6EA", tint: "#F6EFFB" },
];

const cellText = "line-clamp-3 break-words leading-[18px]";
/** Empty answers ("—") in grey, real answers in black */
const cellClass = (value: string) =>
  `${cellText} ${value === "—" ? "text-[#a5a5a5]" : "text-[#262626]"}`;
const thHover =
  "hover:rounded-[5px] hover:[background-image:linear-gradient(rgba(0,0,0,0.04),rgba(0,0,0,0.04))] has-[[role=separator]:hover]:!rounded-none has-[[role=separator]:hover]:![background-image:none]";

/** Built-in columns, in order, with their default widths */
const FIXED_COLUMNS = [
  { id: "num", width: 56 },
  { id: "time", width: 210 },
  { id: "notes", width: 220 },
  { id: "status", width: 180 },
  { id: "first", width: 140 },
  { id: "last", width: 140 },
  { id: "preferred", width: 170 },
  { id: "business", width: 200 },
  { id: "email", width: 260 },
  { id: "location", width: 200 },
  { id: "konfolio", width: 140 },
] as const;
const ACTIONS_COL_W = 44;
const MIN_COL_W = 80;

function uid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `col_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

/** "Sep 7 2025 - 12:31PM" */
export function formatTimeSubmitted(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).replace(",", "");
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s/g, "");
  return `${date} - ${time}`;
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
}: {
  formId: string;
  apps: AppRow[];
  fields: Field[];
  loading: boolean;
  errorMsg: string | null;
  updatingId: string | null;
  onStatusChange: (id: string, status: string) => void;
  onSelectApplicant: (app: AppRow) => void;
  onDelete: (id: string) => void;
}) {
  // ---- Column configuration (extra question / notes / dropdown / divider columns) ----
  const [columns, setColumns] = useState<ColumnConfig[]>([]);
  const [customValues, setCustomValues] = useState<
    Record<string, Record<string, string>>
  >({});
  const columnsHydrated = useRef(false);
  const columnsStorageKey = `konfolio_app_columns_${formId}`;
  const valuesStorageKey = `konfolio_app_column_values_${formId}`;
  const [statusOptions, saveStatusOptions] = useStatusOptions(formId);

  useEffect(() => {
    if (columnsHydrated.current || !formId) return;
    columnsHydrated.current = true;
    try {
      const rawColumns = localStorage.getItem(columnsStorageKey);
      // localStorage isn't available during SSR, so this has to hydrate
      // post-mount rather than via a useState initializer.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (rawColumns) setColumns(JSON.parse(rawColumns));
      const rawValues = localStorage.getItem(valuesStorageKey);
      if (rawValues) setCustomValues(JSON.parse(rawValues));
    } catch {
      // ignore malformed local storage
    }
  }, [formId, columnsStorageKey, valuesStorageKey]);

  useEffect(() => {
    if (!columnsHydrated.current) return;
    try {
      localStorage.setItem(columnsStorageKey, JSON.stringify(columns));
    } catch {
      // ignore storage errors (e.g. private browsing quota)
    }
  }, [columns, columnsStorageKey]);

  useEffect(() => {
    if (!columnsHydrated.current) return;
    try {
      localStorage.setItem(valuesStorageKey, JSON.stringify(customValues));
    } catch {
      // ignore storage errors
    }
  }, [customValues, valuesStorageKey]);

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

  function setRowHighlight(appId: string, colorKey: string | null) {
    setRowHighlights((prev) => {
      const next = { ...prev };
      if (colorKey) next[appId] = colorKey;
      else delete next[appId];
      return next;
    });
  }

  function setRowHidden(appId: string, hidden: boolean) {
    setHiddenRowIds((prev) => {
      const next = { ...prev };
      if (hidden) next[appId] = true;
      else delete next[appId];
      return next;
    });
  }

  function handleDelete(id: string) {
    setRowMenuOpenId(null);
    if (!window.confirm("Delete this application? This can't be undone.")) {
      return;
    }
    onDelete(id);
  }

  function formatAnswer(val: unknown) {
    if (Array.isArray(val)) return val.length > 0 ? val.join(", ") : "—";
    if (val === null || val === undefined || val === "") return "—";
    return String(val);
  }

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

  const defaultWidth = (id: string) => {
    const fixed = FIXED_COLUMNS.find((c) => c.id === id);
    if (fixed) return fixed.width;
    const custom = columns.find((c) => c.id === id);
    if (custom?.hidden) return 36;
    if (custom?.kind === "divider") return 24;
    return 200;
  };

  const widthOf = (id: string) => {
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

    const onMove = (ev: PointerEvent) => {
      const next = Math.max(MIN_COL_W, Math.round(startW + ev.clientX - startX));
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
    columns.reduce((sum, c) => sum + widthOf(c.id), 0) +
    ACTIONS_COL_W;

  // ✅ Find the real answer keys for email/location based on your form definition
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

  function getAppEmail(a: AppRow) {
    return (
      a.applicant.email ??
      (emailKey ? (a.answers?.[emailKey] as string | undefined) : undefined)
    );
  }

  // Fields already surfaced as their own fixed column — excluded from the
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
        .sort((a, b) => a.sort_order - b.sort_order),
    [fields, fixedFieldKeys],
  );

  // All questions are shown by default. Once fields load, seed a column for
  // any pickable field that doesn't have a column yet (new form questions
  // added later also get appended automatically), without touching columns
  // the organizer has already customized (renamed/hidden/reordered/etc).
  // Done during render (React's "adjust state from props" pattern) rather
  // than in an effect, guarded by state (not a ref, which can't be written
  // during render) so it only runs when the set of pickable fields changes.
  const [mergedFieldKeysSignature, setMergedFieldKeysSignature] =
    useState("");
  const pickableFieldKeysSignature = pickableFields
    .map((f) => f.field_key)
    .join("|");
  if (
    pickableFields.length > 0 &&
    mergedFieldKeysSignature !== pickableFieldKeysSignature
  ) {
    setMergedFieldKeysSignature(pickableFieldKeysSignature);
    const known = new Set(
      columns.filter((c) => c.kind === "field").map((c) => c.fieldKey),
    );
    const missing = pickableFields.filter((f) => !known.has(f.field_key));
    if (missing.length > 0) {
      setColumns((prev) => [
        ...prev,
        ...missing.map((f) => ({
          id: `field-${f.field_key}`,
          kind: "field" as const,
          fieldKey: f.field_key,
          label: f.label,
          hidden: false,
          locked: false,
        })),
      ]);
    }
  }

  const visibleColumns = useMemo(
    () => columns.filter((c) => !c.hidden),
    [columns],
  );
  const hiddenColumns = useMemo(
    () => columns.filter((c) => c.hidden),
    [columns],
  );

  // Existing questions not yet turned into a column at all (visible or hidden).
  const addableFields = useMemo(() => {
    const known = new Set(columns.map((c) => c.fieldKey).filter(Boolean));
    return pickableFields.filter((f) => !known.has(f.field_key));
  }, [pickableFields, columns]);

  function addFieldColumn(field: Field) {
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
    let options: string[] | undefined;
    if (kind === "dropdown") {
      const raw = window.prompt(
        "Dropdown options, separated by commas:",
        "Option 1, Option 2",
      );
      if (raw === null) return;
      options = raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
    const newColumn: ColumnConfig = {
      id: uid(),
      kind,
      label:
        kind === "notes" ? "Notes" : kind === "dropdown" ? "Dropdown" : "",
      hidden: false,
      locked: false,
      options,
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
    setColumns((prev) =>
      prev.map((c) => (c.id === id ? { ...c, hidden: !c.hidden } : c)),
    );
  }

  function toggleColumnLocked(id: string) {
    setColumns((prev) =>
      prev.map((c) => (c.id === id ? { ...c, locked: !c.locked } : c)),
    );
    setColumnMenuOpenId(null);
  }

  function copyColumn(id: string) {
    setColumns((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx === -1) return prev;
      const source = prev[idx];
      const copyId = uid();
      const copy: ColumnConfig = {
        ...source,
        id: copyId,
        label: `${source.label} (copy)`,
        locked: false,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      if (source.kind !== "field") {
        setCustomValues((prevValues) => ({
          ...prevValues,
          [copyId]: { ...(prevValues[source.id] ?? {}) },
        }));
      }
      return next;
    });
    setColumnMenuOpenId(null);
  }

  function moveColumn(id: string, direction: -1 | 1) {
    setColumns((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      const swapWith = idx + direction;
      if (idx === -1 || swapWith < 0 || swapWith >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[swapWith]] = [next[swapWith], next[idx]];
      return next;
    });
  }

  function deleteColumn(id: string) {
    const column = columns.find((c) => c.id === id);
    // Dividers hold no data, so there's nothing to confirm losing.
    if (
      column?.kind !== "divider" &&
      !window.confirm(
        "Delete this column? Any notes or dropdown values entered in it will be lost.",
      )
    ) {
      return;
    }
    setColumns((prev) => prev.filter((c) => c.id !== id));
    setCustomValues((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setColumnMenuOpenId(null);
  }

  function startRename(column: ColumnConfig) {
    setEditingColumnId(column.id);
    setEditingLabel(column.label);
    setColumnMenuOpenId(null);
  }

  function commitRename() {
    if (editingColumnId) {
      const label = editingLabel.trim();
      setColumns((prev) =>
        prev.map((c) =>
          c.id === editingColumnId && label ? { ...c, label } : c,
        ),
      );
    }
    setEditingColumnId(null);
  }

  function setCustomValue(columnId: string, appId: string, value: string) {
    setCustomValues((prev) => ({
      ...prev,
      [columnId]: { ...(prev[columnId] ?? {}), [appId]: value },
    }));
  }

  const totalColumnCount = 11 + columns.length + 1;

  const visibleApps = useMemo(
    () => (showHiddenRows ? apps : apps.filter((a) => !hiddenRowIds[a.id])),
    [apps, hiddenRowIds, showHiddenRows],
  );
  const hiddenRowCount = apps.filter((a) => hiddenRowIds[a.id]).length;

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
    const values = visibleApps.map((a) =>
      c.kind === "field"
        ? formatAnswer(a.answers?.[c.fieldKey as string])
        : customValues[c.id]?.[a.id],
    );
    void copyValuesToClipboard(c.label, values);
  }

  function copyEmails() {
    void copyValuesToClipboard("email", visibleApps.map(getAppEmail));
  }

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col">
        {errorMsg && (
          <div className="mb-2 shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {errorMsg}
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[15px] bg-white shadow-[2px_4px_25px_rgba(165,165,165,0.2)]">
          <div className="min-h-0 flex-1 overflow-auto">
            <table
              className={`table-fixed border-separate border-spacing-0 text-[14px] ${
                resizing ? "[&_th]:!rounded-none [&_th]:![background-image:none]" : ""
              }`}
              style={{ width: tableWidth }}
            >
              <colgroup>
                {FIXED_COLUMNS.map((c) => (
                  <col key={c.id} style={{ width: widthOf(c.id) }} />
                ))}
                {columns.map((c) => (
                  <col key={c.id} style={{ width: widthOf(c.id) }} />
                ))}
                <col style={{ width: ACTIONS_COL_W }} />
              </colgroup>

              <thead className="sticky top-0 z-20 whitespace-nowrap">
                <tr className="bg-[#F7F7F7] text-[#262626]">
                  <th className={`sticky left-0 z-30 bg-[#F7F7F7] px-2 h-[46px] font-normal text-[#A5A5A5] text-left ${thHover}`}>
                    <div className="flex items-center gap-[6px]">
                      <span>#</span>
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
                          {showHiddenRows ? (
                            <Eye size={13} />
                          ) : (
                            <EyeOff size={13} />
                          )}
                          {hiddenRowCount}
                        </button>
                      )}
                    </div>
                  </th>
                  <th className={`relative h-[46px] px-2 text-left font-normal ${thHover}`}>
                    <span className="block truncate">Time Submitted</span>
                    {resizeHandle("time")}
                  </th>
                  <th className={`relative h-[46px] px-2 text-left font-normal ${thHover}`}>
                    <span className="block truncate">Notes</span>
                    {resizeHandle("notes")}
                  </th>
                  <th className={`relative h-[46px] px-2 text-left font-normal ${thHover}`}>
                    <span className="block truncate">Status</span>
                    {resizeHandle("status")}
                  </th>
                  <th className={`relative h-[46px] px-2 text-left font-normal ${thHover}`}>
                    <span className="block truncate">First</span>
                    {resizeHandle("first")}
                  </th>
                  <th className={`relative h-[46px] px-2 text-left font-normal ${thHover}`}>
                    <span className="block truncate">Last</span>
                    {resizeHandle("last")}
                  </th>
                  <th className={`relative h-[46px] px-2 text-left font-normal ${thHover}`}>
                    <span className="block truncate">Preferred</span>
                    {resizeHandle("preferred")}
                  </th>
                  <th className={`relative h-[46px] px-2 text-left font-normal ${thHover}`}>
                    <span className="block truncate">Business</span>
                    {resizeHandle("business")}
                  </th>
                  <th className={`group/th relative h-[46px] px-2 text-left font-normal ${thHover}`}>
                    <div className="flex min-w-0 items-center gap-[6px]">
                      <span className="truncate">Email</span>
                      <button
                        type="button"
                        onClick={copyEmails}
                        aria-label="Copy emails of visible rows"
                        title="Copy emails of visible rows"
                        className="shrink-0 rounded-md p-1 text-black/40 opacity-0 transition-opacity hover:bg-zinc-100 hover:text-zinc-700 focus-visible:opacity-100 group-hover/th:opacity-100"
                      >
                        <Copy size={13} />
                      </button>
                    </div>
                    {resizeHandle("email")}
                  </th>
                  <th className={`relative h-[46px] px-2 text-left font-normal ${thHover}`}>
                    <span className="block truncate">Location</span>
                    {resizeHandle("location")}
                  </th>
                  <th className={`relative h-[46px] px-2 text-left font-normal ${thHover}`}>
                    <span className="block truncate">Konfolio</span>
                    {resizeHandle("konfolio")}
                  </th>

                  {columns.map((c, colIndex) => {
                    if (c.hidden) {
                      return (
                        <th key={c.id} className={`px-0 py-2.5 text-center ${thHover}`}>
                          <button
                            type="button"
                            aria-label={`Show column ${c.label || "divider"}`}
                            title={`Show ${c.label || "divider"}`}
                            onClick={() => toggleColumnHidden(c.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-black/40 hover:bg-zinc-200 hover:text-zinc-800"
                          >
                            <ChevronsLeftRightEllipsis size={14} />
                          </button>
                        </th>
                      );
                    }
                    return (
                      <th
                        key={c.id}
                        className={`group/th relative h-[46px] text-left font-normal ${thHover} ${
                          c.kind === "divider" ? "group px-0" : "px-2"
                        }`}
                      >
                        {c.kind === "divider" ? (
                          <>
                            <div
                              className={`mx-auto h-4 w-px bg-zinc-300 ${
                                c.locked ? "" : "group-hover:invisible"
                              }`}
                            />
                            {!c.locked && (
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
                        ) : (
                          <>
                            <div
                              className={`flex min-w-0 items-center gap-[6px] ${
                                columnMenuOpenId === c.id ? "pr-[26px]" : "group-hover/th:pr-[26px]"
                              }`}
                            >
                              <span className="truncate" title={c.label}>{c.label}</span>
                              {c.locked && (
                                <Lock size={12} aria-label="Locked" className="shrink-0 text-black/40" />
                              )}
                            </div>
                            <button
                              type="button"
                              aria-label={`${c.label} column options`}
                              onClick={() => setColumnMenuOpenId((prev) => (prev === c.id ? null : c.id))}
                              className={`absolute right-[12px] top-1/2 flex -translate-y-1/2 items-center rounded-full p-[2px] transition-opacity hover:bg-black/5 focus-visible:opacity-100 ${
                                columnMenuOpenId === c.id ? "opacity-100" : "opacity-0 group-hover/th:opacity-100"
                              }`}
                            >
                              <ThreeDotsIcon className="h-[18px] w-[18px]" />
                            </button>
                          </>
                        )}

                        {columnMenuOpenId === c.id && (
                          <div
                            ref={columnMenuRef}
                            className="absolute left-0 top-[38px] z-40 w-[190px] rounded-xl border border-zinc-200 bg-white p-1 text-left font-normal shadow-lg"
                          >
                            <button
                              type="button"
                              disabled={c.locked}
                              onClick={() => startRename(c)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                            >
                              <Pencil size={14} className="shrink-0 text-black/40" />
                              Edit Name
                            </button>
                            <button
                              type="button"
                              disabled={c.locked}
                              onClick={() => {
                                toggleColumnHidden(c.id);
                                setColumnMenuOpenId(null);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                            >
                              <EyeOff size={14} className="shrink-0 text-black/40" />
                              Hide
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleColumnLocked(c.id)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50"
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
                              onClick={() => copyColumnValues(c)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                            >
                              <Copy size={14} className="shrink-0 text-black/40" />
                              Copy Fields
                            </button>
                            <button
                              type="button"
                              disabled={c.locked}
                              onClick={() => copyColumn(c.id)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                            >
                              <CopyPlus size={14} className="shrink-0 text-black/40" />
                              Duplicate Column
                            </button>

                            <div className="my-1 border-t border-zinc-100" />

                            <button
                              type="button"
                              disabled={c.locked || colIndex === 0}
                              onClick={() => moveColumn(c.id, -1)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                            >
                              <ArrowLeft size={14} className="shrink-0 text-black/40" />
                              Move Left
                            </button>
                            <button
                              type="button"
                              disabled={c.locked || colIndex === columns.length - 1}
                              onClick={() => moveColumn(c.id, 1)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
                            >
                              <ArrowRight size={14} className="shrink-0 text-black/40" />
                              Move Right
                            </button>
                            <button
                              type="button"
                              onClick={() => addCustomColumn("notes", c.id)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                            >
                              <StickyNote size={14} className="shrink-0 text-black/40" />
                              Add Notes
                            </button>
                            <button
                              type="button"
                              onClick={() => addCustomColumn("dropdown", c.id)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                            >
                              <ListPlus size={14} className="shrink-0 text-black/40" />
                              Add Dropdown
                            </button>
                            <button
                              type="button"
                              onClick={() => addCustomColumn("divider", c.id)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                            >
                              <SeparatorVertical size={14} className="shrink-0 text-black/40" />
                              Add Divider
                            </button>

                            <div className="my-1 border-t border-zinc-100" />

                            <button
                              type="button"
                              onClick={() => deleteColumn(c.id)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-rose-600 hover:bg-rose-50"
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

                  <th className={`sticky right-0 z-30 bg-[#F7F7F7] px-2 py-2.5 text-center ${thHover}`}>
                    <button
                      className="mx-auto flex h-8 w-8 items-center justify-center rounded-full text-[#262626] hover:bg-black/5"
                      aria-label="Add column"
                      onClick={() => setColumnPickerOpen((v) => !v)}
                    >
                      <PlusIcon />
                    </button>

                    {columnPickerOpen && (
                      <div
                        ref={columnPickerRef}
                        className="absolute right-0 top-[44px] z-40 w-[240px] rounded-xl border border-zinc-200 bg-white p-2 text-left font-normal shadow-lg"
                      >
                        <p className="px-2 py-1.5 text-xs text-black/40">
                          Show question as column
                        </p>
                        <div className="max-h-[200px] overflow-y-auto">
                          {addableFields.length === 0 && (
                            <p className="px-2 py-2 text-xs text-black/40">
                              All questions are already columns.
                            </p>
                          )}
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
                        <p className="px-2 py-1.5 text-xs text-black/40">
                          New column
                        </p>
                        <button
                          type="button"
                          onClick={() => addCustomColumn("notes")}
                          className="flex w-full items-center gap-[8px] rounded-lg px-2 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                        >
                          <PlusIcon className="h-[18px] w-[18px]" /> Notes
                        </button>
                        <button
                          type="button"
                          onClick={() => addCustomColumn("dropdown")}
                          className="flex w-full items-center gap-[8px] rounded-lg px-2 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                        >
                          <PlusIcon className="h-[18px] w-[18px]" /> Dropdown
                        </button>
                        <button
                          type="button"
                          onClick={() => addCustomColumn("divider")}
                          className="flex w-full items-center gap-[8px] rounded-lg px-2 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                        >
                          <PlusIcon className="h-[18px] w-[18px]" /> Divider
                        </button>

                        {hiddenColumns.length > 0 && (
                          <>
                            <div className="my-2 border-t border-zinc-100" />
                            <p className="px-2 py-1.5 text-xs text-black/40">
                              Hidden columns
                            </p>
                            <div className="max-h-[160px] overflow-y-auto">
                              {hiddenColumns.map((c) => (
                                <div
                                  key={c.id}
                                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm text-black/40"
                                >
                                  <span className="truncate">
                                    {c.label || "Divider"}
                                  </span>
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
                          </>
                        )}
                      </div>
                    )}
                  </th>
                </tr>
              </thead>

              <tbody className="text-[#262626]">
                {loading && (
                  <tr>
                    <td
                      colSpan={totalColumnCount}
                      className="px-2 py-10 text-black/40"
                    >
                      Loading…
                    </td>
                  </tr>
                )}

                {!loading && visibleApps.length === 0 && (
                  <tr>
                    <td
                      colSpan={totalColumnCount}
                      className="px-2 py-10 text-black/40"
                    >
                      No applications yet.
                    </td>
                  </tr>
                )}

                {visibleApps.map((a, idx) => {
                  const first = a.applicant.firstName ?? "—";
                  const last = a.applicant.lastName ?? "—";

                  const preferredField = fields.find(
  (field) =>
    field.field_key === "preferred_name" ||
    field.label.trim().toLowerCase() === "preferred name",
);

const answers = a.answers ?? {};

const preferredValue =
  preferredField &&
  Object.prototype.hasOwnProperty.call(answers, preferredField.id)
    ? answers[preferredField.id]
    : answers[preferredField?.field_key ?? "preferred_name"];

const preferred = formatAnswer(preferredValue);

                  const business = a.applicant.businessName ?? "—";

                  const notes = a.organizerNotes || "—";

                  const appEmail = getAppEmail(a) ?? "—";

                  const appLocation =
                    a.applicant.location ??
                    (locationKey
                      ? (a.answers?.[locationKey] as string | undefined)
                      : undefined) ??
                    "—";

                  const thumb =
                    a.konfolio.thumbnailUrl ??
                    (a.konfolio as any).thumbnail_url ??
                    null;

                  const applicantBusinessSlug =
                    a.applicant.businessSlug ?? a.applicant.business_slug ?? null;
                  const konfolioPortfolioSlug =
                    a.konfolio.portfolioSlug ?? a.konfolio.portfolio_slug ?? null;
                  const publicKonfolioHref =
                    applicantBusinessSlug && konfolioPortfolioSlug
                      ? `/${applicantBusinessSlug}/${konfolioPortfolioSlug}`
                      : null;

                  const highlightKey = rowHighlights[a.id];
                  const highlight = HIGHLIGHT_COLORS.find(
                    (h) => h.key === highlightKey,
                  );
                  const isHidden = Boolean(hiddenRowIds[a.id]);

                  return (
                    <tr
                      key={a.id}
                      onClick={() => onSelectApplicant(a)}
                      style={highlight ? { backgroundColor: highlight.tint } : undefined}
                      className={`group/row cursor-pointer ${idx % 2 === 0 ? "bg-white" : "bg-[#F7F7F7]"} hover:[background-image:linear-gradient(rgba(0,0,0,0.02),rgba(0,0,0,0.02))] active:[background-image:linear-gradient(rgba(0,0,0,0.04),rgba(0,0,0,0.04))] ${isHidden ? "opacity-50" : ""}`}
                    >
                      <td className="sticky left-0 z-10 bg-inherit px-2 py-2.5 text-black/40 group-hover/row:[background-image:linear-gradient(rgba(0,0,0,0.02),rgba(0,0,0,0.02))] group-active/row:[background-image:linear-gradient(rgba(0,0,0,0.04),rgba(0,0,0,0.04))]">
                        <span className="flex items-center gap-[6px]">
                          {idx + 1}
                          {isHidden && (
                            <EyeOff size={12} aria-label="Hidden row" />
                          )}
                        </span>
                      </td>

                      <td className="px-2 py-2.5 text-black/40 whitespace-nowrap">
                        {formatTimeSubmitted(a.createdAt)}
                      </td>

                      <td className="px-2 py-2.5">
                        <div className={cellClass(notes)}>{notes}</div>
                      </td>

                      <td className="px-2 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <StatusSelect
                          value={a.status}
                          options={statusOptions}
                          onSaveOptions={saveStatusOptions}
                          onChange={(s) => onStatusChange(a.id, s)}
                          disabled={updatingId === a.id}
                          ariaLabel={`Status for row ${idx + 1}`}
                          className="w-[150px] text-[14px]"
                        />
                      </td>

                      <td className="px-2 py-2.5"><div className={cellClass(first)}>{first}</div></td>
                      <td className="px-2 py-2.5"><div className={cellClass(last)}>{last}</div></td>
                      <td className="px-2 py-2.5"><div className={cellClass(preferred)}>{preferred}</div></td>
                      <td className="px-2 py-2.5"><div className={cellClass(business)}>{business}</div></td>
                      <td className="px-2 py-2.5"><div className={cellClass(String(appEmail))}>{String(appEmail)}</div></td>
                      <td className="px-2 py-2.5"><div className={cellClass(String(appLocation))}>{String(appLocation)}</div></td>

                      <td
                        className="px-2 py-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {publicKonfolioHref ? (
                          <Link
                            href={publicKonfolioHref}
                            className="inline-flex"
                            aria-label="Open applicant konfolio"
                          >
                            <div className="h-12 w-12 rounded-lg bg-zinc-200 overflow-hidden shadow-sm">
                              {thumb ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={thumb}
                                  alt=""
                                  className="h-full w-full object-cover"
                                  onError={(e) => {
                                    (
                                      e.currentTarget as HTMLImageElement
                                    ).style.display = "none";
                                  }}
                                />
                              ) : (
                                <div className="h-full w-full grid place-items-center text-[11px] text-black/40">
                                  —
                                </div>
                              )}
                            </div>
                          </Link>
                        ) : (
                          <div className="h-12 w-12 rounded-lg bg-zinc-200 overflow-hidden shadow-sm grid place-items-center text-[11px] text-black/40">
                            —
                          </div>
                        )}
                      </td>

                      {columns.map((c) => c.hidden ? (
                        <td key={c.id} className="px-0 py-2.5" />
                      ) : (
                        <td
                          key={c.id}
                          className="px-2 py-2.5"
                          onClick={
                            c.kind === "notes" || c.kind === "dropdown"
                              ? (e) => e.stopPropagation()
                              : undefined
                          }
                        >
                          {c.kind === "field" && (() => {
                            const value = formatAnswer(a.answers?.[c.fieldKey as string]);
                            return <div className={cellClass(value)}>{value}</div>;
                          })()}

                          {c.kind === "notes" && (
                            <input
                              type="text"
                              value={customValues[c.id]?.[a.id] ?? ""}
                              disabled={c.locked}
                              onChange={(e) =>
                                setCustomValue(c.id, a.id, e.target.value)
                              }
                              placeholder="—"
                              className="w-full bg-transparent text-[14px] text-zinc-700 outline-none disabled:opacity-60"
                            />
                          )}

                          {c.kind === "dropdown" && (
                            <select
                              value={customValues[c.id]?.[a.id] ?? ""}
                              disabled={c.locked}
                              onChange={(e) =>
                                setCustomValue(c.id, a.id, e.target.value)
                              }
                              className="w-full bg-transparent text-[14px] text-zinc-700 outline-none disabled:opacity-60"
                            >
                              <option value="">—</option>
                              {(c.options ?? []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          )}

                          {c.kind === "divider" && (
                            <div className="mx-auto h-full w-px bg-zinc-200" />
                          )}
                        </td>
                      ))}

                      <td
                        className={`sticky right-0 bg-inherit px-2 py-2.5 text-right group-hover/row:[background-image:linear-gradient(rgba(0,0,0,0.02),rgba(0,0,0,0.02))] group-active/row:[background-image:linear-gradient(rgba(0,0,0,0.04),rgba(0,0,0,0.04))] ${
                          rowMenuOpenId === a.id ? "z-30" : "z-10"
                        }`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          className="mx-auto flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5"
                          aria-label="More actions"
                          onClick={() => {
                            setHighlightSubmenuOpen(false);
                            setRowMenuOpenId((prev) => (prev === a.id ? null : a.id));
                          }}
                        >
                          <ThreeDotsIcon />
                        </button>

                        {rowMenuOpenId === a.id && (
                          <div
                            ref={rowMenuRef}
                            className="absolute right-2 top-[44px] z-40 w-[200px] rounded-xl border border-zinc-200 bg-white p-1 text-left shadow-lg"
                          >
                            {publicKonfolioHref ? (
                              <Link
                                href={publicKonfolioHref}
                                target="_blank"
                                onClick={() => setRowMenuOpenId(null)}
                                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
                              >
                                <ExternalLink size={14} className="shrink-0 text-black/40" />
                                Open portfolio
                              </Link>
                            ) : (
                              <span className="flex items-center gap-2 px-3 py-2 text-sm text-black/40">
                                <ExternalLink size={14} className="shrink-0" />
                                Open portfolio
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setHighlightSubmenuOpen((v) => !v)
                              }
                              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                            >
                              <span className="flex items-center gap-2">
                                <Highlighter size={14} className="shrink-0 text-black/40" />
                                Highlight
                              </span>
                              <span className="text-black/40">
                                {highlightSubmenuOpen ? "︿" : "﹀"}
                              </span>
                            </button>
                            {highlightSubmenuOpen && (
                              <div className="pb-1">
                                {HIGHLIGHT_COLORS.map((h) => (
                                  <button
                                    key={h.key}
                                    type="button"
                                    onClick={() => {
                                      setRowHighlight(a.id, h.key);
                                      setRowMenuOpenId(null);
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 pl-6 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                                  >
                                    <span
                                      className="h-3 w-3 rounded-full border border-black/5"
                                      style={{ backgroundColor: h.swatch }}
                                    />
                                    {h.label}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRowHighlight(a.id, null);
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
                                setRowHidden(a.id, !isHidden);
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
                            </button>

                            <div className="my-1 border-t border-zinc-100" />

                            <button
                              type="button"
                              onClick={() => handleDelete(a.id)}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 size={14} className="shrink-0" />
                              Delete application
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
