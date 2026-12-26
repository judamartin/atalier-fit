const PATHS = {
  plus: "M12 4v16M4 12h16",
  close: "M5 5l14 14M19 5L5 19",
  arrow: "M4 12h16M14 6l6 6-6 6",
  download: "M12 3v13M6 11l6 6 6-6M4 21h16",
  expand: "M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7",
  alert: "M12 3.5L22 20.5H2zM12 10v5M12 17.4v.6",
};

export function Icon({ name, className = "size-5" }: { name: keyof typeof PATHS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden className={`shrink-0 ${className}`}>
      <path d={PATHS[name]} />
    </svg>
  );
}
