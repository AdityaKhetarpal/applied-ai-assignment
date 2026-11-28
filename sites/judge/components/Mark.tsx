// The mark: a small meter with its needle off-centre, the way a biased judge leans.
export default function Mark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <rect x="0.5" y="0.5" width="27" height="27" rx="7" fill="#111111" />
      <path d="M6.5 19.5a7.5 7.5 0 0 1 15 0" fill="none" stroke="#f2f2ef" strokeWidth="2" strokeLinecap="round" />
      <path d="M14 19.5 19.2 12.6" stroke="#ff5a1f" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="14" cy="19.5" r="2" fill="#f2f2ef" />
    </svg>
  );
}
