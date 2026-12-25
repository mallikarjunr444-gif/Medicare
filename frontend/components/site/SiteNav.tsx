'use client'

interface SiteNavProps {
  /** Current view id; the matching link is marked as the current page. */
  view: string
  /** Links shown on the home page (anchors on the same page). */
  homeLinks: { href: string; label: string }[]
  /** Links shown inside the app (switch views). */
  appLinks: { id: string; label: string }[]
  onNavigate: (id: string) => void
  onStart: () => void
  /** Account control (sign in / avatar menu), shown beside the main action. */
  account?: React.ReactNode
}

/** A translucent header with a compact, swipeable section menu on smaller screens. */
export function SiteNav({ view, homeLinks, appLinks, onNavigate, onStart, account }: SiteNavProps) {
  const isHome = view === 'home'
  return (
    <header className="sticky top-0 z-50 border-b border-black/[0.08] bg-white/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-12 max-w-[1240px] items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="shrink-0 rounded focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
          aria-label="MediCare home"
        >
          <span className="block text-[21px] font-semibold leading-none tracking-[-0.045em] text-[#1d1d1f]">MediCare</span>
        </button>

        <nav aria-label={isHome ? 'On this page' : 'Sections'} className="hidden items-center gap-1 lg:flex">
          {isHome
            ? [...homeLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="rounded-full px-3 py-1.5 text-[13px] text-[#1d1d1f]/80 transition-colors hover:text-[#1d1d1f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
                >
                  {link.label}
                </a>
              )),
              <button
                key="my-care"
                type="button"
                onClick={() => onNavigate('patient')}
                className="rounded-full px-3 py-1.5 text-[13px] text-[#1d1d1f]/80 transition-colors hover:text-[#1d1d1f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
              >
                My care
              </button>,
              <button
                key="abha"
                type="button"
                onClick={() => onNavigate('abha')}
                className="rounded-full px-3 py-1.5 text-[13px] font-medium text-[#0058b0] transition-colors hover:bg-[#f4f8fe] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
              >
                ABHA Health ID
              </button>]
            : appLinks.map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => onNavigate(link.id)}
                  aria-current={view === link.id ? 'page' : undefined}
                  className={`rounded-full px-3 py-1.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30 ${
                    view === link.id ? 'font-semibold text-[#1d1d1f]' : 'text-[#1d1d1f]/70 hover:text-[#1d1d1f]'
                  }`}
                >
                  {link.label}
                </button>
              ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {account}
          <button
            type="button"
            onClick={onStart}
            aria-label="Talk to a doctor"
            className="inline-flex h-9 shrink-0 items-center rounded-full bg-[#0071e3] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#0077ed] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30 sm:h-8 sm:px-4 sm:text-[13px]"
          >
            <span className="sm:hidden">Talk</span>
            <span className="hidden sm:inline">Talk to a doctor</span>
          </button>
        </div>
      </div>
      <nav
        aria-label={isHome ? 'On this page' : 'App sections'}
        className="scrollbar-none flex gap-1 overflow-x-auto border-t border-black/[0.05] px-3 py-1.5 lg:hidden"
      >
        {isHome ? (
          <>
            {homeLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="inline-flex min-h-9 shrink-0 items-center rounded-full px-3 text-xs font-medium text-[#515154] transition-colors hover:bg-black/[0.04] hover:text-[#1d1d1f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => onNavigate('patient')}
              className="inline-flex min-h-9 shrink-0 items-center rounded-full px-3 text-xs font-medium text-[#515154] transition-colors hover:bg-black/[0.04] hover:text-[#1d1d1f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
            >
              My care
            </button>
            <button
              type="button"
              onClick={() => onNavigate('abha')}
              className="inline-flex min-h-9 shrink-0 items-center rounded-full px-3 text-xs font-semibold text-[#0058b0] transition-colors hover:bg-[#f4f8fe] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30"
            >
              ABHA Health ID
            </button>
          </>
        ) : appLinks.map((link) => (
          <button
            key={link.id}
            type="button"
            onClick={() => onNavigate(link.id)}
            aria-current={view === link.id ? 'page' : undefined}
            className={`inline-flex min-h-9 shrink-0 items-center rounded-full px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0071e3]/30 ${
              view === link.id ? 'bg-[#1d1d1f] font-semibold text-white' : 'font-medium text-[#515154] hover:bg-black/[0.04] hover:text-[#1d1d1f]'
            }`}
          >
            {link.label}
          </button>
        ))}
      </nav>
    </header>
  )
}
