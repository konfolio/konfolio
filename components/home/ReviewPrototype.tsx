"use client";

import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type KeyboardEvent,
} from "react";
import { ArrowLeft, ChevronDown, ChevronUp, Search } from "lucide-react";

type ProtoApp = { name: string; avatar: string; portfolio: string };

const APPS: ProtoApp[] = [
    { name: "SayOranArts", avatar: "/images/avatar-1.png", portfolio: "/images/sayoran_home.png" },
    { name: "Califlair", avatar: "/images/avatar-2.jpeg", portfolio: "/images/califlair_home.png" },
    { name: "LINVANIIN", avatar: "/images/avatar-3.png", portfolio: "/images/linvaniin_home.png" },
    { name: "Penelopeloveprints", avatar: "/images/avatar-4.png", portfolio: "/images/penelope_home.png" },
];

/** Shared details panel; it sits under the blur, so one image serves every applicant */
const DETAILS = "/images/application_response.png";

/* Paging, matched to ApplicationDrawer */
const PEEK = 34;
const GAP = 22;
const DURATION = 350;
const COOLDOWN = 500;
const GESTURE_GAP = 200;
const EASING = "cubic-bezier(0.645, 0.045, 0.355, 1)";

const Avatar = ({ app }: { app: ProtoApp }) => (
    <span className="rp-avatar" aria-hidden="true">
        <img src={app.avatar} alt="" />
    </span>
);

export default function ReviewPrototype() {
    const [index, setIndex] = useState(0);
    const [menuOpen, setMenuOpen] = useState(false);
    const [viewportH, setViewportH] = useState(0);
    const [reducedMotion, setReducedMotion] = useState(false);

    const viewportRef = useRef<HTMLDivElement>(null);
    const pickerRef = useRef<HTMLDivElement>(null);
    const indexRef = useRef(0);
    indexRef.current = index;
    const lockUntil = useRef(0);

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
    }, []);

    /** Moves to an applicant; ignored during the cooldown unless forced (buttons, keys, picker) */
    const goTo = useCallback((i: number, force = false) => {
        const next = Math.max(0, Math.min(i, APPS.length - 1));
        if (next === indexRef.current) return false;
        const now = performance.now();
        if (!force && now < lockUntil.current) return false;
        lockUntil.current = now + COOLDOWN;
        indexRef.current = next;
        setIndex(next);
        return true;
    }, []);

    // Wheel / trackpad: one move per gesture; at the ends the page scrolls instead
    useEffect(() => {
        const el = viewportRef.current;
        if (!el) return;
        let armed = true;
        let captured = false;
        let idle: number | undefined;

        const onWheel = (e: WheelEvent) => {
            if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;

            window.clearTimeout(idle);
            idle = window.setTimeout(() => {
                armed = true;
                captured = false;
            }, GESTURE_GAP);

            const target = indexRef.current + Math.sign(e.deltaY);
            const atEdge = target < 0 || target > APPS.length - 1;
            if (atEdge && !captured) return; // let the page scroll

            e.preventDefault();
            captured = true;
            if (armed && goTo(target)) armed = false;
        };

        el.addEventListener("wheel", onWheel, { passive: false });
        return () => {
            window.clearTimeout(idle);
            el.removeEventListener("wheel", onWheel);
        };
    }, [goTo]);

    // Close the applicant menu on an outside click
    useEffect(() => {
        if (!menuOpen) return;
        const onDown = (e: MouseEvent) => {
            if (!pickerRef.current?.contains(e.target as Node)) setMenuOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        return () => document.removeEventListener("mousedown", onDown);
    }, [menuOpen]);

    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
        const step: Record<string, number> = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };
        if (e.key in step) {
            e.preventDefault();
            goTo(indexRef.current + step[e.key], true);
        } else if (e.key === "Home") {
            e.preventDefault();
            goTo(0, true);
        } else if (e.key === "End") {
            e.preventDefault();
            goTo(APPS.length - 1, true);
        }
    };

    const active = APPS[index];
    const sectionH = Math.max(220, viewportH - PEEK - GAP);
    const offset = index * (sectionH + GAP);

    return (
        <>
            <div
                className="rp"
                tabIndex={0}
                role="region"
                aria-label="Application review demo. Scroll, or use the up and down buttons or arrow keys, to look through applicants."
                onKeyDown={onKeyDown}
            >
                <div className="rp-head">
                    <div className="rp-crumbs">
                        <ArrowLeft size={18} strokeWidth={1.5} aria-hidden />
                        <span className="rp-form">KonVention</span>
                        <span aria-hidden="true">/</span>

                        <div className="rp-picker" ref={pickerRef}>
                            <button
                                type="button"
                                aria-expanded={menuOpen}
                                aria-label={`Applicant: ${active.name}. Choose another`}
                                onClick={() => setMenuOpen((v) => !v)}
                            >
                                <Avatar app={active} />
                                <span className="rp-picker-name">{active.name}</span>
                                <ChevronDown size={14} strokeWidth={1.5} aria-hidden />
                            </button>

                            {menuOpen && (
                                <ul className="rp-menu">
                                    {APPS.map((a, i) => (
                                        <li key={a.name}>
                                            <button
                                                type="button"
                                                aria-current={i === index}
                                                onClick={() => {
                                                    setMenuOpen(false);
                                                    goTo(i, true);
                                                }}
                                            >
                                                <Avatar app={a} />
                                                {a.name}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>

                        <div className="rp-nav">
                            <button
                                type="button"
                                aria-label="Previous applicant"
                                disabled={index === 0}
                                onClick={() => goTo(index - 1, true)}
                            >
                                <ChevronUp size={16} strokeWidth={1.5} />
                            </button>
                            <button
                                type="button"
                                aria-label="Next applicant"
                                disabled={index === APPS.length - 1}
                                onClick={() => goTo(index + 1, true)}
                            >
                                <ChevronDown size={16} strokeWidth={1.5} />
                            </button>
                        </div>

                        <div className="rp-tools" aria-hidden="true">
                            <Search size={16} strokeWidth={1.5} />
                            <span>Pending</span>
                            <span>California</span>
                        </div>
                    </div>

                    <div className="rp-meta">
                        <span className="rp-dot" aria-hidden="true" />
                        <span>Receiving</span>
                        <span className="rp-muted-text">4 applications</span>
                        <span className="rp-muted-text rp-edit">Edit Form</span>
                    </div>
                </div>

                <div ref={viewportRef} className="rp-viewport" aria-roledescription="carousel">
                    <div
                        className="rp-track"
                        style={{
                            gap: GAP,
                            transform: `translate3d(0, ${-offset}px, 0)`,
                            transition: reducedMotion ? "none" : `transform ${DURATION}ms ${EASING}`,
                            visibility: viewportH ? "visible" : "hidden",
                        }}
                    >
                        {APPS.map((a, i) => {
                            const isActive = i === index;
                            return (
                                <section
                                    key={a.name}
                                    className={`rp-slide${isActive ? " is-active" : ""}`}
                                    style={{ height: sectionH }}
                                    aria-roledescription="slide"
                                    aria-label={`${i + 1} of ${APPS.length}: ${a.name}`}
                                    aria-hidden={!isActive}
                                    onClick={isActive ? undefined : () => goTo(i, true)}
                                >
                                    <div className="rp-portfolio">
                                        <img src={a.portfolio} alt={`${a.name} portfolio`} />
                                    </div>
                                    <div className="rp-details">
                                        <img src={DETAILS} alt="" />
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                </div>
            </div>

            <p className="rp-hint">Scroll or use ↑ ↓ buttons to look through applicants</p>
        </>
    );
}