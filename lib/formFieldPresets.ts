import { MERCH_COMMON_DEFAULTS } from "@/lib/merchCategories";
import { DEFAULT_WORD_LIMIT } from "@/components/FieldRenderer";

export type Field = {
  id: string;
  type: string;
  label: string;
  field_key: string;
  required: boolean;
  placeholder: string;
  options: string[];
  sortOrder: number;
  page: number;
  conditional?: { fieldKey: string; value: string } | null;
  width?: "half" | "full";
  /** Consecutive fields with the same group share a block */
  group?: string;
  wordLimit?: number;
  /** Body text style */
  textStyle?: "heading" | "body";
  /** Import File: allowed type ids; empty/unset = any file */
  acceptTypes?: string[];
};

export const OPTION_TYPES = new Set(["radio", "checkbox", "dropdown"]);
const NON_QUESTION_TYPES = new Set(["plain_text", "divider", "media"]);
const DEFAULT_LABELS: Record<string, string> = { plain_text: "Body Text", divider: "Divider" };

export const isQuestionType = (type: string) => !NON_QUESTION_TYPES.has(type);

export const PROTECTED_FIELD_KEYS = ["first_name", "last_name", "preferred_name", "email", "business_name"];

/** Default blocks for built-in questions; back-fills forms saved before groups existed */
export const DEFAULT_GROUPS: Record<string, string> = {
  first_name: "name",
  last_name: "name",
  preferred_name: "name",
  business_name: "contact",
  email: "contact",
  partner_first_name: "partner_name",
  partner_last_name: "partner_name",
  partner_preferred_name: "partner_name",
  partner_business_name: "partner_contact",
  partner_email: "partner_contact",
  konfolio_link: "links",
  portfolio_link: "links",
  social_media_link: "socials",
  online_shop: "socials",
  additional_link: "socials",
  vend_experience_1: "vend_experience",
  vend_experience_2: "vend_experience",
  vend_experience_3: "vend_experience",
  vend_experience_4: "vend_experience",
  first_choice: "table_option",
  second_choice: "table_option",
};

/** Maps legacy type names to the ones the editor uses */
export function normalizeType(type: string) {
  switch (type) {
    case "text":
      return "short_text";
    case "textarea":
      return "long_text";
    case "select":
      return "dropdown";
    case "single_choice":
    case "multiple_choice":
      return "radio";
    case "multi_choice":
      return "checkbox";
    default:
      return type;
  }
}

export function makeField(type: string, page: number, overrides: Partial<Field> = {}): Field {
  return {
    id: crypto.randomUUID(),
    type,
    label: DEFAULT_LABELS[type] ?? "Question",
    field_key: `custom_${crypto.randomUUID().slice(0, 8)}`,
    required: isQuestionType(type),
    placeholder: "",
    options: OPTION_TYPES.has(type) ? ["Option 1"] : [],
    sortOrder: 0,
    page,
    ...(type === "long_text" ? { wordLimit: DEFAULT_WORD_LIMIT } : {}),
    ...overrides,
  };
}

/** Hands out field keys that aren't used yet */
export function uniqueKeyFactory(fields: Pick<Field, "field_key">[]) {
  const used = new Set(fields.map((f) => f.field_key));
  return (base: string) => {
    let key = base;
    let n = 2;
    while (used.has(key)) key = `${base}_${n++}`;
    used.add(key);
    return key;
  };
}

const groupId = (name: string) => `${name}_${crypto.randomUUID().slice(0, 6)}`;

/* ---------- Common Questions ---------- */
export type CommonQuestionId =
  | "table_sharing"
  | "sales_permit"
  | "vending_experience"
  | "table_option"
  | "notice_cutoff"
  | "terms";

export const COMMON_QUESTIONS: { id: CommonQuestionId; label: string; type: string }[] = [
  { id: "table_sharing", label: "Table Sharing", type: "radio" },
  { id: "sales_permit", label: "Sales Permit", type: "dropdown" },
  { id: "vending_experience", label: "Vending Experience", type: "short_text" },
  { id: "table_option", label: "Table Option", type: "dropdown" },
  { id: "notice_cutoff", label: "Notice Cutoff Date", type: "date" },
  { id: "terms", label: "Terms & Agreement", type: "radio" },
];

type PresetContext = { page: number; uniqueKey: (base: string) => string };

export function buildCommonQuestion(id: CommonQuestionId, { page, uniqueKey }: PresetContext): Field[] {
  const q = (type: string, label: string, key: string, extra: Partial<Field> = {}) =>
    makeField(type, page, { label, field_key: uniqueKey(key), required: true, ...extra });

  switch (id) {
    case "table_sharing": {
      const sharing = q("radio", "Are you sharing a table?", "sharing_table", { options: ["Yes", "No"] });
      const conditional = { fieldKey: sharing.field_key, value: "Yes" };
      const nameGroup = groupId("partner_name");
      const contactGroup = groupId("partner_contact");
      const partner = (label: string, key: string, group: string) =>
        q("short_text", label, key, { required: false, group, conditional });
      return [
        sharing,
        q("radio", "Do you have a partner?", "has_partner", {
          options: ["Yes, I have a partner.", "No, I need a partner."],
          conditional,
        }),
        makeField("plain_text", page, {
          field_key: uniqueKey("partner_info_text"),
          placeholder: "Table partner information:",
          conditional,
        }),
        partner("First Name", "partner_first_name", nameGroup),
        partner("Last Name", "partner_last_name", nameGroup),
        partner("Preferred Name", "partner_preferred_name", nameGroup),
        partner("Business Name", "partner_business_name", contactGroup),
        partner("Email", "partner_email", contactGroup),
        makeField("plain_text", page, {
          field_key: uniqueKey("partner_note_text"),
          placeholder: "Please fill in the application jointly and as accurately as possible.",
          conditional,
        }),
      ];
    }
    case "sales_permit":
      return [
        q("dropdown", "Do you have a valid sales permit in California (CA)?", "sales_permit", {
          options: ["Yes", "No, but I will have it before the event.", "No"],
        }),
      ];
    case "vending_experience": {
      const group = groupId("vend_experience");
      return [1, 2, 3, 4].map((n) =>
        q("short_text", `Vending Experience ${n}`, `vend_experience_${n}`, { required: false, group }),
      );
    }
    case "table_option": {
      const group = groupId("table_option");
      return [
        q("dropdown", "First-Choice Option", "first_choice", { options: ["Option 1", "Option 2"], group }),
        q("dropdown", "Second-Choice Option", "second_choice", { options: ["Option 1", "Option 2"], group }),
      ];
    }
    case "notice_cutoff":
      return [q("date", "What is the latest date we can inform you of an opening?", "latest_opening_date")];
    case "terms":
      return [
        q("radio", "I agree to the Terms of Service of Event Name.", "terms_agreement", {
          options: ["Yes, I agree."],
        }),
      ];
  }
}

/** Field keys each preset creates; a preset counts as deleted when none are left in the form */
const PRESET_KEYS: Record<CommonQuestionId, string[]> = {
  table_sharing: ["sharing_table"],
  sales_permit: ["sales_permit"],
  vending_experience: ["vend_experience_1", "vend_experience_2", "vend_experience_3", "vend_experience_4"],
  table_option: ["first_choice", "second_choice"],
  notice_cutoff: ["latest_opening_date"],
  terms: ["terms_agreement"],
};

/** Premade questions that were deleted from the form */
export const missingCommonQuestions = (fields: Pick<Field, "field_key">[]) => {
  const keys = new Set(fields.map((f) => f.field_key));
  return COMMON_QUESTIONS.filter((q) => !PRESET_KEYS[q.id].some((k) => keys.has(k)));
};

/* ---------- Defaults for a new form ---------- */
export function createDefaultFields(): Field[] {
  const page = 1;
  const uniqueKey = uniqueKeyFactory([]);
  const ctx = { page, uniqueKey };
  const field = (type: string, label: string, key: string, extra: Partial<Field> = {}) =>
    makeField(type, page, { label, field_key: uniqueKey(key), required: true, ...extra });

  const list: Field[] = [
    field("short_text", "First Name", "first_name", { group: "name" }),
    field("short_text", "Last Name", "last_name", { group: "name" }),
    field("short_text", "Preferred Name", "preferred_name", { group: "name", required: false }),
    field("short_text", "Business Name", "business_name", { group: "contact" }),
    field("short_text", "Email", "email", { group: "contact" }),
    field("short_text", "Location", "location", { required: false }),
    ...buildCommonQuestion("table_sharing", ctx),
    field("short_text", "Konfolio Link", "konfolio_link", { group: "links", placeholder: "https://konfolio.com/" }),
    field("short_text", "Portfolio Link", "portfolio_link", { group: "links", required: false }),
    field("short_text", "Social Media Link", "social_media_link", { group: "socials" }),
    field("short_text", "Online Shop", "online_shop", { group: "socials" }),
    field("short_text", "Additional Link", "additional_link", { group: "socials", required: false }),
    field("dropdown", "Your Merchandise", "merchandise", { options: [...MERCH_COMMON_DEFAULTS] }),
    ...buildCommonQuestion("sales_permit", ctx),
    field("checkbox", "Have you vended for us previously?", "previous_vending", {
      options: ["2025", "2024", "2023", "Yes, but not listed above.", "No, I have not."],
    }),
    ...buildCommonQuestion("vending_experience", ctx),
    ...buildCommonQuestion("table_option", ctx),
    ...buildCommonQuestion("notice_cutoff", ctx),
    ...buildCommonQuestion("terms", ctx),
  ];

  return list.map((f, i) => ({ ...f, sortOrder: i }));
}

/* ---------- Layout helpers ---------- */
export type Run<T> = { key: string; items: T[] };

/** Splits a list into runs of consecutive items that share a key */
export function runsBy<T>(items: T[], keyOf: (item: T) => string): Run<T>[] {
  const runs: Run<T>[] = [];
  for (const item of items) {
    const key = keyOf(item);
    const last = runs[runs.length - 1];
    if (last && last.key === key) last.items.push(item);
    else runs.push({ key, items: [item] });
  }
  return runs;
}

/** Re-creates questions that an "If …" section points to but that no longer exist */
export function restoreMissingParents(fields: Field[]): Field[] {
  const keys = new Set(fields.map((f) => f.field_key));
  const result: Field[] = [];

  for (const f of fields) {
    const parentKey = f.conditional?.fieldKey;
    if (f.conditional && parentKey && !keys.has(parentKey)) {
      keys.add(parentKey);
      const isTableSharing = parentKey === "sharing_table";
      // Insert right before the first field that depends on it
      result.push(
        makeField("radio", f.page ?? 1, {
          field_key: parentKey,
          label: isTableSharing ? "Are you sharing a table?" : "Question",
          options: isTableSharing ? ["Yes", "No"] : [f.conditional.value],
          required: true,
        }),
      );
    }
    result.push(f);
  }

  return result;
}

/** The given field ids plus every field that only shows because of them (nested too) */
export function withDependents(fields: Field[], ids: string[]): string[] {
  const remove = new Set(ids);
  let changed = true;

  while (changed) {
    changed = false;
    const removedKeys = new Set(fields.filter((f) => remove.has(f.id)).map((f) => f.field_key));
    for (const f of fields) {
      if (!remove.has(f.id) && f.conditional && removedKeys.has(f.conditional.fieldKey)) {
        remove.add(f.id);
        changed = true;
      }
    }
  }

  return [...remove];
}

export const conditionKey = (f: Pick<Field, "conditional">) =>
  f.conditional ? `if:${f.conditional.fieldKey}=${f.conditional.value}` : "always";

/** Grouped fields share a block; every other field is its own block */
export const blockKey = (f: Pick<Field, "id" | "group">) => (f.group ? `group:${f.group}` : `field:${f.id}`);