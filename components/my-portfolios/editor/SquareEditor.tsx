"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
} from "react";

import { useKonfolioDraftStore } from "@/stores/konfolioDraftStore";
import KonfolioExitGuard from "@/components/my-portfolios/KonfolioExitGuard";
import EditSquareProfileSidebar from "@/components/my-portfolios/square/EditSquareProfileSidebar";
import EditSquareImageGrid from "@/components/my-portfolios/square/EditSquareImageGrid";
import PublishPopover from "@/components/my-portfolios/editor/PublishPopover";
import PublishMissingFieldsPopover from "@/components/my-portfolios/editor/PublishMissingFieldsPopover";
import useUndoRedoHotkeys from "@/components/my-portfolios/editor/useUndoRedoHotkeys";

import { supabase } from "@/lib/supabase/browser";
import {
  exportFromImageUrl,
  type KonfolioExportType,
} from "@/lib/konfolio/exportFromImage";

type Props = { draftId: string; readOnly?: boolean };
type ExportType = KonfolioExportType;

async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function uploadBlobSrcToStorage(opts: {
  blobSrc: string;
  konfolioId: string;
  token: string;
}): Promise<string> {
  const { blobSrc, konfolioId, token } = opts;

  // Read the local object URL selected in the editor.
  const blobRes = await fetch(blobSrc);
  if (!blobRes.ok) throw new Error("Failed to read local image blob");
  const blob = await blobRes.blob();

  let contentType = blob.type;

  // Keep this list in sync with the signed-upload API route.
  if (
    contentType !== "image/jpeg" &&
    contentType !== "image/png" &&
    contentType !== "image/webp" &&
    contentType !== "image/gif"
  ) {
    contentType = "image/png";
  }

  // Ask the backend for a short-lived signed Supabase upload token.
  // Only lightweight JSON goes through the Next.js/Vercel API route.
  const signedRes = await fetch(`/api/konfolios/${konfolioId}/images/upload`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ contentType }),
  });

  const signedJson = await signedRes.json().catch(() => ({}));
  if (!signedRes.ok) {
    throw new Error(signedJson?.error ?? "Could not prepare image upload");
  }

  const path = String(signedJson?.path ?? "").trim();
  const uploadToken = String(signedJson?.token ?? "").trim();
  const imageUrl = String(signedJson?.imageUrl ?? "").trim();

  if (!path || !uploadToken || !imageUrl) {
    throw new Error(
      "Upload preparation succeeded but required upload information was missing",
    );
  }

  // Upload the image directly from the browser to Supabase Storage.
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

function snapshotForDirtyCheck(draft: any) {
  const bannerSwatches = Array.isArray(draft?.bannerSwatches)
    ? draft.bannerSwatches
    : [];
  const backgroundSwatches = Array.isArray(draft?.backgroundSwatches)
    ? draft.backgroundSwatches
    : [];

  return {
    template: draft?.template ?? "square",
    bannerColor: draft?.bannerColor ?? "",
    backgroundColor: draft?.backgroundColor ?? "",
    bannerSwatches,
    backgroundSwatches,
    profileImageUrl: draft?.profileImageUrl ?? "",
    businessName: draft?.businessName ?? "",
    displayName: draft?.displayName ?? "",
    locationText: draft?.locationText ?? "",
    email: draft?.email ?? "",
    showLocation: draft?.showLocation !== false,
    showEmail: draft?.showEmail !== false,
    links: draft?.links ?? null,
    merchTags: draft?.merchTags ?? [],
    previousVends: draft?.previousVends ?? [],
    images: Array.isArray(draft?.images) ? draft.images : [],
  };
}

function cleanString(x: any): string {
  return String(x ?? "").trim();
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
    "myemailaddress@konfolio.com",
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

  const hasDot = v.includes(".");
  const hasAlphaNum = /[a-z0-9]/i.test(v);
  if (!hasDot || !hasAlphaNum) return false;

  if (lower.endsWith("instagram.com") || lower.endsWith("instagram.com/"))
    return false;
  if (lower.endsWith("tiktok.com") || lower.endsWith("tiktok.com/"))
    return false;

  return true;
}

function looksLikeRealEmail(x: any): boolean {
  const v = cleanString(x);
  if (!v) return false;
  if (v.toLowerCase() === "myemailaddress@konfolio.com") return false;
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
    for (const k of activeKeys) {
      const url = (linksByKey as any)[k];
      if (looksLikeRealUrl(url)) return true;
    }
    return false;
  }

  if (Array.isArray(links)) {
    return links.some(
      (l) => looksLikeRealUrl((l as any)?.url) || looksLikeRealUrl(l),
    );
  }

  if (typeof links === "object") {
    for (const v of Object.values(links)) {
      if (looksLikeRealUrl(v)) return true;
      if (v && typeof v === "object" && looksLikeRealUrl((v as any).url))
        return true;
    }
  }

  return false;
}

function isGridFilled(images: any, requiredSlots: number): boolean {
  const arr = Array.isArray(images) ? images : [];
  const n = Math.max(0, Math.floor(requiredSlots));
  if (arr.length < n) return false;

  for (let i = 0; i < n; i++) {
    if (!isRealImageSrc(arr[i]?.src)) return false;
  }

  return true;
}

function computeMissingLabelsSquare(draft: any) {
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

  if (!isGridFilled(draft?.images, 9)) required.push("Image");

  const prev = Array.isArray(draft?.previousVends) ? draft.previousVends : [];
  if (prev.length === 0) optional.push("Previous Vends");

  if (!isMeaningfulText(draft?.locationText)) optional.push("Your Location");
  if (!looksLikeRealEmail(draft?.email)) optional.push("Email Address");

  return { required, optional };
}

function isDarkHexColor(hex: string) {
  const clean = String(hex || "")
    .replace("#", "")
    .trim();

  const full =
    clean.length === 3
      ? clean
        .split("")
        .map((c) => c + c)
        .join("")
      : clean;

  if (full.length !== 6) return false;

  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);

  if ([r, g, b].some((n) => Number.isNaN(n))) return false;

  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.5;
}

export default function SquareEditor({ draftId, readOnly = false }: Props) {
  const draft = useKonfolioDraftStore((s) => s.draftsById[draftId]);
  const patchDraft = useKonfolioDraftStore((s) => s.patchDraft);

  const [publishOpen, setPublishOpen] = useState(false);
  const [publishStatus, setPublishStatus] = useState<
    "idle" | "publishing" | "success" | "error"
  >("idle");
  const [publishError, setPublishError] = useState("");
  const [publishedUrl, setPublishedUrl] = useState("");
  const [publishedPortfolioName, setPublishedPortfolioName] = useState("");
  const [publishedThumbnailUrl, setPublishedThumbnailUrl] = useState<
    string | null
  >(null);
  const [allowExploreSearch, setAllowExploreSearch] = useState<boolean>(
    !!draft?.explore_enabled,
  );
  const [isTogglingExploreSearch, setIsTogglingExploreSearch] = useState(false);

  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [missingOpen, setMissingOpen] = useState(false);
  const [missingRequired, setMissingRequired] = useState<string[]>([]);
  const [missingOptional, setMissingOptional] = useState<string[]>([]);
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);

  useEffect(() => {
    setAllowExploreSearch(!!draft?.explore_enabled);
  }, [draft?.explore_enabled]);

  useEffect(() => {
    if (!draft) return;
    if (savedSnapshot) return;
    setSavedSnapshot(JSON.stringify(snapshotForDirtyCheck(draft)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId, !!draft]);

  const currentSnapshot = useMemo(
    () => JSON.stringify(snapshotForDirtyCheck(draft)),
    [draft],
  );
  const hasUnsavedChanges =
    Boolean(savedSnapshot) && currentSnapshot !== savedSnapshot;

  const bannerSwatches = Array.isArray(draft?.bannerSwatches)
    ? draft.bannerSwatches
    : [];
  const backgroundSwatches = Array.isArray(draft?.backgroundSwatches)
    ? draft.backgroundSwatches
    : [];

  const backgroundIsDark = useMemo(
    () => isDarkHexColor(draft?.backgroundColor ?? ""),
    [draft?.backgroundColor],
  );

  const liveUrl = useMemo(() => {
    if (publishedUrl) return publishedUrl;
    if (typeof window === "undefined")
      return `/my-portfolios/${draftId}/preview`;
    return `${window.location.origin}/my-portfolios/${draftId}/preview`;
  }, [publishedUrl, draftId]);

  const exitGuardEnabled = !readOnly && hasUnsavedChanges;

  async function handleToggleExploreSearch(next: boolean) {
    if (isTogglingExploreSearch || readOnly) return;

    const prev = allowExploreSearch;

    setAllowExploreSearch(next);
    patchDraft(draftId, { explore_enabled: next });
    setIsTogglingExploreSearch(true);

    try {
      const token = await getAccessToken();
      if (!token)
        throw new Error("You must be signed in to update this setting.");

      const res = await fetch(`/api/konfolios/${draftId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ explore_enabled: next }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok)
        throw new Error(json?.error ?? "Failed to update explore setting.");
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
      cleanString(
        (draft as any)?.portfolioName ?? (draft as any)?.portfolio_name,
      ) ||
      cleanString(draft?.displayName) ||
      "Portfolio";

    try {
      await exportFromImageUrl({
        imageUrl,
        format: type,
        portfolioName,
      });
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
      cleanString(
        (draft as any).portfolioName ?? (draft as any).portfolio_name,
      ) ||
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

      const images = Array.isArray(draft.images) ? [...draft.images] : [];
      for (let i = 0; i < images.length; i++) {
        const src = cleanString(images[i]?.src);
        if (src.startsWith("blob:")) {
          const imageUrl = await uploadBlobSrcToStorage({
            blobSrc: src,
            konfolioId: draftId,
            token,
          });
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

      patchDraft(draftId, {
        images,
        profileImageUrl,
      },
        { history: false },
      );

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
        showLocation: draft.showLocation !== false,
        showEmail: draft.showEmail !== false,
        links: draft.links,
        merchTags: draft.merchTags,
        previousVends: draft.previousVends,
        images,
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
            images,
            profileImageUrl,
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

      const portfolioNameFromDb = cleanString(
        getJson?.portfolioName ?? getJson?.portfolio_name,
      );
      setPublishedPortfolioName(portfolioNameFromDb || initialName);

      const origin =
        typeof window === "undefined" ? "" : window.location.origin;

      const backendViewUrl = cleanString(pubJson?.viewUrl);
      const fallbackViewUrl = `${origin}/explore/${draftId}`;

      setPublishedUrl(backendViewUrl || fallbackViewUrl);

      const nextExploreEnabled =
        typeof getJson?.exploreEnabled === "boolean"
          ? getJson.exploreEnabled
          : typeof getJson?.explore_enabled === "boolean"
            ? getJson.explore_enabled
            : allowExploreSearch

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
      console.log("[PUBLISH] Success:", pubJson);
    } catch (e: any) {
      setPublishStatus("error");
      setPublishError(e?.message ?? "Publish failed.");
    }
  }

  const onPressPublishWithValidation = useCallback(() => {
    if (readOnly || !draft) return;

    const missing = computeMissingLabelsSquare(draft);
    const hasRequired = missing.required.length > 0;
    const hasOptional = missing.optional.length > 0;

    if (hasRequired || hasOptional) {
      setMissingRequired(missing.required);
      setMissingOptional(missing.optional);
      setMissingOpen(true);
      return;
    }

    void handlePublish();
  }, [draft, readOnly, allowExploreSearch]);

  useEffect(() => {
    if (readOnly) return;
    (window as any).__konfolio_attempt_publish = () => {
      onPressPublishWithValidation();
    };

    return () => {
      try {
        delete (window as any).__konfolio_attempt_publish;
      } catch { }
    };
  }, [onPressPublishWithValidation, readOnly]);

  useUndoRedoHotkeys(draftId, !readOnly);

  if (!draft || draft.template !== "square") return null;

  const isOptionalOnlyMode =
    !readOnly &&
    missingOpen &&
    missingRequired.length === 0 &&
    missingOptional.length > 0;

  const renderProfileSidebar = (
    extraProps: Partial<ComponentProps<typeof EditSquareProfileSidebar>> = {},
  ) => (
    <EditSquareProfileSidebar
      editable={!readOnly}
      backHref="/my-portfolios"
      onBack={() => {
        if (readOnly) {
          const editHref = `/my-portfolios/${draftId}/edit`;
          if (typeof window === "undefined") return;
          if (window.history.length > 1) window.history.back();
          else window.location.href = editHref;
          return;
        }

        const attemptExit = (window as any).__konfolio_attempt_exit;
        if (typeof attemptExit === "function") attemptExit("/my-portfolios");
        else window.location.href = "/my-portfolios";
      }}
      bannerColor={draft.bannerColor}
      backgroundColor={draft.backgroundColor}
      onChangeBannerColor={
        readOnly
          ? undefined
          : (hex) => patchDraft(draftId, { bannerColor: hex })
      }
      onChangeBackgroundColor={
        readOnly
          ? undefined
          : (hex) => patchDraft(draftId, { backgroundColor: hex })
      }
      bannerSwatches={bannerSwatches}
      backgroundSwatches={backgroundSwatches}
      onChangeBannerSwatches={
        readOnly
          ? undefined
          : (next) => patchDraft(draftId, { bannerSwatches: next })
      }
      onChangeBackgroundSwatches={
        readOnly
          ? undefined
          : (next) => patchDraft(draftId, { backgroundSwatches: next })
      }
      profileImageUrl={draft.profileImageUrl}
      onChangeProfileImage={
        readOnly
          ? undefined
          : (_file, objectUrl) =>
            patchDraft(draftId, { profileImageUrl: objectUrl })
      }
      businessName={draft.businessName}
      displayName={draft.displayName}
      onChangeBusinessName={
        readOnly
          ? undefined
          : (val) => patchDraft(draftId, { businessName: val })
      }
      onChangeDisplayName={
        readOnly
          ? undefined
          : (val) => patchDraft(draftId, { displayName: val })
      }
      showAddLink={!readOnly}
      linksValue={draft.links}
      onChangeLinks={
        readOnly ? undefined : (next) => patchDraft(draftId, { links: next })
      }
      showMerchTag={!readOnly}
      merchTags={draft.merchTags}
      onChangeMerchTags={
        readOnly
          ? undefined
          : (next) => patchDraft(draftId, { merchTags: next })
      }
      previousVends={draft.previousVends}
      onChangePreviousVends={
        readOnly
          ? undefined
          : (vals) => patchDraft(draftId, { previousVends: vals })
      }
      locationText={draft.locationText}
      email={draft.email}
      showLocation={draft.showLocation !== false}
      showEmail={draft.showEmail !== false}
      onChangeShowLocation={readOnly ? undefined : (visible) => patchDraft(draftId, { showLocation: visible })}
      onChangeShowEmail={readOnly ? undefined : (visible) => patchDraft(draftId, { showEmail: visible })}
      onChangeLocationText={
        readOnly
          ? undefined
          : (val) => patchDraft(draftId, { locationText: val })
      }
      onChangeEmail={
        readOnly ? undefined : (val) => patchDraft(draftId, { email: val })
      }
      publishLabel={readOnly ? "" : "Publish"}
      onPublish={readOnly ? undefined : () => onPressPublishWithValidation()}
      onOpenPreview={
        readOnly
          ? undefined
          : () =>
            window.open(
              `/my-portfolios/${draftId}/preview`,
              "_blank",
              "noopener,noreferrer",
            )
      }
      {...extraProps}
    />
  );

  const content = (
    <main
      className="w-full min-h-screen overflow-x-clip"
      style={{ backgroundColor: draft.backgroundColor }}
    >
      <div className="w-full px-0 min-[701px]:py-0 min-[1200px]:px-[80px] xl:px-[120px]">
        <div className="mx-auto w-full max-w-[1512px]">
          <div className="w-full flex-col max-[700px]:flex min-[701px]:hidden">
            {renderProfileSidebar({
              mobileCollapsed: true,
              mobileExpanded: mobileProfileOpen,
              onToggleMobile: () => setMobileProfileOpen((prev) => !prev),
            })}

            <EditSquareImageGrid
              editable={!readOnly}
              images={draft.images}
              onChangeImages={
                readOnly
                  ? undefined
                  : (images) => patchDraft(draftId, { images })
              }
              backgroundIsDark={backgroundIsDark}
            />
          </div>

          <div className="w-full flex-row items-center justify-center gap-[20px] max-[700px]:hidden min-[701px]:flex">
            {renderProfileSidebar()}

            <EditSquareImageGrid
              editable={!readOnly}
              images={draft.images}
              onChangeImages={
                readOnly
                  ? undefined
                  : (images) => patchDraft(draftId, { images })
              }
              backgroundIsDark={backgroundIsDark}
            />
          </div>
        </div>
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
            portfolioName={
              publishedPortfolioName ||
              cleanString(draft.displayName) ||
              "Portfolio"
            }
            liveUrl={liveUrl}
            onExport={handleExport}
            thumbnailUrl={
              publishedThumbnailUrl ||
              cleanString(
                (draft as any).thumbnail_url ?? (draft as any).thumbnailUrl,
              ) ||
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
    <KonfolioExitGuard
      enabled={exitGuardEnabled}
      draftId={draftId}
      backHref="/my-portfolios"
    >
      {content}
    </KonfolioExitGuard>
  );
}
