"use client";

import Image from "next/image";
import { useAutofillProfile } from "@/hooks/useAutofillProfile";
import WandIcon from "@/components/icons/WandIcon";

export default function AutofillPromptCard({
  onClick,
}: {
  onClick: () => void;
}) {
  const { displayName, businessName, avatarUrl } = useAutofillProfile();
  const name = businessName || displayName;

  return (
    <div className="hidden md:flex items-center justify-between gap-[16px] bg-white rounded-[14px] px-[20px] py-[14px]">
      <div className="flex items-center gap-[12px] min-w-0">
        {avatarUrl ? (
          <Image
            src={avatarUrl}
            alt="Your avatar"
            width={36}
            height={36}
            className="rounded-full object-cover shrink-0"
          />
        ) : (
          <div className="w-[36px] h-[36px] rounded-full bg-[#E9E9E9] shrink-0" />
        )}
        <span className="text-[14px] text-[#262626] truncate">
          {name}
        </span>
      </div>

      <button
        type="button"
        onClick={onClick}
        className="flex items-center gap-[6px] h-[34px] px-[16px] rounded-full bg-[#262626] text-[13px] text-white hover:opacity-80 shrink-0"
      >
        Autofill
        <WandIcon className="size-[13px] shrink-0" />
      </button>
    </div>
  );
}
