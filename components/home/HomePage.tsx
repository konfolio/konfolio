"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import ReviewPrototype from "./ReviewPrototype";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** CSSProperties that also accepts custom properties such as `--r`. */
type StyleVars = CSSProperties & Record<`--${string}`, string | number>;

type FanItem = { src: string; r: number; y: number };
type Callout = { title: string; body: string };
type TimeRow = { label: string; time: string; width: number; tone: "ghost" | "accent" };
type FeatureIconName = "pen" | "grid" | "sliders";
type Feature = { icon: FeatureIconName; title: string; body: string };
type Step = {
    tag: string;
    title: string;
    body: string;
    image?: { src: string; alt: string };
};
type PlanTone = "next" | "planned" | "exploring";
type PlanIconName = "team" | "template" | "table" | "receipt";
type Plan = { icon: PlanIconName; title: string; status: string; tone: PlanTone; body: string };
type QuoteTone = "lilac" | "accent" | "ink";
type Quote = { text: string; name: string; role: string; initial: string; tone: QuoteTone };
type FaqItem = { q: string; a: string };

/* ------------------------------------------------------------------ */
/*  Data                                                               */
/* ------------------------------------------------------------------ */

const PORTFOLIO_SHOTS = {
    sayoran: "/images/sayoran_home.png",
    califlair: "/images/califlair_home.png",
    linvaniin: "/images/linvaniin_home.png",
    penelope: "/images/penelope_home.png",
};

const HERO_FAN: FanItem[] = [
    { src: PORTFOLIO_SHOTS.penelope, r: -7, y: 36 },
    { src: PORTFOLIO_SHOTS.linvaniin, r: -2.5, y: 8 },
    { src: PORTFOLIO_SHOTS.califlair, r: 2.5, y: 8 },
    { src: PORTFOLIO_SHOTS.sayoran, r: 7, y: 36 },
];

const CALLOUTS: Callout[] = [
    {
        title: "Artist bio",
        body: "Who they are, what they make, and their links in one line",
    },
    {
        title: "Recent work",
        body: "New pieces that they are proud of, no loading or downloads",
    },
    {
        title: "Products",
        body: "Take a look at their products and inventory up close",
    },
    {
        title: "Table display",
        body: "A photo of their actual booth, the #1 thing reviewers ask most",
    },
    {
        title: "Past vends",
        body: "Where veteran artists can still share their campaign logs",
    },
];

const TIMES: TimeRow[] = [
    { label: "Opening 60 PDFs and drive links", time: "3 h 45 m", width: 100, tone: "ghost" },
    { label: "Chasing missing files and dead links", time: "2 h 10 m", width: 58, tone: "ghost" },
    { label: "Reviewing the same 60 in Konfolio", time: "18 min", width: 14, tone: "accent" },
];

type Chore = { label: string; done: boolean };

const CHORES: Chore[] = [
    { label: "Load over 100 images, files, and links", done: true },
    { label: "Chase dead drive links", done: true },
    { label: "Email applicants for missing photos", done: true },
    { label: "Track down past vend experience", done: true },
    { label: "Hunt down each artist's socials", done: true },
    { label: "Tally product types across tables", done: true },
    { label: "Check who applied in past years", done: true },
    { label: "Score the application", done: false },
];

const FEATURES: Feature[] = [
    {
        icon: "pen",
        title: "Guided artist bio",
        body: "Each section walks applicants through showing products, branding, and experiences, so no portfolio arrives blank or rambling.",
    },
    {
        icon: "grid",
        title: "Recommended image placement",
        body: "Labeled frames show where art, products, and table display photo go, so every page arrives complete and in the same order.",
    },
    {
        icon: "sliders",
        title: "One layout, every alley",
        body: "Applicants can swap pieces and add links, but the information you need is always on every portfolio.",
    },
];

const STEPS: Step[] = [
    {
        tag: "Step 01",
        title: "Create & share your form",
        body: "Add your event's dates, location, tags and questions, then publish. Applicants use your link to apply.",
        image: {
            src: "/images/editing-preview.png",
            alt: "Konfolio form editor for KonVention, with the event details and name fields",
        },
    },
    {
        tag: "Step 02",
        title: "They fill in your form",
        body: "Applicants apply on any device, and autofill pulls in their Konfolio, so their info, tags, and links arrive complete.",
        image: {
            src: "/images/form-preview.png",
            alt: "KonVention's Konfolio application form on desktop and mobile, with the Autofill button",
        },
    },
    {
        tag: "Step 03",
        title: "You review their application",
        body: "See each applicant's form beside responses. Add notes, set status, and spot repeat applicants without leaving the page.",
        image: {
            src: "/images/review-preview.png",
            alt: "Konfolio review screen showing Califlair's artwork beside the details panel with notes, status and tag usage",
        },
    },
];

const PLANS: Plan[] = [
    {
        icon: "team",
        title: "Shared form access",
        status: "Next up v.2",
        tone: "next",
        body: "Invite co-organizers to the same form, so the whole team reviews, takes notes and decides in one place.",
    },
    {
        icon: "template",
        title: "Custom template",
        status: "Next up v.2",
        tone: "next",
        body: "Your alley's own portfolio layout. Applicants use it for free when they apply to your event.",
    },
    {
        icon: "table",
        title: "Shared table template",
        status: "Next up v.2",
        tone: "next",
        body: "Artists splitting a table apply together with one joint portfolio, instead of two half-filled ones.",
    },
    {
        icon: "receipt",
        title: "Payments and invoices",
        status: "Next up v.2",
        tone: "next",
        body: "Collect table fees and add-ons right in the form, or make an invoice and we'll track payments for you.",
    },
];

const QUOTES: Quote[] = [
    {
        text: "Sixty applications used to mean sixty formats. Now every page answers the same five questions, and the jury gets through the list in one sitting.",
        name: "Priya Raman",
        role: "Artist alley coordinator",
        initial: "P",
        tone: "lilac",
    },
    {
        text: "I score the work, the products and the table, then move on. Nothing to unzip, nothing missing, no email thread with the applicant.",
        name: "Tomas Lindqvist",
        role: "Artist alley reviewer",
        initial: "T",
        tone: "accent",
    },
    {
        text: "I used to lose a whole evening wrestling a PDF for each alley. Now I send a link and go back to drawing charms.",
        name: "Hana Ito",
        role: "Illustrator & charm maker",
        initial: "H",
        tone: "ink",
    },
];

const FAQS: FaqItem[] = [
    {
        q: "Is Konfolio free?",
        a: "Yes, Konfolio is free for both event organizers and artists. We do our best to keep features free and low-cost, but still keep Konfolio running.",
    },
    {
        q: "What is a konfolio?",
        a: "A konfolio is a single-page portfolio including your basic information, works, products, and experiences. It's a portfolio in the form of a resume.",
    },
    {
        q: "Why are there only 2 portfolio templates?",
        a: "We limit template variations to allow easily scannable portfolios. We are planning to allow template variations in the future updates, so stay tuned!",
    },
    {
        q: "Who are the featured artists?",
        a: "Califlair, LINVANIIN, Penelopeloveprints, and Say0ran are hand-chosen artists who have allowed us to feature them on Konfolio since Nov 2025.",
    },
];

const FAIRS: string[] = [
    "Anime Expo",
    "Anime NYC",
    "Otakon",
    "Anime Central",
    "C2E2",
    "FanimeCon",
    "Kumoricon",
    "DoKomi",
];

/* ------------------------------------------------------------------ */
/*  Bits                                                               */
/* ------------------------------------------------------------------ */

const Check = () => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="ico">
        <path d="M4 12.5l4.5 4.5L20 6.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

const Spark = ({ className = "" }: { className?: string }) => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
        <path d="M12 1.5l2.4 6.3 6.6.4-5.1 4.2 1.7 6.4L12 15l-5.6 3.8 1.7-6.4-5.1-4.2 6.6-.4L12 1.5z" fill="currentColor" />
    </svg>
);

const FeatureIcon = ({ name }: { name: FeatureIconName }) => {
    if (name === "grid")
        return (
            <svg viewBox="0 0 24 24" aria-hidden="true" className="ico">
                <rect x="3" y="3" width="8" height="8" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <rect x="13" y="3" width="8" height="8" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <rect x="3" y="13" width="8" height="8" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <rect x="13" y="13" width="8" height="8" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
            </svg>
        );
    if (name === "sliders")
        return (
            <svg viewBox="0 0 24 24" aria-hidden="true" className="ico">
                <path d="M3 7h11M18 7h3M3 12h4M11 12h10M3 17h13M20 17h1" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="16" cy="7" r="2.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <circle cx="9" cy="12" r="2.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <circle cx="18" cy="17" r="2.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
            </svg>
        );
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="ico">
            <path d="M4 20l3.6-1 10-10a2.6 2.6 0 10-3.6-3.6l-10 10L4 20z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M13.5 6.5l4 4" fill="none" stroke="currentColor" strokeWidth="1.8" />
        </svg>
    );
};

const PlanIcon = ({ name }: { name: PlanIconName }) => {
    const common = {
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.8,
        strokeLinecap: "round" as const,
        strokeLinejoin: "round" as const,
    };

    if (name === "team")
        return (
            <svg viewBox="0 0 24 24" aria-hidden="true" className="ico">
                <circle cx="9" cy="8" r="3.2" {...common} />
                <path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8" {...common} />
                <path d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.6c1.6.6 2.7 2.1 3 4.4" {...common} />
            </svg>
        );
    if (name === "template")
        return (
            <svg viewBox="0 0 24 24" aria-hidden="true" className="ico">
                <rect x="3" y="3" width="18" height="18" rx="2.5" {...common} />
                <path d="M9 3v18M9 9h12" {...common} />
            </svg>
        );
    if (name === "table")
        return (
            <svg viewBox="0 0 24 24" aria-hidden="true" className="ico">
                <circle cx="8.5" cy="6" r="2.2" {...common} />
                <circle cx="15.5" cy="6" r="2.2" {...common} />
                <path d="M3 12h18M5.5 12v8M18.5 12v8" {...common} />
            </svg>
        );
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="ico">
            <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" {...common} />
            <path d="M9 8h6M9 12h6M9 16h3" {...common} />
        </svg>
    );
};

function useReveal() {
    useEffect(() => {
        const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!("IntersectionObserver" in window) || reduced) {
            nodes.forEach((n) => n.classList.add("is-in"));
            return;
        }
        const io = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add("is-in");
                        io.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
        );
        nodes.forEach((n) => io.observe(n));
        return () => io.disconnect();
    }, []);
}

/* ------------------------------------------------------------------ */
/*  Hero                                                               */
/* ------------------------------------------------------------------ */

function Hero() {
    return (
        <section className="hero" id="top">
            <div className="hero-bg" aria-hidden="true" />
            <div className="wrap hero-inner">
                {/*
        <span className="eyebrow">
          <span className="pulse" aria-hidden="true" />
          For artist alley organizers, coordinators &amp; reviewers
        </span>
        */}

                <h1>
                    <span className="hero-line">Your Alley. Their Art.</span>{" "}
                    <em>All in One Page.</em>
                </h1>

                <p className="lede">
                    Each applicant&apos;s work into a single scannable page like a resume, so you can find the right person without opening all their links and files.
                </p>

                <div className="hero-cta">
                    <a href="#reviewers" className="btn btn-primary">
                        Ready to make my form <span aria-hidden="true">→</span>
                    </a>
                    <a href="#how" className="btn btn-ghost-light">
                        Make my Konfolio
                    </a>
                </div>

                <ul className="hero-facts">
                    <li><Check /> Free to build</li>
                    <li><Check /> Public link accessing</li>
                    <li><Check /> Art-forward reviews</li>
                </ul>
            </div>

            <div className="hero-stage" aria-hidden="true">
                <div className="hero-fan">
                    {HERO_FAN.map((item, i) => (
                        <figure key={i} style={{ "--r": `${item.r}deg`, "--y": `${item.y}px`, "--i": i } as StyleVars}>
                            <img src={item.src} alt="" />
                        </figure>
                    ))}
                </div>
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------ */
/*  Marquee                                                            */
/* ------------------------------------------------------------------ */

function Marquee() {
    return (
        <div className="marquee" aria-label="Artist alleys and conventions Konfolio portfolios are designed for">
            <div className="marquee-note">Built for the artist alleys your jury reads every season</div>
            <div className="marquee-viewport">
                <div className="marquee-track">
                    {[0, 1].map((copy) => (
                        <div className="marquee-row" key={copy} aria-hidden={copy === 1}>
                            {FAIRS.map((fair) => (
                                <span className="marquee-item" key={fair}>
                                    {fair}
                                    <Spark className="marquee-spark" />
                                </span>
                            ))}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Reviewers                                                          */
/* ------------------------------------------------------------------ */


/** Highlight boxes over the portfolio screenshot, in % of its size */
const PF_REGIONS: { region: number; left: number; top: number; width: number; height: number }[] = [
    { region: 1, left: 10.6, top: 2.6, width: 78.8, height: 10.8 },  // whole header
    { region: 3, left: 18.6, top: 10.2, width: 53.4, height: 3.4 },  // product tags
    { region: 2, left: 10.6, top: 16.8, width: 78.8, height: 37 },   // recent work row
    { region: 3, left: 10.6, top: 55, width: 59, height: 37 },       // product photos
    { region: 4, left: 70.3, top: 55, width: 19.1, height: 37 },     // booth photo
    { region: 5, left: 10.6, top: 92.4, width: 78.8, height: 5.6 },  // previous vends
];

function ReviewerSection() {
    const [hot, setHot] = useState(1);

    return (
        <section className="section" id="reviewers">
            <div className="wrap">
                <div className="section-head" data-reveal>
                    <h2>
                        Art can&apos;t be standardised.
                        <br />
                        <em>The review can be.</em>
                    </h2>
                    <p className="section-sub">
                        Every Konfolio follows the order reviewers actually scan: who the artist is, what they
                        make, what they sell, how they show up, where they&apos;ve vended.
                    </p>
                </div>

                <div className="annotated">
                    <div className="callouts" role="group" aria-label="Portfolio sections" data-reveal="left">
                        {CALLOUTS.map((c, i) => (
                            <button
                                key={c.title}
                                className="callout"
                                aria-pressed={hot === i + 1}
                                onClick={() => setHot(i + 1)}
                                onMouseEnter={() => setHot(i + 1)}
                            >
                                <span className="callout-num" aria-hidden="true">{i + 1}</span>
                                <span className="callout-text">
                                    <strong>{c.title}</strong>
                                    <span>{c.body}</span>
                                </span>
                            </button>
                        ))}
                    </div>

                    <div className="pf" data-hot={hot} data-reveal="right" style={{ "--d": "120ms" } as StyleVars}>
                        <img
                            className="pf-shot"
                            src="/images/penelope_home.png"
                            alt="Penelopeloveprints' Konfolio: logo and links, product tags, four recent artworks, three product photos, a booth photo and previous vends"
                        />
                        {PF_REGIONS.map((r, i) => (
                            <span
                                key={i}
                                className="pf-region"
                                data-region={r.region}
                                aria-hidden="true"
                                style={{
                                    left: `${r.left}%`,
                                    top: `${r.top}%`,
                                    width: `${r.width}%`,
                                    height: `${r.height}%`,
                                }}
                            />
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------ */
/*  Speed                                                              */
/* ------------------------------------------------------------------ */

function SpeedSection() {
    return (
        <section className="section section-white" id="speed">
            <div className="wrap speed-grid">
                <div className="speed-visual" data-reveal="left">
                    <ReviewPrototype />
                </div>

                <div className="speed-copy" data-reveal>
                    <h2>
                        Reviewed in <em>half the time.</em>
                    </h2>

                    {/*
        <div className="bars">
        {TIMES.map((t) => (
            <div className={`bar-row ${t.tone}`} key={t.label}>
            <div className="bar-meta">
                <span>{t.label}</span>
                <strong>{t.time}</strong>
            </div>
            <div className="bar-track">
                <div className="bar-fill" style={{ "--w": `${t.width}%` } as StyleVars} />
            </div>
            </div>
        ))}
        </div>
        <p className="bars-note">Illustrative timings, for a 60-application review window.</p>
        */}

                    <ul className="chores" aria-label="Review to-do list">
                        {CHORES.map((c, i) => (
                            <li
                                key={c.label}
                                className={`chore${c.done ? " is-done" : ""}`}
                                style={{ "--i": i } as StyleVars}
                            >
                                <span className="chore-box" aria-hidden="true">
                                    {c.done && <Check />}
                                </span>
                                <span className="chore-text">
                                    <span className="chore-strike">{c.label}</span>
                                    {c.done && <span className="sr-only"> (handled by Konfolio)</span>}
                                </span>
                                {!c.done && <span className="chore-tag">Still yours</span>}
                            </li>
                        ))}
                    </ul>

                    <ul className="ticks">
                        <li><Check /> <span><b>See the art, not just the words</b></span></li>
                        <li><Check /> <span><b>Similar formats for quick reviews</b></span></li>
                        <li><Check /> <span><b>0 downloads and no waiting</b></span></li>
                    </ul>
                </div>
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------ */
/*  First portfolio (before / after slider)                            */
/* ------------------------------------------------------------------ */

function FirstPortfolio() {
    const [split, setSplit] = useState(46);

    return (
        <section className="section section-lilac" id="first">
            <div className="wrap">
                <div className="section-head section-head--split" data-reveal>
                    <div>
                        <h2>
                            Every portfolio looks <em>polished &amp; finished.</em>
                        </h2>
                        <p className="section-sub">
                            First-time applicants don&apos;t know what to put in a portfolio. We even the playing
                            field with templates so they are equally considered and you see the same clean format.
                        </p>
                    </div>
                    <div className="feature-stack">
                        {FEATURES.map((f, i) => (
                            <div
                                className="feature"
                                key={f.title}
                                data-reveal
                                style={{ "--d": `${i * 90}ms` } as StyleVars}
                            >
                                <span className="feature-ico"><FeatureIcon name={f.icon} /></span>
                                <div>
                                    <strong>{f.title}</strong>
                                    <p>{f.body}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div
                    className="compare-shadow"
                    style={{ "--split": `${split}%` } as StyleVars}
                    data-reveal="scale"
                >
                    <div className="compare">
                        <img
                            className="cmp-img"
                            src="/images/template-2.png"
                            alt="Comparison of the blank Konfolio template and a finished portfolio with artwork, products, a booth photo and past vends"
                        />
                    </div>
                    <div className="cmp-glow" aria-hidden="true">
                        <div className="cmp-clip">
                            <img className="cmp-img" src="/images/linvaniin_home.png" alt="" />
                        </div>
                    </div>
                </div>

                <div className="split-control" data-reveal="fade">
                    <input
                        type="range"
                        min="0"
                        max="100"
                        value={split}
                        onChange={(e) => setSplit(Number(e.target.value))}
                        aria-label="Drag to compare the blank template with the finished portfolio"
                    />
                    <div className="split-labels">
                        <span className="split-word">Blank template</span>
                        <span className="split-hint">↑ drag the slider</span>
                        <span className="split-word">Their Konfolio</span>
                    </div>
                </div>
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------ */
/*  Steps                                                              */
/* ------------------------------------------------------------------ */

function Steps() {
    return (
        <section className="section section-white" id="how">
            <div className="wrap">
                <div className="section-head section-head--split" data-reveal>
                    <div>
                        <h2>
                            <span className="h2-line">One application window.</span>
                            <br />
                            <em>Three simple steps.</em>
                        </h2>
                    </div>
                    <p className="section-sub">
                        Your Konfolio form is meant to be a clean replacement for your current form. Applicants just need your form&apos;s link
                        to start applying, and we have free autofills to make applying faster and easier.
                    </p>
                </div>

                <ol className="flow">
                    {STEPS.map((s, i) => (
                        <li className={`flow-row${i % 2 ? " is-rev" : ""}`} key={s.title}>
                            <div className="flow-copy" data-reveal>
                                <span className="flow-num">{s.tag}</span>
                                <h3>{s.title}</h3>
                                <p>{s.body}</p>
                            </div>
                            <div className="flow-art" data-reveal="scale" style={{ "--d": "120ms" } as StyleVars}>
                                {s.image && <img className="flow-img" src={s.image.src} alt={s.image.alt} />}
                            </div>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------ */
/*  Upcoming plans                                                     */
/* ------------------------------------------------------------------ */

function Plans() {
    return (
        <section className="section section-ink" id="plans">
            <div className="wrap">
                <div className="section-head section-head--split" data-reveal>
                    <div>
                        <h2>
                            What comes after <br /><em>the first page.</em>
                        </h2>
                    </div>
                </div>

                <div className="plans-grid">
                    {PLANS.map((p, i) => (
                        <article
                            className="plan-card"
                            key={p.title}
                            data-reveal
                            style={{ "--d": `${i * 90}ms` } as StyleVars}
                        >
                            <div className="plan-top">
                                <span className="plan-ico"><PlanIcon name={p.icon} /></span>
                                <span className={`plan-status ${p.tone}`}>{p.status}</span>
                            </div>
                            <h3>{p.title}</h3>
                            <p>{p.body}</p>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    );
}


/* ------------------------------------------------------------------ */
/*  Quotes                                                             */
/* ------------------------------------------------------------------ */

function Quotes() {
    return (
        <section className="section">
            <div className="wrap">
                <div className="section-head center" data-reveal>
                    <h2>
                        Voices from the <em>alley.</em>
                    </h2>
                </div>

                <div className="quotes">
                    {QUOTES.map((q, i) => (
                        <figure
                            className="quote"
                            key={q.name}
                            data-reveal
                            style={{ "--d": `${i * 100}ms` } as StyleVars}
                        >
                            <span className="quote-mark" aria-hidden="true">“</span>
                            <blockquote>{q.text}</blockquote>
                            <figcaption>
                                <span className={`quote-avatar ${q.tone}`}>{q.initial}</span>
                                <span>
                                    <strong>{q.name}</strong>
                                    <span>{q.role}</span>
                                </span>
                            </figcaption>
                        </figure>
                    ))}
                </div>
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------ */
/*  FAQ                                                                */
/* ------------------------------------------------------------------ */

function Faq() {
    const [open, setOpen] = useState(-1);
    const [minH, setMinH] = useState<number>();
    const listRef = useRef<HTMLDivElement>(null);
    const ghostRef = useRef<HTMLDivElement>(null);

    // Fixed height = every question row + the tallest answer, so opening never resizes the section
    useEffect(() => {
        const list = listRef.current;
        const ghost = ghostRef.current;
        if (!list || !ghost) return;

        const measure = () => {
            const tallest = Math.max(
                0,
                ...Array.from(ghost.querySelectorAll("p")).map((p) => p.offsetHeight)
            );
            const rows = Array.from(
                list.querySelectorAll<HTMLElement>(":scope > details > summary")
            ).reduce((sum, s) => sum + s.offsetHeight + 1, 0); // +1 for each row's border
            const next = Math.ceil(rows + tallest) + 3; // +3 for the top border and rounding
            setMinH((prev) => (prev === next ? prev : next));
        };

        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(ghost);
        observer.observe(list);
        return () => observer.disconnect();
    }, []);

    return (
        <section className="section section-white" id="faq">
            <div className="wrap faq-grid">
                <div className="faq-intro" data-reveal>
                    <h2>
                        Questions, <em>answered.</em>
                    </h2>
                    <p className="section-sub">
                        Still got a question? Write to <a href="mailto:konfolios@gmail.com">konfolios@gmail.com</a>,
                        and we&apos;ll respond right away.
                    </p>
                </div>

                <div className="faq-list" ref={listRef} style={{ minHeight: minH }}>
                    {FAQS.map((f, i) => (
                        <details
                            className="faq-item"
                            key={f.q}
                            open={open === i}
                            onToggle={(e) => {
                                // Keep state in sync if the browser opens one itself (e.g. find-in-page)
                                const isOpen = e.currentTarget.open;
                                if (isOpen && open !== i) setOpen(i);
                                if (!isOpen && open === i) setOpen(-1);
                            }}
                            data-reveal
                            style={{ "--d": `${i * 60}ms` } as StyleVars}
                        >
                            <summary
                                onClick={(e) => {
                                    e.preventDefault(); // we decide which one opens, in a single update
                                    setOpen((prev) => (prev === i ? -1 : i));
                                }}
                            >
                                <span>{f.q}</span>
                                <span className="faq-icon" aria-hidden="true" />
                            </summary>
                            <p>{f.a}</p>
                        </details>
                    ))}

                    {/* Invisible copies of the answers, used only for measuring */}
                    <div className="faq-ghost" ref={ghostRef} aria-hidden="true">
                        {FAQS.map((f) => (
                            <div className="faq-item" key={f.q}>
                                <p>{f.a}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------ */
/*  Final CTA + footer                                                 */
/* ------------------------------------------------------------------ */

function FinalCta() {
    return (
        <section className="section section-cta" id="start">
            <div className="wrap">
                <div className="cta-panel" data-reveal="scale">
                    <div className="cta-copy">
                        <h2>
                            Ready to review your <em>next alley?</em>
                        </h2>
                        <p>
                            Each applicant&apos;s work into a single page like a resume, so
                            you can find the right person just like that.
                        </p>
                        <div className="cta-actions">
                            <a href="#reviewers" className="btn btn-primary">
                                Ready to make my form <span aria-hidden="true">→</span>
                            </a>
                            <a href="#how" className="btn btn-ghost-light">
                                Make my Konfolio
                            </a>
                        </div>
                        <ul className="hero-facts cta-facts">
                            <li><Check /> Free to build</li>
                            <li><Check /> Public link accessing</li>
                            <li><Check /> Art-forward reviews</li>
                        </ul>
                    </div>

                    <img
                        className="cta-img"
                        src="/images/portfolio-pair.png"
                        alt="Two finished Konfolio portfolios, Califlair and LINVANIIN"
                        data-reveal="right"
                        style={{ "--d": "200ms" } as StyleVars}
                    />
                </div>
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------ */

export default function HomePage() {
    useReveal();
    return (
        <>
            <div className="grain" aria-hidden="true" />
            <main>
                <Hero />
                {/* <Marquee /> */}
                <ReviewerSection />
                <SpeedSection />
                <FirstPortfolio />
                <Steps />
                <Plans />
                {/* <Quotes /> */}
                <Faq />
                <FinalCta />
            </main>
        </>
    );
}