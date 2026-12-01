"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabaseClient";

const HELP_TEXT = "m-0 -mt-[4px] font-inter text-[12px] leading-[130%] text-[#A5A5A5]";

// konfolio.com/<business>/<portfolio>, with or without https:// and www.
const KONFOLIO_URL = /^(?:https?:\/\/)?(?:www\.)?konfolio\.com\/([^/?#\s]+)\/([^/?#\s]+)\/?$/i;

type Ref = { business: string; portfolio: string };

/** Returns the business and portfolio from a konfolio.com link, or null */
export function parseKonfolioLink(value: unknown): Ref | null {
  if (typeof value !== "string") return null;
  const match = KONFOLIO_URL.exec(value.trim());
  if (!match) return null;
  try {
    return { business: decodeURIComponent(match[1]), portfolio: decodeURIComponent(match[2]) };
  } catch {
    return null;
  }
}

/** Same rule as Explore: saved thumbnail, else the default storage path; cache-busted by updatedAt */
function thumbnailFor(k: any): string | null {
  const raw: string | null =
    k?.thumbnailUrl ||
    (k?.userId && k?.id
      ? supabase.storage.from("konfolio-images").getPublicUrl(`${k.userId}/${k.id}/thumbnail.png`).data.publicUrl
      : null);
  if (!raw) return null;
  return k.updatedAt ? `${raw}${raw.includes("?") ? "&" : "?"}t=${encodeURIComponent(k.updatedAt)}` : raw;
}

type Preview =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "missing" }
  | { status: "ready"; href: string; thumbnail: string; name?: string };

export default function KonfolioLinkPreview({ value }: { value: unknown }) {
  const ref = parseKonfolioLink(value);
  const key = ref ? `${ref.business}/${ref.portfolio}` : null;
  const [preview, setPreview] = useState<Preview>({ status: "idle" });

  useEffect(() => {
    if (!ref) {
      setPreview({ status: "idle" });
      return;
    }

    const controller = new AbortController();
    setPreview({ status: "loading" });

    // Wait for typing to pause before looking it up
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ business: ref.business, portfolio: ref.portfolio });
        const res = await fetch(`/api/public/konfolios/by-slug?${params}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const k = res.ok ? await res.json() : null;
        if (controller.signal.aborted) return;

        const thumbnail = thumbnailFor(k);
        setPreview(
          thumbnail
            ? {
                status: "ready",
                thumbnail,
                name: k.portfolioName,
                // Canonical slugs, so "My Shop" links open the right page
                href: `https://konfolio.com/${k.businessSlug}/${k.portfolioSlug}`,
              }
            : { status: "missing" },
        );
      } catch {
        if (!controller.signal.aborted) setPreview({ status: "missing" });
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // `key` captures business + portfolio
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (preview.status === "loading") {
    return <div aria-hidden="true" className="mt-[4px] h-[73px] w-[113px] animate-pulse rounded-[6px] bg-[#E9E9E9]" />;
  }

  if (preview.status === "ready") {
    return (
      <a
        href={preview.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${preview.name ?? "this Konfolio"} in a new tab`}
        className="mt-[4px] block w-fit overflow-hidden rounded-[6px] transition-opacity hover:opacity-80"
      >
        <Image
          src={preview.thumbnail}
          alt=""
          width={226}
          height={146}
          onError={() => setPreview({ status: "missing" })}
          className="h-[73px] w-[113px] object-cover"
        />
      </a>
    );
  }

  return (
    <p className={HELP_TEXT}>
      {preview.status === "missing"
        ? "We couldn't find a Konfolio at this link."
        : "Konfolio does not show preview of external portfolios."}
    </p>
  );
}