"use client";

import { useEffect, useState } from "react";
import PublicKonfolioView from "@/components/public/PublicKonfolioView";

type Payload = {
  konfolioId: string;
  template: "square" | "portrait";
  content: any;
  ownerBusinessName: string;
};

/** Bare portfolio for the organizer's preview frame; content arrives from the parent page */
export default function KonfolioEmbedPage() {
  const [payload, setPayload] = useState<Payload | null>(null);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      // Only accept data from the page that framed us, on our own site
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      if (e.data?.type === "konfolio-preview") setPayload(e.data.payload);
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "konfolio-preview-ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (payload) window.parent.postMessage({ type: "konfolio-preview-rendered" }, window.location.origin);
  }, [payload]);

  // Paint the whole frame in the portfolio's background, so no edge shows through
  useEffect(() => {
    if (!payload) return;
    const c = payload.content ?? {};
    const bg = c.backgroundColor || c.colors?.backgroundColor || c.colors?.background || "#F7F7F7";
    for (const el of [document.documentElement, document.body]) {
      el.style.background = bg;
      el.style.colorScheme = "light";
      el.style.margin = "0";
    }
  }, [payload]);

  // Forward navigation from inside the frame to the organizer's applicant feed.
  useEffect(() => {
    const send = (message: object) => window.parent.postMessage(message, window.location.origin);
    const isTextEntry = (target: EventTarget | null) => target instanceof HTMLElement &&
      (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      send({ type: "konfolio-preview-wheel", deltaX: event.deltaX, deltaY: event.deltaY });
    };
    const navigationKeys = new Set(["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"]);
    const onKey = (event: KeyboardEvent) => {
      if (isTextEntry(event.target) || event.ctrlKey || event.metaKey || event.altKey || !navigationKeys.has(event.key)) return;
      event.preventDefault();
      send({ type: "konfolio-preview-key", key: event.key });
    };
    let touchStart: { x: number; y: number } | null = null;
    const onTouchStart = (event: TouchEvent) => {
      touchStart = event.touches.length === 1 && !isTextEntry(event.target)
        ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
    };
    const onTouchEnd = (event: TouchEvent) => {
      const start = touchStart;
      touchStart = null;
      const touch = event.changedTouches[0];
      if (!start || !touch) return;
      const dy = start.y - touch.clientY;
      if (Math.abs(dy) >= 50 && Math.abs(dy) > Math.abs(start.x - touch.clientX)) {
        send({ type: "konfolio-preview-swipe", dir: Math.sign(dy) });
      }
    };
    const onTouchCancel = () => { touchStart = null; };
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchCancel);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchCancel);
    };
  }, []);

  if (!payload) return null;

  return (
    <div className="h-screen w-screen overflow-hidden">
      <PublicKonfolioView
        konfolioId={payload.konfolioId}
        template={payload.template}
        content={payload.content}
        ownerBusinessName={payload.ownerBusinessName}
        trackAnalytics={false}
        keepCardRatio
      />
    </div>
  );
}