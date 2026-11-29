// components/my-portfolios/shared/SharedEditor.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { useKonfolioDraftStore } from "@/stores/konfolioDraftStore";
import KonfolioExitGuard from "@/components/my-portfolios/KonfolioExitGuard";
import EditSharedProfile from "@/components/my-portfolios/editor/shared/EditSharedProfile";
import EditSharedImageGrid from "@/components/my-portfolios/editor/shared/EditSharedImageGrid";
import PublishPopover from "@/components/my-portfolios/editor/PublishPopover";
import PublishMissingFieldsPopover from "@/components/my-portfolios/editor/PublishMissingFieldsPopover";

import { supabase } from "@/lib/supabase/browser";
import {
  exportFromImageUrl,
  type KonfolioExportType,
} from "@/lib/konfolio/exportFromImage";

type Props = { draftId: string; readOnly?: boolean };
type ExportType = KonfolioExportType;

const TEMPLATE = "shared";
const GRID_SLOTS = 8;

// Current + legacy email placeholders (treated as "not filled in")
const PLACEHOLDER_EMAILS = new Set([
  "myaddress@email.com"
]);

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
  if (lower.startsWith("https://") && lower.length <= "https://".length + 2)
    return false;
  if (lower.startsWith("http://") && lower.length <= "http://".length + 2)
    return false;

  return true;
}

function looksLikeRealUrl(x: any): boolean {
  const v = cleanString(x);
  if (!v) return false;
  const lower = v.toLowerCase();

  if (lower === "https://" || lower === "http://" || lower === "www.")
    return false;
  if (!v.includes(".") || !/[a-z0-9]/i.test(v)) return false;

  if (lower.endsWith("instagram.com") || lower.endsWith("instagram.com/"))
    return false;
  if (lower.endsWith("tiktok.com") || lower.endsWith("tiktok.com/"))
    return false;

  return true;
}

function looksLikeRealEmail(x: any): boolean {
  const v = cleanString(x);
  if (!v) return false;
  if (PLACEHOLDER_EMAILS.has(v.toLowerCase())) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

function isRealImageSrc(src: any): boolean {
  const v = cleanString(src);
  if (!v) return false;

  const lower = v.toLowerCase();
  if (lower.includes("placeholder")) return false;
  if (lower === "about:blank") return false;

  return true;
}

function hasAnyBusinessLink(links: any): boolean {
  if (!links) return false;

  const activeKeys = Array.isArray(links?.activeKeys) ? links.activeKeys : [];
  const linksByKey =
    links?.linksByKey && typeof links.linksByKey === "object"
      ? links.linksByKey
      : null;

  if (activeKeys.length > 0 && linksByKey) {
    return activeKeys.some((k: string) => looksLikeRealUrl((linksByKey as any)[k]));
  }

  if (Array.isArray(links)) {
    return links.some((l) => looksLikeRealUrl(l?.url) || looksLikeRealUrl(l));
  }

  if (typeof links === "object") {
    return Object.values(links).some(
      (v) =>
        looksLikeRealUrl(v) ||
        (v && typeof v === "object" && looksLikeRealUrl((v as any).url)),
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

function computeMissingLabelsShared(draft: any) {
  const required: string[] = [];
  const optional: string[] = [];

  if (!isRealImageSrc(draft?.profileImageUrl)) required.push("Profile Image");
  if (!isMeaningfulText(draft?.businessName)) required.push("Business Name");
  if (!isMeaningfulText(draft?.displayName)) required.push("Your Name");
  if (!hasAnyBusinessLink(draft?.links)) required.push("Business Link");

  const merch = Array.isArray(draft?.merchTags)
    ? draft.merchTags.map((t: any) => cleanString(t)).filter(Boolean)
    : [];
  if (merch.length === 0) required.push("Merchandise");

  if (!isGridFilled(draft?.images, GRID_SLOTS)) required.push("Image");

  const prev = Array.isArray(draft?.previousVends) ? draft.previousVends : [];
  if (prev.length === 0) optional.push("Previous Vends");

  if (!isMeaningfulText(draft?.locationText)) optional.push("Your Location");
  if (!looksLikeRealEmail(draft?.email)) optional.push("Email Address");

  return { required, optional };
}

function snapshotForDirtyCheck(draft: any) {
  const bannerSwatches = Array.isArray(draft?.bannerSwatches)
    ? draft.bannerSwatches
    : [];
  const backgroundSwatches = Array.isArray(draft?.backgroundSwatches)
    ? draft.backgroundSwatches
    : [];
  return {
    template: draft?.template ?? TEMPLATE,
    bannerColor: draft?.bannerColor ?? "",
    backgroundColor: draft?.backgroundColor ?? "",
    bannerSwatches: Array.isArray(draft?.bannerSwatches) ? draft.bannerSwatches : [],
    backgroundSwatches: Array.isArray(draft?.backgroundSwatches)
      ? draft.backgroundSwatches
      : [],
    profileImageUrl: draft?.profileImageUrl ?? "",
    businessName: draft?.businessName ?? "",
    displayName: draft?.displayName ?? "",
    locationText: draft?.locationText ?? "",
    email: draft?.email ?? "",
    links: draft?.links ?? null,
    merchTags: draft?.merchTags ?? [],
    previousVends: draft?.previousVends ?? [],
    images: Array.isArray(draft?.images) ? draft.images : [],
    explore_enabled: !!draft?.explore_enabled,
    thumbnail_url: draft?.thumbnail_url ?? null,
  };
}

async function uploadBlobSrcToStorage(opts: {
  blobSrc: string;
  konfolioId: string;
  token: string;
}): Promise<string> {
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
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ contentType }),
  });

  const signedJson = await signedRes.json().catch(() => ({}));
  if (!signedRes.ok) {
    throw new Error(signedJson?.error ?? "Could not prepare image upload");
  }

  const path = cleanString(signedJson?.path);
  const uploadToken = cleanString(signedJson?.token);
  const imageUrl = cleanString(signedJson?.imageUrl);

  if (!path || !uploadToken || !imageUrl) {
    throw new Error("Upload preparation succeeded but returned incomplete data");
  }

  const { error: uploadError } = await supabase.storage
    .from("konfolio-images")
    .uploadToSignedUrl(path, uploadToken, blob, {
      contentType,
      cacheControl: "3600",
    });

  if (uploadError) {
    throw new Error(uploadError.message || "Image upload failed");
  }

  return imageUrl;
}

export default function SharedEditor({ draftId, readOnly = false }: Props) {
  const draft = useKonfolioDraftStore((s) => s.draftsById[draftId]);
  const patchDraft = useKonfolioDraftStore((s) => s.patchDraft);

  const [publishOpen, setPublishOpen] = useState(false);
  const [publishStatus, setPublishStatus] = useState<
    "idle" | "publishing" | "success" | "error"
  >("idle");
  const [publishError, setPublishError] = useState("");
  const [publishedUrl, setPublishedUrl] = useState("");
  const [publishedPortfolioName, setPublishedPortfolioName] = useState("");
  const [publishedThumbnailUrl, setPublishedThumbnailUrl] = useState<string | null>(null);
  const [allowExploreSearch, setAllowExploreSearch] = useState(false);
  const [isTogglingExploreSearch, setIsTogglingExploreSearch] = useState(false);
  const [mobileProfileExpanded, setMobileProfileExpanded] = useState(false);

  const [savedSnapshot, setSavedSnapshot] = useState("");

  const [missingOpen, setMissingOpen] = useState(false);
  const [missingRequired, setMissingRequired] = useState<string[]>([]);
  const [missingOptional, setMissingOptional] = useState<string[]>([]);

  useEffect(() => {
    if (!draft) return;
    setAllowExploreSearch(!!draft.explore_enabled);
  }, [draft?.explore_enabled, draft]);

  useEffect(() => {
    if (!draft || savedSnapshot) return;
    setSavedSnapshot(JSON.stringify(snapshotForDirtyCheck(draft)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId, !!draft]);

  const currentSnapshot = useMemo(
    () => JSON.stringify(snapshotForDirtyCheck(draft)),
    [draft],
  );
  const hasUnsavedChanges =
    Boolean(savedSnapshot) && currentSnapshot !== savedSnapshot;

  const bannerSwatches = Array.isArray(draft?.bannerSwatches) ? draft.bannerSwatches : [];
  const backgroundSwatches = Array.isArray(draft?.backgroundSwatches)
    ? draft.backgroundSwatches
    : [];
  const backgroundIsDark = isDarkHexColor(draft?.backgroundColor);

  const liveUrl = useMemo(() => {
    if (publishedUrl) return publishedUrl;
    if (typeof window === "undefined") return `/my-portfolios/${draftId}/preview`;
    return `${window.location.origin}/my-portfolios/${draftId}/preview`;
  }, [publishedUrl, draftId]);

  const exitGuardEnabled =
    !readOnly && !!draft && (draft.status === "draft" || hasUnsavedChanges);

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
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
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

      // Upload any local (blob:) images first
      const images = Array.isArray(draft.images) ? [...draft.images] : [];
      for (let i = 0; i < images.length; i++) {
        const src = cleanString(images[i]?.src);
        if (src.startsWith("blob:")) {
          const imageUrl = await uploadBlobSrcToStorage({ blobSrc: src, konfolioId: draftId, token });
          images[i] = { ...images[i], src: imageUrl };
        }
      }

      let profileImageUrl = cleanString(draft.profileImageUrl);
      if (profileImageUrl.startsWith("blob:")) {
        profileImageUrl = await uploadBlobSrcToStorage({
          blobSrc: profileImageUrl,
          konfolioId: draftId,
          token,
        });
      }

      patchDraft(draftId, { images, profileImageUrl, explore_enabled: allowExploreSearch });

      const content = {
        bannerColor: draft.bannerColor,
        backgroundColor: draft.backgroundColor,
        bannerSwatches,
        backgroundSwatches,
        profileImageUrl,
        businessName: draft.businessName,
        displayName: draft.displayName,
        locationText: draft.locationText,
        email: draft.email,
        links: draft.links,
        merchTags: draft.merchTags,
        previousVends: draft.previousVends,
        images: images.slice(0, GRID_SLOTS),
      };

      const saveRes = await fetch(`/api/konfolios/${draftId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          template: draft.template,
          content,
          explore_enabled: allowExploreSearch,
        }),
      });

      const saveJson = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok) {
        setPublishStatus("error");
        setPublishError(saveJson?.error ?? "Save failed.");
        return;
      }

      setSavedSnapshot(
        JSON.stringify(
          snapshotForDirtyCheck({
            ...draft,
            ...content,
            profileImageUrl,
            explore_enabled: allowExploreSearch,
          }),
        ),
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

      setPublishedPortfolioName(
        cleanString(getJson?.portfolioName ?? getJson?.portfolio_name) || initialName,
      );

      const origin = typeof window === "undefined" ? "" : window.location.origin;
      const backendViewUrl = cleanString(pubJson?.viewUrl);
      const backendPublicUrl = cleanString(pubJson?.publicUrl);
      const safeBackendPublicUrl =
        backendPublicUrl.includes(`/explore/${draftId}`) &&
        !backendPublicUrl.includes("thumbnail=1")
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
  }, [draft, readOnly, allowExploreSearch]);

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

//   const profileProps = {
//     backHref: "/my-portfolios",
//     bannerColor: draft.bannerColor,
//     backgroundColor: draft.backgroundColor,
//     backgroundIsDark,
//     bannerSwatches,
//     backgroundSwatches,
//     profileImageUrl: draft.profileImageUrl,
//     businessName: draft.businessName,
//     displayName: draft.displayName,
//     locationText: draft.locationText,
//     email: draft.email,
//     linksValue: draft.links,
//     merchTags: draft.merchTags,
//     previousVends: draft.previousVends,
//     publishLabel: readOnly ? "" : "Publish",
//     // Mobile accordion; hidden by CSS at lg+, so no resize listener needed
//     mobileCollapsed: true,
//     mobileExpanded: mobileProfileExpanded,
//     onToggleMobile: () => setMobileProfileExpanded((v) => !v),
//   };

  const content = (
    <main
      className="min-h-screen w-full overflow-x-hidden"
      style={{ backgroundColor: draft.backgroundColor }}
    >
      <div className="mx-auto flex w-full max-w-[1512px] flex-col items-center">
        {readOnly ? (
          <>
            <EditSharedProfile editable={false} showAddLink={false} backHref="/my-portfolios"/>
            <EditSharedImageGrid
              editable={false}
              backgroundIsDark={backgroundIsDark}
              images={draft.images}
              previousVends={draft.previousVends}
            />
          </>
        ) : (
          <>
            <EditSharedProfile
              editable
              backHref="/my-portfolios"
            //   {...profileProps}
              onChangePreviousVends={(vals) => patchDraft(draftId, { previousVends: vals })}
              onBack={() => {
                const fn = (window as any).__konfolio_attempt_exit;
                if (typeof fn === "function") return fn("/my-portfolios");
                window.location.href = "/my-portfolios";
              }}
              onChangeBannerColor={(hex) => patchDraft(draftId, { bannerColor: hex })}
              onChangeBackgroundColor={(hex) => patchDraft(draftId, { backgroundColor: hex })}
              onChangeBannerSwatches={(next) => patchDraft(draftId, { bannerSwatches: next })}
              onChangeBackgroundSwatches={(next) => patchDraft(draftId, { backgroundSwatches: next })}
              onChangeProfileImage={(_file, objectUrl) =>
                patchDraft(draftId, { profileImageUrl: objectUrl })
              }
              onChangeBusinessName={(val) => patchDraft(draftId, { businessName: val })}
              onChangeDisplayName={(val) => patchDraft(draftId, { displayName: val })}
              onChangeLocationText={(val) => patchDraft(draftId, { locationText: val })}
              onChangeEmail={(val) => patchDraft(draftId, { email: val })}
              onChangeLinks={(next) => patchDraft(draftId, { links: next })}
              onChangeMerchTags={(next) => patchDraft(draftId, { merchTags: next })}
              onPublish={() => onPressPublishWithValidation()}
              onOpenPreview={() =>
                window.open(`/my-portfolios/${draftId}/preview`, "_blank", "noopener,noreferrer")
              }
            />
            <EditSharedImageGrid
              editable
              backgroundIsDark={backgroundIsDark}
              images={draft.images}
              onChangeImages={(images) => patchDraft(draftId, { images })}
              previousVends={draft.previousVends}
              onChangePreviousVends={(vals) => patchDraft(draftId, { previousVends: vals })}
            />
          </>
        )}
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
              publishedThumbnailUrl ||
              cleanString((draft as any).thumbnail_url ?? (draft as any).thumbnailUrl) ||
              null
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
    <KonfolioExitGuard enabled={exitGuardEnabled} draftId={draftId} backHref="/my-portfolios">
      {content}
    </KonfolioExitGuard>
  );
}