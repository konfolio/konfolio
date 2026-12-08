"use client";

import { useEffect, useState } from "react";
import PublicKonfolioView from "@/components/public/PublicKonfolioView";

type Payload = {
  konfolioId: string;
  template: "square" | "portrait" | "shared";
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