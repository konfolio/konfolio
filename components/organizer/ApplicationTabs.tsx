"use client";

import { useEffect, useRef, useState } from "react";
import {
    ChevronLeft,
    ChevronRight,
    ChevronsLeftRightEllipsis,
    Copy,
    EyeOff,
    Pencil,
    Trash2,
} from "lucide-react";
import useClickOutside from "@/components/hooks/useClickOutside";
import PlusIcon from "@/components/icons/PlusIcon";
import ThreeDotsIcon from "@/components/icons/ThreeDotsIcon";
import useApplicationTabs, { ALL_TAB_ID } from "@/hooks/useApplicationTabs";

const MENU_W = 190;
const menuItem =
    "flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 disabled:hover:bg-transparent";
const menuIcon = "shrink-0 text-black/40";

export default function ApplicationTabs({
    controls,
    viewOnly,
    onOverflowChange,
}: {
    controls: ReturnType<typeof useApplicationTabs>;
    viewOnly: boolean;
    onOverflowChange: (overflowing: boolean) => void;
}) {
    const { tabs, active, setActiveId, update, add, duplicate, move, remove } = controls;

    const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
    const [menuLeft, setMenuLeft] = useState(0);
    const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

    const barRef = useRef<HTMLDivElement | null>(null);
    const scrollRef = useRef<HTMLDivElement | null>(null);
    useClickOutside(barRef, () => setMenuOpenId(null), {
        enabled: menuOpenId !== null,
        closeOnEsc: true,
    });

    const visibleCount = tabs.filter((t) => !t.hidden).length;
    const activeIndex = tabs.findIndex((t) => t.id === active.id);
    const menuIndex = tabs.findIndex((t) => t.id === menuOpenId);
    const menuTab = tabs[menuIndex];

    // Keep the active tab in view when it's added, selected or moved
    useEffect(() => {
        const scroller = scrollRef.current;
        if (!scroller) return;
        const check = () => onOverflowChange(scroller.scrollWidth > scroller.clientWidth);
        check();
        const observer = new ResizeObserver(check);
        observer.observe(scroller);
        return () => observer.disconnect();
    }, [tabs, viewOnly, onOverflowChange]);

    /** Opens the menu right-aligned under the dots, kept inside the tab bar */
    function toggleMenu(id: string, button: HTMLElement) {
        const bar = barRef.current?.getBoundingClientRect();
        if (!bar || menuOpenId === id) {
            setMenuOpenId(null);
            return;
        }
        const left = button.getBoundingClientRect().right - bar.left - MENU_W;
        setMenuLeft(Math.max(0, Math.min(left, bar.width - MENU_W)));
        setMenuOpenId(id);
    }

    function commitRename() {
        if (!editing) return;
        const name = editing.name.trim();
        const current = tabs.find((t) => t.id === editing.id)?.name;
        if (name && name !== current) update(editing.id, { name });
        setEditing(null);
    }

    /** Runs a menu action, then closes the menu */
    const run = (action: () => void) => () => {
        setMenuOpenId(null);
        action();
    };

    return (
        <div
            ref={barRef}
            onMouseDown={(e) => {
                // Empty space beside the tabs
                if (e.target === e.currentTarget) setMenuOpenId(null);
            }}
            className="relative z-20 flex h-[35px] shrink-0 text-[14px] text-[#262626]"
        >
            {/* The extra top space leaves room for the active tab's shadow */}
            <div
                ref={scrollRef}
                role="tablist"
                onScroll={() => setMenuOpenId(null)}
                onWheel={(e) => {
                    // Let a normal mouse wheel scroll sideways
                    if (!e.deltaX) e.currentTarget.scrollBy({ left: e.deltaY });
                }}
                className="pointer-events-none -mt-[20px] flex min-w-0 overflow-x-auto overflow-y-hidden pr-[12px] pt-[20px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
                {tabs.map((tab) => {
                    if (tab.hidden) {
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                aria-label={`Show tab ${tab.name}`}
                                title={`Show ${tab.name}`}
                                onClick={run(() => update(tab.id, { hidden: false }))}
                                className="pointer-events-auto grid w-[36px] shrink-0 place-items-center rounded-t-[15px] bg-[#EEEEEE] text-black/25 transition-colors duration-100 hover:bg-[#E6E6E6] hover:text-zinc-800"
                            >
                                <ChevronsLeftRightEllipsis size={14} strokeWidth={1.5} />
                            </button>
                        );
                    }

                    const isActive = tab.id === active.id;
                    const isMenuOpen = tab.id === menuOpenId;

                    return (
                        <div
                            key={tab.id}
                            data-active-tab={isActive ? "" : undefined}
                            className={`group/tab pointer-events-auto relative w-[220px] shrink-0 ${isActive ? "z-10" : ""}`}
                        >
                            {/* Separate layer, so the shadow doesn't fall on the table */}
                            <span
                                aria-hidden
                                className={`absolute inset-0 rounded-t-[15px] ${isActive
                                    ? "bg-[#F7F7F7] shadow-[2px_4px_25px_rgba(165,165,165,0.2)] [clip-path:inset(-30px_-30px_0px_-30px)]"
                                    : "bg-[#EEEEEE] transition-colors duration-100 group-hover/tab:bg-[#E6E6E6]"
                                    }`}
                            />

                            {editing?.id === tab.id ? (
                                <div className="relative flex h-full items-center px-[32px]">
                                    <input
                                        autoFocus
                                        onFocus={(e) => e.currentTarget.select()}
                                        aria-label="Tab name"
                                        value={editing.name}
                                        onChange={(e) => {
                                            const { value, scrollWidth, clientWidth } = e.currentTarget;
                                            // Full: ignore anything that makes the name longer, but still allow deleting
                                            if (value.length > editing.name.length && scrollWidth > clientWidth) return;
                                            setEditing({ id: tab.id, name: value });
                                        }}
                                        onBlur={commitRename}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") e.currentTarget.blur();
                                            if (e.key === "Escape") setEditing(null);
                                        }}
                                        className="w-full rounded-md border border-zinc-300 bg-white px-1.5 py-0.5 text-center outline-none"
                                    />
                                </div>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={isActive}
                                        onClick={run(() => setActiveId(tab.id))}
                                        className="relative block h-full w-full truncate px-[32px] text-center"
                                    >
                                        {tab.name}
                                    </button>
                                    <button
                                        type="button"
                                        aria-label={`${tab.name} tab options`}
                                        aria-expanded={isMenuOpen}
                                        onClick={(e) => toggleMenu(tab.id, e.currentTarget)}
                                        className={`absolute right-[10px] top-1/2 flex -translate-y-1/2 items-center rounded-full p-[2px] transition-opacity hover:bg-black/5 focus-visible:opacity-100 ${isActive || isMenuOpen
                                            ? "opacity-100"
                                            : "opacity-0 group-hover/tab:opacity-100"
                                            }`}
                                    >
                                        <ThreeDotsIcon className="h-[18px] w-[18px]" />
                                    </button>
                                </>
                            )}
                        </div>
                    );
                })}

                {!viewOnly && (
                    <button
                        type="button"
                        aria-label="Add tab"
                        onClick={run(() => {
                            const tab = add();
                            setEditing({ id: tab.id, name: tab.name });
                        })}
                        className="pointer-events-auto ml-2 grid h-8 w-8 shrink-0 place-items-center self-center rounded-full opacity-40 hover:bg-black/5 hover:opacity-100"
                    >
                        <PlusIcon />
                    </button>
                )}
            </div>

            {/* Outside the scroll area, so it isn't cut off */}
            {menuTab && (
                <div
                    style={{ left: menuLeft, width: MENU_W }}
                    className="absolute top-[35px] z-40 rounded-xl bg-white p-1 shadow-[0_4px_25px_rgba(0,0,0,0.08)]"
                >
                    <button
                        type="button"
                        disabled={viewOnly}
                        onClick={run(() => setEditing({ id: menuTab.id, name: menuTab.name }))}
                        className={menuItem}
                    >
                        <Pencil size={14} className={menuIcon} />
                        Rename
                    </button>
                    <button
                        type="button"
                        disabled={visibleCount === 1}
                        onClick={run(() => update(menuTab.id, { hidden: true }))}
                        className={menuItem}
                    >
                        <EyeOff size={14} className={menuIcon} />
                        Hide
                    </button>
                    <button
                        type="button"
                        disabled={menuIndex === 0}
                        onClick={run(() => move(menuTab.id, -1))}
                        className={menuItem}
                    >
                        <ChevronLeft size={14} className={menuIcon} />
                        Move Left
                    </button>
                    <button
                        type="button"
                        disabled={menuIndex === tabs.length - 1}
                        onClick={run(() => move(menuTab.id, 1))}
                        className={menuItem}
                    >
                        <ChevronRight size={14} className={menuIcon} />
                        Move Right
                    </button>

                    <div className="mx-2 my-1 border-t border-zinc-200" />

                    <button
                        type="button"
                        disabled={viewOnly}
                        onClick={run(() => duplicate(menuTab.id))}
                        className={menuItem}
                    >
                        <Copy size={14} className={menuIcon} />
                        Duplicate
                    </button>
                    <button
                        type="button"
                        disabled={viewOnly || menuTab.id === ALL_TAB_ID}
                        onClick={run(() => remove(menuTab.id))}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:hover:bg-transparent"
                    >
                        <Trash2 size={14} className="shrink-0" />
                        Delete
                    </button>
                </div>
            )}
        </div>
    );
}