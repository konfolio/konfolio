import {
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";

const inputClass =
  "h-[45px] w-full rounded-[10px] border border-[#D3D3D3] bg-white px-4 text-body-plus text-black outline-none transition-colors placeholder:text-[#D3D3D3] focus:border-black";

/* ---------- Text field ---------- */

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & {
  label: string;
  /** Icon shown inside the input on the right */
  trailing?: ReactNode;
  className?: string;
};

export function TextField({ label, required, trailing, className = "", id, ...props }: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <div className={`flex flex-col gap-2.5 ${className}`}>
      <label htmlFor={inputId} className="text-body-plus text-black">
        {label}
        {required && (
          <span aria-hidden className="ml-1.5 text-[#999999]">
            *
          </span>
        )}
      </label>
      <div className="relative">
        <input
          id={inputId}
          required={required}
          className={`${inputClass} ${trailing ? "pr-11" : ""}`}
          {...props}
        />
        {trailing && (
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#999999]">
            {trailing}
          </span>
        )}
      </div>
    </div>
  );
}

/* ---------- Tabs ---------- */

type TabsProps<T extends string> = {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; disabled?: boolean }[];
  label: string;
};

export function PaymentTabs<T extends string>({ value, onChange, options, label }: TabsProps<T>) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-2.5">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={opt.disabled}
            onClick={() => onChange(opt.value)}
            className={`h-[50px] flex-1 rounded-[10px] text-body-plus transition-colors disabled:cursor-not-allowed disabled:bg-[#F7F7F7] disabled:text-[#D3D3D3] ${
              active ? "bg-[#262626] text-white" : "bg-[#F7F7F7] text-black hover:bg-[#EDEDED]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Image drop zone ---------- */

type ImageDropZoneProps = {
  id: string;
  file: File | null;
  onChange: (file: File | null) => void;
};

export function ImageDropZone({ id, file, onChange }: ImageDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f && f.type.startsWith("image/")) onChange(f);
  };

  const clear = () => {
    onChange(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className="flex flex-col gap-2.5">
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          pick(e.dataTransfer.files);
        }}
        className={`flex h-[180px] cursor-pointer flex-col items-center justify-center gap-2.5 rounded-[15px] border p-4 text-center transition-colors ${
          dragging ? "border-black bg-[#F7F7F7]" : "border-[#D3D3D3] hover:bg-[#FAFAFA]"
        }`}
      >
        {preview ? (
          <img
            src={preview}
            alt="Proof of payment preview"
            className="max-h-full rounded-[10px] object-contain"
          />
        ) : (
          <>
            <ImageIcon className="size-9 text-[#999999]" />
            <p className="text-body text-[#999999]">
              Drop image here or
              <br />
              click to open files
            </p>
          </>
        )}
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => pick(e.target.files)}
        />
      </label>

      {file && (
        <div className="flex items-center justify-between gap-4 text-body text-black">
          <span className="truncate">{file.name}</span>
          <button type="button" onClick={clear} className="shrink-0 underline">
            Remove
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- Icons ---------- */

export function CalendarIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.25" className={className} aria-hidden>
      <rect x="3" y="4.5" width="14" height="12" rx="1.5" />
      <path d="M3 8h14M7 3v3M13 3v3" strokeLinecap="round" />
    </svg>
  );
}

function ImageIcon({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="currentColor" className={className} aria-hidden>
      <path d="M2 2h32v32H2z" />
      <circle cx="25" cy="11" r="3" fill="white" />
      <path d="M5 30l9-11 6 7 4-4 7 8z" fill="white" />
    </svg>
  );
}