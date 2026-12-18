export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" className="shrink-0">
      <rect width="36" height="36" rx="10" fill="#0665d8" />
      <path d="M8 23.5v-6M14.5 26V11M21 23V15M27.5 19V8" stroke="white" strokeWidth="3.3" strokeLinecap="round"/>
    </svg>
  );
}
