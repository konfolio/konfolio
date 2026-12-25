"use client";

import { useMemo, useState, type ReactNode } from "react";
import CheckIcon from "@/components/icons/CheckIcon";
import DeleteIcon from "@/components/icons/DeleteIcon";
import { ALL_TAB_ID, appsInTab, type ApplicationTab } from "@/hooks/useApplicationTabs";
import type { AppRow, Field, Order } from "./ApplicationsTable";
import { useStatusOptions } from "./StatusSelect";
import PrimaryButton from "@/components/buttons/PrimaryButton";
import FilterDropdown from "./FilterDropdown";

const ORDERS: { key: Order; label: string }[] = [
    { key: "time_submitted", label: "Time Submitted" },
    { key: "alphabetical", label: "Alphabetical" },
];

const toggle = (list: string[], item: string) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

/** Random pick without repeats */
function draw<T>(items: T[], count: number): T[] {
    const pool = [...items];
    const n = Math.min(count, pool.length);
    const random = crypto.getRandomValues(new Uint32Array(n));
    for (let i = 0; i < n; i++) {
        const j = i + (random[i] % (pool.length - i));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, n);
}

/** Shared look for the select, date and number boxes */
const control =
    "h-8 rounded-lg border border-[#A5A5A5] bg-white px-2 text-sm text-zinc-600 outline-none";

function Section({
    title,
    onClear,
    children,
}: {
    title: string;
    onClear?: () => void;
    children: ReactNode;
}) {
    return (
        <div className="min-w-[190px] flex-1 border-l border-[#DEDEDE] px-5 first:border-l-0">
            <div className="mb-3 flex items-center justify-between gap-2">
                <p className="whitespace-nowrap font-medium text-zinc-800">{title}</p>
                {onClear && (
                    <button
                        type="button"
                        aria-label={`Clear ${title}`}
                        title="Clear"
                        onClick={onClear}
                        className="shrink-0 text-zinc-400 hover:text-zinc-700"
                    >
                        <DeleteIcon />
                    </button>
                )}
            </div>
            {children}
        </div>
    );
}

function CheckItem({
    checked,
    label,
    onClick,
}: {
    checked: boolean;
    label: string;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            aria-pressed={checked}
            onClick={onClick}
            className="flex w-full items-center gap-2 py-1 text-left text-zinc-600 hover:text-zinc-900"
        >
            <span className="flex w-3 shrink-0 items-center justify-center">
                {checked && <CheckIcon />}
            </span>
            <span className="truncate">{label}</span>
        </button>
    );
}

/** Same as the header filters: pick from the box, picks are listed below it */
function FilterSelect({
    label,
    options,
    value,
    onChange,
    emptyText,
    pills = false,
}: {
    label: string;
    options: string[];
    value: string[];
    onChange: (next: string[]) => void;
    emptyText: string;
    pills?: boolean;
}) {
    return (
        <>
            <FilterDropdown
                label={label}
                options={options.filter((o) => !value.includes(o))}
                onPick={(o) => onChange(toggle(value, o))}
            />

            {options.length === 0 && <p className="mt-3 text-zinc-400">{emptyText}</p>}

            {value.length > 0 &&
                (pills ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                        {value.map((o) => (
                            <button
                                key={o}
                                type="button"
                                title={`Remove "${o}"`}
                                onClick={() => onChange(toggle(value, o))}
                                className="max-w-full truncate rounded-full border border-[#A5A5A5] px-3 py-1 text-xs text-zinc-800"
                            >
                                {o}
                            </button>
                        ))}
                    </div>
                ) : (
                    <div className="mt-2">
                        {value.map((o) => (
                            <CheckItem
                                key={o}
                                label={o}
                                checked
                                onClick={() => onChange(toggle(value, o))}
                            />
                        ))}
                    </div>
                ))}
        </>
    );
}

export default function TabSetup({
    formId,
    apps,
    tabs,
    dateField,
    locationOptions,
    merchOptions,
    viewOnly,
    onAdd,
}: {
    formId: string;
    apps: AppRow[];
    tabs: ApplicationTab[];
    dateField: Field | null;
    locationOptions: string[];
    merchOptions: string[];
    viewOnly: boolean;
    onAdd: (appIds: string[], order: Order) => void;
}) {
    const [statusOptions] = useStatusOptions(formId);
    const [order, setOrder] = useState<Order>("time_submitted");
    const [statuses, setStatuses] = useState<string[]>([]);
    const [locations, setLocations] = useState<string[]>([]);
    const [merch, setMerch] = useState<string[]>([]);
    const [noticeDate, setNoticeDate] = useState("");
    const [lotto, setLotto] = useState(false);
    const [sourceId, setSourceId] = useState(ALL_TAB_ID);
    const [draws, setDraws] = useState(0);

    const sourceTabs = tabs.filter((t) => t.appIds !== null);

    const matches = useMemo(() => {
        const source = lotto ? tabs.find((t) => t.id === sourceId) : undefined;
        const pool = source ? appsInTab(source, apps) : apps;
        return pool.filter((a) => {
            if (statuses.length && !statuses.includes(a.status)) return false;
            if (locations.length && !locations.includes(a.applicant.location?.trim() ?? "")) {
                return false;
            }
            if (merch.length && !(a.applicant.tags ?? []).some((t) => merch.includes(t))) {
                return false;
            }
            if (noticeDate && dateField) {
                const raw = a.answers?.[dateField.field_key];
                if (!raw || String(raw).slice(0, 10) > noticeDate) return false;
            }
            return true;
        });
    }, [apps, tabs, lotto, sourceId, statuses, locations, merch, noticeDate, dateField]);

    const canAdd = !viewOnly && matches.length > 0 && (!lotto || draws > 0);

    function handleAdd() {
        const picked = lotto ? draw(matches, draws) : matches;
        onAdd(picked.map((a) => a.id), order);
    }

    return (
        <div className="isolate flex min-h-0 flex-1 overflow-auto rounded-[15px] rounded-tl-none group-data-[overflow=true]/tabs:rounded-tr-none bg-[#F7F7F7] p-6 text-[14px] text-[#262626] shadow-[2px_4px_25px_rgba(165,165,165,0.2)]">
            <div className="m-auto flex w-full max-w-[1050px] flex-col gap-[10px]">
                <div className="flex flex-wrap gap-y-6 rounded-[15px] bg-white py-5">
                    <Section title="Order">
                        <div className="-mt-1">
                            {ORDERS.map((o) => (
                                <CheckItem
                                    key={o.key}
                                    label={o.label}
                                    checked={order === o.key}
                                    onClick={() => setOrder(o.key)}
                                />
                            ))}
                        </div>
                    </Section>

                    <Section title="Status" onClear={statuses.length ? () => setStatuses([]) : undefined}>
                        <div className="-mt-1">
                            {statusOptions.map((o) => (
                                <CheckItem
                                    key={o.key}
                                    label={o.label}
                                    checked={statuses.includes(o.key)}
                                    onClick={() => setStatuses((prev) => toggle(prev, o.key))}
                                />
                            ))}
                        </div>
                    </Section>

                    <Section title="Location" onClear={locations.length ? () => setLocations([]) : undefined}>
                        <FilterSelect
                            label="Location"
                            options={locationOptions}
                            value={locations}
                            onChange={setLocations}
                            emptyText="No locations yet"
                        />
                    </Section>

                    <Section title="Merchandise" onClear={merch.length ? () => setMerch([]) : undefined}>
                        <FilterSelect
                            label="Merchandise"
                            options={merchOptions}
                            value={merch}
                            onChange={setMerch}
                            emptyText="No tags yet"
                            pills
                        />
                    </Section>

                    {dateField && (
                        <Section title="Earliest Notice Date" onClear={noticeDate ? () => setNoticeDate("") : undefined}>
                            <input
                                type="date"
                                aria-label="Earliest Notice Date"
                                value={noticeDate}
                                onChange={(e) => setNoticeDate(e.target.value)}
                                className={`w-full ${control}`}
                            />
                        </Section>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-[15px] bg-white px-5 py-4">
                    <button
                        type="button"
                        role="switch"
                        aria-checked={lotto}
                        onClick={() => setLotto((v) => !v)}
                        className="flex items-center gap-2.5"
                    >
                        <span className="grid h-4 w-4 place-items-center rounded-full border border-[#262626]">
                            {lotto && <span className="h-2 w-2 rounded-full bg-[#262626]" />}
                        </span>
                        Lotto Applications
                    </button>

                    <div className={`flex flex-wrap items-center gap-x-10 gap-y-3 ${lotto ? "" : "opacity-30"}`}>
                        <div className="flex items-center gap-3">
                            Draw from tab
                            <div className="w-[180px]">
                                <FilterDropdown
                                    label="Draw from tab"
                                    options={sourceTabs.map((t) => ({ value: t.id, label: t.name }))}
                                    selected={sourceId}
                                    onPick={setSourceId}
                                    disabled={!lotto}
                                />
                            </div>
                        </div>
                        <label className="flex items-center gap-3">
                            Number of draws
                            <input
                                type="number"
                                min={0}
                                max={matches.length}
                                disabled={!lotto}
                                value={draws}
                                onFocus={(e) => e.currentTarget.select()}
                                onChange={(e) =>
                                    setDraws(Math.max(0, Math.floor(Number(e.target.value) || 0)))
                                }
                                className={`w-[60px] text-center !border-[#D3D3D3] ${control}`}
                            />
                        </label>
                    </div>
                </div>

                <div className="mt-8 flex flex-col items-center gap-2">
                    <PrimaryButton icon="none" disabled={!canAdd} onClick={handleAdd}>
                        Add Applications
                    </PrimaryButton>
                    {matches.length === 0 && (
                        <p className="text-[12px] text-black/40">No applications match</p>
                    )}
                </div>
            </div>
        </div>
    );
}