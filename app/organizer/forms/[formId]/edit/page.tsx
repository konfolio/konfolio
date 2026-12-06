"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Plus, Redo2, Trash2, Undo2 } from "lucide-react";
import { stripHtml } from "@/components/forms/RichText";

import Navbar from "@/components/Navbar";
import TagPicker from "@/components/TagPicker";
import EditableField from "@/components/EditableField";
import { isFullWidth, MEDIA_TYPE } from "@/components/FieldRenderer";
import { AddFieldMenu, CommonQuestionsProvider, IconButton, type AddChoice } from "@/components/forms/FieldMenus";
import Image from "next/image";
import PublishFormModal from "@/components/modals/PublishFormModal";
import SetLimitModal from "@/components/modals/SetLimitModal";
import { MERCH_COMMON_DEFAULTS } from "@/lib/merchCategories";
import {
  DEFAULT_GROUPS,
  PROTECTED_FIELD_KEYS,
  blockKey,
  buildCommonQuestion,
  conditionKey,
  createDefaultFields,
  makeField,
  missingCommonQuestions,
  normalizeType,
  restoreMissingParents,
  runsBy,
  uniqueKeyFactory,
  withDependents,
  type Field,
} from "@/lib/formFieldPresets";
import EventCalendar from "@/components/forms/EventCalendar";
import { formatEventDateRange } from "@/lib/eventDates";

import { PageTabs, removePage, swapPages } from "@/components/forms/FormBuilderParts";

const reindex = (list: Field[]) => list.map((f, i) => (f.sortOrder === i ? f : { ...f, sortOrder: i }));

/** Blocks across the whole form; a block never spans pages */
const toBlocks = (list: Field[]) => runsBy(list, (f) => `${f.page ?? 1}|${blockKey(f)}`);

/** Fills in page, default groups, and merch options for older forms */
function withBackfills(raw: any[]): Field[] {
  return restoreMissingParents(
    raw.map((f) => {
      let next: Field = { ...f, page: f.page ?? 1 };
      if (!next.group && next.field_key && DEFAULT_GROUPS[next.field_key]) {
        next = { ...next, group: DEFAULT_GROUPS[next.field_key] };
      }
      const isMerch =
        next.field_key === "merchandise" ||
        (typeof next.label === "string" && next.label.trim().toLowerCase() === "your merchandise");
      if (isMerch && (!Array.isArray(next.options) || next.options.length === 0)) {
        next = { ...next, options: [...MERCH_COMMON_DEFAULTS] };
      }
      // Older forms saved merch as full width; let it follow the normal dropdown rule
      if (isMerch && next.width === "full") {
        next = { ...next, width: undefined };
      }
      return next;
    }),
  );
}

/* ---------- History (undo / redo) ---------- */
const MAX_HISTORY = 100;
/** Typing in the same box within this window counts as one undo step */
const COALESCE_MS = 1000;
const TEXT_KEYS = new Set(["label", "placeholder", "options"]);

/** Text boxes keep their own native undo while focused */
const isTextEntry = (el: EventTarget | null) => {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el.tagName === "TEXTAREA") return true;
  return (
    el.tagName === "INPUT" &&
    !["checkbox", "radio", "button", "submit", "file", "range", "color"].includes((el as HTMLInputElement).type)
  );
};

/* ---------- Follow-ups ---------- */
/** Types whose single answer can trigger follow-up questions */
const CONDITIONAL_TYPES = new Set(["radio", "dropdown"]);

const toFieldKey = (label: string) =>
  label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "question";

const conditionDomId = (fieldKey: string, value: string) => `cond-${fieldKey}-${encodeURIComponent(value)}`;

/** Follow-ups that hang off `parent`, optionally only for some answers */
const childrenOf = (list: Field[], parent: Field, values?: Set<string>) =>
  parent.field_key
    ? list.filter(
        (f) => f.conditional?.fieldKey === parent.field_key && (!values || values.has(f.conditional.value)),
      )
    : [];

/* ---------- Pieces ---------- */
function PageNavigator({
  pageCount,
  activePage,
  menuSide,
  deleteBlocker,
  onSelect,
  onAdd,
  onMovePage,
  onDeletePage,
}: {
  pageCount: number;
  activePage: number;
  /** Which side of the page numbers the hover menu opens on */
  menuSide: "top" | "bottom";
  deleteBlocker: (page: number) => string | null;
  onSelect: (page: number) => void;
  onAdd: () => void;
  onMovePage: (page: number, dir: -1 | 1) => void;
  onDeletePage: (page: number) => void;
}) {
  return (
    <nav
      aria-label="Form pages"
      className="flex items-center justify-center gap-[30px] py-[16px] font-inter text-[15px] text-[#262626]"
    >
      <button
        type="button"
        aria-label="Previous page"
        disabled={activePage <= 1}
        onClick={() => onSelect(activePage - 1)}
        className="mr-[30px] cursor-pointer disabled:cursor-default disabled:text-[#D3D3D3]"
      >
        <ChevronLeft className="h-5 w-5" strokeWidth={1.5} />
      </button>
      <span>Pages</span>
      <PageTabs
        pageCount={pageCount}
        activePage={activePage}
        menuSide={menuSide}
        deleteBlocker={deleteBlocker}
        onSelect={onSelect}
        onMove={onMovePage}
        onDelete={onDeletePage}
      />
      <button
        type="button"
        aria-label="Add page"
        onClick={onAdd}
        className="cursor-pointer text-[#A5A5A5] hover:text-[#262626]"
      >
        <Plus className="h-5 w-5" strokeWidth={1.5} />
      </button>
      <button
        type="button"
        aria-label="Next page"
        disabled={activePage >= pageCount}
        onClick={() => onSelect(activePage + 1)}
        className="ml-[30px] cursor-pointer disabled:cursor-default disabled:text-[#D3D3D3]"
      >
        <ChevronRight className="h-5 w-5" strokeWidth={1.5} />
      </button>
    </nav>
  );
}

function ConditionalSection({
  id,
  value,
  canRemove,
  onRemove,
  children,
}: {
  id: string;
  value: string;
  canRemove: boolean;
  onRemove: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section id={id} className="scroll-mt-[120px] rounded-[15px] bg-white px-[25px] py-[20px]">
      <div className="flex items-center justify-between gap-[12px]">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex cursor-pointer items-center gap-[12px] font-inter text-[15px] text-[#262626]"
        >
          <ChevronDown
            aria-hidden="true"
            className={`h-[18px] w-[18px] transition-transform ${open ? "rotate-180" : ""}`}
            strokeWidth={1.5}
          />
          If “{value}”
        </button>
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="flex cursor-pointer items-center gap-[6px] font-inter text-[13px] text-[#A5A5A5] transition-colors hover:text-[#FF4603]"
          >
            <Trash2 aria-hidden="true" className="h-[15px] w-[15px]" strokeWidth={1.5} />
            Remove condition
          </button>
        )}
      </div>
      {open && <div className="mt-[30px] flex flex-col">{children}</div>}
    </section>
  );
}

/** Space between blocks; on hover shows "– – – + – – –" that opens the add menu */
function InsertGap({ className, onAdd }: { className: string; onAdd: (choice: AddChoice) => void }) {
  return (
    <div className={`group/gap relative flex items-center ${className}`}>
      <div className="flex w-full items-center gap-[12px] opacity-0 transition-opacity focus-within:opacity-100 group-hover/gap:opacity-100 has-[[aria-expanded=true]]:opacity-100">
        <span aria-hidden="true" className="flex-1 border-t border-dashed border-[#d3d3d3]" />
        <AddFieldMenu onSelect={onAdd} label="Add section here" align="center" />
        <span aria-hidden="true" className="flex-1 border-t border-dashed border-[#d3d3d3]" />
      </div>
    </div>
  );
}

function BlockRail({
  noun,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onDelete,
  onAdd,
}: {
  noun: "question" | "group";
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
  onAdd: (choice: AddChoice) => void;
}) {
  const icon = "h-[20px] w-[20px]";
  return (
    // Outer padding bridges the gap, so hover isn't lost on the way to the rail
    <div className="absolute left-full top-0 h-full pl-[64px] opacity-0 transition-opacity focus-within:opacity-100 group-hover/block:opacity-100 has-[[aria-expanded=true]]:opacity-100">
      <div className="flex h-full flex-col items-center justify-between border-l border-[#A5A5A5] pl-[20px]">
        <IconButton label={`Move ${noun} up`} disabled={!canMoveUp} onClick={onMoveUp}>
          <ChevronUp className={icon} strokeWidth={1.5} />
        </IconButton>
        <AddFieldMenu onSelect={onAdd} label={`Add to this ${noun}`} exclude={["divider"]} />
        <IconButton label={`Delete ${noun}`} onClick={onDelete}>
          <Trash2 className={icon} strokeWidth={1.5} />
        </IconButton>
        <IconButton label={`Move ${noun} down`} disabled={!canMoveDown} onClick={onMoveDown}>
          <ChevronDown className={icon} strokeWidth={1.5} />
        </IconButton>
      </div>
    </div>
  );
}

/** Grows a textarea to fit its content */
const autoGrow = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
};

/* ---------- Page ---------- */
function prettyStatus(status?: string | null) {
  if (!status) return "Draft";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function statusDotColor(status?: string | null) {
  switch (status) {
    case "receiving":
      return "bg-[#14B814]";
    case "closed":
      return "bg-rose-500";
    default:
      return "bg-zinc-400";
  }
}

export default function EditOrganizerFormPage() {
  const params = useParams();
  const formId = params.formId as string;

  const saveQueue = useRef<Promise<Response | null>>(Promise.resolve(null));
  const previewInFlight = useRef(false);

  const fieldsRef = useRef<Field[]>([]);
  const history = useRef({ past: [] as Field[][], future: [] as Field[][], lastKey: null as string | null, lastAt: 0 });
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const enqueueSave = (updates: Record<string, unknown>) => {
    const request = saveQueue.current
      .catch(() => null)
      .then(() =>
        fetch(`/api/forms/${formId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updates),
        }),
      );
    saveQueue.current = request;
    return request;
  };

  const [openingPreview, setOpeningPreview] = useState(false);
  const [activePage, setActivePage] = useState(1);
  const [appCount, setAppCount] = useState(0);
  const [setLimitOpen, setSetLimitOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [formData, setFormData] = useState<any>(null);
  const [fields, setFields] = useState<Field[]>([]);
  const [saving, setSaving] = useState(false);

  const [tags, setTags] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [editingDescription, setEditingDescription] = useState(false);
  const [eventDateStart, setEventDateStart] = useState("");
  const [eventDateEnd, setEventDateEnd] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceText, setRecurrenceText] = useState("");
  const [eventDateText, setEventDateText] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const dateRowRef = useRef<HTMLDivElement>(null);
  const [eventAddress, setEventAddress] = useState("");
  const [editingEventAddress, setEditingEventAddress] = useState(false);
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Empty pages only live in this session; pages with fields come from the data
  const pageCount = Math.max(1, ...fields.map((f) => f.page ?? 1));

  useEffect(() => {
    if (activePage > pageCount) setActivePage(pageCount);
  }, [activePage, pageCount]);

  /** Premade questions that were deleted from the form */
  const missingPresets = useMemo(() => missingCommonQuestions(fields), [fields]);

  /** Uploads an organizer image/file and returns its public URL */
  const uploadMedia = async (file: File) => {
    const { supabase } = await import("@/lib/supabase/browser");
    const ext = (file.name.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    const path = `form-media/${formId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("konfolio-images").upload(path, file, { upsert: false });
    if (error) throw error;
    return supabase.storage.from("konfolio-images").getPublicUrl(path).data.publicUrl;
  };

  useEffect(() => {
    if (!formId) return;
    const fetchForm = async () => {
      const [formRes, appsRes] = await Promise.all([
        fetch(`/api/forms/${formId}`),
        fetch(`/api/forms/${formId}/applications`),
      ]);

      const formJson = await formRes.json().catch(() => null);
      if (!formRes.ok || !formJson?.form) return;
      const form = formJson.form;

      setFormData(form);
      setTags(form.tags ?? []);
      setDescription(form.description ?? "");
      const rec = Boolean(form.is_recurring ?? form.isRecurring);
      const recText = form.recurrence_text ?? form.recurrenceText ?? "";
      setEventDateStart(form.event_date_start ?? "");
      setEventDateEnd(form.event_date_end ?? "");
      setIsRecurring(rec);
      setRecurrenceText(recText);
      setEventDateText(
        rec ? recText : form.event_date_start ? formatEventDateRange(form.event_date_start, form.event_date_end) : "",
      );
      setEventAddress(form.event_address ?? "");
      setCoverImageUrl(form.cover_image_url ?? null);

      if (appsRes.ok) {
        const appsJson = await appsRes.json().catch(() => null);
        setAppCount(Array.isArray(appsJson?.applications) ? appsJson.applications.length : 0);
      }

      const loaded =
        Array.isArray(form.fields) && form.fields.length > 0 ? withBackfills(form.fields) : createDefaultFields();
      fieldsRef.current = loaded;
      history.current = { past: [], future: [], lastKey: null, lastAt: 0 };
      syncHistory();
      setFields(loaded);
      await enqueueSave({ fields: loaded });
    };
    fetchForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId]);

  /* ---------- Saving ---------- */
  const saveFormMeta = async (updates: Record<string, any>) => {
    await enqueueSave(updates);
  };

  const saveFields = async (updatedFields: Field[]) => {
    setSaving(true);
    try {
      await enqueueSave({ fields: updatedFields });
    } finally {
      setSaving(false);
    }
  };

  /** Typed text becomes recurring text; empty clears the date */
  const commitDateText = () => {
    const text = eventDateText.trim();
    const savedText = isRecurring
      ? recurrenceText
      : eventDateStart
        ? formatEventDateRange(eventDateStart, eventDateEnd)
        : "";
    if (text === savedText) return;

    if (!text) {
      setIsRecurring(false);
      setRecurrenceText("");
      setEventDateStart("");
      setEventDateEnd("");
      setEventDateText("");
      saveFormMeta({ is_recurring: false, recurrence_text: "", event_date_start: null, event_date_end: null });
      return;
    }

    setIsRecurring(true);
    setEventDateStart("");
    setEventDateEnd("");
    setRecurrenceText(text);
    setEventDateText(text);
    saveFormMeta({ is_recurring: true, recurrence_text: text, event_date_start: null, event_date_end: null });
  };

  /** Calendar picks replace any typed text */
  const pickDates = (start: string, end: string, complete: boolean) => {
    setEventDateStart(start);
    setEventDateEnd(end);
    setIsRecurring(false);
    setRecurrenceText("");
    setEventDateText(formatEventDateRange(start, end));
    saveFormMeta({ event_date_start: start, event_date_end: end, is_recurring: false, recurrence_text: "" });
    if (complete) setCalendarOpen(false);
  };

  // Close the calendar on outside click or Escape
  useEffect(() => {
    if (!calendarOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!dateRowRef.current?.contains(e.target as Node)) setCalendarOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCalendarOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [calendarOpen]);

  const syncHistory = () => {
  setCanUndo(history.current.past.length > 0);
  setCanRedo(history.current.future.length > 0);
  };

  /** Sets fields, keeps the ref in step, and saves */
  const applyFields = (list: Field[]) => {
    fieldsRef.current = list;
    setFields(list);
    saveFields(list);
    syncHistory();
  };

  /** Applies a change, records it for undo, renumbers sortOrder, and saves */
  const commitFields = (update: (prev: Field[]) => Field[], coalesceKey?: string) => {
    const prev = fieldsRef.current;
    const updated = update(prev);
    if (updated === prev) return; // no-op (e.g. a move at the edge)

    const h = history.current;
    const now = Date.now();
    const merge = Boolean(coalesceKey) && coalesceKey === h.lastKey && now - h.lastAt < COALESCE_MS;
    if (!merge) {
      h.past.push(prev);
      if (h.past.length > MAX_HISTORY) h.past.shift();
    }
    h.future = [];
    h.lastKey = coalesceKey ?? null;
    h.lastAt = now;

    applyFields(reindex(updated));
  };

  const undo = () => {
    const h = history.current;
    const prev = h.past.pop();
    if (!prev) return;
    h.future.push(fieldsRef.current);
    h.lastKey = null;
    applyFields(prev);
  };

  const redo = () => {
    const h = history.current;
    const next = h.future.pop();
    if (!next) return;
    h.past.push(fieldsRef.current);
    h.lastKey = null;
    applyFields(next);
  };

  // Latest handlers for the global key listener
  const shortcuts = useRef({ undo, redo, blocked: false });
  shortcuts.current = { undo, redo, blocked: setLimitOpen || publishOpen };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      const isUndo = key === "z" && !e.shiftKey;
      const isRedo = (key === "z" && e.shiftKey) || (key === "y" && !e.shiftKey);
      if (!isUndo && !isRedo) return;
      if (shortcuts.current.blocked || isTextEntry(e.target)) return;
      e.preventDefault();
      if (isUndo) shortcuts.current.undo();
      else shortcuts.current.redo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ---------- Field operations ---------- */
  const updateField = (id: string, updates: Partial<Field>) => {
    const current = fieldsRef.current.find((f) => f.id === id);
    if (!current) return;

    // Follow-ups this change would leave behind, and options that were renamed
    let orphanIds: string[] = [];
    const renames = new Map<string, string>();
    if (updates.type && !CONDITIONAL_TYPES.has(normalizeType(updates.type))) {
      orphanIds = childrenOf(fieldsRef.current, current).map((f) => f.id);
    } else if (updates.options) {
      const before = current.options ?? [];
      const after = updates.options;
      if (after.length === before.length) {
        before.forEach((o, i) => {
          if (o !== after[i]) renames.set(o, after[i]);
        });
      } else if (after.length < before.length) {
        const removed = new Set(before.filter((o) => !after.includes(o)));
        orphanIds = childrenOf(fieldsRef.current, current, removed).map((f) => f.id);
      }
    }

    if (orphanIds.length && !window.confirm("This also deletes the follow-up questions for that answer. Continue?")) {
      return;
    }

    const keys = Object.keys(updates);
    // Text edits to the same field merge into one undo step
    const coalesceKey =
      !orphanIds.length && keys.every((k) => TEXT_KEYS.has(k)) ? `update:${id}:${keys.sort().join(",")}` : undefined;

    commitFields((prev) => {
      const remove = orphanIds.length ? new Set(withDependents(prev, orphanIds)) : null;
      return prev
        .filter((f) => !remove?.has(f.id))
        .map((f) => {
          if (f.id === id) return { ...f, ...updates };
          // Renamed option: its follow-ups follow the new text
          if (
            renames.size &&
            current.field_key &&
            f.conditional?.fieldKey === current.field_key &&
            renames.has(f.conditional.value)
          ) {
            return { ...f, conditional: { ...f.conditional, value: renames.get(f.conditional.value)! } };
          }
          return f;
        });
    }, coalesceKey);
  };

  /** Deletes fields plus anything that only shows because of them */
  const deleteFields = (ids: string[]) => {
    const total = withDependents(fieldsRef.current, ids).length;
    if (
      total > ids.length &&
      !window.confirm("This also deletes the questions that only show for this answer. Delete them?")
    ) {
      return;
    }
    commitFields((prev) => {
      const remove = new Set(withDependents(prev, ids));
      return prev.filter((f) => !remove.has(f.id));
    });
  };
  const duplicateField = (id: string) =>
    commitFields((prev) => {
      const i = prev.findIndex((f) => f.id === id);
      if (i === -1) return prev;
      const source = prev[i];
      const copy: Field = {
        ...source,
        id: crypto.randomUUID(),
        field_key: uniqueKeyFactory(prev)(`${source.field_key || "custom"}_copy`),
        options: [...(source.options ?? [])],
      };
      return [...prev.slice(0, i + 1), copy, ...prev.slice(i + 1)];
    });

  /**
   * Inserts after `afterId`, or at the end of the active page when null.
   * `sameGroup`: new fields join the anchor's group (one is created if the anchor has none).
   */
  const insertFields = (
    afterId: string | null,
    choice: AddChoice,
    { sameGroup = false, keepCondition = true } = {},
  ) =>
    commitFields((prev) => {
      const i = afterId ? prev.findIndex((f) => f.id === afterId) : -1;
      const anchor = i >= 0 ? prev[i] : undefined;
      const page = anchor?.page ?? activePage;
      const uniqueKey = uniqueKeyFactory(prev);

      const newField = (type: string): Field =>
        type === MEDIA_TYPE
          ? {
              ...makeField("plain_text", page),
              type: MEDIA_TYPE as Field["type"],
              label: "",
              placeholder: "",
              required: false,
            }
          : makeField(type, page);

      let created =
        choice.kind === "type" ? [newField(choice.type)] : buildCommonQuestion(choice.id, { page, uniqueKey });

      // Stay inside the anchor's "If …" section
      if (keepCondition && anchor?.conditional) {
        created = created.map((f) => ({ ...f, conditional: f.conditional ?? anchor.conditional }));
      }

      // Join the anchor's group so the new question sits next to it
      let base = prev;
      if (sameGroup && anchor) {
        const group = anchor.group || `group_${crypto.randomUUID().slice(0, 8)}`;
        created = created.map((f) => ({ ...f, group }));
        if (!anchor.group) base = prev.map((f) => (f.id === anchor.id ? { ...f, group } : f));
      }

      const at = i >= 0 ? i + 1 : prev.reduce((last, f, idx) => ((f.page ?? 1) <= page ? idx + 1 : last), 0);
      return [...base.slice(0, at), ...created, ...base.slice(at)];
    });

    const moveBlock = (firstId: string, dir: -1 | 1) =>
      commitFields((prev) => {
        const blocks = toBlocks(prev);
        const from = blocks.findIndex((b) => b.items.some((f) => f.id === firstId));
        const to = from + dir;
        if (from === -1 || to < 0 || to >= blocks.length) return prev;
        if ((blocks[to].items[0].page ?? 1) !== (blocks[from].items[0].page ?? 1)) return prev;
        [blocks[from], blocks[to]] = [blocks[to], blocks[from]];
        return blocks.flatMap((b) => b.items);
      });

    /** Swaps a field with its neighbour inside the same block (left = -1, right = 1) */
    const moveField = (id: string, dir: -1 | 1) =>
      commitFields((prev) => {
        const blocks = toBlocks(prev);
        const block = blocks.find((b) => b.items.some((f) => f.id === id));
        if (!block) return prev;
        const from = block.items.findIndex((f) => f.id === id);
        const to = from + dir;
        if (to < 0 || to >= block.items.length) return prev;
        [block.items[from], block.items[to]] = [block.items[to], block.items[from]];
        return blocks.flatMap((b) => b.items);
      });

    /** Follow-up count per option for a question */
    const followUpCounts = (field: Field) => {
      const counts: Record<string, number> = {};
      if (!field.field_key) return counts;
      for (const f of fields) {
        if (f.conditional?.fieldKey === field.field_key) {
          counts[f.conditional.value] = (counts[f.conditional.value] ?? 0) + 1;
        }
      }
      return counts;
    };

    /** Adds a follow-up for one answer, or jumps to the existing card */
    const addFollowUp = (parentId: string, option: string) => {
      const list = fieldsRef.current;
      const parent = list.find((f) => f.id === parentId);
      if (!parent || !option.trim()) return;

      if (parent.field_key && childrenOf(list, parent, new Set([option])).length > 0) {
        document
          .getElementById(conditionDomId(parent.field_key, option))
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

    commitFields((prev) => {
      const i = prev.findIndex((f) => f.id === parentId);
      if (i === -1) return prev;

      // Conditions point at field_key, so make sure the question has one
      let base = prev;
      let key = prev[i].field_key;
      if (!key) {
        key = uniqueKeyFactory(prev)(toFieldKey(stripHtml(prev[i].label)));
        base = prev.map((f) => (f.id === parentId ? { ...f, field_key: key } : f));
      }

      const child: Field = {
        ...makeField("short_text", prev[i].page ?? 1),
        label: "Follow-up question",
        conditional: { fieldKey: key, value: option },
      };

      // After the question's block and any follow-ups it already has
      const block = toBlocks(base).find((b) => b.items.some((f) => f.id === parentId))!;
      let at = base.indexOf(block.items[block.items.length - 1]) + 1;
      const family = new Set(withDependents(base, [parentId]));
      while (at < base.length && family.has(base[at].id)) at++;

      return [...base.slice(0, at), child, ...base.slice(at)];
    });
  };

  /** Deletes a whole "If …" card */
  const removeCondition = (ids: string[]) => {
    const total = withDependents(fieldsRef.current, ids).length;
    if (!window.confirm(`Remove this condition and its ${total} question${total === 1 ? "" : "s"}?`)) return;
    commitFields((prev) => {
      const remove = new Set(withDependents(prev, ids));
      return prev.filter((f) => !remove.has(f.id));
    });
  };

  /** Adds a page that starts with one free-response question */
  const addPage = () => {
    const page = pageCount + 1;
    commitFields((prev) => [...prev, makeField("short_text", page)]);
    setActivePage(page);
  };

  /** Why a page can't be deleted, or null */
  const pageDeleteBlocker = (page: number) => {
    if (pageCount <= 1) return "A form needs at least one page";
    if (fields.some((f) => (f.page ?? 1) === page && PROTECTED_FIELD_KEYS.includes(f.field_key))) {
      return "This page has required questions";
    }
    return null;
  };

  /** Swaps a page with its neighbour */
  const movePage = (page: number, dir: -1 | 1) => {
    const target = page + dir;
    if (target < 1 || target > pageCount) return;
    commitFields((prev) => swapPages(prev, page, target));
    // Keep showing the same content
    setActivePage((p) => (p === page ? target : p === target ? page : p));
  };

  /** Deletes a page and its questions (plus follow-ups that depend on them); later pages shift down */
  const deletePage = (page: number) => {
    if (pageDeleteBlocker(page)) return;
    const list = fieldsRef.current;
    const ids = list.filter((f) => (f.page ?? 1) === page).map((f) => f.id);
    const total = withDependents(list, ids).length;
    if (!window.confirm(`Delete page ${page} and its ${total} question${total === 1 ? "" : "s"}?`)) return;
    commitFields((prev) => removePage(prev, page, new Set(withDependents(prev, ids))));
    setActivePage((p) => (p >= page ? Math.max(1, p - 1) : p));
  };

    /* ---------- Form actions ---------- */
    const handlePreview = async () => {
      if (!formData || uploadingImage || previewInFlight.current) return;
      const previewTab = window.open("", "_blank");
      if (!previewTab) {
        alert("Please allow pop-ups to open the form preview.");
        return;
      }
      previewTab.opener = null;
      previewInFlight.current = true;
      setOpeningPreview(true);
      try {
        const res = await enqueueSave({
          fields,
          tags,
          description,
          event_date_start: isRecurring ? null : eventDateStart || null,
          event_date_end: isRecurring ? null : eventDateEnd || null,
          is_recurring: isRecurring,
          recurrence_text: recurrenceText,
          event_address: eventAddress,
          cover_image_url: coverImageUrl,
        });
        if (!res.ok) throw new Error("Could not save the latest form changes.");
        previewTab.location.replace(`/organizer/forms/${formId}/preview`);
      } catch (error) {
        previewTab.close();
        alert(error instanceof Error ? error.message : "Unable to open the form preview.");
      } finally {
        previewInFlight.current = false;
        setOpeningPreview(false);
      }
    };

    const handlePublish = async () => {
      setPublishing(true);
      try {
        const res = await fetch(`/api/forms/${formId}/publish`, { method: "POST" });
        const json = await res.json();
        if (res.ok) {
          setPublicUrl(json.publicUrl);
          setPublishOpen(true);
        } else {
          console.error("Publish failed:", json.error);
        }
      } finally {
        setPublishing(false);
      }
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setUploadingImage(true);
      try {
        const { supabase } = await import("@/lib/supabase/browser");
        const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
        const path = `form-covers/${formId}/cover.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("konfolio-images")
          .upload(path, file, { upsert: true });
        if (uploadErr) throw uploadErr;
        const { data } = supabase.storage.from("konfolio-images").getPublicUrl(path);
        const url = `${data.publicUrl}?v=${Date.now()}`;
        setCoverImageUrl(url);
        await saveFormMeta({ cover_image_url: url });
      } catch (err) {
        console.error("Image upload failed:", err);
      } finally {
        setUploadingImage(false);
      }
    };

    /* ---------- Rendering fields ---------- */
    const pageFields = fields.filter((f) => (f.page ?? 1) === activePage);
    const pageBlockIds = toBlocks(pageFields).map((b) => b.items[0].id);

    const renderBlock = (block: Field[]) => {
      const first = block[0];
      const index = pageBlockIds.indexOf(first.id);
      const isDivider = block.length === 1 && first.type === "divider";

      return (
        // Blocks (except dividers) get the rail; short blocks sit centred against it
        <div
          key={first.id}
          className={`group/block relative flex flex-col justify-center ${isDivider ? "" : "min-h-[130px]"}`}
        >
          <div className="grid grid-cols-1 gap-x-[60px] gap-y-[20px] md:grid-cols-2">
            {block.map((field, i) => (
              <div key={field.id} className={isFullWidth(field) ? "md:col-span-2" : undefined}>
                <EditableField
                  field={field}
                  canMoveLeft={i > 0}
                  canMoveRight={i < block.length - 1}
                  onChange={(updates) => updateField(field.id, updates)}
                  onDelete={() => deleteFields([field.id])}
                  onDuplicate={() => duplicateField(field.id)}
                  onAdd={(choice) => insertFields(field.id, choice, { sameGroup: field.type !== "divider" })}
                  onMoveLeft={() => moveField(field.id, -1)}
                  onMoveRight={() => moveField(field.id, 1)}
                  followUps={followUpCounts(field)}
                  onFollowUp={
                    CONDITIONAL_TYPES.has(normalizeType(field.type)) ? (option) => addFollowUp(field.id, option) : undefined
                  }
                  onUploadMedia={uploadMedia}
                />
              </div>
            ))}
          </div>

          {!isDivider && (
            <BlockRail
              noun={block.length > 1 ? "group" : "question"}
              canMoveUp={index > 0}
              canMoveDown={index !== -1 && index < pageBlockIds.length - 1}
              onMoveUp={() => moveBlock(first.id, -1)}
              onMoveDown={() => moveBlock(first.id, 1)}
              onDelete={() => deleteFields(block.map((f) => f.id))}
              onAdd={(choice) =>
                insertFields(block[block.length - 1].id, choice, { sameGroup: choice.kind === "type" })
              }
            />
          )}
        </div>
      );
    };

  type RenderNode = { key: string; afterId: string; el: ReactNode };


  const blockNodes = (list: Field[]): RenderNode[] =>
    toBlocks(list).map((b) => ({
      key: b.items[0].id,
      afterId: b.items[b.items.length - 1].id,
      el: renderBlock(b.items),
    }));

  /** Nodes with an insert line between each pair */
  const withGaps = (nodes: RenderNode[], gapClass: string, keepCondition: boolean) =>
    nodes.map((n, i) => (
      <Fragment key={n.key}>
        {n.el}
        {i < nodes.length - 1 && (
          <InsertGap className={gapClass} onAdd={(choice) => insertFields(n.afterId, choice, { keepCondition })} />
        )}
      </Fragment>
    ));

  const topNodes: RenderNode[] = runsBy(pageFields, conditionKey).flatMap((run) => {
    if (run.key === "always") return blockNodes(run.items);
    const cond = run.items[0].conditional!;
    const last = run.items[run.items.length - 1];
    return [
      {
        key: `${run.key}-${run.items[0].id}`,
        afterId: last.id,
        el: (
          <ConditionalSection
            id={conditionDomId(cond.fieldKey, cond.value)}
            value={cond.value}
            canRemove={!run.items.some((f) => PROTECTED_FIELD_KEYS.includes(f.field_key))}
            onRemove={() => removeCondition(run.items.map((f) => f.id))}
          >
            {withGaps(blockNodes(run.items), "h-[50px]", true)}
          </ConditionalSection>
        ),
      },
    ];
  });
    
    const renderNavigator = (menuSide: "top" | "bottom") => (
    <PageNavigator
      pageCount={pageCount}
      activePage={activePage}
      menuSide={menuSide}
      deleteBlocker={pageDeleteBlocker}
      onSelect={setActivePage}
      onAdd={addPage}
      onMovePage={movePage}
      onDeletePage={deletePage}
    />
  );

  return (
    <CommonQuestionsProvider value={missingPresets}>
    <main className={`min-h-screen bg-[#F7F7F7] ${setLimitOpen || publishOpen ? "h-screen overflow-hidden" : ""}`}>
      <Navbar />

        {/* Header */}
        <div className="px-[25px] pt-[15px] sm:px-10 lg:px-[150px]">
          <div className="mx-auto flex w-full max-w-[1212px] flex-wrap items-center justify-between gap-4">
            <div className="flex w-full min-w-0 flex-wrap items-center gap-[16px] font-inter text-[#262626] lg:w-auto lg:flex-1 lg:flex-nowrap">
              <Link
                href={`/organizer/forms/${formId}`}
                aria-label="Back to applications"
                className="shrink-0 hover:opacity-70"
              >
                <ArrowLeft size={24} strokeWidth={1.5} />
              </Link>

              {/* Title (truncates first when space runs out) */}
              <div className="flex min-w-0 flex-1 items-center gap-[16px] text-[18px] leading-[1.4] lg:flex-initial">
                <Link
                  href={`/organizer/forms/${formId}`}
                  title={formData?.title ?? undefined}
                  className="min-w-0 shrink truncate hover:opacity-70"
                >
                  {formData?.title ?? "Untitled Form"}
                </Link>
                <span aria-hidden="true">/</span>
                <span className="shrink-0">Edit Form</span>
              </div>

              {/* Form status, count, edit link */}
              <div className="flex w-full shrink-0 flex-wrap items-center gap-x-[20px] gap-y-2 pl-[40px] text-[14px] leading-[1.4] lg:ml-[8px] lg:w-auto lg:flex-nowrap lg:pl-0">
                <span className="flex items-center gap-[8px]">
                  <span className={`h-[8px] w-[8px] rounded-full ${statusDotColor(formData?.status)}`} />
                  {prettyStatus(formData?.status)}
                </span>
                <span className="text-[#A5A5A5]">
                  {appCount} application{appCount === 1 ? "" : "s"}
                </span>
                <span aria-current="page" className="text-[#A5A5A5] underline underline-offset-[3px]">
                  Edit Form
                </span>
                {saving && <span className="text-[#A5A5A5]">Saving…</span>}
              </div>
            </div>

            <div className="flex max-w-full flex-wrap items-center gap-[10px]">
              <div className="mr-[6px] flex items-center gap-[4px]">
                <button
                  type="button"
                  onClick={undo}
                  disabled={!canUndo}
                  aria-label="Undo"
                  title="Undo (⌘Z)"
                  className="flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full text-[#262626] transition-colors hover:bg-black/5 disabled:cursor-default disabled:text-[#D3D3D3] disabled:hover:bg-transparent"
                >
                  <Undo2 className="h-[18px] w-[18px]" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={redo}
                  disabled={!canRedo}
                  aria-label="Redo"
                  title="Redo (⇧⌘Z)"
                  className="flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full text-[#262626] transition-colors hover:bg-black/5 disabled:cursor-default disabled:text-[#D3D3D3] disabled:hover:bg-transparent"
                >
                  <Redo2 className="h-[18px] w-[18px]" strokeWidth={1.5} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSetLimitOpen(true)}
                className="h-[30px] w-[130px] cursor-pointer rounded-full border border-[#262626] font-inter text-[14px] text-[#262626] transition-colors hover:bg-black/5"
              >
                Set Limit
              </button>
              <button
                type="button"
                onClick={handlePublish}
                disabled={publishing}
                className="h-[30px] w-[130px] cursor-pointer rounded-full bg-[#262626] font-inter text-[14px] text-white transition-colors hover:bg-black disabled:opacity-50"
              >
                {publishing ? "Publishing…" : "Publish"}
              </button>
              <button
                type="button"
                onClick={handlePreview}
                disabled={!formData || openingPreview || publishing || uploadingImage}
                aria-label={openingPreview ? "Opening form preview" : "Preview form in a new tab"}
                title="Preview form"
                className="flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full border border-[#262626] hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M6 3H3.5A1.5 1.5 0 0 0 2 4.5v8A1.5 1.5 0 0 0 3.5 14h8A1.5 1.5 0 0 0 13 12.5V10M10 2h4m0 0v4m0-4L6.5 9.5"
                    stroke="#262626"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>

      {renderNavigator("bottom")}

      {/* Content */}
      <div className="px-5 pb-[40px]">
        <div className="mx-auto flex w-full max-w-[960px] flex-col gap-[30px]">
          {/* Cover */}
          <div className="relative h-[200px] w-full overflow-hidden rounded-[15px] bg-white">
            {coverImageUrl ? (
              <Image src={coverImageUrl} alt="Cover" className="h-full w-full object-cover" width={960} height={200} />
            ) : null}
            <label className="absolute bottom-[12px] right-[12px] cursor-pointer text-[#A5A5A5] hover:text-[#262626]">
              {uploadingImage ? (
                <span className="text-[12px]">Uploading…</span>
              ) : (
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-label="Upload cover image">
                  <rect x="1.5" y="3.5" width="15" height="11" rx="2" stroke="currentColor" strokeWidth="1.3" />
                  <circle cx="6" cy="7.5" r="1.5" stroke="currentColor" strokeWidth="1.3" />
                  <path
                    d="M1.5 12l4-3 3 2.5 2.5-2 5 4"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
            </label>
            {coverImageUrl && (
              <button
                type="button"
                aria-label="Remove cover image"
                onClick={() => {
                  setCoverImageUrl(null);
                  saveFormMeta({ cover_image_url: null });
                }}
                className="absolute right-[12px] top-[12px] cursor-pointer text-[#A5A5A5] hover:text-[#FF4603]"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>

          {/* Form details (page 1 only) */}
          {activePage === 1 && (
            <div className="mb-[40px] flex flex-col gap-[25px]">
              {/* Name, date, location */}
              <div className="flex flex-col gap-[10px]">
                <h1 className="m-0 font-inter text-[28px] font-medium text-[#262626]">
                  {formData?.title ?? "Untitled Form"}
                </h1>

                <div ref={dateRowRef} className="relative flex items-center gap-[8px] text-[14px] text-[#262626]">
                  <button
                    type="button"
                    aria-label="Pick event dates"
                    aria-expanded={calendarOpen}
                    onClick={() => setCalendarOpen((v) => !v)}
                    className="flex shrink-0 cursor-pointer items-center text-[#A5A5A5] transition-colors hover:text-[#262626]"
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <rect x="2" y="3" width="12" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
                      <path d="M5 2v2M11 2v2M2 7h12" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                    </svg>
                  </button>

                  <input
                    type="text"
                    aria-label="Event date"
                    value={eventDateText}
                    onChange={(e) => setEventDateText(e.target.value)}
                    onBlur={commitDateText}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    placeholder="Event Date"
                    className="w-full max-w-[420px] rounded-[8px] border border-transparent bg-transparent px-[6px] py-[2px] text-[14px] text-[#262626] outline-none transition-colors placeholder:text-[#A5A5A5] hover:border-[#E9E9E9] focus:border-[#C0BDB4] focus:bg-white"
                  />

                  {calendarOpen && (
                    <div className="absolute left-0 top-full z-40 mt-[8px]">
                      <EventCalendar start={eventDateStart} end={eventDateEnd} onChange={pickDates} />
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-[8px] text-[14px] text-[#262626]">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M8 1.5a5 5 0 0 1 5 5c0 3.5-5 8.5-5 8.5S3 10 3 6.5a5 5 0 0 1 5-5Z"
                      stroke="#A5A5A5"
                      strokeWidth="1.2"
                    />
                    <circle cx="8" cy="6.5" r="1.5" stroke="#A5A5A5" strokeWidth="1.2" />
                  </svg>
                  {editingEventAddress ? (
                    <input
                      type="text"
                      autoFocus
                      value={eventAddress}
                      onChange={(e) => setEventAddress(e.target.value)}
                      onBlur={() => {
                        setEditingEventAddress(false);
                        saveFormMeta({ event_address: eventAddress });
                        setFormData((prev: any) => (prev ? { ...prev, event_address: eventAddress } : prev));
                      }}
                      placeholder="Event Address"
                      className="rounded-[8px] border border-[#E9E9E9] bg-white px-[8px] py-[2px] text-[14px] text-[#262626] outline-none focus:border-[#C0BDB4]"
                    />
                  ) : (
                    <button type="button" onClick={() => setEditingEventAddress(true)} className="text-left hover:text-[#A5A5A5]">
                      {formData?.event_address || "Event Address"}
                    </button>
                  )}
                </div>
              </div>

              {/* Picker first; newest tags appear right after it */}
              <div className="flex flex-wrap items-center gap-[10px]">
                <TagPicker
                  selected={tags}
                  onChange={(next) => {
                    setTags(next);
                    saveFormMeta({ tags: next });
                  }}
                />

                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex h-[30px] items-center gap-[8px] rounded-full bg-white px-[15px] font-inter text-[15px] text-[#262626]"
                  >
                    {tag}
                    <button
                      type="button"
                      aria-label={`Remove ${tag}`}
                      onClick={() => {
                        const next = tags.filter((t) => t !== tag);
                        setTags(next);
                        saveFormMeta({ tags: next });
                      }}
                      className="cursor-pointer text-[17px] leading-none text-[#A5A5A5] hover:text-[#262626]"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>

              {editingDescription ? (
                <textarea
                  ref={autoGrow}
                  autoFocus
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    autoGrow(e.currentTarget);
                  }}
                  onBlur={() => {
                    setEditingDescription(false);
                    saveFormMeta({ description });
                  }}
                  rows={3}
                  placeholder="Tell applicants about your event."
                  className="resize-none overflow-hidden rounded-[10px] border border-[#E9E9E9] bg-white px-[14px] py-[10px] font-inter text-[15px] leading-[140%] text-[#262626] outline-none focus:border-[#C0BDB4]"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingDescription(true)}
                  className={`whitespace-pre-line text-left font-inter text-[15px] leading-[140%] ${
                    description ? "text-[#262626]" : "text-[#A5A5A5]"
                  } hover:opacity-70`}
                >
                  {description || "Tell applicants about your event."}
                </button>
              )}
            </div>
          )}

          {/* Fields */}
          <div className="flex flex-col">
            {withGaps(topNodes, "h-[50px] md:h-[150px]", false)}

            <div
              className={`flex items-center gap-[8px] font-inter text-[15px] text-[#A5A5A5] ${
                topNodes.length ? "mt-[50px] md:mt-[150px]" : ""
              }`}
            >
              <AddFieldMenu onSelect={(choice) => insertFields(null, choice)} label="Add question" align="left" />
              {pageFields.length === 0 ? "Add your first question" : "Add question"}
            </div>
          </div>

          {renderNavigator("top")}
        </div>
      </div>

      {setLimitOpen && (
        <SetLimitModal
          formTitle={formData?.title ?? "Untitled Form"}
          formId={formId}
          applicationsCount={appCount}
          onClose={() => setSetLimitOpen(false)}
        />
      )}
      {publishOpen && publicUrl && (
        <PublishFormModal
          formTitle={formData?.title ?? "Untitled Form"}
          publicUrl={publicUrl}
          formId={formId}
          onClose={() => setPublishOpen(false)}
        />
      )}
    </main>
    </CommonQuestionsProvider>
  );
}