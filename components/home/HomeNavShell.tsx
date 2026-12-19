"use client";

import { useEffect, useRef, useState } from "react";
import Navbar from "@/components/Navbar";

export default function HomeNavShell() {
  const ref = useRef<HTMLDivElement>(null);
  const [onHero, setOnHero] = useState(true);

  useEffect(() => {
    const wrap = ref.current;
    const bar = wrap?.firstElementChild as HTMLElement | null;
    const hero = document.getElementById("top");
    if (!wrap || !bar || !hero) return;

    const root = document.documentElement;
    const setHeight = () => root.style.setProperty("--home-nav-h", `${bar.offsetHeight}px`);

    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setOnHero(hero.getBoundingClientRect().bottom > bar.offsetHeight);
      });
    };

    setHeight();
    check();

    const ro = new ResizeObserver(() => {
      setHeight();
      check();
    });
    ro.observe(bar);

    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
      root.style.removeProperty("--home-nav-h");
    };
  }, []);

  return (
    <div ref={ref} className="home-nav">
      <Navbar tone={onHero ? "dark" : "light"} />
    </div>
  );
}