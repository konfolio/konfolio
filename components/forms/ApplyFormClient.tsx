"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Link from "next/link";
import Image from "next/image";

import { supabase } from "@/lib/supabaseClient";
import { stripHtml } from "@/components/forms/RichText";
import AutofillDrawer from "@/components/autofill/AutofillDrawer";
import AutofillPromptCard from "@/components/autofill/AutofillPromptCard";
import StatusBanner from "@/components/StatusBanner";
import FieldRenderer, { type Field, isFullWidth } from "@/components/FieldRenderer";
import { formatEventDateRange } from "@/lib/eventDates";

type Form = {
  id: string;
  organizer_id: string;
  title: string;
  description: string | null;
  slug: string;
  status: string;
  event_date_start: string | null;
  event_date_end: string | null;
  event_address: string | null;
  cover_image_url: string | null;
  application_limit: number | null;
  application_deadline?: string | null;
  fields: Field[];
  tags?: string[] | null;
  is_recurring?: boolean | null;
  recurrence_text?: string | null;
  isRecurring?: boolean | null;
  recurrenceText?: string | null;
};

function hasDeadlinePassed(deadline?: string | null, now = Date.now()) {
  return Boolean(deadline && new Date(deadline).getTime() <= now);
}

async function trackOrganizerFormVisit(formId: string) {
  try {
    const key = "konfolio_visitor_id";
    let visitorId = window.localStorage.getItem(key);

    if (!visitorId) {
      visitorId = window.crypto.randomUUID();
      window.localStorage.setItem(key, visitorId);
    }

    const res = await fetch("/api/organizer/track-form-visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ formId, visitorId }),
      keepalive: true,
    });

    if (!res.ok) {
      console.error("[Organizer form analytics] Tracking failed:", res.status);
    }
  } catch (error) {
    // Analytics must never prevent an applicant from using the form.
    console.error("[Organizer form analytics]", error);
  }
}

type Run<T> = { key: string; items: T[] };

/** Splits a list into runs of consecutive items that share a key */
function runsBy<T>(items: T[], keyOf: (item: T) => string): Run<T>[] {
  const runs: Run<T>[] = [];
  for (const item of items) {
    const key = keyOf(item);
    const last = runs[runs.length - 1];
    if (last && last.key === key) last.items.push(item);
    else runs.push({ key, items: [item] });
  }
  return runs;
}

const conditionKey = (f: Field) => f.conditional ? `if:${f.conditional.fieldKey}=${f.conditional.value}` : "always";
const groupKey = (f: Field) => (f.group ? `group:${f.group}` : `field:${f.id}`);

const fieldKeyOf = (f: any): string | undefined => f.field_key ?? f.fieldKey;

/** Ids of fields hidden because their condition (or a parent's condition) isn't met */
function getHiddenFieldIds(fields: Field[], responses: Record<string, any>): Set<string> {
  const byKey = new Map<string, Field>();
  for (const f of fields) {
    const key = fieldKeyOf(f);
    if (key) byKey.set(key, f);
  }

  const isVisible = (field: Field, trail = new Set<string>()): boolean => {
    if (!field.conditional) return true;
    if (trail.has(field.id)) return true; // ignore circular conditions
    const parent = byKey.get(field.conditional.fieldKey);
    if (!parent) return true;
    trail.add(field.id);
    // Hidden if the answer doesn't match OR the parent itself is hidden
    return responses[parent.id] === field.conditional.value && isVisible(parent, trail);
  };

  const hidden = new Set<string>();
  for (const f of fields) if (!isVisible(f)) hidden.add(f.id);
  return hidden;
}

/** Removes answers for fields that are currently hidden */
function withoutHiddenAnswers(fields: Field[], responses: Record<string, any>) {
  const hidden = getHiddenFieldIds(fields, responses);
  let changed = false;
  const next = { ...responses };
  for (const id of hidden) {
    if (id in next) {
      delete next[id];
      changed = true;
    }
  }
  return changed ? next : responses;
}


type ApplyFormClientProps =
  | { mode?: "public"; organizerSlug?: string; formSlug: string; previewFormId?: never }
  | { mode: "preview"; previewFormId: string; organizerSlug?: never; formSlug?: never };

export default function ApplyFormClient({
  organizerSlug,
  formSlug: slug = "",
  mode = "public",
  previewFormId,
}: ApplyFormClientProps) {
  const isPreview = mode === "preview";
  const [currentPage, setCurrentPage] = useState(1);
  const [form, setForm] = useState<Form | null>(null);
  const [autofillData, setAutofillData] = useState<Record<string, any>>({});
  const [selectedKonfolioId, setSelectedKonfolioId] = useState<string | null>(null);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [responses, setResponses] = useState<Record<string, any>>({});
  const [now, setNow] = useState(() => Date.now());
  const [organizerName, setOrganizerName] = useState("");
  const [autofillOpen, setAutofillOpen] = useState(false);
  const [organizerLinks, setOrganizerLinks] = useState<Record<string, string>>({});

  // Prevent multiple submissions before React updates the button.
  const submitInFlightRef = useRef(false);

  const totalPages = form
    ? Math.max(...(form.fields ?? []).map((f: any) => f.page ?? 1), 1)
    : 1;

  const hiddenFieldIds = form
    ? getHiddenFieldIds(form.fields ?? [], responses)
    : new Set<string>();

  const currentFields = (form?.fields ?? []).filter(
    (f: any) => (f.page ?? 1) === currentPage && !hiddenFieldIds.has(f.id),
  );

  useEffect(() => {
    const controller = new AbortController();

    setLoading(true);
    setNotFound(false);

    const fetchForm = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (controller.signal.aborted) return;

        const query = organizerSlug
          ? `?${new URLSearchParams({ organizerSlug }).toString()}`
          : "";

        const res = await fetch(
          isPreview
            ? `/api/forms/${encodeURIComponent(previewFormId ?? "")}`
            : `/api/public/forms/${encodeURIComponent(slug)}${query}`,
          {
            signal: controller.signal,
            cache: "no-store",
            headers: session?.access_token
              ? { Authorization: `Bearer ${session.access_token}` }
              : {},
          },
        );

        if (!res.ok) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        const json = await res.json();

        if (controller.signal.aborted) return;

        setForm(json.form);

        if (!isPreview && json.form?.id) {
          void trackOrganizerFormVisit(json.form.id);
        }

        if (!isPreview && json.autofill && Object.keys(json.autofill).length > 0) {
          setAutofillData(json.autofill);

          setResponses((previousResponses) =>
            withoutHiddenAnswers(json.form.fields ?? [], {
              ...json.autofill,
              ...previousResponses,
            }),
          );
        }

        if (!isPreview) {
          const submitCheck = await fetch(
            `/api/forms/apply/check?formId=${encodeURIComponent(json.form.id)}`,
            {
              signal: controller.signal,
              cache: "no-store",
            },
          );

          if (submitCheck.ok) {
            const { submitted } = await submitCheck.json();

            if (!controller.signal.aborted && submitted) {
              setAlreadySubmitted(true);
            }
          }
        }

        const profileRes = await fetch(
          `/api/organizer/profile?organizerId=${encodeURIComponent(
            json.form.organizer_id,
          )}`,
          { signal: controller.signal },
        );

        if (profileRes.ok) {
          const profileJson = await profileRes.json();

          if (controller.signal.aborted) return;

          setOrganizerLinks(profileJson.links ?? {});
          setOrganizerName(profileJson.organizationName ?? "");
        }
      } catch (err) {
        if (controller.signal.aborted) return;

        console.error("Error loading application form:", err);
        setNotFound(true);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchForm();

    return () => controller.abort();
  }, [slug, organizerSlug, isPreview, previewFormId]);

  // Update the public page when its loaded deadline expires, even if the
  // applicant has already opened the form. Organizer previews stay unchanged.
  const applicationDeadline = form?.application_deadline;

  useEffect(() => {
    if (isPreview || form?.status !== "receiving" || !applicationDeadline) {
      return;
    }

    const deadline = new Date(applicationDeadline).getTime();
    if (!Number.isFinite(deadline)) return;

    let timer: number | undefined;

    function refreshStatus() {
      window.clearTimeout(timer);
      const currentTime = Date.now();
      setNow(currentTime);

      if (deadline > currentTime) {
        timer = window.setTimeout(
          refreshStatus,
          Math.min(deadline - currentTime, 2147483647),
        );
      }
    }

    refreshStatus();
    window.addEventListener("focus", refreshStatus);
    document.addEventListener("visibilitychange", refreshStatus);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refreshStatus);
      document.removeEventListener("visibilitychange", refreshStatus);
    };
  }, [isPreview, form?.status, applicationDeadline]);

  const deadlineReached =
    !isPreview && hasDeadlinePassed(applicationDeadline, now);

  const handleSubmit = async () => {
    if (
      isPreview ||
      !form ||
      submitting ||
      submitted ||
      alreadySubmitted ||
      submitInFlightRef.current
    ) {
      return;
    }

    // Recheck immediately before submission in case the deadline timer has not fired.
    if (form.status === "closed" || hasDeadlinePassed(form.application_deadline)) {
      setNow(Date.now());
      return;
    }

    const missing = currentFields.filter(
      (f: any) =>
        f.required &&
        (responses[f.id] === undefined ||
          responses[f.id] === "" ||
          responses[f.id] === null ||
          (Array.isArray(responses[f.id]) &&
            responses[f.id].length === 0)),
    );

    if (missing.length > 0) {
      alert(
        `Please fill in all required fields: ${missing
          .map((f: any) => stripHtml(f.label))
          .join(", ")}`,
      );

      return;
    }

    submitInFlightRef.current = true;
    setSubmitting(true);

    try {
      // Only answers for visible fields are uploaded and submitted
      const visibleResponses = withoutHiddenAnswers(form.fields ?? [], responses);
      const uploadedResponses = { ...visibleResponses };

      for (const [fieldId, val] of Object.entries(visibleResponses)) {
        if (!(val instanceof File)) {
          continue;
        }

        const rawExtension = val.name.includes(".")
          ? val.name.split(".").pop()?.toLowerCase()
          : undefined;

        const extension =
          rawExtension?.replace(/[^a-z0-9]/g, "") || "bin";

        const uniqueId = crypto.randomUUID();

        const path =
          `form-images/${form.id}/${fieldId}-${uniqueId}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("konfolio-images")
          .upload(path, val, {
            upsert: false,
          });

        if (uploadError) {
          console.error(
            `Failed to upload file for field ${fieldId}:`,
            uploadError,
          );

          throw new Error(
            `File upload failed: ${uploadError.message}`,
          );
        }

        const { data } = supabase.storage
          .from("konfolio-images")
          .getPublicUrl(path);

        if (!data?.publicUrl) {
          throw new Error(
            `Could not create URL for uploaded file: ${val.name}`,
          );
        }

        uploadedResponses[fieldId] = data.publicUrl;
      }

      const res = await fetch("/api/forms/apply", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          formId: form.id,
          responses: uploadedResponses,
          konfolioId: selectedKonfolioId,
        }),
      });

      let json: any = null;

      try {
        json = await res.json();
      } catch {
        // Handle non-JSON responses using the HTTP status below.
      }

      if (res.ok) {
        setSubmitted(true);
        return;
      }

      if (
        res.status === 409 ||
        json?.error === "already_submitted"
      ) {
        setAlreadySubmitted(true);
        return;
      }

      if (res.status === 403) {
        alert(
          json?.error ||
          "This form is no longer accepting applications.",
        );
        return;
      }

      console.error("Application submission failed:", {
        status: res.status,
        response: json,
      });

      alert(
        json?.error ||
        "Something went wrong while submitting. Please try again.",
      );
    } catch (err) {
      console.error("Submit error:", err);

      const message =
        err instanceof Error ? err.message : "";

      if (message.startsWith("File upload failed:")) {
        alert(
          "One of your files could not be uploaded. Your application was not submitted. Please try again.",
        );
      } else {
        alert(
          "Something went wrong while submitting. Your application was not submitted. Please try again.",
        );
      }
    } finally {
      submitInFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const handleAutofill = (
    data: Record<string, any>,
    konfolioId: string,
    merchTags: string[],
  ) => {
    if (!form) return;

    console.log("AUTOFILL DATA RECEIVED:", data);
    console.log("SELECTED KONFOLIO:", konfolioId);

    const sourceData =
      data?.responses ?? data?.autofill ?? data;

    const mappedResponses: Record<string, any> = {};

    for (const field of form.fields ?? []) {
      const fieldKey =
        (field as any).field_key ??
        (field as any).fieldKey;

      let value = sourceData?.[field.id];

      if (value === undefined && fieldKey) {
        value = sourceData?.[fieldKey];
      }

      if (
        value !== undefined &&
        value !== null &&
        value !== ""
      ) {
        mappedResponses[field.id] = value;
      }
    }

    console.log(
      "MAPPED AUTOFILL RESPONSES:",
      mappedResponses,
    );

    setResponses((previousResponses) =>
      withoutHiddenAnswers(form.fields ?? [], {
        ...previousResponses,
        ...mappedResponses,
      }),
    );

    setSelectedKonfolioId(konfolioId);
    setAutofillOpen(false);
  };

  const goToPage = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const updateResponse = (fieldId: string, val: any) => {
    setResponses((prev) =>
      withoutHiddenAnswers(form?.fields ?? [], { ...prev, [fieldId]: val }),
    );
  };

  // One 2-column grid per group; half-width fields pair up on desktop
  const renderGroups = (fields: Field[]) =>
    runsBy(fields, groupKey).map((run, i) => (
      <div key={`${run.key}-${i}`} className="grid grid-cols-1 gap-x-[60px] gap-y-[20px] md:grid-cols-2">
        {run.items.map((field) => (
          <div key={field.id} className={isFullWidth(field) ? "md:col-span-2" : undefined}>
            <FieldRenderer
              field={field}
              value={responses[field.id]}
              onChange={(val) => updateResponse(field.id, val)}
            />
          </div>
        ))}
      </div>
    ));

  if (loading) {
    return (
      <main className="min-h-screen bg-[#F7F7F7] flex items-center justify-center">
        <p className="text-[14px] text-[#A5A5A5]">
          Loading...
        </p>
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="min-h-screen bg-[#F7F7F7] flex items-center justify-center">
        <p className="text-[14px] text-[#A5A5A5]">
          Form not found.
        </p>
      </main>
    );
  }

  if (!form) return null;

  if (alreadySubmitted) {
    return (
      <main className="min-h-screen bg-[#F7F7F7]">
        <Navbar />

        <div className="w-full flex justify-center px-[16px] sm:px-[40px] py-[40px]">
          <div className="w-full max-w-[960px] flex flex-col gap-[35px]">
            <FormHeader form={form} />

            <div className="bg-white rounded-[20px] border-[0.5px] border-[#E9E9E9] px-[32px] py-[40px] flex flex-col items-center gap-[12px]">
              <p className="text-[12px] text-[#A5A5A5] self-start">
                Already Submitted
              </p>

              <h2 className="text-[18px] font-medium text-[#262626] text-center mt-[8px]">
                You already submitted to this form.
              </h2>

              <p className="text-[13px] text-[#A5A5A5] text-center">
                If this is incorrect, check with event organizer or
                contact Konfolio team.
              </p>
            </div>
          </div>
        </div>

        <Footer />
      </main>
    );
  }

  if (!submitted && !submitting && (form.status === "closed" || deadlineReached)) {
    return (
      <main className="min-h-screen bg-[#F7F7F7]">
        <Navbar />

        <div className="w-full flex justify-center px-[16px] sm:px-[40px] py-[40px]">
          <div className="w-full max-w-[960px]">
            <FormHeader form={form} />

            <StatusBanner
              formTitle={form.title}
              organizerName={organizerName}
              organizerLinks={organizerLinks}
              closed={true}
            />
          </div>
        </div>

        <Footer />
      </main>
    );
  }

  if (submitted) {
    return (
      <main className="min-h-screen bg-[#F7F7F7]">
        <Navbar />

        <div className="w-full flex justify-center px-[16px] sm:px-[40px] py-[40px]">
          <div className="w-full max-w-[960px] flex flex-col gap-[24px]">
            <FormHeader form={form} />

            <div className="w-full bg-white rounded-[16px] border-[0.5px] border-[#E9E9E9] px-[32px] py-[32px] flex flex-col gap-[8px]">
              <p className="text-[16px] font-medium text-[#262626]">
                Application Submitted!
              </p>

              <p className="text-[14px] text-[#A5A5A5]">
                Your application has been successfully submitted to{" "}
                <span className="text-[#262626] font-medium">
                  {form.title}
                </span>
                . The organizer will review it and get back to you.
              </p>

              {(organizerName ||
                Object.keys(organizerLinks).length > 0) && (
                  <>
                    <p className="text-[13px] text-[#A5A5A5] mt-[8px]">
                      Stay updated with{" "}
                      {organizerName || "the organizer"} here:
                    </p>

                    <div className="flex items-center gap-[14px] mt-[4px]">
                      {organizerLinks.website && (
                        <Link
                          href={organizerLinks.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#262626] hover:opacity-70"
                        >
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 18 18"
                            fill="none"
                          >
                            <rect
                              x="1.5"
                              y="1.5"
                              width="15"
                              height="15"
                              rx="2"
                              stroke="currentColor"
                              strokeWidth="1.3"
                            />
                            <path
                              d="M1.5 9h15M9 1.5C9 1.5 6.5 4.5 6.5 9s2.5 7.5 2.5 7.5M9 1.5C9 1.5 11.5 4.5 11.5 9S9 16.5 9 16.5"
                              stroke="currentColor"
                              strokeWidth="1.3"
                              strokeLinecap="round"
                            />
                          </svg>
                        </Link>
                      )}

                      {organizerLinks.instagram && (
                        <Link
                          href={organizerLinks.instagram}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#262626] hover:opacity-70"
                        >
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 18 18"
                            fill="none"
                          >
                            <rect
                              x="1.5"
                              y="1.5"
                              width="15"
                              height="15"
                              rx="4"
                              stroke="currentColor"
                              strokeWidth="1.3"
                            />
                            <circle
                              cx="9"
                              cy="9"
                              r="3"
                              stroke="currentColor"
                              strokeWidth="1.3"
                            />
                            <circle
                              cx="13"
                              cy="5"
                              r="0.75"
                              fill="currentColor"
                            />
                          </svg>
                        </Link>
                      )}

                      {organizerLinks.x && (
                        <Link
                          href={organizerLinks.x}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#262626] hover:opacity-70"
                        >
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 18 18"
                            fill="none"
                          >
                            <path
                              d="M2 2l14 14M16 2L2 16"
                              stroke="currentColor"
                              strokeWidth="1.3"
                              strokeLinecap="round"
                            />
                          </svg>
                        </Link>
                      )}

                      {organizerLinks.facebook && (
                        <Link
                          href={organizerLinks.facebook}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#262626] hover:opacity-70"
                        >
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 18 18"
                            fill="none"
                          >
                            <path
                              d="M12 2h-2a3 3 0 0 0-3 3v2H5v3h2v6h3v-6h2l1-3h-3V5a1 1 0 0 1 1-1h2V2Z"
                              stroke="currentColor"
                              strokeWidth="1.3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </Link>
                      )}
                    </div>
                  </>
                )}
            </div>
          </div>
        </div>

        <Footer />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F7F7F7]">
      <Navbar />

      <div className="w-full flex justify-center px-[16px] sm:px-[40px] py-[40px]">
        <div className="w-full max-w-[960px] flex flex-col gap-[100px]">
          {isPreview && (
            <div role="status" className="rounded-[12px] border border-[#E9E9E9] bg-white px-[20px] py-[14px] text-[14px] text-[#262626]">
              Preview only — responses entered here will not be submitted.
            </div>
          )}
          <div className="flex items-start justify-between gap-[16px]">
            <FormHeader form={form} />

            <button
              onClick={() => setAutofillOpen(true)}
              className="md:hidden flex items-center gap-[6px] h-[34px] px-[16px] rounded-full bg-[#262626] text-[13px] text-white hover:opacity-80 shrink-0 mt-[6px]"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 16 16"
                fill="none"
              >
                <path
                  d="M3 8h10M8 3l5 5-5 5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>

              Autofill
            </button>
          </div>

          <AutofillPromptCard
            onClick={() => setAutofillOpen(true)}
          />

          {autofillOpen && (
            <AutofillDrawer
              autofillData={autofillData}
              fields={form.fields}
              onClose={() => setAutofillOpen(false)}
              onAutofill={handleAutofill}
            />
          )}

          {totalPages > 1 && (
            <div className="flex items-center gap-[8px]">
              {Array.from(
                { length: totalPages },
                (_, i) => i + 1,
              ).map((p) => (
                <div
                  key={p}
                  className={`w-[8px] h-[8px] rounded-full ${p === currentPage
                      ? "bg-[#262626]"
                      : "bg-[#E9E9E9]"
                    }`}
                />
              ))}

              <span className="text-[12px] text-[#A5A5A5] ml-[4px]">
                Page {currentPage} of {totalPages}
              </span>
            </div>
          )}

          {currentFields.length > 0 ? (
            <div className="flex flex-col gap-[50px] md:gap-[150px]">
              {runsBy(currentFields as Field[], conditionKey).map((run, i) =>
                run.key === "always" ? (
                  <Fragment key={`always-${i}`}>{renderGroups(run.items)}</Fragment>
                ) : (
                  // Conditional ("If yes") fields sit together in a white card
                  <div
                    key={`${run.key}-${i}`}
                    className="flex flex-col gap-[40px] rounded-[15px] bg-white px-5 py-6 md:gap-[50px] md:px-[25px] md:py-[30px]"
                  >
                    {renderGroups(run.items)}
                  </div>
                ),
              )}
            </div>
          ) : (
            <p className="text-[14px] text-[#A5A5A5]">No fields on this page.</p>
          )}

          {/* Page 1: primary on the left. Later pages: Back left, primary right */}
          <div className={`flex items-center gap-[12px] ${currentPage > 1 ? "justify-between" : ""}`}>
            {currentPage > 1 && (
              <button
                type="button"
                onClick={() => goToPage(currentPage - 1)}
                disabled={submitting}
                className="h-[33px] w-[150px] rounded-full border border-[#262626] bg-transparent font-inter text-[15px] text-[#262626] transition-colors hover:bg-black/5 disabled:opacity-50"
              >
                Back
              </button>
            )}

            {currentPage < totalPages ? (
              <button
                type="button"
                onClick={() => {
                  const missing = currentFields.filter(
                    (f: any) =>
                      f.required &&
                      (responses[f.id] === undefined ||
                        responses[f.id] === "" ||
                        responses[f.id] === null ||
                        (Array.isArray(responses[f.id]) && responses[f.id].length === 0)),
                  );
                  if (!isPreview && missing.length > 0) {
                    alert(`Please fill in: ${missing.map((f: any) => stripHtml(f.label)).join(", ")}`);
                    return;
                  }
                  goToPage(currentPage + 1);
                }}
                disabled={submitting}
                className="h-[33px] w-[150px] rounded-full bg-[#262626] font-inter text-[15px] text-white transition-colors hover:bg-black disabled:opacity-50"
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isPreview || submitting || submitted || alreadySubmitted}
                aria-busy={submitting}
                className="h-[33px] w-[150px] rounded-full bg-[#262626] font-inter text-[15px] text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "Submitting…" : "Submit"}
              </button>
            )}
          </div>
        </div>
      </div>

      <Footer />
    </main>
  );
}

function FormHeader({ form }: { form: Form }) {
  const isRecurring = Boolean(form.is_recurring ?? form.isRecurring);
  const recurrenceText = form.recurrence_text ?? form.recurrenceText ?? "";
  const shouldShowDateInfo = (isRecurring && recurrenceText.trim()) || form.event_date_start;

  return (
    <div className="flex flex-col gap-[25px]">
      {form.cover_image_url && (
        <div className="mb-[8px] h-[200px] w-full overflow-hidden rounded-[12px]">
          <Image
            src={form.cover_image_url}
            alt="Cover"
            width={960}
            height={200}
            className="h-full w-full object-cover"
          />
        </div>
      )}

      {/* Name, date, location */}
      <div className="flex flex-col gap-[10px]">
        <h1 className="m-0 text-[28px] font-medium text-[#262626]">{form.title}</h1>

        {shouldShowDateInfo && (
          <div className="flex items-center gap-[8px] text-[14px] text-[#A5A5A5]">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <rect x="2" y="3" width="12" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
              <path d="M5 2v2M11 2v2M2 7h12" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
            <span>
              {isRecurring
                ? recurrenceText
                : form.event_date_start && formatEventDateRange(form.event_date_start, form.event_date_end)}
            </span>
          </div>
        )}

        {form.event_address && (
          <div className="flex items-center gap-[8px] text-[14px] text-[#A5A5A5]">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M8 1.5a5 5 0 0 1 5 5c0 3.5-5 8.5-5 8.5S3 10 3 6.5a5 5 0 0 1 5-5Z"
                stroke="currentColor"
                strokeWidth="1.2"
              />
              <circle cx="8" cy="6.5" r="1.5" stroke="currentColor" strokeWidth="1.2" />
            </svg>
            <span>{form.event_address}</span>
          </div>
        )}
      </div>

      {Array.isArray(form.tags) && form.tags.length > 0 && (
        <div className="flex flex-wrap gap-[10px]">
          {form.tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex h-[30px] items-center rounded-full bg-white px-[15px] font-inter text-[15px] text-[#262626]"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {form.description && (
        <p className="mt-[4px] whitespace-pre-line font-inter text-[15px] leading-[140%] text-[#262626]">
          {form.description}
        </p>
      )}
    </div>
  );
}