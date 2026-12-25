/**
 * The Aperture mark, drawn inline so it takes the colour around it. The words
 * beside it name the product, so it says nothing of its own.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className}>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 8.5V5.5A2.5 2.5 0 0 1 5.5 3H8.5" />
        <path d="M15.5 3H18.5A2.5 2.5 0 0 1 21 5.5V8.5" />
        <path d="M21 15.5V18.5A2.5 2.5 0 0 1 18.5 21H15.5" />
        <path d="M8.5 21H5.5A2.5 2.5 0 0 1 3 18.5V15.5" />
        <path d="M7.5 14.5L10.5 11.5L13 14L16.5 9.5" />
      </g>
      <circle cx="16.5" cy="9.5" r="1.6" fill="currentColor" />
    </svg>
  );
}
