"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, GripVertical, Plus, Trash2 } from "lucide-react";

import Navbar from "@/components/Navbar";
import TagPicker from "@/components/TagPicker";
import EditableField from "@/components/EditableField";
import { isFullWidth } from "@/components/FieldRenderer";
import { AddFieldMenu, IconButton, type AddChoice } from "@/components/forms/FieldMenus";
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
  restoreMissingParents,
  runsBy,
  uniqueKeyFactory,
  withDependents,
  type Field,
} from "@/lib/formFieldPresets";

function formatEventDate(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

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
      return next;
    }),
  );
}

/* ---------- Pieces ---------- */
function PageNavigator({
  pageCount,
  activePage,
  onSelect,
  onAdd,
}: {
  pageCount: number;
  activePage: number;
  onSelect: (page: number) => void;
  onAdd: () => void;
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
      {Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => (
        <button
          key={p}
          type="button"
          aria-current={p === activePage ? "page" : undefined}
          onClick={() => onSelect(p)}
          className={`min-w-[28px] cursor-pointer border-b pb-[2px] ${
            p === activePage ? "border-[#262626]" : "border-transparent hover:border-[#D3D3D3]"
          }`}
        >
          {p}
        </button>
      ))}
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

function ConditionalSection({ value, children }: { value: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="rounded-[15px] bg-white px-[25px] py-[20px]">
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
        If “{value.toLowerCase()}”
      </button>
      {open && <div className="mt-[30px] flex flex-col gap-[50px]">{children}</div>}
    </section>
  );
}

function BlockRail({
  canMoveUp,
  canMoveDown,
  canDelete,
  onMoveUp,
  onMoveDown,
  onDelete,
  onAdd,
}: {
  canMoveUp: boolean;
  canMoveDown: boolean;
  canDelete: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
  onAdd: (choice: AddChoice) => void;
}) {
  const icon = "h-[20px] w-[20px]";
  return (
    // Outer padding bridges the gap, so hover isn't lost on the way to the rail
    <div className="absolute left-full top-0 h-full pl-[40px] opacity-0 transition-opacity focus-within:opacity-100 group-hover/block:opacity-100 has-[[aria-expanded=true]]:opacity-100">
      <div className="flex h-full min-h-[130px] flex-col items-center justify-between border-l border-[#A5A5A5] pl-[20px]">
        <IconButton label="Move group up" disabled={!canMoveUp} onClick={onMoveUp}>
          <ChevronUp className={icon} strokeWidth={1.5} />
        </IconButton>
        <AddFieldMenu onSelect={onAdd} label="Add question below group" />
        <IconButton label="Delete group" disabled={!canDelete} onClick={onDelete}>
          <Trash2 className={icon} strokeWidth={1.5} />
        </IconButton>
        <IconButton label="Move group down" disabled={!canMoveDown} onClick={onMoveDown}>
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
export default function EditOrganizerFormPage() {
  const params = useParams();
  const formId = params.formId as string;

  const dragBlockId = useRef<string | null>(null);
  const saveQueue = useRef<Promise<Response | null>>(Promise.resolve(null));
  const previewInFlight = useRef(false);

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
  const [minPages, setMinPages] = useState(1);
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
  const [editingEventDate, setEditingEventDate] = useState(false);
  const [eventAddress, setEventAddress] = useState("");
  const [editingEventAddress, setEditingEventAddress] = useState(false);
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Empty pages only live in this session; pages with fields come from the data
  const pageCount = Math.max(minPages, ...fields.map((f) => f.page ?? 1));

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
      setEventDateStart(form.event_date_start ?? "");
      setEventAddress(form.event_address ?? "");
      setCoverImageUrl(form.cover_image_url ?? null);

      if (appsRes.ok) {
        const appsJson = await appsRes.json().catch(() => null);
        setAppCount(Array.isArray(appsJson?.applications) ? appsJson.applications.length : 0);
      }

      const loaded =
        Array.isArray(form.fields) && form.fields.length > 0 ? withBackfills(form.fields) : createDefaultFields();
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

  /** Applies a change to the field list, renumbers sortOrder, and saves */
  const commitFields = (update: (prev: Field[]) => Field[]) => {
    setFields((prev) => {
      const next = reindex(update(prev));
      saveFields(next);
      return next;
    });
  };

  /* ---------- Field operations ---------- */
  const updateField = (id: string, updates: Partial<Field>) =>
    commitFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...updates } : f)));

  /** Deletes fields plus anything that only shows because of them */
  const deleteFields = (ids: string[]) => {
    const total = withDependents(fields, ids).length;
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

  /** Inserts after `afterId`, or at the end of the active page when null */
  const insertFields = (afterId: string | null, choice: AddChoice) =>
    commitFields((prev) => {
      const i = afterId ? prev.findIndex((f) => f.id === afterId) : -1;
      const anchor = i >= 0 ? prev[i] : undefined;
      const page = anchor?.page ?? activePage;
      const uniqueKey = uniqueKeyFactory(prev);

      let created =
        choice.kind === "type" ? [makeField(choice.type, page)] : buildCommonQuestion(choice.id, { page, uniqueKey });

      // Stay inside the anchor's "If …" section
      if (anchor?.conditional) {
        created = created.map((f) => ({ ...f, conditional: f.conditional ?? anchor.conditional }));
      }

      const at = i >= 0 ? i + 1 : prev.reduce((last, f, idx) => ((f.page ?? 1) <= page ? idx + 1 : last), 0);
      return [...prev.slice(0, at), ...created, ...prev.slice(at)];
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

  /** Drops the dragged block before the target block (and into its "If …" section) */
  const dropBlock = (targetId: string) => {
    const dragged = dragBlockId.current;
    dragBlockId.current = null;
    if (!dragged || dragged === targetId) return;

    commitFields((prev) => {
      const blocks = toBlocks(prev);
      const from = blocks.findIndex((b) => b.items.some((f) => f.id === dragged));
      if (from === -1) return prev;
      const [moved] = blocks.splice(from, 1);
      const to = blocks.findIndex((b) => b.items.some((f) => f.id === targetId));
      if (to === -1) return prev;
      const target = blocks[to].items[0];
      blocks.splice(to, 0, {
        ...moved,
        items: moved.items.map((f) => ({ ...f, page: target.page, conditional: target.conditional ?? null })),
      });
      return blocks.flatMap((b) => b.items);
    });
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
        event_date_start: eventDateStart || null,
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
      const ext = file.name.split(".").pop();
      const path = `form-covers/${formId}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from("konfolio-images")
        .upload(path, file, { upsert: true });
      if (uploadErr) throw uploadErr;
      const { data } = supabase.storage.from("konfolio-images").getPublicUrl(path);
      setCoverImageUrl(data.publicUrl);
      await saveFormMeta({ cover_image_url: data.publicUrl });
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
    const grouped = Boolean(first.group);
    const index = pageBlockIds.indexOf(first.id);
    const hasProtected = block.some((f) => PROTECTED_FIELD_KEYS.includes(f.field_key));

    return (
      <div
        key={first.id}
        className="group/block relative"
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => dropBlock(first.id)}
      >
        {!grouped && (
          <button
            type="button"
            draggable
            aria-label="Drag to reorder"
            onDragStart={(e) => {
              dragBlockId.current = first.id;
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", first.id);
            }}
            className="absolute right-full top-0 cursor-grab pr-[12px] text-[#C0BDB4] opacity-0 transition-opacity hover:text-[#262626] focus-visible:opacity-100 group-hover/block:opacity-100" >
            <GripVertical className="h-4 w-4" strokeWidth={1.5} />
          </button>
        )}

        <div className="grid grid-cols-1 gap-x-[60px] gap-y-[20px] md:grid-cols-2">
          {block.map((field) => (
            <div key={field.id} className={isFullWidth(field) ? "md:col-span-2" : undefined}>
              <EditableField
                field={field}
                isProtected={PROTECTED_FIELD_KEYS.includes(field.field_key)}
                controls={grouped ? "label" : "side"}
                onChange={(updates) => updateField(field.id, updates)}
                onDelete={() => deleteFields([field.id])}
                onDuplicate={() => duplicateField(field.id)}
                onAdd={(choice) => insertFields(field.id, choice)}
              />
            </div>
          ))}
        </div>

        {grouped && (
          <BlockRail
            canMoveUp={index > 0}
            canMoveDown={index !== -1 && index < pageBlockIds.length - 1}
            canDelete={!hasProtected}
            onMoveUp={() => moveBlock(first.id, -1)}
            onMoveDown={() => moveBlock(first.id, 1)}
            onDelete={() => deleteFields(block.map((f) => f.id))}
            onAdd={(choice) => insertFields(block[block.length - 1].id, choice)}
          />
        )}
      </div>
    );
  };

  const renderBlocks = (list: Field[]) => toBlocks(list).map((b) => renderBlock(b.items));

  const navigator = (
    <PageNavigator
      pageCount={pageCount}
      activePage={activePage}
      onSelect={setActivePage}
      onAdd={() => {
        setMinPages(pageCount + 1);
        setActivePage(pageCount + 1);
      }}
    />
  );

  return (
    <main className={`min-h-screen bg-[#F7F7F7] ${setLimitOpen || publishOpen ? "h-screen overflow-hidden" : ""}`}>
      <Navbar />

      {/* Header */}
      <div className="px-[25px] pt-[30px] sm:px-10 lg:px-[150px]">
        <div className="mx-auto flex w-full max-w-[1212px] flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-[6px]">
            <div className="flex items-center gap-[12px] font-inter text-[20px] leading-[140%] text-[#262626]">
              <Link href="/my-forms" aria-label="Back to My Forms" className="hover:opacity-70">
                <ArrowLeft className="h-6 w-6" strokeWidth={1.5} />
              </Link>
              <span>{formData?.title ?? "Untitled Form"}</span>
              <span aria-hidden="true">/</span>
              <span>Edit Form</span>
            </div>
            <div className="flex items-center gap-[15px] pl-[36px] font-inter text-[13px] text-[#A5A5A5]">
              <span className="flex items-center gap-[5px] text-[#262626]">
                <span
                  className={`h-[7px] w-[7px] rounded-full ${
                    formData?.status === "receiving" ? "bg-[#14B814]" : "bg-[#A5A5A5]"
                  }`}
                />
                <span className="capitalize">{formData?.status ?? "draft"}</span>
              </span>
              <span>
                {appCount} application{appCount === 1 ? "" : "s"}
              </span>
              {saving && <span>Saving…</span>}
            </div>
          </div>

          <div className="flex items-center gap-[10px]">
            <button
              type="button"
              onClick={() => setSetLimitOpen(true)}
              className="h-[34px] w-[150px] cursor-pointer rounded-full border border-[#262626] font-inter text-[15px] text-[#262626] transition-colors hover:bg-black/5"
            >
              Set Limit
            </button>
            <button
              type="button"
              onClick={handlePublish}
              disabled={publishing}
              className="h-[34px] w-[150px] cursor-pointer rounded-full bg-[#262626] font-inter text-[15px] text-white transition-colors hover:bg-black disabled:opacity-50"
            >
              {publishing ? "Publishing…" : "Publish"}
            </button>
            <button
              type="button"
              onClick={handlePreview}
              disabled={!formData || openingPreview || publishing || uploadingImage}
              aria-label={openingPreview ? "Opening form preview" : "Preview form in a new tab"}
              title="Preview form"
              className="flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full border border-[#262626] hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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

      {navigator}

      {/* Content */}
      <div className="px-5 pb-[40px]">
        <div className="mx-auto flex w-full max-w-[960px] flex-col gap-[24px]">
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
            <div className="mb-[40px] flex flex-col gap-[12px]">
              <h1 className="m-0 font-inter text-[28px] font-medium text-[#262626]">
                {formData?.title ?? "Untitled Form"}
              </h1>

              <div className="flex items-center gap-[8px] text-[14px] text-[#262626]">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <rect x="2" y="3" width="12" height="11" rx="1.5" stroke="#A5A5A5" strokeWidth="1.2" />
                  <path d="M5 2v2M11 2v2M2 7h12" stroke="#A5A5A5" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
                {editingEventDate ? (
                  <input
                    type="date"
                    autoFocus
                    value={eventDateStart}
                    onChange={(e) => setEventDateStart(e.target.value)}
                    onBlur={() => {
                      setEditingEventDate(false);
                      saveFormMeta({ event_date_start: eventDateStart });
                      setFormData((prev: any) => (prev ? { ...prev, event_date_start: eventDateStart } : prev));
                    }}
                    className="rounded-[8px] border border-[#E9E9E9] bg-white px-[8px] py-[2px] text-[14px] text-[#262626] outline-none focus:border-[#C0BDB4]"
                  />
                ) : (
                  <button type="button" onClick={() => setEditingEventDate(true)} className="text-left hover:text-[#A5A5A5]">
                    {formData?.event_date_start ? formatEventDate(formData.event_date_start) : "Event Date"}
                  </button>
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
          <div className="flex flex-col gap-[50px] md:gap-[80px]">
            {runsBy(pageFields, conditionKey).map((run) =>
              run.key === "always" ? (
                <Fragment key={`always-${run.items[0].id}`}>{renderBlocks(run.items)}</Fragment>
              ) : (
                <ConditionalSection key={`${run.key}-${run.items[0].id}`} value={run.items[0].conditional?.value ?? ""}>
                  {renderBlocks(run.items)}
                </ConditionalSection>
              ),
            )}

            <div className="flex items-center gap-[8px] font-inter text-[15px] text-[#A5A5A5]">
              <AddFieldMenu onSelect={(choice) => insertFields(null, choice)} label="Add question" align="left" />
              {pageFields.length === 0 ? "Add your first question" : "Add question"}
            </div>
          </div>

          {navigator}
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
  );
}