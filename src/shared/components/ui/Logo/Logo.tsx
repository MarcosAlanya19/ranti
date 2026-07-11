interface LogoProps {
  size?: number;
  className?: string;
}

// The "exchange loop" mark: two asymmetric open arcs (~200° and ~110° sweeps)
// with arrowheads, both turning the same way — buying and selling as one
// continuous circulation (Quechua "ranti": exchange). The uneven sweep is
// what keeps this from reading as a generic refresh/sync icon.
export function Logo({ size = 24, className }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      role="img"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>Ranti</title>
      <path
        d="M 13.25 19.09 A 7.20 7.20 0 1 1 13.25 4.91"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M 16.13 6.10 A 7.20 7.20 0 0 1 16.13 17.90"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <polygon points="15.09,5.23 11.45,6.32 12.04,2.97" fill="currentColor" />
      <polygon points="14.60,18.97 16.41,15.63 18.36,18.41" fill="currentColor" />
    </svg>
  );
}
