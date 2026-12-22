/** Two clips on a timeline with a cut between them: one yours, one made by the AI. */
export const Logo = ({ size = 24 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="8" fill="#1b1c20" />
    <path d="M8 8.5h10.5a2 2 0 0 1 2 2V13H8V8.5Z" fill="#d7f64a" />
    <path d="M11.5 15.5H24V21a2.5 2.5 0 0 1-2.5 2.5h-10v-8Z" fill="#a594ff" />
    <path d="M22.5 6v20" stroke="#ececef" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);
