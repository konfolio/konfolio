import { feeInfo } from "@/lib/checkout";
import { InfoPopover } from "@/components/popover/InfoPopover";
import InfoIcon from "@/components/icons/InfoIcon";

type FeeInfoPopoverProps = {
  iconClassName?: string;
  label?: string;
};

export function FeeInfoPopover({
  iconClassName = "size-5",
  label = "Fee details",
}: FeeInfoPopoverProps) {
  return (
    <InfoPopover label={label} trigger={<InfoIcon className={iconClassName} />}>
      <ul className="flex flex-col gap-3">
        {feeInfo.map((fee) => (
          <li key={fee.id} className="flex flex-col">
            <p className="text-[15px] font-semibold leading-tight text-black">{fee.rate}</p>
            <p className="text-[13px] leading-tight text-[#999999]">{fee.label}</p>
          </li>
        ))}
      </ul>
    </InfoPopover>
  );
}