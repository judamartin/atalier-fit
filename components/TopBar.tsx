const LINKS = [
  ["#studio", "Studio"],
  ["#recent", "Recent Looks"],
  ["#workflow", "Workflow"],
];

export function TopBar({ onReset }: { onReset: () => void }) {
  return (
    <header className="border-b border-ink">
      <div className="grid grid-cols-[1fr_auto] items-center gap-y-4 px-5 py-4 md:h-20 md:grid-cols-[1fr_auto_1fr] md:px-10 md:py-0">
        <a href="#studio" className="text-2xl font-semibold tracking-[0.04em] whitespace-nowrap uppercase md:text-[1.75rem]">
          Atelier Fit
        </a>
        <nav aria-label="Main" className="order-last col-span-2 flex gap-6 md:order-none md:col-span-1 md:gap-8">
          {LINKS.map(([href, label]) => (
            <a key={href} href={href} className="caps text-sm whitespace-nowrap underline-offset-8 hover:underline">
              {label}
            </a>
          ))}
        </nav>
        <button type="button" onClick={onReset} className="caps justify-self-end text-sm whitespace-nowrap underline-offset-8 hover:underline">
          Reset Studio
        </button>
      </div>
    </header>
  );
}
