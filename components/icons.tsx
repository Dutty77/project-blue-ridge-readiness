export function PantryCan({ className = "h-16 w-16" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 80 80" aria-hidden="true">
      <ellipse cx="40" cy="16" rx="22" ry="8" fill="#e2b43a" stroke="#1b2437" strokeWidth="3" />
      <path d="M18 16v40c0 6 10 12 22 12s22-6 22-12V16" fill="#fffdf8" stroke="#1b2437" strokeWidth="3" />
      <path d="M24 34h32M24 48h32" stroke="#1b2437" strokeWidth="2" />
      <text x="40" y="44" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1b2437">
        PREP
      </text>
      <path d="M52 8c6-8 16-6 16 2 0 6-8 8-10 14" fill="none" stroke="#e2b43a" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function Lantern({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M22 4h4v4h-4V4Z" fill="currentColor" />
      <path d="M16 10h16l2 4v16c0 4-4 8-10 8s-10-4-10-8V14l2-4Z" fill="currentColor" />
      <path d="M20 16h8v10h-8V16Z" fill="#f6e7b2" />
      <path d="M18 40h12v3H18v-3Z" fill="currentColor" />
    </svg>
  );
}
