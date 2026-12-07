"use client";

import {
    Fragment,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent,
    type ReactNode,
    type RefObject,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import {
    ArrowLeft,
    Calendar,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronUp,
    Eye,
    EyeOff,
    Image as ImageIcon,
    MapPin,
    Pencil,
    Plus,
    Redo2,
    ShoppingCart,
    Trash2,
    Undo2,
    X,
} from "lucide-react";

import { FeeInfoPopover } from "@/components/popover/FeeInfoPopover";
import InfoIcon from "@/components/icons/InfoIcon";
import InfoPopover from "@/components/icons/InfoPopover";
import Navbar from "@/components/Navbar";
import PrimaryButton from "@/components/buttons/PrimaryButton";
import SecondaryButton from "@/components/buttons/SecondaryButton";
import TagPicker from "@/components/TagPicker";
import EditableField from "@/components/EditableField";
import { isFullWidth, MEDIA_TYPE } from "@/components/FieldRenderer";
import { CommonQuestionsProvider, IconButton, type AddChoice } from "@/components/forms/FieldMenus";
import {
    BlockRail,
    CONDITIONAL_TYPES,
    ConditionalSection,
    InsertGap,
    childrenOf,
    conditionDomId,
    isTextEntry,
    PageTabs,
    reindex,
    removePage,
    swapPages,
    toBlocks,
    toFieldKey,
} from "@/components/forms/FormBuilderParts";
import { stripHtml } from "@/components/forms/RichText";
import PublishFormModal from "@/components/modals/PublishFormModal";
import SetLimitModal from "@/components/modals/SetLimitModal";
import EventCalendar from "@/components/forms/EventCalendar";
import PayoutCardModal from "@/components/modals/PayoutCardModal";
import TransactionsModal from "@/components/modals/TransactionsModal";
import AssignApplicantModal, { type ApplicantTab } from "@/components/modals/AssignApplicantModal";
import { formatEventDate } from "@/lib/eventDates";
import {
    buildCommonQuestion,
    conditionKey,
    isLockedInvoiceField,
    makeField,
    normalizeType,
    runsBy,
    uniqueKeyFactory,
    withDependents,
    type Field,
} from "@/lib/formFieldPresets";
import {
    DEFAULT_TRACKING_TAB,
    FEE_PAYERS,
    PROCESSOR_FEE_INFO,
    PROTECTED_INVOICE_MESSAGE,
    RECOMMENDED_SERVICE_FEE_PAYER,
    SERVICE_FEE_INFO,
    editorSnapshot,
    formatPrice,
    inIdentityGroup,
    invoicePublishProblem,
    isProtectedInvoiceField,
    missingInvoiceCommonQuestions,
    newInvoiceItem,
    parsePrice,
    withInvoiceBackfills,
    type FeePayer,
    type Invoice,
    type InvoiceEditorState,
    type InvoiceItem,
    type ItemListKey,
} from "@/lib/invoiceFieldPresets";

/* ---------- Types ---------- */
type PayoutCard = { label: string; last4: string };

type FormOption = { id: string; title: string; tabs?: string[] };

type Tracking = { formId: string; tab: string; allowUnlisted: boolean };

/* ---------- Constants ---------- */
const DEFAULT_TABS = [DEFAULT_TRACKING_TAB];

const MAX_HISTORY = 100;
/** Typing in the same box within this window counts as one undo step */
const COALESCE_MS = 1000;
const TEXT_KEYS = new Set(["label", "placeholder", "options"]);

const SELECT =
    "h-[40px] w-full cursor-pointer appearance-none rounded-[8px] border border-[#A5A5A5]/50 bg-white px-[14px] font-inter text-[15px] text-[#262626] outline-none focus:border-[#262626]/60 disabled:cursor-not-allowed disabled:opacity-50";

/** Borderless input that shows a box on hover/focus */
const INLINE =
    "-mx-[4px] rounded-[6px] border border-transparent bg-transparent px-[4px] outline-none transition-colors hover:border-[#E9E9E9] focus:border-[#C0BDB4] focus:bg-white";

const blurOnEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.currentTarget.blur();
};

const TRACKING_INFO =
    "Payment tracking will refer to this tab using applicant’s First Name, Last Name, Business Name, and Email.";

// Centered under the Info icon (same as CreateInvoiceWizard)
const INFO_POPOVER_STYLE: React.CSSProperties = {
    position: "absolute",
    top: "calc(100% + 12px)",
    left: "50%",
    transform: "translateX(-50%)",
    width: 245,
    zIndex: 20,
};

/** Closes a popover on outside click or Escape */
function useDismiss(open: boolean, ref: RefObject<HTMLElement | null>, onClose: () => void) {
    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => {
            if (!ref.current?.contains(e.target as Node)) onClose();
        };
        const onKey = (e: globalThis.KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open, ref, onClose]);
}

/** Grows a textarea to fit its content */
const autoGrow = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
};

/* ---------- Pieces ---------- */
type View = number | "cart";

function InvoicePageNavigator({
    pageCount,
    view,
    menuSide,
    onSelect,
    onAdd,
    onMovePage,
    onDeletePage,
}: {
    pageCount: number;
    view: View;
    /** Which side of the page numbers the hover menu opens on */
    menuSide: "top" | "bottom";
    onSelect: (view: View) => void;
    onAdd: () => void;
    onMovePage: (page: number, dir: -1 | 1) => void;
    onDeletePage: (page: number) => void;
}) {
    const order: View[] = [...Array.from({ length: pageCount }, (_, i) => i + 1), "cart"];
    const index = order.indexOf(view);

    return (
        <nav
            aria-label="Invoice pages"
            className="flex items-center justify-center gap-[30px] py-[16px] font-inter text-[15px] text-[#262626]"
        >
            <button
                type="button"
                aria-label="Previous page"
                disabled={index <= 0}
                onClick={() => onSelect(order[index - 1])}
                className="mr-[30px] cursor-pointer disabled:cursor-default disabled:text-[#D3D3D3]"
            >
                <ChevronLeft className="h-5 w-5" strokeWidth={1.5} />
            </button>
            <span>Pages</span>

            <PageTabs
                pageCount={pageCount}
                activePage={typeof view === "number" ? view : null}
                menuSide={menuSide}
                isPinned={(p) => p === 1}
                deleteBlocker={(p) => (p === 1 ? "Page 1 holds the payment tracking questions" : null)}
                onSelect={onSelect}
                onMove={onMovePage}
                onDelete={onDeletePage}
            />

            <button
                type="button"
                aria-label="Cart"
                aria-current={view === "cart" ? "page" : undefined}
                onClick={() => onSelect("cart")}
                className={`flex min-w-[28px] cursor-pointer justify-center border-b pb-[2px] ${view === "cart" ? "border-[#262626]" : "border-transparent hover:border-[#D3D3D3]"
                    }`}
            >
                <ShoppingCart className="h-[18px] w-[18px]" strokeWidth={1.5} />
            </button>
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
                disabled={index === -1 || index >= order.length - 1}
                onClick={() => onSelect(order[index + 1])}
                className="ml-[30px] cursor-pointer disabled:cursor-default disabled:text-[#D3D3D3]"
            >
                <ChevronRight className="h-5 w-5" strokeWidth={1.5} />
            </button>
        </nav>
    );
}

/** Popover to change which form + tab payments are tracked against */
function TrackingEditor({
    forms,
    initial,
    onSave,
    onCancel,
}: {
    forms: FormOption[];
    initial: Tracking;
    onSave: (next: Tracking) => void;
    onCancel: () => void;
}) {
    const [formId, setFormId] = useState(initial.formId);
    const [tab, setTab] = useState(initial.tab);
    const [allowUnlisted, setAllowUnlisted] = useState(initial.allowUnlisted);

    const selected = forms.find((f) => f.id === formId);
    const tabs = selected?.tabs?.length ? selected.tabs : DEFAULT_TABS;
    const canSave = !formId || Boolean(tab);

    return (
        <div
            role="dialog"
            aria-label="Payment tracking"
            className="absolute left-0 top-full z-40 mt-[8px] flex w-[320px] flex-col gap-[14px] rounded-[15px] bg-white p-[16px] shadow-[2px_4px_25px_rgba(0,0,0,0.12)]"
        >
            <label className="flex flex-col gap-[6px] font-inter text-[13px] text-[#A5A5A5]">
                Form
                <select
                    value={formId}
                    onChange={(e) => {
                        setFormId(e.target.value);
                        setTab(e.target.value ? DEFAULT_TABS[0] : "");
                    }}
                    className={SELECT}
                >
                    <option value="">Not linked</option>
                    {forms.map((f) => (
                        <option key={f.id} value={f.id}>
                            {f.title}
                        </option>
                    ))}
                </select>
            </label>

            <label className="flex flex-col gap-[6px] font-inter text-[13px] text-[#A5A5A5]">
                Tab
                <select value={tab} onChange={(e) => setTab(e.target.value)} disabled={!formId} className={SELECT}>
                    {!formId && <option value="">Select a form first</option>}
                    {formId &&
                        tabs.map((t) => (
                            <option key={t} value={t}>
                                {t}
                            </option>
                        ))}
                </select>
            </label>

            <label className="flex cursor-pointer items-center gap-[8px] font-inter text-[12px] text-[#A5A5A5]">
                <input
                    type="checkbox"
                    checked={allowUnlisted}
                    disabled={!formId}
                    onChange={(e) => setAllowUnlisted(e.target.checked)}
                    className="size-[13px] accent-[#262626]"
                />
                Allow applicants not listed in this tab to pay
            </label>

            <div className="flex justify-end gap-[10px]">
                <button
                    type="button"
                    onClick={onCancel}
                    className="h-[30px] cursor-pointer rounded-full border border-[#262626] px-[16px] font-inter text-[13px] text-[#262626] hover:bg-black/5"
                >
                    Cancel
                </button>
                <button
                    type="button"
                    disabled={!canSave}
                    onClick={() => onSave({ formId, tab: formId ? tab : "", allowUnlisted: formId ? allowUnlisted : false })}
                    className="h-[30px] cursor-pointer rounded-full bg-[#262626] px-[16px] font-inter text-[13px] text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
                >
                    Save
                </button>
            </div>
        </div>
    );
}

/* ---------- Cart pieces ---------- */
/** One cart item; text saves on blur */
function ItemCard({
    item,
    onChange,
    onDelete,
    onUploadImage,
    onAssign,
}: {
    item: InvoiceItem;
    onChange: (updates: Partial<InvoiceItem>) => void;
    onDelete: () => void;
    onUploadImage: (file: File) => Promise<string>;
    onAssign: () => void;
}) {
    const [name, setName] = useState(item.name);
    const [description, setDescription] = useState(item.description);
    const [price, setPrice] = useState(formatPrice(item.price_cents));
    const [stock, setStock] = useState(item.stock_limit?.toString() ?? "");
    const [editingStock, setEditingStock] = useState(false);
    const [uploading, setUploading] = useState(false);

    /** Saves only what actually changed */
    const commit = (updates: Partial<InvoiceItem>) => {
        const keys = Object.keys(updates) as (keyof InvoiceItem)[];
        if (keys.some((k) => updates[k] !== item[k])) onChange(updates);
    };

    const commitStock = () => {
        setEditingStock(false);
        const n = Number(stock);
        const limit = stock.trim() && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
        setStock(limit?.toString() ?? "");
        commit({ stock_limit: limit });
    };

    const handleImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setUploading(true);
        try {
            onChange({ image_url: await onUploadImage(file) });
        } catch (err) {
            console.error("Item image upload failed:", err);
            alert("Image upload failed. Try again.");
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className="flex gap-[12px] rounded-[15px] bg-white p-[16px] font-inter">
            {/* Image */}
            <div className="relative h-[64px] w-[64px] sm:h-[80px] sm:w-[80px] shrink-0 overflow-hidden rounded-[10px] bg-[#F7F7F7]">
                {item.image_url && (
                    <Image
                        src={item.image_url}
                        alt=""
                        fill
                        sizes="80px"
                        className={`object-cover transition-opacity ${item.show_image ? "" : "opacity-40"}`}
                    />
                )}
                <label
                    aria-label={item.image_url ? "Replace item image" : "Upload item image"}
                    className="absolute inset-0 flex cursor-pointer items-center justify-center text-[#A5A5A5] hover:text-[#262626]"
                >
                    {uploading ? (
                        <span className="text-[11px]">Uploading…</span>
                    ) : (
                        !item.image_url && <ImageIcon aria-hidden="true" className="h-[26px] w-[26px]" strokeWidth={1.5} />
                    )}
                    <input type="file" accept="image/*" className="hidden" onChange={handleImage} />
                </label>
                <button
                    type="button"
                    aria-label={item.show_image ? "Hide image from applicants" : "Show image to applicants"}
                    aria-pressed={!item.show_image}
                    onClick={() => onChange({ show_image: !item.show_image })}
                    className="absolute bottom-[6px] right-[6px] z-10 cursor-pointer text-[#A5A5A5] hover:text-[#262626]"
                >
                    {item.show_image ? (
                        <Eye className="h-[14px] w-[14px]" strokeWidth={1.5} />
                    ) : (
                        <EyeOff className="h-[14px] w-[14px]" strokeWidth={1.5} />
                    )}
                </button>
            </div>

            {/* Name, stock, description */}
            <div className="flex min-w-0 flex-1 flex-col">
                <input
                    type="text"
                    aria-label="Item name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={blurOnEnter}
                    onBlur={() => commit({ name: name.trim() })}
                    placeholder="Item Name"
                    className={`${INLINE} text-[17px] leading-[140%] text-[#262626] placeholder:text-[#262626]`}
                />

                <div className="mt-[4px] flex flex-wrap items-center justify-between gap-x-[12px] gap-y-[4px] text-[12px] text-[#A5A5A5]">
                    <span className="flex items-center gap-[4px]">
                        Stock Limit:
                        {editingStock ? (
                            <input
                                type="number"
                                min={0}
                                autoFocus
                                aria-label="Stock limit"
                                value={stock}
                                onChange={(e) => setStock(e.target.value)}
                                onKeyDown={blurOnEnter}
                                onBlur={commitStock}
                                placeholder="None"
                                className="w-[70px] rounded-[6px] border border-[#C0BDB4] bg-white px-[4px] text-[12px] text-[#262626] outline-none"
                            />
                        ) : (
                            <button
                                type="button"
                                onClick={() => setEditingStock(true)}
                                className="cursor-pointer hover:text-[#262626]"
                            >
                                {item.stock_limit ?? "None"}
                            </button>
                        )}
                    </span>
                    <button type="button" onClick={onAssign} className="cursor-pointer underline hover:text-[#262626]">
                        {item.assigned_to.length
                            ? `Assigned to ${item.assigned_to.length} applicant${item.assigned_to.length === 1 ? "" : "s"}`
                            : "Assign To Applicant"}
                    </button>
                </div>

                <textarea
                    ref={autoGrow}
                    rows={1}
                    aria-label="Item description"
                    value={description}
                    onChange={(e) => {
                        setDescription(e.target.value);
                        autoGrow(e.currentTarget);
                    }}
                    onBlur={() => commit({ description })}
                    placeholder="What is included in this item?"
                    className={`${INLINE} mt-[8px] resize-none overflow-hidden text-[15px] leading-[140%] text-[#262626] placeholder:text-[#A5A5A5]`}
                />
            </div>

            {/* Price, delete */}
            <div className="ml-[8px] flex shrink-0 flex-col items-end justify-between sm:ml-[20px]">
                <label className="flex items-start text-[17px] leading-[140%] text-[#262626]">
                    <span aria-hidden="true" className="mt-[2px] text-[11px] leading-none">
                        $
                    </span>
                    <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Price"
                        value={price}
                        onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))}
                        onKeyDown={blurOnEnter}
                        onBlur={() => {
                            const cents = parsePrice(price);
                            setPrice(formatPrice(cents));
                            commit({ price_cents: cents });
                        }}
                        placeholder="00.00"
                        className={`${INLINE} w-[80px] text-right placeholder:text-[#262626]`}
                    />
                </label>
                <button
                    type="button"
                    aria-label="Delete item"
                    onClick={onDelete}
                    className="cursor-pointer text-[#262626] hover:text-[#FF4603]"
                >
                    <Trash2 className="h-[16px] w-[16px]" strokeWidth={1.5} />
                </button>
            </div>
        </div>
    );
}

/** Hover rail beside a cart item (left side, since the payment panel is on the right) */
function ItemRail({
    canMoveUp,
    canMoveDown,
    onMoveUp,
    onMoveDown,
    onAdd,
    onDelete,
}: {
    canMoveUp: boolean;
    canMoveDown: boolean;
    onMoveUp: () => void;
    onMoveDown: () => void;
    onAdd: () => void;
    onDelete: () => void;
}) {
    const icon = "h-[20px] w-[20px]";
    return (
        <div className="absolute right-full top-0 hidden h-full pr-[24px] opacity-0 transition-opacity focus-within:opacity-100 group-hover/block:opacity-100 md:block">
            <div className="flex h-full flex-col items-center justify-between border-r border-[#A5A5A5] pr-[16px]">
                <IconButton label="Move item up" disabled={!canMoveUp} onClick={onMoveUp}>
                    <ChevronUp className={icon} strokeWidth={1.5} />
                </IconButton>
                <IconButton label="Add item below" onClick={onAdd}>
                    <Plus className={icon} strokeWidth={1.5} />
                </IconButton>
                <IconButton label="Delete item" onClick={onDelete}>
                    <Trash2 className={icon} strokeWidth={1.5} />
                </IconButton>
                <IconButton label="Move item down" disabled={!canMoveDown} onClick={onMoveDown}>
                    <ChevronDown className={icon} strokeWidth={1.5} />
                </IconButton>
            </div>
        </div>
    );
}

/** Space between cart items; on hover shows "– – – + – – –" to add an item there */
function ItemGap({ onAdd }: { onAdd: () => void }) {
    return (
        <div className="group/gap flex h-[24px] items-center">
            <div className="flex w-full items-center gap-[12px] opacity-0 transition-opacity focus-within:opacity-100 group-hover/gap:opacity-100">
                <span aria-hidden="true" className="flex-1 border-t border-dashed border-[#d3d3d3]" />
                <button
                    type="button"
                    aria-label="Add item here"
                    onClick={onAdd}
                    className="flex h-[22px] w-[22px] cursor-pointer items-center justify-center text-[#A5A5A5] hover:text-[#262626]"
                >
                    <Plus className="h-[16px] w-[16px]" strokeWidth={1.5} />
                </button>
                <span aria-hidden="true" className="flex-1 border-t border-dashed border-[#d3d3d3]" />
            </div>
        </div>
    );
}

function ItemSection({
    label,
    required = false,
    items,
    revision,
    onAdd,
    onInsertAfter,
    onMove,
    onChange,
    onDelete,
    onUploadImage,
    onAssign,
}: {
    label: string;
    required?: boolean;
    items: InvoiceItem[];
    /** Bumped on undo/redo so cards reload their text from the restored item */
    revision: number;
    onAdd: () => void;
    onInsertAfter: (id: string) => void;
    onMove: (id: string, dir: -1 | 1) => void;
    onChange: (id: string, updates: Partial<InvoiceItem>) => void;
    onDelete: (id: string) => void;
    onUploadImage: (file: File) => Promise<string>;
    onAssign: (id: string) => void;
}) {
    return (
        <section className="flex flex-col font-inter">
            <h2 className="m-0 mb-[16px] text-[17px] font-normal leading-[140%] text-[#262626]">
                {label}
                {required && <span className="ml-[5px] text-[#A5A5A5]">*</span>}
            </h2>

            {items.map((item, i) => (
                <div key={`${item.id}:${revision}`}>
                    <div className="group/block relative">
                        <ItemCard
                            item={item}
                            onChange={(updates) => onChange(item.id, updates)}
                            onDelete={() => onDelete(item.id)}
                            onUploadImage={onUploadImage}
                            onAssign={() => onAssign(item.id)}
                        />
                        <ItemRail
                            canMoveUp={i > 0}
                            canMoveDown={i < items.length - 1}
                            onMoveUp={() => onMove(item.id, -1)}
                            onMoveDown={() => onMove(item.id, 1)}
                            onAdd={() => onInsertAfter(item.id)}
                            onDelete={() => onDelete(item.id)}
                        />
                    </div>
                    {i < items.length - 1 && <ItemGap onAdd={() => onInsertAfter(item.id)} />}
                </div>
            ))}

            <button
                type="button"
                onClick={onAdd}
                className={`flex w-fit cursor-pointer items-center gap-[10px] pl-[16px] text-[17px] text-[#A5A5A5] transition-colors hover:text-[#262626] ${items.length ? "mt-[16px]" : ""
                    }`}
            >
                <Plus aria-hidden="true" className="h-[16px] w-[16px]" strokeWidth={1.5} />
                Add Item
            </button>
        </section>
    );
}

/** Fee row with a collapsible "who pays" choice */
function FeeSetting({
    label,
    info,
    recommended,
    value,
    onChange,
}: {
    label: string;
    info: string;
    recommended?: FeePayer;
    value: FeePayer | null;
    onChange: (next: FeePayer) => void;
}) {
    const [open, setOpen] = useState(true);
    const name = useId();

    return (
        <div className="flex flex-col gap-[10px]">
            <div className="flex items-center gap-[8px] text-[15px] text-[#262626]">
                <span title={info} aria-label={info} className="text-[#A5A5A5]">
                    <FeeInfoPopover />
                </span>
                {label}
            </div>
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                className="flex w-fit cursor-pointer items-center gap-[5px] text-[13px] text-[#A5A5A5] hover:text-[#262626]"
            >
                <ChevronUp
                    aria-hidden="true"
                    className={`h-[14px] w-[14px] transition-transform ${open ? "" : "rotate-180"}`}
                    strokeWidth={1.5}
                />
                Contributor<span className="text-[#dc2626]">*</span>
            </button>
            {open && (
                <div
                    role="radiogroup"
                    aria-label={`Who pays the ${label.toLowerCase()}`}
                    className="flex flex-col gap-[10px] pl-[16px]"
                >
                    {FEE_PAYERS.map((opt) => (
                        <label key={opt.value} className="flex cursor-pointer items-center gap-[10px] text-[15px] text-[#262626]">
                            <input
                                type="radio"
                                name={name}
                                checked={value === opt.value}
                                onChange={() => {
                                    onChange(opt.value);
                                    setOpen(false);
                                }}
                                className="size-[16px] cursor-pointer accent-[#262626]"
                            />
                            {opt.label}
                            {recommended === opt.value && <span className="text-[#D3D3D3]">(Recommended)</span>}
                        </label>
                    ))}
                </div>
            )}
        </div>
    );
}

/** Index of the last identity question, or -1 */
const lastIdentityIndex = (list: Field[]) => list.reduce((last, f, i) => (inIdentityGroup(f) ? i : last), -1);

/* ---------- Page ---------- */
export default function EditInvoicePage() {
    const params = useParams();
    const invoiceId = params.invoiceId as string;

    const saveQueue = useRef<Promise<Response | null>>(Promise.resolve(null));
    const pendingSaves = useRef(0);
    /** Latest invoice, so async work (uploads) never patches a stale copy */
    const invoiceRef = useRef<Invoice | null>(null);
    const history = useRef({
        past: [] as InvoiceEditorState[],
        future: [] as InvoiceEditorState[],
        lastKey: null as string | null,
        lastAt: 0,
    });
    const dateRef = useRef<HTMLDivElement>(null);
    const trackingRef = useRef<HTMLDivElement>(null);

    const [invoice, setInvoice] = useState<Invoice | null>(null);
    const [notFound, setNotFound] = useState(false);
    const [appCount, setAppCount] = useState(0);
    const [forms, setForms] = useState<FormOption[]>([]);
    const [payoutCard, setPayoutCard] = useState<PayoutCard | null>(null);
    const [view, setView] = useState<View>(1);
    const [saving, setSaving] = useState(false);
    const [canUndo, setCanUndo] = useState(false);
    const [canRedo, setCanRedo] = useState(false);
    const [revision, setRevision] = useState(0);

    const [address, setAddress] = useState("");
    const [editingAddress, setEditingAddress] = useState(false);
    const [description, setDescription] = useState("");
    const [editingDescription, setEditingDescription] = useState(false);
    const [dateOpen, setDateOpen] = useState(false);
    const [trackingOpen, setTrackingOpen] = useState(false);
    const [trackingInfoOpen, setTrackingInfoOpen] = useState(false);
    const [uploadingCover, setUploadingCover] = useState(false);

    const [setLimitOpen, setSetLimitOpen] = useState(false);
    const [cardOpen, setCardOpen] = useState(false);
    const [txOpen, setTxOpen] = useState(false);
    const [publishOpen, setPublishOpen] = useState(false);
    const [publishing, setPublishing] = useState(false);
    const [publicUrl, setPublicUrl] = useState<string | null>(null);
    const [assigning, setAssigning] = useState<{ key: ItemListKey; id: string } | null>(null);
    // TODO: load the tracked form's applicants, grouped by tab
    const [applicantTabs, setApplicantTabs] = useState<ApplicantTab[]>([]);    

    const trackingInfoRef = useRef<HTMLDivElement>(null);

    useDismiss(dateOpen, dateRef, () => setDateOpen(false));
    useDismiss(trackingOpen, trackingRef, () => setTrackingOpen(false));
    useDismiss(trackingInfoOpen, trackingInfoRef, () => setTrackingInfoOpen(false));

    const fields = useMemo(() => invoice?.fields ?? [], [invoice?.fields]);
    /** Invoice premade questions not on the invoice yet */
    const missingPresets = useMemo(() => missingInvoiceCommonQuestions(fields), [fields]);

    /** Question pages; every page has at least one question */
    const pageCount = useMemo(() => Math.max(1, ...fields.map((f) => f.page ?? 1)), [fields]);

    // If the current page disappears (e.g. undoing "add page"), step back to the last one
    useEffect(() => {
        if (typeof view === "number" && view > pageCount) setView(pageCount);
    }, [view, pageCount]);

    /* ---------- Saving ---------- */
    const enqueueSave = (updates: Partial<Invoice>) => {
        const request = saveQueue.current
            .catch(() => null)
            .then(() =>
                fetch(`/api/invoices/${invoiceId}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(updates),
                }),
            );
        saveQueue.current = request;
        pendingSaves.current += 1;
        setSaving(true);
        request.finally(() => {
            pendingSaves.current -= 1;
            if (pendingSaves.current === 0) setSaving(false);
        });
        return request;
    };

    /** Updates local state only */
    const applyLocal = (updates: Partial<Invoice>) => {
        if (!invoiceRef.current) return;
        invoiceRef.current = { ...invoiceRef.current, ...updates };
        setInvoice(invoiceRef.current);
    };

    /** Updates local state and saves */
    const patch = (updates: Partial<Invoice>) => {
        applyLocal(updates);
        enqueueSave(updates);
    };

    /* ---------- Loading ---------- */
    useEffect(() => {
        if (!invoiceId) return;
        let cancelled = false;

        const load = async () => {
            const [invoiceRes, formsRes] = await Promise.all([
                fetch(`/api/invoices/${invoiceId}`, { cache: "no-store" }),
                fetch("/api/invoices/forms", { cache: "no-store" }),
            ]);
            const invoiceJson = await invoiceRes.json().catch(() => null);
            if (cancelled) return;

            if (!invoiceRes.ok || !invoiceJson?.invoice) {
                setNotFound(true);
                return;
            }

            const raw: Invoice = invoiceJson.invoice;
            const loadedFields = withInvoiceBackfills(raw.fields).map((f) =>
                isLockedInvoiceField(f) && !f.required ? { ...f, required: true } : f,
            );
            const inv: Invoice = { ...raw, fields: loadedFields };
            invoiceRef.current = inv;
            history.current = { past: [], future: [], lastKey: null, lastAt: 0 };
            setCanUndo(false);
            setCanRedo(false);
            setInvoice(inv);
            setAppCount(invoiceJson.applicationCount ?? 0);
            setPayoutCard(invoiceJson.payoutCard ?? null);
            setAddress(inv.event_address ?? "");
            setDescription(inv.description ?? "");

            // Save only if defaults or backfills changed something
            if (JSON.stringify(loadedFields) !== JSON.stringify(raw.fields ?? [])) {
                enqueueSave({ fields: loadedFields });
            }

            if (formsRes.ok) {
                const formsJson = await formsRes.json().catch(() => null);
                if (!cancelled) setForms(Array.isArray(formsJson?.forms) ? formsJson.forms : []);
            }
        };

        load();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [invoiceId]);

    /* ---------- History (undo / redo) ---------- */
    const syncHistory = () => {
        setCanUndo(history.current.past.length > 0);
        setCanRedo(history.current.future.length > 0);
    };

    /** Applies a change, records it for undo, and saves */
    const commit = (updates: Partial<InvoiceEditorState>, coalesceKey?: string) => {
        const current = invoiceRef.current;
        if (!current) return;
        const h = history.current;
        const now = Date.now();
        const merge = Boolean(coalesceKey) && coalesceKey === h.lastKey && now - h.lastAt < COALESCE_MS;
        if (!merge) {
            h.past.push(editorSnapshot(current));
            if (h.past.length > MAX_HISTORY) h.past.shift();
        }
        h.future = [];
        h.lastKey = coalesceKey ?? null;
        h.lastAt = now;
        patch(updates);
        syncHistory();
    };

    /** Moves one step between stacks (undo: past → future, redo: future → past) */
    const restore = (from: InvoiceEditorState[], to: InvoiceEditorState[]) => {
        const current = invoiceRef.current;
        const target = from.pop();
        if (!current || !target) return;
        to.push(editorSnapshot(current));
        history.current.lastKey = null;
        patch(target);
        setRevision((r) => r + 1);
        setView((v) => (target.fields !== current.fields ? (typeof v === "number" ? v : 1) : "cart"));
        syncHistory();
    };

    const undo = () => restore(history.current.past, history.current.future);
    const redo = () => restore(history.current.future, history.current.past);

    // Latest handlers for the global key listener
    const shortcuts = useRef({ undo, redo, blocked: false });
    shortcuts.current = { undo, redo, blocked: setLimitOpen || publishOpen || cardOpen || txOpen || Boolean(assigning) };

    useEffect(() => {
        const onKey = (e: globalThis.KeyboardEvent) => {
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

    /* ---------- Field operations (same as the forms editor) ---------- */
    const fieldsNow = () => invoiceRef.current?.fields ?? [];

    const commitFields = (update: (prev: Field[]) => Field[], coalesceKey?: string) => {
        const prev = fieldsNow();
        const next = update(prev);
        if (next === prev) return; // no-op (e.g. a move at the edge)
        commit({ fields: reindex(next) }, coalesceKey);
    };

    const updateField = (id: string, requested: Partial<Field>) => {
        const list = fieldsNow();
        const current = list.find((f) => f.id === id);
        if (!current) return;

        // Locked identity questions always stay required
        const updates = { ...requested };
        if (isLockedInvoiceField(current)) delete updates.required;
        if (!Object.keys(updates).length) return;

        // Follow-ups this change would leave behind, and options that were renamed
        let orphanIds: string[] = [];
        const renames = new Map<string, string>();
        if (updates.type && !CONDITIONAL_TYPES.has(normalizeType(updates.type))) {
            orphanIds = childrenOf(list, current).map((f) => f.id);
        } else if (updates.options) {
            const before = current.options ?? [];
            const after = updates.options;
            if (after.length === before.length) {
                before.forEach((o, i) => {
                    if (o !== after[i]) renames.set(o, after[i]);
                });
            } else if (after.length < before.length) {
                const removed = new Set(before.filter((o) => !after.includes(o)));
                orphanIds = childrenOf(list, current, removed).map((f) => f.id);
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

    /** Deletes fields plus anything that only shows because of them; identity questions stay */
    const deleteFields = (ids: string[]) => {
        const list = fieldsNow();
        const allowed = ids.filter((id) => {
            const f = list.find((x) => x.id === id);
            return f && !isProtectedInvoiceField(f) && !isLockedInvoiceField(f);
        });
        if (!allowed.length) {
            alert(PROTECTED_INVOICE_MESSAGE);
            return;
        }
        const total = withDependents(list, allowed).length;
        if (
            total > allowed.length &&
            !window.confirm("This also deletes the questions that only show for this answer. Delete them?")
        ) {
            return;
        }
        commitFields((prev) => {
            const remove = new Set(withDependents(prev, allowed));
            return prev.filter((f) => !remove.has(f.id));
        });
    };

    const duplicateField = (id: string) =>
        commitFields((prev) => {
            const i = prev.findIndex((f) => f.id === id);
            if (i === -1) return prev;
            const source = prev[i];
            const fromIdentity = inIdentityGroup(source);
            const copy: Field = {
                ...source,
                id: crypto.randomUUID(),
                field_key: uniqueKeyFactory(prev)(`${source.field_key || "custom"}_copy`),
                options: [...(source.options ?? [])],
                // Copies of identity questions leave the identity block
                ...(fromIdentity ? { group: undefined } : {}),
            };
            const at = (fromIdentity ? lastIdentityIndex(prev) : i) + 1;
            return [...prev.slice(0, at), copy, ...prev.slice(at)];
        });

    /**
    * Inserts after `afterId`, or at the end of the active page when null.
    * `sameGroup`: new fields join the anchor's group (one is created if the anchor has none).
    * The identity block stays as is: anything added from it goes right after it.
    */
    const insertFields = (
        afterId: string | null,
        choice: AddChoice,
        { sameGroup = false, keepCondition = true } = {},
    ) =>
        commitFields((prev) => {
            let i = afterId ? prev.findIndex((f) => f.id === afterId) : -1;
            let joinGroup = sameGroup;
            if (i >= 0 && inIdentityGroup(prev[i])) {
                i = lastIdentityIndex(prev);
                joinGroup = false;
            }
            const anchor = i >= 0 ? prev[i] : undefined;
            const page = anchor?.page ?? (typeof view === "number" ? view : 1);
            const uniqueKey = uniqueKeyFactory(prev);

            const newField = (type: string): Field =>
                type === MEDIA_TYPE
                    ? {
                        ...makeField("plain_text", page),
                        type: MEDIA_TYPE,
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
            if (joinGroup && anchor) {
                const group = anchor.group || `group_${crypto.randomUUID().slice(0, 8)}`;
                created = created.map((f) => ({ ...f, group }));
                if (!anchor.group) base = prev.map((f) => (f.id === anchor.id ? { ...f, group } : f));
            }

            // No anchor: end of the page
            const at = i >= 0 ? i + 1 : prev.reduce((last, f, idx) => ((f.page ?? 1) <= page ? idx + 1 : last), 0);
            return [...base.slice(0, at), ...created, ...base.slice(at)];
        });

    const moveBlock = (firstId: string, dir: -1 | 1) =>
        commitFields((prev) => {
            const blocks = toBlocks(prev);
            const from = blocks.findIndex((b) => b.items.some((f) => f.id === firstId));
            const to = from + dir;
            if (from === -1 || to < 0 || to >= blocks.length) return prev;
            // Blocks don't cross pages
            if ((blocks[to].items[0].page ?? 1) !== (blocks[from].items[0].page ?? 1)) return prev;
            // The identity block stays at the top
            if (inIdentityGroup(blocks[from].items[0]) || inIdentityGroup(blocks[to].items[0])) return prev;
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
        const list = fieldsNow();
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

            const child: Field = makeField("short_text", prev[i].page ?? 1, {
                label: "Follow-up question",
                conditional: { fieldKey: key, value: option },
            });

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
        const total = withDependents(fieldsNow(), ids).length;
        if (!window.confirm(`Remove this condition and its ${total} question${total === 1 ? "" : "s"}?`)) return;
        commitFields((prev) => {
            const remove = new Set(withDependents(prev, ids));
            return prev.filter((f) => !remove.has(f.id));
        });
    };

    /* ---------- Pages ---------- */
    /** Adds a page (before the cart) that starts with one free-response question */
    const addPage = () => {
        const page = pageCount + 1;
        commitFields((prev) => [...prev, makeField("short_text", page)]);
        setView(page);
    };

    /** Swaps a page with its neighbour; page 1 (identity + tracking) stays first */
    const movePage = (page: number, dir: -1 | 1) => {
        const target = page + dir;
        if (page === 1 || target < 2 || target > pageCount) return;
        commitFields((prev) => swapPages(prev, page, target));
        // Keep showing the same content
        setView((v) => (v === page ? target : v === target ? page : v));
    };

    /** Deletes a page and its questions (plus follow-ups that depend on them); later pages shift down */
    const deletePage = (page: number) => {
        if (page === 1) return;
        const list = fieldsNow();
        const ids = list.filter((f) => (f.page ?? 1) === page).map((f) => f.id);
        const total = withDependents(list, ids).length;
        if (!window.confirm(`Delete page ${page} and its ${total} question${total === 1 ? "" : "s"}?`)) return;
        commitFields((prev) => removePage(prev, page, new Set(withDependents(prev, ids))));
        setView((v) => (typeof v === "number" && v >= page ? Math.max(1, v - 1) : v));
    };

    /** Uploads an image/file added inside a question and returns its public URL */
    const uploadMedia = async (file: File) => {
        const { supabase } = await import("@/lib/supabase/browser");
        const ext = (file.name.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
        const path = `invoice-media/${invoiceId}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("konfolio-images").upload(path, file, { upsert: false });
        if (error) throw error;
        return supabase.storage.from("konfolio-images").getPublicUrl(path).data.publicUrl;
    };

    /* ---------- Cart ---------- */
    /** Changes one item list; no-ops (e.g. a move at the edge) aren't recorded */
    const updateList = (key: ItemListKey, fn: (list: InvoiceItem[]) => InvoiceItem[]) => {
        const list = invoiceRef.current?.[key] ?? [];
        const next = fn(list);
        if (next === list) return;
        commit({ [key]: next } as Partial<InvoiceEditorState>);
    };

    const addItem = (key: ItemListKey) => updateList(key, (list) => [...list, newInvoiceItem()]);

    const insertItemAfter = (key: ItemListKey, id: string) =>
        updateList(key, (list) => {
            const next = [...list];
            next.splice(list.findIndex((i) => i.id === id) + 1, 0, newInvoiceItem());
            return next;
        });

    const moveItem = (key: ItemListKey, id: string, dir: -1 | 1) =>
        updateList(key, (list) => {
            const from = list.findIndex((i) => i.id === id);
            const to = from + dir;
            if (from === -1 || to < 0 || to >= list.length) return list;
            const next = [...list];
            [next[from], next[to]] = [next[to], next[from]];
            return next;
        });

    const updateItem = (key: ItemListKey, id: string, updates: Partial<InvoiceItem>) =>
        updateList(key, (list) => list.map((i) => (i.id === id ? { ...i, ...updates } : i)));

    // No confirm: undo brings it back
    const deleteItem = (key: ItemListKey, id: string) => updateList(key, (list) => list.filter((i) => i.id !== id));

    const uploadItemImage = async (file: File) => {
        const { supabase } = await import("@/lib/supabase/browser");
        const ext = (file.name.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
        const path = `invoice-items/${invoiceId}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("konfolio-images").upload(path, file, { upsert: false });
        if (error) throw error;
        return supabase.storage.from("konfolio-images").getPublicUrl(path).data.publicUrl;
    };

    /** Props shared by both item sections */
    const sectionProps = (key: ItemListKey) => ({
        items: invoice?.[key] ?? [],
        revision,
        onAdd: () => addItem(key),
        onInsertAfter: (id: string) => insertItemAfter(key, id),
        onMove: (id: string, dir: -1 | 1) => moveItem(key, id, dir),
        onChange: (id: string, updates: Partial<InvoiceItem>) => updateItem(key, id, updates),
        onDelete: (id: string) => deleteItem(key, id),
        onUploadImage: uploadItemImage,
        onAssign: (id: string) => setAssigning({ key, id }),
    });

    const assignItem = assigning ? invoice?.[assigning.key]?.find((i) => i.id === assigning.id) ?? null : null;

    /* ---------- Actions ---------- */
    const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setUploadingCover(true);
        try {
            const { supabase } = await import("@/lib/supabase/browser");
            const ext = (file.name.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
            const path = `invoice-covers/${invoiceId}.${ext}`;
            const { error } = await supabase.storage.from("konfolio-images").upload(path, file, { upsert: true });
            if (error) throw error;
            const { data } = supabase.storage.from("konfolio-images").getPublicUrl(path);
            patch({ cover_image_url: data.publicUrl });
        } catch (err) {
            console.error("Cover upload failed:", err);
            alert("Cover upload failed. Try again.");
        } finally {
            setUploadingCover(false);
        }
    };

    const handlePublish = async () => {
        const problem = invoiceRef.current ? invoicePublishProblem(invoiceRef.current) : null;
        if (problem) {
            setView("cart");
            alert(problem);
            return;
        }

        setPublishing(true);
        try {
            await saveQueue.current.catch(() => null); // publish the latest saved state
            const res = await fetch(`/api/invoices/${invoiceId}/publish`, { method: "POST" });
            const json = await res.json().catch(() => ({}));
            if (res.ok) {
                setPublicUrl(json.publicUrl);
                setPublishOpen(true);
                applyLocal({ status: json.status ?? "receiving" });
            } else {
                alert(json.error || "Couldn't publish the invoice.");
            }
        } finally {
            setPublishing(false);
        }
    };

    const handlePreview = async () => {
        const tab = window.open("", "_blank");
        if (!tab) {
            alert("Please allow pop-ups to open the invoice preview.");
            return;
        }
        tab.opener = null;
        await saveQueue.current.catch(() => null);
        tab.location.replace(`/organizer/invoices/${invoiceId}/preview`);
    };

    const saveTracking = (next: Tracking) => {
        const linked = forms.find((f) => f.id === next.formId);
        patch({
            form_id: next.formId || null,
            form_title: linked?.title ?? null,
            tab: next.tab || null,
            allow_unlisted: next.allowUnlisted,
        });
        setTrackingOpen(false);
    };

    /* ---------- Render ---------- */
    if (notFound) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-[#F7F7F7]">
                <p className="font-inter text-[14px] text-[#A5A5A5]">Invoice not found.</p>
            </main>
        );
    }

    if (!invoice) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-[#F7F7F7]">
                <p className="font-inter text-[14px] text-[#A5A5A5]">Loading…</p>
            </main>
        );
    }

    /* ---------- Rendering fields (same as the forms editor) ---------- */
    const trackedTitle = forms.find((f) => f.id === invoice.form_id)?.title ?? invoice.form_title ?? "Untitled Form";

    /** Sits under the identity questions, inside their block */
    const trackingLine = (
        <div
            ref={trackingRef}
            className="relative mt-[40px] flex flex-wrap items-center gap-[8px] font-inter text-[15px] text-[#262626]"
        >
            <div ref={trackingInfoRef} className="relative flex">
                <button
                    type="button"
                    onClick={() => setTrackingInfoOpen((v) => !v)}
                    aria-label="About payment tracking"
                    aria-expanded={trackingInfoOpen}
                    className="flex size-[18px] cursor-pointer items-center justify-center"
                >
                    <InfoIcon />
                </button>

                <div style={INFO_POPOVER_STYLE}>
                    <InfoPopover
                        open={trackingInfoOpen}
                        text={TRACKING_INFO}
                        onClose={() => setTrackingInfoOpen(false)}
                        width={245}
                    />
                </div>
            </div>
            {invoice.form_id ? (
                <>
                    <span>Payment tracking referencing to</span>
                    <Link href={`/organizer/forms/${invoice.form_id}`} className="italic underline hover:opacity-70">
                        {trackedTitle} - {invoice.tab || DEFAULT_TRACKING_TAB}
                    </Link>
                </>
            ) : (
                <span>Payment tracking isn&apos;t linked to a form</span>
            )}
            <button
                type="button"
                aria-label="Edit payment tracking"
                aria-expanded={trackingOpen}
                onClick={() => setTrackingOpen((v) => !v)}
                className="cursor-pointer text-[#262626] hover:opacity-70"
            >
                <Pencil className="h-4 w-4" strokeWidth={1.5} />
            </button>

            {trackingOpen && (
                <TrackingEditor
                    forms={forms}
                    initial={{
                        formId: invoice.form_id ?? "",
                        tab: invoice.tab ?? "",
                        allowUnlisted: Boolean(invoice.allow_unlisted),
                    }}
                    onSave={saveTracking}
                    onCancel={() => setTrackingOpen(false)}
                />
            )}
        </div>
    );

    const activePage = typeof view === "number" ? view : 1;
    const pageFields = fields.filter((f) => (f.page ?? 1) === activePage);
    const blockIds = toBlocks(pageFields).map((b) => b.items[0].id);
    const identityBlockId = toBlocks(fields).find((b) => inIdentityGroup(b.items[0]))?.items[0].id ?? null;

    const renderBlock = (block: Field[]) => {
        const first = block[0];
        const index = blockIds.indexOf(first.id);
        const isDivider = block.length === 1 && first.type === "divider";
        const isIdentity = first.id === identityBlockId;
        // Identity block is pinned to the top
        const canMoveUp = !isIdentity && index > 0 && blockIds[index - 1] !== identityBlockId;
        const canMoveDown = !isIdentity && index !== -1 && index < blockIds.length - 1;

        return (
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
                                requiredLocked={isLockedInvoiceField(field)}
                                canDelete={!isLockedInvoiceField(field)}
                            />
                        </div>
                    ))}
                </div>

                {isIdentity && trackingLine}

                {!isDivider && (
                    <BlockRail
                        noun={block.length > 1 ? "group" : "question"}
                        canMoveUp={canMoveUp}
                        canMoveDown={canMoveDown}
                        onMoveUp={() => moveBlock(first.id, -1)}
                        onMoveDown={() => moveBlock(first.id, 1)}
                        onDelete={() => deleteFields(block.map((f) => f.id))}
                        onAdd={(choice) => insertFields(block[block.length - 1].id, choice, { sameGroup: choice.kind === "type" })}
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
                        canRemove={!run.items.some(isProtectedInvoiceField)}
                        onRemove={() => removeCondition(run.items.map((f) => f.id))}
                    >
                        {withGaps(blockNodes(run.items), "h-[50px]", true)}
                    </ConditionalSection>
                ),
            },
        ];
    });

    const title = invoice.title || "Untitled Invoice Form";
    const coverVisible = invoice.show_cover ?? true;
    const renderNavigator = (menuSide: "top" | "bottom") => (
        <InvoicePageNavigator
            pageCount={pageCount}
            view={view}
            menuSide={menuSide}
            onSelect={setView}
            onAdd={addPage}
            onMovePage={movePage}
            onDeletePage={deletePage}
        />
    );

    return (
        <CommonQuestionsProvider value={missingPresets}>
            <main className={`flex min-h-screen flex-col bg-[#F7F7F7] ${setLimitOpen || publishOpen || cardOpen || txOpen || assigning ? "h-screen overflow-hidden" : ""}`}>
                <Navbar />

                {/* Header */}
                <div className="px-[25px] pt-[30px] sm:px-10 lg:px-[150px]">
                    <div className="mx-auto flex w-full max-w-[1212px] flex-wrap items-start justify-between gap-4">
                        <div className="flex flex-col gap-[6px]">
                            <div className="flex items-center gap-[12px] font-inter text-[20px] leading-[140%] text-[#262626]">
                                <Link href="/my-forms" aria-label="Back to My Forms" className="hover:opacity-70">
                                    <ArrowLeft className="h-6 w-6" strokeWidth={1.5} />
                                </Link>
                                <span>{title}</span>
                                <span aria-hidden="true">/</span>
                                <span>Edit Form</span>
                            </div>
                            <div className="flex items-center gap-[15px] pl-[36px] font-inter text-[13px] text-[#A5A5A5]">
                                <span className="flex items-center gap-[5px] text-[#262626]">
                                    <span
                                        className={`h-[7px] w-[7px] rounded-full ${invoice.status === "receiving" ? "bg-[#14B814]" : "bg-[#A5A5A5]"
                                            }`}
                                    />
                                    <span className="capitalize">{invoice.status || "draft"}</span>
                                </span>
                                <span>
                                    {appCount} application{appCount === 1 ? "" : "s"}
                                </span>
                                <span aria-current="page" className="underline">
                                    Edit Form
                                </span>
                                {saving && <span>Saving…</span>}
                            </div>
                        </div>

                        <div className="flex items-center gap-[10px]">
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

                            <SecondaryButton onClick={() => setSetLimitOpen(true)} className="!h-[34px]">
                                Set Limit
                            </SecondaryButton>
                            <PrimaryButton
                                href="#"
                                icon="none"
                                ariaLabel={publishing ? "Publishing" : "Publish"}
                                onClick={(e) => {
                                    e.preventDefault();
                                    if (!publishing) void handlePublish();
                                }}
                                className={`!h-[34px] w-[150px] font-inter ${publishing ? "pointer-events-none opacity-50" : ""}`}
                            >
                                {publishing ? "Publishing…" : "Publish"}
                            </PrimaryButton>
                            <button
                                type="button"
                                onClick={handlePreview}
                                aria-label="Preview invoice in a new tab"
                                title="Preview invoice"
                                className="flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full border border-[#262626] hover:bg-black/5"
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

                {renderNavigator("bottom")}

                {/* Content */}
                <div className="flex flex-1 flex-col px-5 pb-[40px]">
                    <div
                        className={`mx-auto flex w-full flex-1 flex-col gap-[30px] ${view === "cart" ? "max-w-[1332px]" : "max-w-[960px]"
                            }`}
                    >
                        {view !== "cart" ? (
                            <>
                                {/* Cover */}
                                <div className="relative h-[200px] w-full overflow-hidden rounded-[15px] bg-white">
                                    {invoice.cover_image_url && (
                                        <Image
                                            src={invoice.cover_image_url}
                                            alt="Cover"
                                            width={960}
                                            height={200}
                                            className={`h-full w-full object-cover transition-opacity ${coverVisible ? "" : "opacity-40"}`}
                                        />
                                    )}

                                    <div className="absolute right-[12px] top-[12px] flex items-center gap-[10px]">
                                        {invoice.cover_image_url && (
                                            <button
                                                type="button"
                                                aria-label="Remove cover image"
                                                onClick={() => patch({ cover_image_url: null })}
                                                className="cursor-pointer text-[#A5A5A5] hover:text-[#FF4603]"
                                            >
                                                <X className="h-4 w-4" strokeWidth={1.5} />
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            aria-label={coverVisible ? "Hide cover from applicants" : "Show cover to applicants"}
                                            aria-pressed={!coverVisible}
                                            onClick={() => patch({ show_cover: !coverVisible })}
                                            className="cursor-pointer text-[#A5A5A5] hover:text-[#262626]"
                                        >
                                            {coverVisible ? (
                                                <Eye className="h-[18px] w-[18px]" strokeWidth={1.5} />
                                            ) : (
                                                <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.5} />
                                            )}
                                        </button>
                                    </div>

                                    <label className="absolute bottom-[12px] right-[12px] cursor-pointer text-[#A5A5A5] hover:text-[#262626]">
                                        {uploadingCover ? (
                                            <span className="font-inter text-[12px]">Uploading…</span>
                                        ) : (
                                            <ImageIcon aria-label="Upload cover image" className="h-[18px] w-[18px]" strokeWidth={1.5} />
                                        )}
                                        <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
                                    </label>
                                </div>

                                {/* Details */}
                                {view === 1 && (
                                    <div className="mb-[40px] flex flex-col gap-[25px]">
                                        <div className="flex flex-col gap-[10px]">
                                            <h1 className="m-0 font-inter text-[28px] font-medium text-[#262626]">{title}</h1>

                                            {/* Due date */}
                                            <div ref={dateRef} className="relative flex items-center gap-[8px] text-[14px] text-[#262626]">
                                                <button
                                                    type="button"
                                                    aria-expanded={dateOpen}
                                                    onClick={() => setDateOpen((v) => !v)}
                                                    className="flex cursor-pointer items-center gap-[8px] text-left hover:text-[#A5A5A5]"
                                                >
                                                    <Calendar aria-hidden="true" className="h-4 w-4 text-[#A5A5A5]" strokeWidth={1.2} />
                                                    {invoice.due_date ? `Due on ${formatEventDate(invoice.due_date)}` : "No due date"}
                                                </button>

                                                {dateOpen && (
                                                    <div className="absolute left-0 top-full z-40 mt-[8px] flex flex-col items-start gap-[6px]">
                                                        <EventCalendar
                                                            start={invoice.due_date ?? ""}
                                                            end={invoice.due_date ?? ""}
                                                            onChange={(start) => {
                                                                patch({ due_date: start });
                                                                setDateOpen(false);
                                                            }}
                                                        />
                                                        {invoice.due_date && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    patch({ due_date: null });
                                                                    setDateOpen(false);
                                                                }}
                                                                className="cursor-pointer rounded-full bg-white px-[12px] py-[4px] font-inter text-[13px] text-[#262626] shadow-[2px_4px_25px_rgba(0,0,0,0.12)] hover:bg-[#F7F7F7]"
                                                            >
                                                                No due date
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Address */}
                                            <div className="flex items-center gap-[8px] text-[14px] text-[#262626]">
                                                <MapPin aria-hidden="true" className="h-4 w-4 text-[#A5A5A5]" strokeWidth={1.2} />
                                                {editingAddress ? (
                                                    <input
                                                        type="text"
                                                        autoFocus
                                                        value={address}
                                                        onChange={(e) => setAddress(e.target.value)}
                                                        onKeyDown={blurOnEnter}
                                                        onBlur={() => {
                                                            setEditingAddress(false);
                                                            patch({ event_address: address.trim() || null });
                                                        }}
                                                        placeholder="Event Address"
                                                        className="rounded-[8px] border border-[#E9E9E9] bg-white px-[8px] py-[2px] text-[14px] text-[#262626] outline-none focus:border-[#C0BDB4]"
                                                    />
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingAddress(true)}
                                                        className="text-left hover:text-[#A5A5A5]"
                                                    >
                                                        {invoice.event_address || "Event Address"}
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {/* Tags */}
                                        <div className="flex flex-wrap items-center gap-[10px]">
                                            <TagPicker selected={invoice.tags ?? []} onChange={(next) => patch({ tags: next })} />
                                            {(invoice.tags ?? []).map((tag) => (
                                                <span
                                                    key={tag}
                                                    className="inline-flex h-[30px] items-center gap-[8px] rounded-full bg-white px-[15px] font-inter text-[15px] text-[#262626]"
                                                >
                                                    {tag}
                                                    <button
                                                        type="button"
                                                        aria-label={`Remove ${tag}`}
                                                        onClick={() => patch({ tags: (invoice.tags ?? []).filter((t) => t !== tag) })}
                                                        className="cursor-pointer text-[17px] leading-none text-[#A5A5A5] hover:text-[#262626]"
                                                    >
                                                        ×
                                                    </button>
                                                </span>
                                            ))}
                                        </div>

                                        {/* Description */}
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
                                                    patch({ description });
                                                }}
                                                rows={3}
                                                placeholder="Tell applicants about this invoice."
                                                className="resize-none overflow-hidden rounded-[10px] border border-[#E9E9E9] bg-white px-[14px] py-[10px] font-inter text-[15px] leading-[140%] text-[#262626] outline-none focus:border-[#C0BDB4]"
                                            />
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => setEditingDescription(true)}
                                                className={`whitespace-pre-line text-left font-inter text-[15px] leading-[140%] hover:opacity-70 ${description ? "text-[#262626]" : "text-[#A5A5A5]"
                                                    }`}
                                            >
                                                {description || "Tell applicants about this invoice."}
                                            </button>
                                        )}
                                    </div>
                                )}

                                {/* Questions (editable, same as the forms editor) */}
                                <div className="flex flex-col">
                                    {withGaps(topNodes, "h-[50px] md:h-[150px]", false)}

                                    {/* Hover below the last question to add one at the end */}
                                    <InsertGap className="h-[50px] md:h-[150px]" onAdd={(choice) => insertFields(null, choice)} />
                                </div>

                                {/* Fallback if the identity block is ever missing */}
                                {!identityBlockId && view === 1 && trackingLine}
                            </>
                        ) : (
                            /* Cart: same layout as the published checkout (components/checkout) */
                            <div className="flex flex-1 flex-col gap-[15px] md:px-[60px] lg:flex-row lg:items-stretch">
                                {/* Items (md padding leaves room for the item rail on the left) */}
                                <div className="flex min-w-0 flex-1 flex-col gap-[55px] lg:self-start lg:pt-[12px]">
                                    <ItemSection label="Your Items" required {...sectionProps("items")} />
                                    <ItemSection label="Add Ons" {...sectionProps("add_ons")} />
                                </div>

                                {/* Payment settings: stacks below on small screens, sticky column from lg */}
                                <aside className="flex flex-col gap-[40px] rounded-[15px] bg-white p-[16px] font-inter lg:min-h-[520px] lg:w-[380px] lg:shrink-0">
                                    <div className="flex flex-col rounded-[15px] bg-[#F7F7F7] px-[12px] py-[14px]">
                                        <p className="m-0 text-[17px] leading-[140%] text-[#262626]">Receive Payment</p>
                                        <p className="m-0 text-[12px] text-[#A5A5A5]">Applicants will pay to this card.</p>
                                        <div className="mt-[22px] flex items-center justify-between text-[15px] text-[#262626]">
                                            <span>{payoutCard?.label ?? "No card added"}</span>
                                            {payoutCard && <span>**{payoutCard.last4}</span>}
                                        </div>
                                        <div className="mt-[22px] flex flex-wrap items-center gap-[12px]">
                                            <button
                                                type="button"
                                                onClick={() => setCardOpen(true)}
                                                className="flex h-[22px] min-w-[95px] cursor-pointer items-center justify-center rounded-full bg-[#262626] px-[16px] text-[13px] text-white hover:bg-black"
                                            >
                                                {payoutCard ? "My Card" : "Add Card"}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setTxOpen(true)}
                                                className="flex h-[22px] min-w-[98px] cursor-pointer items-center justify-center rounded-full border border-[#262626] px-[16px] text-[13px] text-[#262626] hover:bg-black/5"
                                            >
                                                Transactions
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex flex-col gap-[16px]">
                                        <h2 className="m-0 text-[17px] font-normal leading-[140%] text-[#262626]">Applied Fees</h2>
                                        <FeeSetting
                                            label="Processor Fee"
                                            info={PROCESSOR_FEE_INFO}
                                            value={invoice.processor_fee_payer}
                                            onChange={(next) => commit({ processor_fee_payer: next })}
                                        />
                                        <FeeSetting
                                            label="Service Fee"
                                            info={SERVICE_FEE_INFO}
                                            recommended={RECOMMENDED_SERVICE_FEE_PAYER}
                                            value={invoice.service_fee_payer}
                                            onChange={(next) => commit({ service_fee_payer: next })}
                                        />
                                    </div>

                                    <label className="flex cursor-pointer items-center gap-[10px] text-[15px] text-[#262626]">
                                        <input
                                            type="checkbox"
                                            checked={invoice.allow_note ?? true}
                                            onChange={(e) => commit({ allow_note: e.target.checked })}
                                            className="size-[16px] cursor-pointer accent-[#262626]"
                                        />
                                        Allow applicants to leave a note.
                                    </label>
                                </aside>
                            </div>
                        )}

                        <div className="mt-auto">{renderNavigator("top")}</div>
                    </div>
                </div>

                {setLimitOpen && (
                    <SetLimitModal
                        formTitle={title}
                        formId={invoiceId}
                        applicationsCount={appCount}
                        onClose={() => setSetLimitOpen(false)}
                    />
                )}
                {publishOpen && publicUrl && (
                    <PublishFormModal
                        formTitle={title}
                        publicUrl={publicUrl}
                        formId={invoiceId}
                        onClose={() => setPublishOpen(false)}
                    />
                )}
                {cardOpen && (
                    <PayoutCardModal
                        current={payoutCard}
                        onClose={() => setCardOpen(false)}
                        onSaved={(card) => {
                            setPayoutCard(card);
                            setCardOpen(false);
                        }}
                    />
                )}
                {txOpen && <TransactionsModal onClose={() => setTxOpen(false)} />}

                <AssignApplicantModal
                    open={Boolean(assignItem)}
                    onClose={() => setAssigning(null)}
                    itemName={assignItem?.name ?? ""}
                    tabs={applicantTabs}
                    selectedIds={assignItem?.assigned_to ?? []}
                    onChange={(next) => assigning && updateItem(assigning.key, assigning.id, { assigned_to: next })}
                />
            </main>
        </CommonQuestionsProvider>
    );
}