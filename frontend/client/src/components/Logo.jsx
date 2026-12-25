/** Brand mark: code brackets with a lightning bolt, on the brand gradient. Same artwork as public/favicon.svg. */
export function LogoMark({ size = 28, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="cb-logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34d399" />
          <stop offset="1" stopColor="#0ea5e9" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#cb-logo-g)" />
      <path d="M11.5 10 6 16l5.5 6M20.5 10 26 16l-5.5 6" fill="none" stroke="#06261c" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m17.5 8.5-4 7h4l-3 8" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Logo({ size = 28, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-semibold tracking-tight ${className}`}>
      <LogoMark size={size} />
      <span className="text-[15px]">
        Code<span className="text-brand-300">Battle</span>
      </span>
    </span>
  );
}
