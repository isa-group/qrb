/**
 * SCORETech's mark: a diamond inside two interlocking rounded diamonds, drawn as an outline in the
 * current text color (the source logo is a white line drawing). The stroke does not scale, so it
 * stays legible at button size.
 */
export function ScoretechMark({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-8 -33 606 606"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinejoin="round"
      aria-hidden
    >
      <path
        vectorEffect="non-scaling-stroke"
        d="M294.85 29.35A85 85 0 0 0 174.65 29.35L54 150.5A169 169 0 0 0 54 388.5L174.65 509.65A85 85 0 0 0 294.85 509.65L535 269.5Z"
      />
      <path
        vectorEffect="non-scaling-stroke"
        d="M295.15 29.35A85 85 0 0 1 415.35 29.35L536 150.5A169 169 0 0 1 536 388.5L415.35 509.65A85 85 0 0 1 295.15 509.65L55 269.5Z"
      />
    </svg>
  );
}
