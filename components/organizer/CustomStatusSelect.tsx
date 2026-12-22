"use client";

import { useMemo } from "react";
import StatusSelect, { customStatusPresets, defaultStatusKey, useStatusOptions } from "@/components/organizer/StatusSelect";

/** Status-style select for an added column, with its own labels; empty until one is picked */
export default function CustomStatusSelect({
    formId,
    optionsId,
    presets,
    value,
    onChange,
    disabled,
    ariaLabel,
    className,
}: {
    formId: string;
    optionsId: string;
    /** Options typed into older dropdown columns */
    presets?: string[];
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
    ariaLabel?: string;
    className?: string;
}) {
    const presetsKey = JSON.stringify(presets ?? []);
    const defaults = useMemo(() => customStatusPresets(JSON.parse(presetsKey)), [presetsKey]);
    const [options, saveOptions] = useStatusOptions(`${formId}_${optionsId}`, defaults);

    return (
        <StatusSelect
            value={value || defaultStatusKey(options, defaults)}
            options={options}
            onSaveOptions={saveOptions}
            onChange={onChange}
            disabled={disabled}
            ariaLabel={ariaLabel}
            className={className}
        />
    );
}