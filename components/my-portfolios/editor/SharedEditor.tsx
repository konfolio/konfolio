// components/my-portfolios/editor/SharedEditor.tsx
"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import KonfolioLogoInline from "@/components/my-portfolios/KonfolioLogoInline";
import { useKonfolioDraftStore } from "@/stores/konfolioDraftStore";
import KonfolioExitGuard from "@/components/my-portfolios/KonfolioExitGuard";
import EditSharedProfile from "@/components/my-portfolios/shared/EditSharedProfile";
import EditSharedImageGrid from "@/components/my-portfolios/shared/EditSharedImageGrid";
import PublishPopover from "@/components/my-portfolios/editor/PublishPopover";
import PublishMissingFieldsPopover from "@/components/my-portfolios/editor/PublishMissingFieldsPopover";
import ArrowLeft from "@/components/icons/ArrowLeft";
import { defaultPartner, type SharedPartner } from "@/components/my-portfolios/shared/sharedPartner";

import { supabase } from "@/lib/supabase/browser";
import { exportFromImageUrl, type KonfolioExportType } from "@/lib/konfolio/exportFromImage";

type Props = { draftId: string; readOnly?: boolean };
type ExportType = KonfolioExportType;

const TEMPLATE = "shared";
const GRID_SLOTS = 8;
const BACK_HREF = "/my-portfolios";

// Mobile: which grid slots sit under each person (matches their half of the laptop grid)
const PERSON_SLOTS: [number[], number[]] = [
  [0, 1, 4, 5],
  [2, 3, 6, 7],
];

// Current + legacy email placeholders (treated as "not filled in")
const PLACEHOLDER_EMAILS = new Set(["myaddress@email.com", "myemailaddress@konfolio.com"]);

async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

function cleanString(x: any): string {
  return String(x ?? "").trim();
}

function isDarkHexColor(hex: string) {
  const cleaned = cleanString(hex).replace("#", "");
  if (!/^[0-9A-Fa-f]{6}$/.test(cleaned)) return false;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 150;
}

function isMeaningfulText(x: any): boolean {
  const v = cleanString(x);
  if (!v) return false;
  const lower = v.toLowerCase();

  const bannedExact = new Set([
    "your name",
    "business name",
    "city",
    "state",
    "city, state",
    ...PLACEHOLDER_EMAILS,
    "email",
    "email address",
    "location",
    "your location",
    "add link",
    "link",
    "http://",
    "https://",
    "www.",
  ]);

  if (bannedExact.has(lower)) return false;
  if (lower.startsWith("https://") && lower.length <= "https://".length + 2) return false;
  if (lower.startsWith("http://") && lower.length <= "http://".length + 2) return false;
  return true;
}

function looksLikeRealUrl(x: any): boolean {
  const v = cleanString(x);
  if (!v) return false;
  const lower = v.toLowerCase();
  if (lower === "https://" || lower === "http://" || lower === "www.") return false;
  if (!v.includes(".") || !/[a-z0-9]/i.test(v)) return false;
  if (lower.endsWith("instagram.com") || lower.endsWith("instagram.com/")) return false;
  if (lower.endsWith("tiktok.com") || lower.endsWith("tiktok.com/")) return false;
  return true;
}

function looksLikeRealEmail(x: any): boolean {
  const v = cleanString(x);
  if (!v || PLACEHOLDER_EMAILS.has(v.toLowerCase())) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

function isRealImageSrc(src: any): boolean {
  const v = cleanString(src);
  if (!v) return false;
  const lower = v.toLowerCase();
  return !lower.includes("placeholder") && lower !== "about:blank";
}

function hasAnyBusinessLink(links: any): boolean {
  if (!links) return false;

  const activeKeys = Array.isArray(links?.activeKeys) ? links.activeKeys : [];
  const linksByKey = links?.linksByKey && typeof links.linksByKey === "object" ? links.linksByKey : null;

  if (activeKeys.length > 0 && linksByKey) {
    return activeKeys.some((k: string) => looksLikeRealUrl((linksByKey as any)[k]));
  }
  if (Array.isArray(links)) {
    return links.some((l) => looksLikeRealUrl(l?.url) || looksLikeRealUrl(l));
  }
  if (typeof links === "object") {
    return Object.values(links).some(
      (v) => looksLikeRealUrl(v) || (v && typeof v === "object" && looksLikeRealUrl((v as any).url)),
    );
  }
  return false;
}

function isGridFilled(images: any, requiredSlots: number): boolean {
  const arr = Array.isArray(images) ? images : [];
  const n = Math.max(0, Math.floor(requiredSlots));
  if (n === 0 || arr.length < n) return false;
  for (let i = 0; i < n; i++) {
    if (!isRealImageSrc(arr[i]?.src)) return false;
  }
  return true;
}

/** Same checks for each person; labels say which person is missing what */
function addPersonMissing(p: any, who: string, required: string[], optional: string[]) {
  if (!isRealImageSrc(p?.profileImageUrl)) required.push(`${who}: Profile Image`);
  if (!isMeaningfulText(p?.businessName)) required.push(`${who}: Business Name`);
  if (!isMeaningfulText(p?.displayName)) required.push(`${who}: Name`);
  if (!hasAnyBusinessLink(p?.links)) required.push(`${who}: Business Link`);

  const merch = Array.isArray(p?.merchTags) ? p.merchTags.map(cleanString).filter(Boolean) : [];
  if (merch.length === 0) required.push(`${who}: Merchandise`);

  const prev = Array.isArray(p?.previousVends) ? p.previousVends : [];
  if (prev.length === 0) optional.push(`${who}: Previous Vends`);
  if (!isMeaningfulText(p?.locationText)) optional.push(`${who}: Location`);
  if (!looksLikeRealEmail(p?.email)) optional.push(`${who}: Email Address`);
}

function computeMissingLabelsShared(draft: any) {
  const required: string[] = [];
  const optional: string[] = [];

  addPersonMissing(draft, "Person 1", required, optional);
  addPersonMissing(draft?.partner ?? defaultPartner(), "Person 2", required, optional);
  if (!isGridFilled(draft?.images, GRID_SLOTS)) required.push("Image");

  return { required, optional };
}

function snapshotForDirtyCheck(draft: any) {
  return {
    template: draft?.template ?? TEMPLATE,
    bannerColor: draft?.bannerColor ?? "",
    backgroundColor: draft?.backgroundColor ?? "",
    bannerSwatches: Array.isArray(draft?.bannerSwatches) ? draft.bannerSwatches : [],
    backgroundSwatches: Array.isArray(draft?.backgroundSwatches) ? draft.backgroundSwatches : [],
    profileImageUrl: draft?.profileImageUrl ?? "",
    businessName: draft?.businessName ?? "",
    displayName: draft?.displayName ?? "",
    locationText: draft?.locationText ?? "",
    email: draft?.email ?? "",
    links: draft?.links ?? null,
    merchTags: draft?.merchTags ?? [],
    previousVends: draft?.previousVends ?? [],
    partner: draft?.partner ?? null,
    images: Array.isArray(draft?.images) ? draft.images : [],
    explore_enabled: !!draft?.explore_enabled,
    thumbnail_url: draft?.thumbnail_url ?? null,
  };
}

async function uploadBlobSrcToStorage(opts: { blobSrc: string; konfolioId: string; token: string }): Promise<string> {
  const { blobSrc, konfolioId, token } = opts;

  const blobRes = await fetch(blobSrc);
  if (!blobRes.ok) throw new Error("Failed to read local image blob");

  const blob = await blobRes.blob();
  const contentType = blob.type === "image/jpg" ? "image/jpeg" : blob.type;
  if (!contentType || !contentType.startsWith("image/")) {
    throw new Error("The selected file is not a supported image.");
  }

  // Signed upload token via API; image bytes go straight to Supabase Storage
  const signedRes = await fetch(`/api/konfolios/${konfolioId}/images/upload`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ contentType }),
  });

  const signedJson = await signedRes.json().catch(() => ({}));
  if (!signedRes.ok) throw new Error(signedJson?.error ?? "Could not prepare image upload");

  const path = cleanString(signedJson?.path);
  const uploadToken = cleanString(signedJson?.token);
  const imageUrl = cleanString(signedJson?.imageUrl);
  if (!path || !uploadToken || !imageUrl) {
    throw new Error("Upload preparation succeeded but returned incomplete data");
  }

  const { error: uploadError } = await supabase.storage
    .from("konfolio-images")
    .uploadToSignedUrl(path, uploadToken, blob, { contentType, cacheControl: "3600" });

  if (uploadError) throw new Error(uploadError.message || "Image upload failed");
  return imageUrl;
}

export default function SharedEditor({ draftId, readOnly = false }: Props) {
  const draft = useKonfolioDraftStore((s) => s.draftsById[draftId]);
  const patchDraft = useKonfolioDraftStore((s) => s.patchDraft);

  const [publishOpen, setPublishOpen] = useState(false);
  const [publishStatus, setPublishStatus] = useState<"idle" | "publishing" | "success" | "error">("idle");
  const [publishError, setPublishError] = useState("");
  const [publishedUrl, setPublishedUrl] = useState("");
  const [publishedPortfolioName, setPublishedPortfolioName] = useState("");
  const [publishedThumbnailUrl, setPublishedThumbnailUrl] = useState<string | null>(null);
  const [allowExploreSearch, setAllowExploreSearch] = useState(false);
  const [isTogglingExploreSearch, setIsTogglingExploreSearch] = useState(false);
  // Mobile accordions, one per person (hidden by CSS at lg+)
  const [mobileExpanded, setMobileExpanded] = useState<[boolean, boolean]>([false, false]);

  const [savedSnapshot, setSavedSnapshot] = useState("");

  const [missingOpen, setMissingOpen] = useState(false);
  const [missingRequired, setMissingRequired] = useState<string[]>([]);
  const [missingOptional, setMissingOptional] = useState<string[]>([]);

  const partner = useMemo<SharedPartner>(() => draft?.partner ?? defaultPartner(), [draft?.partner]);

  /** Merges into the latest partner data, so quick edits don't overwrite each other */
  const patchPartner = useCallback(
    (patch: Partial<SharedPartner>) => {
      const current = useKonfolioDraftStore.getState().draftsById[draftId]?.partner ?? defaultPartner();
      patchDraft(draftId, { partner: { ...current, ...patch } });
    },
    [draftId, patchDraft],
  );

  useEffect(() => {
    if (!draft) return;
    setAllowExploreSearch(!!draft.explore_enabled);
  }, [draft?.explore_enabled, draft]);

  useEffect(() => {
    if (!draft || savedSnapshot) return;
    setSavedSnapshot(JSON.stringify(snapshotForDirtyCheck(draft)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId, !!draft]);

  const currentSnapshot = useMemo(() => JSON.stringify(snapshotForDirtyCheck(draft)), [draft]);
  const hasUnsavedChanges = Boolean(savedSnapshot) && currentSnapshot !== savedSnapshot;

  const bannerSwatches = Array.isArray(draft?.bannerSwatches) ? draft.bannerSwatches : [];
  const backgroundSwatches = Array.isArray(draft?.backgroundSwatches) ? draft.backgroundSwatches : [];
  const backgroundIsDark = isDarkHexColor(draft?.backgroundColor);
  const bannerIsDark = isDarkHexColor(draft?.bannerColor);

  const liveUrl = useMemo(() => {
    if (publishedUrl) return publishedUrl;
    if (typeof window === "undefined") return `/my-portfolios/${draftId}/preview`;
    return `${window.location.origin}/my-portfolios/${draftId}/preview`;
  }, [publishedUrl, draftId]);

  const exitGuardEnabled = !readOnly && !!draft && (draft.status === "draft" || hasUnsavedChanges);

  const goBack = () => {
    const fn = (window as any).__konfolio_attempt_exit;
    if (typeof fn === "function") return fn(BACK_HREF);
    window.location.href = BACK_HREF;
  };

  const toggleMobile = (person: 0 | 1) =>
    setMobileExpanded(([a, b]) => (person === 0 ? [!a, b] : [a, !b]));

  async function handleToggleExploreSearch(next: boolean) {
    if (isTogglingExploreSearch || readOnly) return;

    const prev = allowExploreSearch;
    setAllowExploreSearch(next);
    patchDraft(draftId, { explore_enabled: next });
    setIsTogglingExploreSearch(true);

    try {
      const token = await getAccessToken();
      if (!token) throw new Error("You must be signed in to update this setting.");

      const res = await fetch(`/api/konfolios/${draftId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ explore_enabled: next }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "Failed to update explore setting.");
    } catch (e) {
      console.error("[EXPLORE TOGGLE] Failed:", e);
      setAllowExploreSearch(prev);
      patchDraft(draftId, { explore_enabled: prev });
    } finally {
      setIsTogglingExploreSearch(false);
    }
  }

  async function handleExport(type: ExportType) {
    const imageUrl =
      cleanString(publishedThumbnailUrl) ||
      cleanString((draft as any)?.thumbnail_url) ||
      cleanString((draft as any)?.thumbnailUrl);

    if (!imageUrl) {
      alert("No thumbnail available for export yet.");
      return;
    }

    const portfolioName =
      publishedPortfolioName ||
      cleanString((draft as any)?.portfolioName ?? (draft as any)?.portfolio_name) ||
      cleanString(draft?.displayName) ||
      "Portfolio";

    try {
      await exportFromImageUrl({ imageUrl, format: type, portfolioName });
    } catch (error) {
      console.error("Export failed:", error);
      alert("Export failed. Please try again.");
    }
  }

  async function handlePublish() {
    if (readOnly || !draft) return;

    setPublishOpen(true);
    setPublishStatus("publishing");
    setPublishError("");
    setPublishedUrl("");
    setPublishedThumbnailUrl(null);

    const initialName =
      cleanString((draft as any).portfolioName ?? (draft as any).portfolio_name) ||
      cleanString(draft.displayName) ||
      "Portfolio";
    setPublishedPortfolioName(initialName);

    try {
      const token = await getAccessToken();
      if (!token) {
        setPublishStatus("error");
        setPublishError("You must be signed in to publish.");
        return;
      }

      const upload = (blobSrc: string) => uploadBlobSrcToStorage({ blobSrc, konfolioId: draftId, token });

      // Upload any local (blob:) images first
      const images = Array.isArray(draft.images) ? [...draft.images] : [];
      for (let i = 0; i < images.length; i++) {
        const src = cleanString(images[i]?.src);
        if (src.startsWith("blob:")) images[i] = { ...images[i], src: await upload(src) };
      }

      let profileImageUrl = cleanString(draft.profileImageUrl);
      if (profileImageUrl.startsWith("blob:")) profileImageUrl = await upload(profileImageUrl);

      let partnerImageUrl = cleanString(partner.profileImageUrl);
      if (partnerImageUrl.startsWith("blob:")) partnerImageUrl = await upload(partnerImageUrl);
      const partnerContent: SharedPartner = { ...partner, profileImageUrl: partnerImageUrl };

      patchDraft(draftId, {
        images,
        profileImageUrl,
        partner: partnerContent,
        explore_enabled: allowExploreSearch,
      });

        // Mobile: a person's 4 images, shown under their profile while it's expanded
  const mobileImages = (person: 0 | 1) =>
    mobileExpanded[person] ? (
      <div className="w-full lg:hidden">
        <EditSharedImageGrid
          variant="person"
          slots={PERSON_SLOTS[person]}
          editable={!readOnly}
          backgroundIsDark={backgroundIsDark}
          images={draft.images}
          onChangeImages={readOnly ? undefined : (images) => patchDraft(draftId, { images })}
        />
      </div>
    ) : null;

  const content = (
    <main
      className={`flex min-h-screen w-full flex-col justify-center overflow-x-hidden lg:block ${readOnly ? "" : "pb-[90px] lg:pb-0"}`}
      style={{ backgroundColor: draft.backgroundColor }}
    >
      {/* Mobile: stacked person sections. Laptop: both profiles side by side on the banner */}
      <div
        className="relative w-full lg:bg-[var(--banner)] lg:px-6 lg:py-5 min-[1190px]:px-0"
        style={{ "--banner": draft.bannerColor } as CSSProperties}
      >
        {!readOnly ? (
          <button
            type="button"
            aria-label="Back"
            onClick={goBack}
            className={`absolute left-[28px] top-1/2 z-[20] hidden h-[30px] w-[30px] -translate-y-1/2 cursor-pointer items-center justify-center min-[1300px]:flex min-[1440px]:left-[100px] ${
              bannerIsDark ? "text-white [&_path]:stroke-white" : "text-[#262626] [&_path]:stroke-[#262626]"
            }`}
          >
            <ArrowLeft className="h-[30px] w-[30px]" />
          </button>
        ) : null}

        <div className="mx-auto flex w-full max-w-[1141px] flex-col lg:grid lg:grid-cols-2 lg:gap-[15px]">
          {/* Person 1: the account's own info */}
          <div className="flex flex-col">
            <EditSharedProfile
              {...commonProps}
              personLabel="Person 1"
              profileImageUrl={draft.profileImageUrl}
              businessName={draft.businessName}
              displayName={draft.displayName}
              locationText={draft.locationText}
              email={draft.email}
              linksValue={draft.links}
              merchTags={draft.merchTags}
              previousVends={draft.previousVends}
              mobileExpanded={mobileExpanded[0]}
              onToggleMobile={() => toggleMobile(0)}
              onBack={goBack}
              onChangePreviousVends={(vals) => patchDraft(draftId, { previousVends: vals })}
              onChangeBannerColor={(hex) => patchDraft(draftId, { bannerColor: hex })}
              onChangeBackgroundColor={(hex) => patchDraft(draftId, { backgroundColor: hex })}
              onChangeBannerSwatches={(next) => patchDraft(draftId, { bannerSwatches: next })}
              onChangeBackgroundSwatches={(next) => patchDraft(draftId, { backgroundSwatches: next })}
              onChangeProfileImage={(_file, objectUrl) => patchDraft(draftId, { profileImageUrl: objectUrl })}
              onChangeBusinessName={(val) => patchDraft(draftId, { businessName: val })}
              onChangeDisplayName={(val) => patchDraft(draftId, { displayName: val })}
              onChangeLocationText={(val) => patchDraft(draftId, { locationText: val })}
              onChangeEmail={(val) => patchDraft(draftId, { email: val })}
              onChangeLinks={(next) => patchDraft(draftId, { links: next })}
              onChangeMerchTags={(next) => patchDraft(draftId, { merchTags: next })}
              publishLabel={readOnly ? "" : "Publish"}
              onPublish={() => onPressPublishWithValidation()}
              onOpenPreview={() => window.open(`/my-portfolios/${draftId}/preview`, "_blank", "noopener,noreferrer")}
            />
            {mobileImages(0)}
          </div>

          {/* Person 2: the collaborator. 30px gap on mobile only while Person 1 is collapsed */}
          <div className={`flex flex-col lg:mt-0 ${mobileExpanded[0] ? "" : "mt-[30px]"}`}>
            <EditSharedProfile
              {...commonProps}
              personLabel="Person 2"
              showToolbar={false}
              profileImageUrl={partner.profileImageUrl}
              businessName={partner.businessName}
              displayName={partner.displayName}
              locationText={partner.locationText}
              email={partner.email}
              linksValue={partner.links}
              merchTags={partner.merchTags}
              previousVends={partner.previousVends}
              mobileExpanded={mobileExpanded[1]}
              onToggleMobile={() => toggleMobile(1)}
              onChangePreviousVends={(vals) => patchPartner({ previousVends: vals })}
              onChangeProfileImage={(_file, objectUrl) => patchPartner({ profileImageUrl: objectUrl })}
              onChangeBusinessName={(val) => patchPartner({ businessName: val })}
              onChangeDisplayName={(val) => patchPartner({ displayName: val })}
              onChangeLocationText={(val) => patchPartner({ locationText: val })}
              onChangeEmail={(val) => patchPartner({ email: val })}
              onChangeLinks={(next) => patchPartner({ links: next })}
              onChangeMerchTags={(next) => patchPartner({ merchTags: next })}
            />
            {mobileImages(1)}
          </div>
        </div>
      </div>

      {/* Laptop: shared 4×2 grid + each person's previous vends */}
      <div className="mx-auto hidden w-full max-w-[1512px] flex-col items-center lg:flex">
        <EditSharedImageGrid
          editable={!readOnly}
          backgroundIsDark={backgroundIsDark}
          images={draft.images}
          onChangeImages={readOnly ? undefined : (images) => patchDraft(draftId, { images })}
          previousVends={draft.previousVends}
          onChangePreviousVends={readOnly ? undefined : (vals) => patchDraft(draftId, { previousVends: vals })}
          partnerPreviousVends={partner.previousVends}
          onChangePartnerPreviousVends={readOnly ? undefined : (vals) => patchPartner({ previousVends: vals })}
        />
      </div>

      {/* Mobile published footer (laptop's is inside the grid) */}
      {readOnly ? (
        <div className={`flex w-full justify-center py-5 lg:hidden ${mobileExpanded[1] ? "" : "mt-[30px]"}`}>
          <KonfolioLogoInline color={backgroundIsDark ? "#FFFFFF" : "#262626"} />
        </div>
      ) : null}

      {!readOnly && (
        <>
          {/* PublishMissingFieldsPopover + PublishPopover — unchanged */}
        </>
      )}
    </main>
  );

      const saveRes = await fetch(`/api/konfolios/${draftId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ template: draft.template, content, explore_enabled: allowExploreSearch }),
      });

      const saveJson = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok) {
        setPublishStatus("error");
        setPublishError(saveJson?.error ?? "Save failed.");
        return;
      }

      setSavedSnapshot(
        JSON.stringify(snapshotForDirtyCheck({ ...draft, ...content, explore_enabled: allowExploreSearch })),
      );

      const pubRes = await fetch(`/api/konfolios/${draftId}/publish`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });

      const pubJson = await pubRes.json().catch(() => ({}));
      if (!pubRes.ok) {
        setPublishStatus("error");
        setPublishError(pubJson?.error ?? "Publish failed.");
        return;
      }

      const getRes = await fetch(`/api/konfolios/${draftId}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });
      const getJson = await getRes.json().catch(() => ({}));

      setPublishedPortfolioName(cleanString(getJson?.portfolioName ?? getJson?.portfolio_name) || initialName);

      const origin = typeof window === "undefined" ? "" : window.location.origin;
      const backendViewUrl = cleanString(pubJson?.viewUrl);
      const backendPublicUrl = cleanString(pubJson?.publicUrl);
      const safeBackendPublicUrl =
        backendPublicUrl.includes(`/explore/${draftId}`) && !backendPublicUrl.includes("thumbnail=1")
          ? backendPublicUrl
          : "";

      setPublishedUrl(backendViewUrl || safeBackendPublicUrl || `${origin}/explore/${draftId}`);

      const nextExploreEnabled =
        typeof getJson?.exploreEnabled === "boolean"
          ? getJson.exploreEnabled
          : typeof getJson?.explore_enabled === "boolean"
            ? getJson.explore_enabled
            : true;

      const nextThumbnailUrl =
        cleanString(pubJson?.thumbnailUrl) ||
        cleanString(getJson?.thumbnailUrl) ||
        cleanString(getJson?.thumbnail_url) ||
        null;

      setPublishedThumbnailUrl(nextThumbnailUrl);
      patchDraft(draftId, {
        status: "published",
        explore_enabled: nextExploreEnabled,
        thumbnail_url: nextThumbnailUrl,
      });

      setPublishStatus("success");
    } catch (e: any) {
      setPublishStatus("error");
      setPublishError(e?.message ?? "Publish failed.");
    }
  }

  const onPressPublishWithValidation = useCallback(() => {
    if (readOnly || !draft) return;

    const missing = computeMissingLabelsShared(draft);
    if (missing.required.length > 0 || missing.optional.length > 0) {
      setMissingRequired(missing.required);
      setMissingOptional(missing.optional);
      setMissingOpen(true);
      return;
    }

    void handlePublish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, readOnly, allowExploreSearch, partner]);

  useEffect(() => {
    if (readOnly) return;
    (window as any).__konfolio_attempt_publish = () => onPressPublishWithValidation();
    return () => {
      try {
        delete (window as any).__konfolio_attempt_publish;
      } catch {}
    };
  }, [onPressPublishWithValidation, readOnly]);

  if (!draft || draft.template !== TEMPLATE) return null;

  const isOptionalOnlyMode =
    !readOnly && missingOpen && missingRequired.length === 0 && missingOptional.length > 0;

  // Shared by both profiles
  const commonProps = {
    layout: "half" as const,
    editable: !readOnly,
    showAddLink: !readOnly,
    backHref: BACK_HREF,
    bannerColor: draft.bannerColor,
    backgroundColor: draft.backgroundColor,
    bannerSwatches,
    backgroundSwatches,
    mobileCollapsed: true,
  };

  const content = (
    <main
      className="min-h-screen w-full overflow-x-hidden"
      style={{ backgroundColor: draft.backgroundColor }}
    >
      {/* Profiles: stacked on mobile, side by side on laptop */}
      <div
        className="relative w-full lg:px-6 lg:py-5 min-[1190px]:px-0"
        style={{ backgroundColor: draft.bannerColor }}
      >
        {!readOnly ? (
          <button
            type="button"
            aria-label="Back"
            onClick={goBack}
            className={`absolute left-[28px] top-1/2 z-[20] hidden h-[30px] w-[30px] -translate-y-1/2 cursor-pointer items-center justify-center min-[1300px]:flex min-[1440px]:left-[100px] ${
              bannerIsDark ? "text-white [&_path]:stroke-white" : "text-[#262626] [&_path]:stroke-[#262626]"
            }`}
          >
            <ArrowLeft className="h-[30px] w-[30px]" />
          </button>
        ) : null}

        <div className="mx-auto flex w-full max-w-[1141px] flex-col lg:grid lg:grid-cols-2 lg:gap-[20px]">
          {/* Person 1: the account's own info */}
          <EditSharedProfile
            {...commonProps}
            personLabel="Person 1"
            profileImageUrl={draft.profileImageUrl}
            businessName={draft.businessName}
            displayName={draft.displayName}
            locationText={draft.locationText}
            email={draft.email}
            linksValue={draft.links}
            merchTags={draft.merchTags}
            previousVends={draft.previousVends}
            mobileExpanded={mobileExpanded[0]}
            onToggleMobile={() => toggleMobile(0)}
            onBack={goBack}
            onChangePreviousVends={(vals) => patchDraft(draftId, { previousVends: vals })}
            onChangeBannerColor={(hex) => patchDraft(draftId, { bannerColor: hex })}
            onChangeBackgroundColor={(hex) => patchDraft(draftId, { backgroundColor: hex })}
            onChangeBannerSwatches={(next) => patchDraft(draftId, { bannerSwatches: next })}
            onChangeBackgroundSwatches={(next) => patchDraft(draftId, { backgroundSwatches: next })}
            onChangeProfileImage={(_file, objectUrl) => patchDraft(draftId, { profileImageUrl: objectUrl })}
            onChangeBusinessName={(val) => patchDraft(draftId, { businessName: val })}
            onChangeDisplayName={(val) => patchDraft(draftId, { displayName: val })}
            onChangeLocationText={(val) => patchDraft(draftId, { locationText: val })}
            onChangeEmail={(val) => patchDraft(draftId, { email: val })}
            onChangeLinks={(next) => patchDraft(draftId, { links: next })}
            onChangeMerchTags={(next) => patchDraft(draftId, { merchTags: next })}
            publishLabel={readOnly ? "" : "Publish"}
            onPublish={() => onPressPublishWithValidation()}
            onOpenPreview={() => window.open(`/my-portfolios/${draftId}/preview`, "_blank", "noopener,noreferrer")}
          />

          {/* Person 2: the collaborator */}
          <div className={`border-t lg:border-t-0 ${bannerIsDark ? "border-white/20" : "border-[#A5A5A5]/30"}`}>
            <EditSharedProfile
              {...commonProps}
              personLabel="Person 2"
              showToolbar={false}
              profileImageUrl={partner.profileImageUrl}
              businessName={partner.businessName}
              displayName={partner.displayName}
              locationText={partner.locationText}
              email={partner.email}
              linksValue={partner.links}
              merchTags={partner.merchTags}
              previousVends={partner.previousVends}
              mobileExpanded={mobileExpanded[1]}
              onToggleMobile={() => toggleMobile(1)}
              onChangePreviousVends={(vals) => patchPartner({ previousVends: vals })}
              onChangeProfileImage={(_file, objectUrl) => patchPartner({ profileImageUrl: objectUrl })}
              onChangeBusinessName={(val) => patchPartner({ businessName: val })}
              onChangeDisplayName={(val) => patchPartner({ displayName: val })}
              onChangeLocationText={(val) => patchPartner({ locationText: val })}
              onChangeEmail={(val) => patchPartner({ email: val })}
              onChangeLinks={(next) => patchPartner({ links: next })}
              onChangeMerchTags={(next) => patchPartner({ merchTags: next })}
            />
          </div>
        </div>
      </div>

      {/* Shared image grid + each person's previous vends */}
      <div className="mx-auto flex w-full max-w-[1512px] flex-col items-center">
        <EditSharedImageGrid
          editable={!readOnly}
          backgroundIsDark={backgroundIsDark}
          images={draft.images}
          onChangeImages={readOnly ? undefined : (images) => patchDraft(draftId, { images })}
          previousVends={draft.previousVends}
          onChangePreviousVends={readOnly ? undefined : (vals) => patchDraft(draftId, { previousVends: vals })}
          partnerPreviousVends={partner.previousVends}
          onChangePartnerPreviousVends={readOnly ? undefined : (vals) => patchPartner({ previousVends: vals })}
        />
      </div>

      {!readOnly && (
        <>
          <PublishMissingFieldsPopover
            open={missingOpen}
            requiredMissing={missingRequired}
            optionalMissing={missingOptional}
            onClose={() => setMissingOpen(false)}
            onKeepEditing={() => setMissingOpen(false)}
            onPublishAnyway={
              isOptionalOnlyMode
                ? () => {
                    setMissingOpen(false);
                    void handlePublish();
                  }
                : undefined
            }
          />

          <PublishPopover
            open={publishOpen}
            onClose={() => {
              setPublishOpen(false);
              setPublishStatus("idle");
              setPublishError("");
            }}
            portfolioName={publishedPortfolioName || cleanString(draft.displayName) || "Portfolio"}
            liveUrl={liveUrl}
            onExport={handleExport}
            thumbnailUrl={
              publishedThumbnailUrl || cleanString((draft as any).thumbnail_url ?? (draft as any).thumbnailUrl) || null
            }
            allowExploreSearch={allowExploreSearch}
            onToggleExploreSearch={handleToggleExploreSearch}
            isTogglingExploreSearch={isTogglingExploreSearch}
            onGoToExplore={() => window.open("/explore", "_blank")}
            status={publishStatus}
            errorMessage={publishError}
          />
        </>
      )}
    </main>
  );

  if (readOnly) return content;

  return (
    <KonfolioExitGuard enabled={exitGuardEnabled} draftId={draftId} backHref={BACK_HREF}>
      {content}
    </KonfolioExitGuard>
  );
}