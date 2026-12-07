"use client";

import { useEffect, useRef } from "react";
import DeleteIcon from "@/components/icons/DeleteIcon";
import SecondaryButton from "@/components/buttons/SecondaryButton";

type Props = {
  open: boolean;
  onClose: () => void;
  /** "Return" button; defaults to closing the modal */
  onReturn?: () => void;
  title?: string;
  message?: string;
};

/** Shown when an applicant's info doesn't match anyone in the invoice's tracked form tab */
export default function ApplicantNotFoundModal({
  open,
  onClose,
  onReturn,
  title = "We can’t find you.",
  message = "If this is incorrect, check with your event organizer.",
}: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);

  // Focus the dialog on open; Escape closes
  useEffect(() => {
    if (!open) return;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/[0.16] p-[20px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose(); // background click
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="applicant-not-found-title"
        aria-describedby="applicant-not-found-message"
        className="relative flex w-[756px] max-w-full flex-col items-center rounded-[15px] bg-white px-[30px] pb-[75px] pt-[70px] text-center shadow-[5px_5px_25px_rgba(0,0,0,0.1)] outline-none"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-[20px] top-[20px] size-[26px] cursor-pointer transition-opacity hover:opacity-70"
        >
          <DeleteIcon />
        </button>

        <h2
          id="applicant-not-found-title"
          className="m-0 font-inter text-[20px] font-normal leading-[1.4] text-[#262626]"
        >
          {title}
        </h2>

        <p
          id="applicant-not-found-message"
          className="m-0 mt-[40px] font-inter text-[15px] leading-[1.4] text-[#A5A5A5]"
        >
          {message}
        </p>

        <SecondaryButton onClick={onReturn ?? onClose} className="mt-[45px]">
          Return
        </SecondaryButton>
      </div>
    </div>
  );
}