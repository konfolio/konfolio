import Link from "next/link"
import type React from "react"

import ArrowRight from "@/components/icons/ArrowRight"
import OpenTabIcon from "@/components/icons/OpenTabIcon"

type CommonProps = {
  children: React.ReactNode
  className?: string
  icon?: "arrow" | "open" | "none"
  ariaLabel?: string
}

type LinkProps = CommonProps & {
  href: string
  onClick?: React.MouseEventHandler<HTMLAnchorElement>
  disabled?: never
}

/** No href: renders a <button> */
type ButtonProps = CommonProps & {
  href?: undefined
  onClick?: React.MouseEventHandler<HTMLButtonElement>
  disabled?: boolean
}

export default function PrimaryButton(props: LinkProps | ButtonProps) {
  const { children, className = "", icon = "arrow", ariaLabel } = props

  const classes = `
    group
    flex items-center justify-center
    gap-[7px]
    h-[39px] min-w-[150px]
    px-[40px] py-[13px]
    rounded-[100px]
    bg-[#262626]
    text-white
    text-[14px] leading-[140%]
    font-normal
    transition-all duration-100 ease-out
    hover:bg-[#262626CC]
    active:bg-[#262626B2]
    disabled:pointer-events-none
    disabled:bg-[#949494]
    whitespace-nowrap
    ${className}
  `

  const content = (
    <>
      <span>{children}</span>

      {icon !== "none" && (
        <span className="flex items-center justify-center">
          {icon === "open" ? (
            <OpenTabIcon className="w-[13px] h-[13px] shrink-0" />
          ) : (
            <ArrowRight />
          )}
        </span>
      )}
    </>
  )

  if (props.href !== undefined) {
    return (
      <Link
        href={props.href}
        onClick={props.onClick}
        aria-label={ariaLabel}
        className={classes}
      >
        {content}
      </Link>
    )
  }

  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      aria-label={ariaLabel}
      className={classes}
    >
      {content}
    </button>
  )
}