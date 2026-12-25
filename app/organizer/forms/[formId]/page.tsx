"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import ApplicationsTable, {
  AppRow,
  Field,
  Order,
  StatusFilter,
} from "@/components/organizer/ApplicationsTable";
import ApplicationTabs from "@/components/organizer/ApplicationTabs";
import TabSetup from "@/components/organizer/TabSetup";
import useApplicationTabs, { appsInTab } from "@/hooks/useApplicationTabs";
import ApplicationDrawer from "@/components/organizer/ApplicationDrawer";
import OrganizerFormHeader, { type PortfolioHeaderControls } from "@/components/organizer/OrganizerFormHeader";
import useUndoHistory from "@/hooks/useUndoHistory";

export default function OrganizerFormPage() {
  const params = useParams();
  const formId = params.formId as string;

  const [fields, setFields] = useState<Field[]>([]);
  const [apps, setApps] = useState<AppRow[]>([]);
  const [selectedApp, setSelectedApp] = useState<AppRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [tabsOverflow, setTabsOverflow] = useState(false);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState<string[]>([]);
  const [merchFilter, setMerchFilter] = useState<string[]>([]);
  const [noticeDateFilter, setNoticeDateFilter] = useState<string | null>(
    null,
  );

  // View only vs editing, remembered per form
  const viewModeKey = `konfolio_view_only_${formId}`;
  const [viewOnly, setViewOnly] = useState(false);

  useEffect(() => {
    try {
      // localStorage only exists after mount
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setViewOnly(localStorage.getItem(viewModeKey) === "1");
    } catch {
      // ignore storage errors
    }
  }, [viewModeKey]);

  function changeViewOnly(next: boolean) {
    setViewOnly(next);
    try {
      localStorage.setItem(viewModeKey, next ? "1" : "0");
    } catch {
      // ignore storage errors
    }
  }

  const undoHistory = useUndoHistory();
  const tabControls = useApplicationTabs(formId, undoHistory.push);
  const activeTab = tabControls.active;
  const order = activeTab.order;
  const needsSetup = activeTab.appIds === null;

  function fillTab(appIds: string[], nextOrder: Order) {
    tabControls.update(activeTab.id, { appIds, order: nextOrder });
    // Clear header filters so every added application shows
    setStatusFilter("all");
    setSearchQuery("");
    setLocationFilter([]);
    setMerchFilter([]);
    setNoticeDateFilter(null);
  }

  // Live tabs already contain every application, so they're left out
  const addToTabs = tabControls.tabs.filter(
    (t) => t.id !== activeTab.id && !t.hidden && t.appIds !== "all",
  );

  function addToTab(tabId: string, appIds: string[]) {
    const tab = tabControls.tabs.find((t) => t.id === tabId);
    if (!tab || tab.appIds === "all") return;
    const ids = tab.appIds ?? [];
    const missing = appIds.filter((id) => !ids.includes(id));
    if (missing.length === 0) return;
    tabControls.update(tabId, { appIds: [...ids, ...missing] });
  }

  async function load() {
    setLoading(true);
    setErrorMsg(null);

    const res = await fetch(`/api/forms/${formId}/applications`, {
      cache: "no-store",
    });
    const json = await res.json().catch(() => ({}));

    if (!res.ok) {
      setFields([]);
      setApps([]);
      setErrorMsg(json?.error ?? `Request failed (${res.status})`);
      setLoading(false);
      return;
    }

    setFields(json.fields ?? []);
    setApps(json.applications ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId]);

  /** Saves a status; returns whether it succeeded */
  async function updateStatus(id: string, status: string) {
    setUpdatingId(id);
    setErrorMsg(null);

    const res = await fetch(`/api/applications/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });

    const json = await res.json().catch(() => ({}));
    setUpdatingId(null);

    if (!res.ok) {
      setErrorMsg(json?.error ?? "Failed to update status");
      return false;
    }

    setApps((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    return true;
  }

  /** User-initiated status change: saved, then added to undo history */
  async function changeStatus(id: string, status: string) {
    const prev = apps.find((a) => a.id === id)?.status;
    if (prev === undefined || prev === status) return;
    if (await updateStatus(id, status)) {
      undoHistory.push({
        undo: () => void updateStatus(id, prev),
        redo: () => void updateStatus(id, status),
      });
    }
  }

  /** Saves notes optimistically; reverts and returns false if the save fails */
  async function saveNotes(id: string, notes: string, revertTo: string) {
    setErrorMsg(null);
    setApps((prev) => prev.map((a) => (a.id === id ? { ...a, organizerNotes: notes } : a)));

    const res = await fetch(`/api/applications/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes }),
    });

    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setApps((prev) => prev.map((a) => (a.id === id ? { ...a, organizerNotes: revertTo } : a)));
      setErrorMsg(json?.error ?? "Failed to save notes");
      return false;
    }
    return true;
  }

  /** User-edited notes from the table: saved, then added to undo history */
  async function changeNotes(id: string, notes: string) {
    const prev = apps.find((a) => a.id === id)?.organizerNotes ?? "";
    if (prev === notes) return;
    if (await saveNotes(id, notes, prev)) {
      undoHistory.push({
        undo: () => void saveNotes(id, prev, notes),
        redo: () => void saveNotes(id, notes, prev),
      });
    }
  }

  function handleDrawerUpdate(id: string, updates: Partial<AppRow>) {
    setApps((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ...updates } : a)),
    );
  }

  /** Removes them right away; any that fail to delete are put back */
  async function deleteApplications(ids: string[]) {
    const previousApps = apps;
    const removing = new Set(ids);
    if (selectedApp && removing.has(selectedApp.id)) setSelectedApp(null);
    setErrorMsg(null);
    setApps((prev) => prev.filter((a) => !removing.has(a.id)));

    const failed = new Set<string>();
    let reason: string | undefined;
    await Promise.all(
      ids.map(async (id) => {
        try {
          const res = await fetch(`/api/applications/${id}`, { method: "DELETE" });
          if (res.ok) return;
          const json = await res.json().catch(() => ({}));
          reason ??= json?.error;
        } catch {
          // network error: counted as failed below
        }
        failed.add(id);
      }),
    );

    if (failed.size === 0) return;
    setApps((prev) => [...prev, ...previousApps.filter((a) => failed.has(a.id))]);
    setErrorMsg(
      ids.length === 1
        ? (reason ?? "Failed to delete application")
        : `Couldn't delete ${failed.size} of ${ids.length} applications${reason ? `: ${reason}` : ""}`,
    );
  }

  // "Earliest Notice Date" filter only makes sense on forms that actually
  // asked a date question — prefer the canonical field_key, fall back to
  // any date-type field so custom-labeled versions still work.
  const dateField = useMemo(
    () =>
      fields.find((f) => f.field_key === "latest_opening_date") ??
      fields.find((f) => f.type === "date") ??
      null,
    [fields],
  );

  const locationOptions = useMemo(() => {
    const set = new Set<string>();
    for (const a of apps) {
      const loc = a.applicant.location?.trim();
      if (loc) set.add(loc);
    }
    return Array.from(set).sort();
  }, [apps]);

  const merchOptions = useMemo(() => {
    const set = new Set<string>();
    for (const a of apps) {
      for (const tag of a.applicant.tags ?? []) {
        if (tag) set.add(tag);
      }
    }
    return Array.from(set).sort();
  }, [apps]);

  const tabApps = useMemo(() => appsInTab(activeTab, apps), [activeTab, apps]);

  const filteredApps = useMemo(() => {
    let result =
      statusFilter === "all"
        ? tabApps
        : tabApps.filter((a) => a.status === statusFilter);

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      result = result.filter((a) => {
        const haystack = [
          a.applicant.firstName,
          a.applicant.lastName,
          a.applicant.displayName,
          a.applicant.businessName,
          a.applicant.email,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      });
    }

    if (locationFilter.length > 0) {
      result = result.filter((a) =>
        locationFilter.includes(a.applicant.location?.trim() ?? ""),
      );
    }

    if (merchFilter.length > 0) {
      result = result.filter((a) =>
        (a.applicant.tags ?? []).some((tag) => merchFilter.includes(tag)),
      );
    }

    if (noticeDateFilter && dateField) {
      result = result.filter((a) => {
        const raw = a.answers?.[dateField.field_key];
        if (!raw) return false;
        return String(raw).slice(0, 10) <= noticeDateFilter;
      });
    }

    const sorted = [...result];
    if (order === "alphabetical") {
      sorted.sort((a, b) => {
        const an = (
          a.applicant.businessName ||
          a.applicant.lastName ||
          ""
        ).toLowerCase();
        const bn = (
          b.applicant.businessName ||
          b.applicant.lastName ||
          ""
        ).toLowerCase();
        return an.localeCompare(bn);
      });
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    }

    return sorted;
  }, [
    tabApps,
    statusFilter,
    searchQuery,
    locationFilter,
    merchFilter,
    noticeDateFilter,
    dateField,
    order,
  ]);

  const renderHeader = (portfolio?: PortfolioHeaderControls) => (
    <OrganizerFormHeader
      formId={formId}
      portfolio={portfolio}
      appCount={apps.length}
      viewMode={{ viewOnly, onChange: changeViewOnly }}
      statusFilter={statusFilter}
      onStatusFilterChange={setStatusFilter}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      order={order}
      onOrderChange={tabControls.setOrder}
      locationOptions={locationOptions}
      locationFilter={locationFilter}
      onLocationFilterChange={setLocationFilter}
      merchOptions={merchOptions}
      merchFilter={merchFilter}
      onMerchFilterChange={setMerchFilter}
      noticeDateField={
        dateField ? { key: dateField.field_key, label: dateField.label } : null
      }
      noticeDateFilter={noticeDateFilter}
      onNoticeDateFilterChange={setNoticeDateFilter}
    />
  );

  return (
    <div className="flex h-dvh min-h-[360px] flex-col bg-[#F7F7F7] text-[#262626]">
      <div className="shrink-0"><Navbar /></div>

      <div className="flex min-h-0 w-full flex-1 flex-col px-[3vw]">
        {selectedApp ? (
          <ApplicationDrawer
            formId={formId}
            app={apps.find((app) => app.id === selectedApp.id) ?? selectedApp}
            fields={fields}
            allApplicants={filteredApps}
            onUpdate={handleDrawerUpdate}
            onClose={() => setSelectedApp(null)}
            renderHeader={renderHeader}
            onHistory={undoHistory.push}
            viewOnly={viewOnly}
          />
        ) : renderHeader()}

        <div data-overflow={tabsOverflow} className={selectedApp ? "hidden" : "group/tabs relative isolate flex min-h-0 flex-1 flex-col pb-2"}>
          {errorMsg && (
            <div className="mb-2 shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {errorMsg}
            </div>
          )}

          <ApplicationTabs controls={tabControls} viewOnly={viewOnly} onOverflowChange={setTabsOverflow} />

          {needsSetup && (
            <TabSetup
              key={activeTab.id}
              formId={formId}
              apps={apps}
              tabs={tabControls.tabs}
              dateField={dateField}
              locationOptions={locationOptions}
              merchOptions={merchOptions}
              viewOnly={viewOnly}
              onAdd={fillTab}
            />
          )}

          {/* Stays mounted during setup so its undo history keeps working */}
          <div className={needsSetup ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
            <ApplicationsTable
              formId={formId}
              apps={filteredApps}
              addToTabs={addToTabs}
              onAddToTab={addToTab}
              fields={fields}
              loading={loading}
              errorMsg={null}
              updatingId={updatingId}
              onStatusChange={changeStatus}
              onSelectApplicant={setSelectedApp}
              onDelete={deleteApplications}
              onHistory={undoHistory.push}
              onNotesChange={changeNotes}
              viewOnly={viewOnly}
              tabId={activeTab.id}
            />
          </div>
        </div>
      </div>
    </div>
  );
}