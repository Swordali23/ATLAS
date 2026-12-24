/** Trois courbes de niveau : le sommet, la pente, la plaine. */
export const Logo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden>
    <rect width="32" height="32" rx="8" fill="#0d5c60" />
    <path d="M6 20.5c-.6-5 2.6-7.4 5.2-10.4C13.8 7 18.6 5.4 22 8.200c3.700 3 4.900 7.400 3.700 11.600-1.200 4.100-5 6.200-9.700 6.200-5 0-9.500-1.300-10-5.500z" fill="none" stroke="#a8dcd9" strokeWidth="1.800" />
    <path d="M10.500 19.400c-.300-3 1.700-4.600 3.500-6.500 1.900-2 5-2.400 6.900-.500 1.800 1.800 2.200 4.300 1.300 6.600-.900 2.400-3 3.500-5.800 3.500-3 0-5.700-.500-5.900-3.100z" fill="none" stroke="#62c4bf" strokeWidth="1.800" />
    <circle cx="16.800" cy="17" r="2.300" fill="#e6b04c" />
  </svg>
);
