type Props = {
  className?: string
  title?: string
}

export default function ThumbsUpIcon({ className = "", title }: Props) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 17 17"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : "presentation"}
    >
      {title ? <title>{title}</title> : null}
      <path
        d="M2.125 6.90625H5.3125V13.8125H2.125C1.9841 13.8125 1.84898 13.7565 1.74935 13.6569C1.64972 13.5573 1.59375 13.4221 1.59375 13.2812V7.4375C1.59375 7.2966 1.64972 7.16148 1.74935 7.06185C1.84898 6.96222 1.9841 6.90625 2.125 6.90625Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5.3125 6.90625L7.96875 1.59375C8.53234 1.59375 9.07284 1.81763 9.47135 2.21615C9.86987 2.61466 10.0938 3.15516 10.0938 3.71875V5.3125H14.3438C14.4945 5.31254 14.6435 5.34465 14.7808 5.40669C14.9182 5.46873 15.0408 5.55928 15.1404 5.67233C15.2401 5.78539 15.3146 5.91835 15.3589 6.0624C15.4033 6.20644 15.4165 6.35828 15.3976 6.50781L14.6007 12.8828C14.5684 13.1395 14.4435 13.3756 14.2495 13.5468C14.0554 13.7179 13.8056 13.8124 13.5469 13.8125H5.3125"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}