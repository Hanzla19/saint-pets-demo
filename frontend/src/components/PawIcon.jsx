export default function PawIcon({ className = '', ...rest }) {
  return (
    <svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true" className={className} {...rest}>
      <ellipse cx="14" cy="26" rx="6" ry="8" transform="rotate(-18 14 26)" />
      <ellipse cx="26" cy="15" rx="6.5" ry="9" transform="rotate(-6 26 15)" />
      <ellipse cx="38" cy="15" rx="6.5" ry="9" transform="rotate(6 38 15)" />
      <ellipse cx="50" cy="26" rx="6" ry="8" transform="rotate(18 50 26)" />
      <path d="M32 30c-9 0-17 9-17 16 0 6 5 8 10 8 3 0 5-1 7-1s4 1 7 1c5 0 10-2 10-8 0-7-8-16-17-16z" />
    </svg>
  );
}
