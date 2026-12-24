"use client";

import { useEffect, useRef } from "react";
import Navbar from "@/components/Navbar";

export default function HomeNavShell() {
    const ref = useRef<HTMLDivElement>(null);

    // Keep --home-nav-h in sync with the bar's real height
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const set = () =>
            document.documentElement.style.setProperty("--home-nav-h", `${el.offsetHeight}px`);
        set();
        const observer = new ResizeObserver(set);
        observer.observe(el);
        return () => {
            observer.disconnect();
            document.documentElement.style.removeProperty("--home-nav-h");
        };
    }, []);

    return (
        <div ref={ref} className="home-nav">
            <Navbar tone="light" />
        </div>
    );
}