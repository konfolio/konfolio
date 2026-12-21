"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Check, Copy, ExternalLink, Lock, LockOpen, MapPin } from "lucide-react";
import { builtinKeyByField, type AppRow, type Field } from "./ApplicationsTable";
import { formatTimeSubmitted, linkHref, OpenLinkButton } from "./tableCells";
import type { PortfolioHeaderControls } from "./OrganizerFormHeader";
import ApplicantsExpand from "./ApplicantsExpand";
import { stripHtml } from "@/components/forms/RichText";
import type { SocialKey } from "@/lib/socialKeys";
import { parseEventLine } from "@/lib/previousVends";
import StatusSelect, { useStatusOptions } from "./StatusSelect";
import {
  answerText,
  columnsStorageKeyFor,
  COLUMNS_SYNC_EVENT,
  useAnswerOverrides,
  useEditableFieldKeys,
} from "./answerOverrides";
import type { HistoryEntryInput } from "@/hooks/useUndoHistory";

import HomeIcon from "@/components/icons/HomeIcon";
import ArrowDown from "@/components/icons/ArrowDown";
import ShopIcon from "@/components/icons/ShopIcon";
import InstagramIcon from "@/components/icons/InstagramIcon";
import XIcon from "@/components/icons/XIcon";
import FacebookIcon from "@/components/icons/FacebookIcon";
import TumblrIcon from "@/components/icons/TumblrIcon";
import PixivIcon from "@/components/icons/PixivIcon";
import BlueskyIcon from "@/components/icons/BlueskyIcon";

const SOCIAL_ICONS: {
  key: SocialKey;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
    { key: "website", Icon: HomeIcon },
    { key: "instagram", Icon: InstagramIcon },
    { key: "x", Icon: XIcon },
    { key: "bluesky", Icon: BlueskyIcon },
    { key: "tumblr", Icon: TumblrIcon },
    { key: "facebook", Icon: FacebookIcon },
    { key: "pixiv", Icon: PixivIcon },
    { key: "shop", Icon: ShopIcon },
  ];

const OTHER_STATUS_LABELS: Record<AppRow["status"], string> = {
  accepted: "Accept",
  rejected: "Reject",
  pending: "Pending",
};

const OTHER_STATUS_STYLES: Record<AppRow["status"], string> = {
  accepted: "border-[#9ED89E] bg-[#E6F6E6] text-[#2F7D32]",
  rejected: "border-[#F2B8B8] bg-[#FCEBEB] text-[#A32D2D]",
  pending: "border-[#D3D3D3] bg-[#F7F7F7] text-[#A5A5A5]",
};

type OtherApplication = {
  id: string;
  status: AppRow["status"];
  formTitle: string | null;
};

/** Applications kept mounted on each side of the active one (instant paging) */
const WINDOW = 2;

/* ---------- fullPage-style paging ---------- */
/** How much of the next applicant peeks in below */
const PEEK = 38;
const GAP = 35;
const TOP_PAD = 20;
const DURATION = 350;
/** Minimum time between page moves */
const COOLDOWN = 500;
/** fullPage.js default easing */
const EASING = "cubic-bezier(0.645, 0.045, 0.355, 1)";
/** A pause this long between wheel events ends a gesture */
const WHEEL_GESTURE_GAP = 200;
const SWIPE_MIN = 50;

const isTextEntry = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

/** Whether a scrollable panel can still move in that direction */
const canScrollFurther = (el: HTMLElement, dir: number) =>
  dir > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0;

const detailsPanelOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>("[data-application-details]") : null;

function nameLines(app: AppRow) {
  const legalName = [app.applicant.firstName, app.applicant.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  const displayName = (app.applicant.displayName || "").trim();
  const personalLine =
    displayName && displayName !== legalName
      ? `${legalName || displayName} (${displayName})`
      : legalName || displayName;
  const primaryName =
    app.applicant.businessName || legalName || displayName || "Applicant";
  return { primaryName, personalLine };
}

export default function ApplicationDrawer({
  formId,
  app,
  fields,
  allApplicants,
  onUpdate,
  onClose,
  renderHeader,
  onHistory,
  viewOnly = false,
}: {
  formId: string;
  app: AppRow | null;
  fields?: Field[];
  allApplicants?: AppRow[];
  onUpdate?: (id: string, updates: Partial<AppRow>) => void;
  onClose: () => void;
  renderHeader: (controls: PortfolioHeaderControls) => ReactNode;
  onHistory?: (entry: HistoryEntryInput) => void;
  viewOnly?: boolean;
}) {
  const feed = useMemo<AppRow[]>(() => {
    if (allApplicants && allApplicants.length > 0) return allApplicants;
    return app ? [app] : [];
  }, [allApplicants, app]);

  const initialIndex = useMemo(() => {
    const i = feed.findIndex((a) => a.id === app?.id);
    return i >= 0 ? i : 0;
  }, [feed, app?.id]);

  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const activeIndex = Math.min(currentIndex, Math.max(0, feed.length - 1));
  const [expandOpen, setExpandOpen] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewportH, setViewportH] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const indexRef = useRef(activeIndex);
  indexRef.current = activeIndex;
  const animating = useRef(false);
  const unlockTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Each applicant fills the viewport, minus the peek of the next one
  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => setViewportH(el.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [feed.length > 0]);

  useEffect(() => () => window.clearTimeout(unlockTimer.current), []);

  /** Moves to an applicant; ignored during the cooldown unless forced (buttons, picker) */
  const goTo = useCallback(
    (i: number, force = false) => {
      const next = Math.max(0, Math.min(i, feed.length - 1));
      if (next === indexRef.current || (animating.current && !force)) return false;
      animating.current = true;
      window.clearTimeout(unlockTimer.current);
      unlockTimer.current = window.setTimeout(() => {
        animating.current = false;
      }, COOLDOWN);
      indexRef.current = next;
      setCurrentIndex(next);
      return true;
    },
    [feed.length],
  );

  // Wheel / trackpad: one move per gesture; a new flick can move again after COOLDOWN
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    let armed = true; // a real pause happened since the last move
    let idleTimer: number | undefined;
    let lastWheel = 0;
    let lastMove = -Infinity;
    let lastAbs = 0;
    let peak = 0; // biggest delta since the last move
    let faded = false; // the last move's momentum has died down
    let steady = 0; // events in a row arriving at a normal rate (not batched by lag)
    let panelScrolled = false; // this gesture scrolled the details panel

    /** Re-arms after a real pause; a late timer means the page lagged, so it checks again */
    const armWhenIdle = () => {
      window.clearTimeout(idleTimer);
      const due = performance.now() + WHEEL_GESTURE_GAP;
      idleTimer = window.setTimeout(() => {
        if (performance.now() - due > 50) return armWhenIdle();
        armed = true;
        panelScrolled = false;
      }, WHEEL_GESTURE_GAP);
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const dir = Math.sign(e.deltaY);
      const abs = Math.abs(e.deltaY);
      const now = performance.now();

      armWhenIdle();
      steady = now - lastWheel < 50 ? steady + 1 : 0;
      lastWheel = now;

      // Momentum falls off after a flick; a new flick jumps back up
      peak = Math.max(peak, abs);
      if (abs <= peak * 0.3) faded = true;
      const rising = abs >= lastAbs * 2 && abs >= 20;
      lastAbs = abs;

      // Only the active applicant's details panel scrolls first
      const details = detailsPanelOf(e.target);
      if (details?.closest("[data-active]")) {
        if (canScrollFurther(details, dir)) {
          panelScrolled = true;
          return;
        }
        // Panel hit its edge mid-gesture: swallow the rest (incl. momentum)
        if (panelScrolled) {
          e.preventDefault();
          return;
        }
      }

      e.preventDefault();

      if (now - lastMove < COOLDOWN) return;

      // A new flick on top of fading momentum, trusted only when events arrive smoothly
      const newFlick = faded && rising && steady >= 3;
      if (!armed && !newFlick) return;

      if (goTo(indexRef.current + dir)) {
        lastMove = now;
        armed = false;
        peak = abs;
        faded = false;
      }
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.clearTimeout(idleTimer);
      el.removeEventListener("wheel", onWheel);
    };
  }, [goTo]);

  // Touch: swipe up/down
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    let startY = 0;
    let startScrollTop: number | null = null;

    const onStart = (e: TouchEvent) => {
      startY = e.touches[0].clientY;
      const details = detailsPanelOf(e.target);
      startScrollTop = details?.closest("[data-active]") ? details.scrollTop : null;
    };
    const onEnd = (e: TouchEvent) => {
      const dy = startY - e.changedTouches[0].clientY;
      if (Math.abs(dy) < SWIPE_MIN) return;
      const details = detailsPanelOf(e.target);
      if (details?.closest("[data-active]")) {
        // This swipe scrolled the panel, or the panel can still scroll: don't page
        if (startScrollTop !== null && details.scrollTop !== startScrollTop) return;
        if (canScrollFurther(details, Math.sign(dy))) return;
      }
      goTo(indexRef.current + Math.sign(dy));
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchend", onEnd);
    };
  }, [goTo]);

  // Keyboard: ↑ ↓ PageUp PageDown Home End; Escape closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTextEntry(e.target)) return;
      const step: Record<string, number> = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };
      if (e.key in step) {
        e.preventDefault();
        goTo(indexRef.current + step[e.key]);
      } else if (e.key === "Home") {
        e.preventDefault();
        goTo(0, true);
      } else if (e.key === "End") {
        e.preventDefault();
        goTo(feed.length - 1, true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, onClose, feed.length]);

  // Scrolls, keys and swipes inside the portfolio preview arrive as messages (iframe events don't bubble out)
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      // Only the active applicant's preview can page the feed
      const activeFrame = viewportRef.current?.querySelector<HTMLIFrameElement>("[data-active] iframe");
      if (!activeFrame || e.source !== activeFrame.contentWindow) return;

      const d = e.data;
      if (d?.type === "konfolio-preview-wheel") {
        // Replayed on the feed so it goes through the same one-move-per-flick logic
        viewportRef.current?.dispatchEvent(
          new WheelEvent("wheel", { deltaX: d.deltaX, deltaY: d.deltaY, bubbles: true, cancelable: true }),
        );
      } else if (d?.type === "konfolio-preview-key") {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: d.key, bubbles: true, cancelable: true }));
      } else if (d?.type === "konfolio-preview-swipe") {
        goTo(indexRef.current + (d.dir > 0 ? 1 : -1));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [goTo]);

  if (!app || feed.length === 0) return null;

  const activeApp = feed[activeIndex] ?? app;
  const { primaryName: activeName } = nameLines(activeApp);
  const sectionH = Math.max(320, viewportH - TOP_PAD - PEEK - GAP);
  const offset = activeIndex * (sectionH + GAP);

  return (
    <>
      {renderHeader({
        onBack: onClose,
        applicant: (
          <div className="relative min-w-0">
            <button
              type="button"
              aria-expanded={expandOpen}
              onClick={() => setExpandOpen((open) => !open)}
              className="relative z-50 flex min-w-0 max-w-full items-center gap-[10px] text-[18px] leading-[1.4] text-[#262626] hover:opacity-70"
            >
              <span className="h-[26px] w-[26px] shrink-0 overflow-hidden rounded-full bg-[#E9E9E9]">
                {activeApp.applicant.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={activeApp.applicant.avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-[12px] text-black/40">
                    {activeName.charAt(0).toUpperCase()}
                  </span>
                )}
              </span>
              <span className="min-w-0 truncate" title={activeName}>{activeName}</span>
              <ArrowDown className="shrink-0 text-[#262626]" />
            </button>
            {expandOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setExpandOpen(false)} />
                <div className="absolute left-0 top-full z-50 mt-[8px]">
                  <ApplicantsExpand
                    applicants={feed}
                    currentAppId={activeApp.id}
                    onSelect={(a) => {
                      setExpandOpen(false);
                      const i = feed.findIndex((x) => x.id === a.id);
                      if (i >= 0) goTo(i, true);
                    }}
                  />
                </div>
              </>
            )}
          </div>
        ),
        navigation: (
          <div className="flex shrink-0 items-center gap-[4px] font-inter">
            <button
              type="button"
              aria-label="Previous applicant"
              title="Previous applicant (↑)"
              disabled={activeIndex === 0}
              onClick={() => goTo(activeIndex - 1, true)}
              className="grid size-[30px] place-items-center rounded-full text-[#262626] hover:bg-black/5 disabled:opacity-30"
            >
              <ArrowDown className="rotate-180" />
            </button>
            <button
              type="button"
              aria-label="Next applicant"
              title="Next applicant (↓)"
              disabled={activeIndex >= feed.length - 1}
              onClick={() => goTo(activeIndex + 1, true)}
              className="grid size-[30px] place-items-center rounded-full text-[#262626] hover:bg-black/5 disabled:opacity-30"
            >
              <ArrowDown />
            </button>
          </div>
        ),
      })}

      {/* One applicant per screen; the track slides like fullPage.js */}
      <div
        ref={viewportRef}
        aria-roledescription="carousel"
        aria-label="Applications"
        className="relative -mx-[30px] -mt-[20px] min-h-0 flex-1 overflow-hidden px-[30px] pt-[20px]"
      >
        <div
          className="flex flex-col"
          style={{
            gap: GAP,
            transform: `translate3d(0, ${-offset}px, 0)`,
            transition: reducedMotion ? "none" : `transform ${DURATION}ms ${EASING}`,
            visibility: viewportH ? "visible" : "hidden",
          }}
        >
          {feed.map((a, i) => {
            const active = i === activeIndex;
            const mounted = Math.abs(i - activeIndex) <= WINDOW;
            return (
              <section
                key={a.id}
                data-active={active || undefined}
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${feed.length}: ${nameLines(a).primaryName}`}
                aria-hidden={!active}
                onClick={active ? undefined : () => goTo(i, true)}
                style={{ height: sectionH }}
                className={`shrink-0 transition-[filter,opacity] duration-[350ms] ${active ? "" : "cursor-pointer opacity-60 blur-[3px]"
                  }`}
              >
                <div
                  className={`flex h-full w-full flex-col gap-[10px] md:flex-row md:justify-center ${active ? "" : "pointer-events-none"}`}
                >
                  {mounted ? (
                    <ApplicationFeedItem
                      formId={formId}
                      app={a}
                      fields={fields}
                      number={i + 1}
                      onUpdate={(updates) => onUpdate?.(a.id, updates)}
                      onHistory={onHistory}
                      viewOnly={viewOnly}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center rounded-[15px] bg-white text-[13px] text-black/40 shadow-[5px_5px_25px_rgba(0,0,0,0.05)]">
                      {nameLines(a).primaryName}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** Virtual viewport per template (all 4:3), scaled to fit the pane */
const PREVIEW_SIZES: Record<string, { w: number; h: number }> = {
  portrait: { w: 1280, h: 960 },
  square: { w: 1024, h: 768 },
  shared: { w: 1024, h: 768 },
};
const DEFAULT_PREVIEW = { w: 1024, h: 768 };
const VEND_KEYS = ["vend_experience_1", "vend_experience_2", "vend_experience_3", "vend_experience_4"];

function ApplicationPortfolio({ app }: { app: AppRow }) {
  const paneRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [rendered, setRendered] = useState(false);
  const hasPortfolio = Boolean(app.konfolio.id && app.konfolio.content);

  const [paneW, setPaneW] = useState(0);
  const size = PREVIEW_SIZES[app.konfolio.template ?? ""] ?? DEFAULT_PREVIEW;

  // The pane is exactly 4:3, so its width alone sets the scale
  useLayoutEffect(() => {
    const pane = paneRef.current;
    if (!pane) return;
    const fit = () => setPaneW(pane.clientWidth);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(pane);
    return () => observer.disconnect();
  }, []);

  const scale = paneW / size.w;

  // Hand the portfolio to the preview frame once it's listening
  useEffect(() => {
    if (!hasPortfolio) return;
    const frame = iframeRef.current;
    const payload = {
      konfolioId: app.konfolio.id,
      template: app.konfolio.template,
      content: app.konfolio.content,
      ownerBusinessName: app.applicant.businessName ?? "",
    };
    const send = () =>
      frame?.contentWindow?.postMessage({ type: "konfolio-preview", payload }, window.location.origin);

    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame?.contentWindow) return;
      if (e.data?.type === "konfolio-preview-ready") send();
      if (e.data?.type === "konfolio-preview-rendered") setRendered(true);
    };

    window.addEventListener("message", onMessage);
    send(); // in case the frame was already listening
    return () => window.removeEventListener("message", onMessage);
  }, [hasPortfolio, app.konfolio.id, app.konfolio.template, app.konfolio.content, app.applicant.businessName]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 items-start justify-center [container-type:size] md:h-full md:flex-none md:aspect-[4.1/3] md:max-w-[calc(100%_-_clamp(320px,25%,460px)_-_20px)]">
      <div
        ref={paneRef}
        className="relative aspect-[4/3] w-[min(100cqw,calc(100cqh*4/3))] overflow-hidden rounded-[15px] bg-[#F7F7F7] shadow-[5px_5px_25px_rgba(0,0,0,0.05)]"
      >
        <div
          className="absolute left-0 top-0 overflow-hidden"
          style={{
            width: size.w,
            height: size.h,
            transform: `scale(${scale})`,
            transformOrigin: "0 0",
            visibility: scale ? "visible" : "hidden",
          }}
        >
          {hasPortfolio ? (
            // Own virtual viewport (per template), so every template uses its desktop layout
            <iframe
              ref={iframeRef}
              src="/embed/konfolio"
              title={`${nameLines(app).primaryName} portfolio preview`}
              tabIndex={-1}
              scrolling="no"
              className={`block h-full w-full border-0 transition-opacity duration-300 ${rendered ? "opacity-100" : "opacity-0"
                }`}
            />
          ) : (
            <ExternalPortfolioCard app={app} />
          )}
        </div>
      </div>
    </div>
  );
}

/** Applicants without a Konfolio: their profile and outside portfolio link */
function ExternalPortfolioCard({ app }: { app: AppRow }) {
  const a = app.applicant;
  const { primaryName } = nameLines(app);
  const subName = (a.displayName || a.firstName || "").trim();
  const website = a.links?.website?.trim();
  const external = website && /^https?:\/\//i.test(website) ? website : null;
  const socials = SOCIAL_ICONS.filter(({ key }) => key !== "website" && a.links?.[key]);
  const tags = (a.tags ?? []).filter(Boolean);
  const vends = VEND_KEYS.map((k) => String(app.answers?.[k] ?? "").trim())
    .filter(Boolean)
    .map(parseEventLine);

  return (
    <div className="flex h-full w-full justify-center bg-[#F7F7F7] font-inter text-[#262626]">
      <div className="flex h-full w-[84%] flex-col items-center justify-center gap-[30px] bg-white px-[60px] text-center">
        <div>
          <p className="m-0 text-[24px] leading-[1.4]">{primaryName}</p>
          {subName && subName !== primaryName && (
            <p className="m-0 text-[17px] leading-[1.4] text-[#A5A5A5]">{subName}</p>
          )}
        </div>

        {external ? (
          <a
            href={external}
            target="_blank"
            rel="noopener noreferrer"
            className="flex max-w-[440px] items-center gap-[12px] rounded-full bg-[#F7F7F7] px-[28px] py-[16px] text-[18px] hover:bg-[#EFEFEF]"
          >
            <HomeIcon className="h-[24px] w-[24px] shrink-0" />
            <span className="truncate">{external}</span>
            <ExternalLink size={16} strokeWidth={1.5} className="shrink-0 text-[#A5A5A5]" />
          </a>
        ) : (
          <p className="m-0 text-[17px] text-[#A5A5A5]">No portfolio submitted</p>
        )}

        {socials.length > 0 && (
          <div className="flex items-center gap-[20px]">
            {socials.map(({ key, Icon }) => (
              <a
                key={key}
                href={a.links![key]}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={key}
                className="hover:opacity-70"
              >
                <Icon className="h-[26px] w-[26px]" />
              </a>
            ))}
          </div>
        )}

        {tags.length > 0 && (
          <div className="flex max-w-[560px] flex-wrap justify-center gap-[10px]">
            {tags.map((t) => (
              <span key={t} className="rounded-full border border-[#A5A5A5] px-[22px] py-[4px] text-[18px] leading-[1.4]">
                {t}
              </span>
            ))}
          </div>
        )}

        {vends.length > 0 && (
          <div className="flex flex-col gap-[2px]">
            <p className="m-0 text-[14px] text-[#A5A5A5]">Previous Vends</p>
            {vends.map((v, i) => (
              <p key={i} className="m-0 text-[17px] leading-[1.4]">
                {v.title}
                {v.year && <span className="ml-[6px] text-[14px] italic text-[#A5A5A5]">{v.year}</span>}
              </p>
            ))}
          </div>
        )}

        {(a.location || a.email) && (
          <div className="flex flex-col items-center gap-[2px] text-[17px] leading-[1.4] text-[#A5A5A5]">
            {a.location && (
              <span className="flex items-center gap-[6px]">
                <MapPin size={16} strokeWidth={1.5} aria-hidden />
                {a.location}
              </span>
            )}
            {a.email && <span>{a.email}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Question columns locked in the table ---------- */
type StoredColumn = { id: string; kind: string; fieldKey?: string; locked?: boolean };

function readColumns(formId: string): StoredColumn[] {
  try {
    const raw = localStorage.getItem(columnsStorageKeyFor(formId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

type ColumnTarget = { kind: "field" | "builtin"; key: string };

/** Locked question columns and locked built-in columns, kept in sync with the table */
function useColumnLocks(formId: string) {
  const [locks, setLocks] = useState(() => ({
    field: new Set<string>(),
    builtin: new Set<string>(),
  }));

  useEffect(() => {
    const storageKey = columnsStorageKeyFor(formId);
    const sync = () => {
      const anyUnlocked = new Map<string, boolean>();
      const builtin = new Set<string>();
      for (const c of readColumns(formId)) {
        if (c.kind === "field" && c.fieldKey) {
          anyUnlocked.set(c.fieldKey, (anyUnlocked.get(c.fieldKey) ?? false) || !c.locked);
        }
        // The original built-in column (copies have their own ids)
        if (c.kind === "builtin" && c.locked) builtin.add(c.id);
      }
      const field = new Set([...anyUnlocked].filter(([, unlocked]) => !unlocked).map(([k]) => k));
      setLocks({ field, builtin });
    };

    sync();
    const onSync = (e: Event) => {
      if ((e as CustomEvent).detail === storageKey) sync();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey) sync();
    };
    window.addEventListener(COLUMNS_SYNC_EVENT, onSync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(COLUMNS_SYNC_EVENT, onSync);
      window.removeEventListener("storage", onStorage);
    };
  }, [formId]);

  return locks;
}

/** Locks/unlocks a column in the saved table layout and tells the table */
function setColumnLocked(formId: string, target: ColumnTarget, locked: boolean) {
  const storageKey = columnsStorageKeyFor(formId);
  const cols = readColumns(formId);
  const column =
    target.kind === "builtin"
      ? cols.find((c) => c.kind === "builtin" && c.id === target.key)
      : cols.find((c) => c.id === `field-${target.key}`) ??
      cols.find((c) => c.kind === "field" && c.fieldKey === target.key);
  if (!column) return;

  const next = cols.map((c) => (c === column ? { ...c, locked } : c));
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    return;
  }
  window.dispatchEvent(new CustomEvent(COLUMNS_SYNC_EVENT, { detail: storageKey }));
}

/** Grey lock next to a question; click it for "Unlock Column" */
function LockedColumnBadge({ onUnlock }: { onUnlock?: () => void }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    // Capture + stop, so Escape closes this menu instead of the whole drawer
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        aria-label="Column locked"
        aria-expanded={open}
        title={onUnlock ? "Locked column" : "Locked"}
        disabled={!onUnlock}
        onClick={() => setOpen((v) => !v)}
        className="grid size-[20px] place-items-center rounded-[5px] text-[#A5A5A5] hover:bg-black/5 hover:text-[#262626] disabled:cursor-default disabled:hover:bg-transparent disabled:hover:text-[#A5A5A5]"
      >
        <Lock size={13} strokeWidth={1.5} />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-[4px] w-[170px] rounded-xl bg-white p-1 shadow-[0_4px_25px_rgba(0,0,0,0.08)]">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onUnlock?.();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50"
          >
            <LockOpen size={14} className="shrink-0 text-black/40" />
            Unlock Column
          </button>
        </div>
      )}
    </div>
  );
}

/** Label above a block in the details panel */
function DetailSection({
  label,
  accessory,
  children,
}: {
  label: string;
  /** Shown right after the label (e.g. the lock) */
  accessory?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-[10px]">
      <div className="flex min-w-0 items-center gap-[6px]">
        <p className="m-0 min-w-0 flex-1 text-[15px] leading-[1.4] text-[#262626]">{label}</p>
        {accessory}
      </div>
      {children}
    </div>
  );
}

function ApplicationFeedItem({
  formId,
  app,
  fields,
  number,
  onUpdate,
  onHistory,
  viewOnly = false,
}: {
  formId: string;
  app: AppRow;
  fields?: Field[];
  number: number;
  onUpdate?: (updates: Partial<AppRow>) => void;
  onHistory?: (entry: HistoryEntryInput) => void;
  viewOnly?: boolean;
}) {
  const status = app.status ?? "pending";
  const [savingStatus, setSavingStatus] = useState(false);
  const [notesDraft, setNotesDraft] = useState<string | null>(null);
  const notes = notesDraft ?? app.organizerNotes ?? "";
  const [copied, setCopied] = useState(false);
  const [otherApplications, setOtherApplications] = useState<OtherApplication[]>([]);
  const [statusOptions, saveStatusOptions] = useStatusOptions(formId);
  const { overrides: answerOverrides, editAnswer } = useAnswerOverrides(formId, onHistory);
  const editableKeys = useEditableFieldKeys(formId);
  const columnLocks = useColumnLocks(formId);
  const builtinByField = useMemo(() => builtinKeyByField(fields ?? []), [fields]);

  const unlockColumn = (target: ColumnTarget) => {
    setColumnLocked(formId, target, false);
    // ⌘Z puts the lock back
    onHistory?.({
      undo: () => setColumnLocked(formId, target, true),
      redo: () => setColumnLocked(formId, target, false),
    });
  };

  useEffect(() => {
    if (!app.applicant?.id) return;
    let cancelled = false;
    const load = async () => {
      const res = await fetch(`/api/applicants/${app.applicant.id}/applications`);
      if (!res.ok || cancelled) return;
      const json = await res.json();
      const applications: OtherApplication[] = json.applications ?? [];
      setOtherApplications(applications.filter((a) => a.id !== app.id));
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [app.applicant?.id, app.id]);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(t);
  }, [copied]);

  const { primaryName, personalLine } = nameLines(app);
  const socialLinks = SOCIAL_ICONS.filter(({ key }) => app.applicant.links?.[key]);

  const saveStatus = async (newStatus: string): Promise<boolean> => {
    setSavingStatus(true);
    try {
      const res = await fetch(`/api/applications/${app.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) return false;
      onUpdate?.({ status: newStatus });
      return true;
    } catch {
      return false;
    } finally {
      setSavingStatus(false);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (savingStatus || newStatus === status) return;
    const previous = status;
    if (await saveStatus(newStatus)) {
      onHistory?.({
        undo: () => void saveStatus(previous),
        redo: () => void saveStatus(newStatus),
      });
    }
  };

  const saveNotes = async (nextNotes: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/applications/${app.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: nextNotes }),
      });
      if (!res.ok) return false;
      onUpdate?.({ organizerNotes: nextNotes });
      return true;
    } catch {
      return false;
    }
  };

  const handleNotesBlur = async () => {
    const previous = app.organizerNotes ?? "";
    const next = notes;
    if (next === previous) {
      setNotesDraft(null);
      return;
    }
    if (await saveNotes(next)) {
      // Keep any further typing that happened while this save was in flight.
      setNotesDraft((draft) => draft === next ? null : draft);
      onHistory?.({
        undo: () => void saveNotes(previous),
        redo: () => void saveNotes(next),
      });
    }
  };

  const copyEmail = async () => {
    if (!app.applicant.email) return;
    try {
      await navigator.clipboard.writeText(app.applicant.email);
      setCopied(true);
    } catch {
      // clipboard blocked; nothing to do
    }
  };

  const answers = app.answers ?? {};
  const questionFields = fields
    ? [...fields].sort((a, b) => a.sort_order - b.sort_order)
    : Object.keys(answers).map((key) => ({ id: key, field_key: key, label: key.replace(/_/g, " ") }));

  return (
    <>
      <ApplicationPortfolio app={app} />

      {/* Details panel: scrolls on its own before the feed pages */}
      <div
        data-application-details
        className="flex h-[45%] min-h-0 min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden overscroll-contain rounded-[15px] bg-white px-[20px] pb-[30px] pt-[20px] font-inter text-[#262626] shadow-[5px_5px_25px_rgba(0,0,0,0.05)] md:h-full md:w-[25%] md:min-w-[340px] md:max-w-[460px]"
      >
        <div className="flex items-center justify-between gap-3 text-[13px] text-[#A5A5A5]">
          <span>{app.createdAt ? `Submitted on ${formatTimeSubmitted(app.createdAt)}` : ""}</span>
          <span>{number}</span>
        </div>

        {/* Applicant */}
        <div className="mt-[16px] flex flex-col gap-[4px]">
          <h2 className="m-0 truncate text-[20px] font-normal leading-[1.4]">{primaryName}</h2>
          {personalLine && <p className="m-0 text-[15px] leading-[1.4]">{personalLine}</p>}
          {app.applicant.location && (
            <p className="m-0 flex items-center gap-[6px] text-[15px] leading-[1.4] text-[#A5A5A5]">
              <MapPin size={14} strokeWidth={1.5} aria-hidden className="shrink-0" />
              {app.applicant.location}
            </p>
          )}
          {app.applicant.email && (
            <p className="m-0 flex min-w-0 items-center gap-[6px] text-[15px] leading-[1.4] text-[#A5A5A5]">
              <a href={`mailto:${app.applicant.email}`} className="truncate hover:text-[#262626]">
                {app.applicant.email}
              </a>
              <button
                type="button"
                onClick={copyEmail}
                aria-label={copied ? "Email copied" : "Copy email"}
                title={copied ? "Copied" : "Copy email"}
                className="shrink-0 hover:text-[#262626]"
              >
                {copied ? <Check size={13} strokeWidth={1.5} /> : <Copy size={13} strokeWidth={1.5} />}
              </button>
            </p>
          )}
        </div>

        {socialLinks.length > 0 && (
          <div className="mt-[20px] flex flex-wrap items-center gap-[18px]">
            {socialLinks.map(({ key, Icon }) => (
              <a
                key={key}
                href={app.applicant.links![key]}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={key}
                className="text-[#262626] hover:opacity-70"
              >
                <Icon className="h-[22px] w-[22px]" />
              </a>
            ))}
          </div>
        )}

        <div className="mt-[40px] flex flex-col gap-[35px]">
          <DetailSection label="Notes">
            <textarea
              value={notes}
              onChange={(e) => setNotesDraft(e.target.value)}
              onBlur={handleNotesBlur}
              aria-label="Notes"
              rows={2}
              className="w-full resize-none rounded-[15px] bg-[#F7F7F7] px-[20px] py-[12px] text-[15px] leading-[1.4] text-[#262626] outline-none placeholder:text-[#D3D3D3] focus:bg-[#F2F2F2]"
            />
          </DetailSection>

          <DetailSection label="Status">
            <StatusSelect
              value={status}
              options={statusOptions}
              onSaveOptions={saveStatusOptions}
              onChange={handleStatusChange}
              disabled={savingStatus}
              className="w-fit min-w-[150px] max-w-full text-[15px]"
            />
          </DetailSection>

          {app.tagUsage && app.tagUsage.length > 0 && (
            <DetailSection label="Tag usage in form">
              <div className="flex flex-col items-start gap-[10px]">
                {app.tagUsage.map(({ tag, percentage }) => (
                  <div key={tag} className="flex flex-wrap items-center gap-[8px] text-[15px] leading-none">
                    <span className="flex h-[25px] items-center rounded-full border border-[#A5A5A5] px-[20px]">
                      {tag}
                    </span>
                    <span>{percentage}%</span>
                  </div>
                ))}
              </div>
            </DetailSection>
          )}

          {otherApplications.length > 0 && (
            <DetailSection label="Applicant found in other forms">
              <div className="flex flex-col gap-[8px]">
                {otherApplications.map((a) => (
                  <div key={a.id} className="flex min-w-0 items-center gap-[12px]">
                    <span className="min-w-0 truncate text-[15px] leading-[1.4]">
                      {a.formTitle ?? "Untitled Form"}
                    </span>
                    <span
                      className={`shrink-0 rounded-full border px-[20px] text-[13px] leading-[20px] ${OTHER_STATUS_STYLES[a.status] ?? OTHER_STATUS_STYLES.pending
                        }`}
                    >
                      {OTHER_STATUS_LABELS[a.status] ?? a.status}
                    </span>
                  </div>
                ))}
              </div>
            </DetailSection>
          )}

          {questionFields.map((f) => {
            const label = stripHtml(f.label) || "Question";
            // First/Last/Email/etc. live in built-in table columns
            const builtinKey = builtinByField.get(f.field_key);
            const target: ColumnTarget = builtinKey
              ? { kind: "builtin", key: builtinKey }
              : { kind: "field", key: f.field_key };
            const locked = builtinKey
              ? columnLocks.builtin.has(builtinKey)
              : columnLocks.field.has(f.field_key);
            // Same storage key as the table, so edits show in both places
            const overrideKey = builtinKey ? `@${builtinKey}` : f.field_key;

            const text = answerText(answerOverrides, app.id, overrideKey, answers[f.field_key]);
            const href = text ? linkHref(text) : null;
            const editable = !viewOnly && (builtinKey ? !locked : editableKeys.has(f.field_key));

            return (
              <DetailSection
                key={f.id}
                label={label}
                accessory={
                  locked ? (
                    <LockedColumnBadge onUnlock={viewOnly ? undefined : () => unlockColumn(target)} />
                  ) : null
                }
              >
                {/* group/link: hovering the answer shows the open-in-new-tab button */}
                <div className="group/link relative">
                  {editable ? (
                    <textarea
                      value={text}
                      onChange={(e) => editAnswer(app.id, overrideKey, e.target.value)}
                      placeholder="—"
                      aria-label={label}
                      rows={1}
                      className={`block min-h-[41px] w-full resize-none [overflow-wrap:anywhere] rounded-[15px] bg-[#F7F7F7] py-[10px] pl-[15px] text-[15px] leading-[1.4] text-[#262626] outline-none [field-sizing:content] placeholder:text-[#A5A5A5] focus:bg-[#F2F2F2] ${href ? "pr-[44px]" : "pr-[15px]"
                        }`}
                    />
                  ) : (
                    <div
                      className={`[overflow-wrap:anywhere] rounded-[15px] bg-[#F7F7F7] py-[10px] pl-[15px] text-[15px] leading-[1.4] ${href ? "pr-[44px]" : "pr-[15px]"
                        }`}
                    >
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="break-all text-[#262626] underline-offset-2 group-hover/link:underline"
                        >
                          {text}
                        </a>
                      ) : (
                        <span className={text ? "text-[#262626]" : "text-[#A5A5A5]"}>{text || "—"}</span>
                      )}
                    </div>
                  )}

                  {href && <OpenLinkButton href={href} position="right-[7px] top-[7px]" />}
                </div>
              </DetailSection>
            );
          })}
        </div>
      </div>
    </>
  );
}