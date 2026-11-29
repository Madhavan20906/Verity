import Link from "next/link";

/** The brand mark: a proofreader’s insertion caret in editor’s red, set against the wordmark. */
export function Wordmark({ size = "lg" }: { size?: "lg" | "sm" }) {
  const big = size === "lg";
  return (
    <span className="inline-flex items-end gap-[3px] text-ink">
      <span className={`font-display font-medium leading-none tracking-[-0.03em] ${big ? "text-[1.9rem]" : "text-[1.45rem]"}`} style={{ fontVariationSettings: '"SOFT" 50, "WONK" 0, "opsz" 72' }}>
        Verity
      </span>
      <svg width={big ? 15 : 12} height={big ? 15 : 12} viewBox="0 0 20 20" className="mb-[-2px] text-accent" aria-hidden="true">
        <path d="M3.4 17.2c2.5-4.1 4.5-7.8 6.7-12 2.1 4.1 4 7.9 6.6 11.7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

const NAV = [
  { href: "/#how", label: "How it works" },
  { href: "/eval", label: "Evaluation" },
  { href: "/about", label: "Responsible AI" },
  { href: "https://github.com/Madhavan20906/Verity", label: "GitHub", external: true },
];

export function Masthead({ children, dateline = true }: { children?: React.ReactNode; dateline?: boolean }) {
  return (
    <header className="no-print relative z-20">
      <div className="wrap flex flex-wrap items-end justify-between gap-x-8 gap-y-3 pb-3 pt-5">
        <div className="flex items-end gap-5">
          <Link href="/" aria-label="Verity — home" className="rounded-sm"><Wordmark /></Link>
          {dateline && (
            <p className="mb-1 hidden font-serif text-sm italic text-graphite lg:block">Citation verification for essays and papers</p>
          )}
        </div>
        {children ?? (
          <nav aria-label="Main">
            <ul className="smallcaps flex flex-wrap gap-x-5 gap-y-1 text-ink">
              {NAV.map((n) => (
                <li key={n.href}>
                  {n.external ? (
                    <a href={n.href} target="_blank" rel="noopener noreferrer" className="hover:text-accent">{n.label}<span className="sr-only"> (opens in a new tab)</span></a>
                  ) : (
                    <Link href={n.href} className="hover:text-accent">{n.label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
      <div className="wrap"><div className="double-rule" /></div>
    </header>
  );
}
