import '@fontsource-variable/inter'
// Kannada and Devanagari faces so regional text never falls back to whatever the device has.
import '@fontsource-variable/noto-sans-kannada'
import '@fontsource-variable/noto-sans-devanagari'
import './globals.css'
import type { Metadata, Viewport } from 'next'
import { Toaster } from 'react-hot-toast'
import { QueryProvider } from '@/components/providers/QueryProvider'
import { AuthProvider } from '@/lib/auth/AuthProvider'
import { AccountLinkHandler } from '@/components/auth/AccountLinkHandler'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { LANGUAGE_ALTERNATES } from '@/components/site/LanguageLanding'

// Font variables with standard fallbacks ensuring offline compilation and robust loading
const FONT_VARS = 'font-sans'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://care.medicuslabs.app'
const SITE_TITLE = 'MediCare — AI Health Guidance in Kannada, Hindi & English'
const SITE_DESCRIPTION =
  'Talk or type your symptoms in Kannada, Hindi or English, share lab reports, and get preliminary ' +
  'health guidance from AI assistants. For adults aged 18 and over. Not a diagnosis.'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#ffffff',
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: '%s · MediCare',
  },
  description: SITE_DESCRIPTION,
  applicationName: 'MediCare',
  alternates: { canonical: '/', languages: LANGUAGE_ALTERNATES },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: 'MediCare',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    locale: 'en_US',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'MediCare — health consultations in your language' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/og.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large' },
  },
}

// Structured data (schema.org SoftwareApplication) — lets search engines show
// a rich result card instead of a bare blue link.
const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'MediCare',
  applicationCategory: 'HealthApplication',
  operatingSystem: 'Web browser on iOS, iPadOS, Android, Windows, macOS, and Linux',
  description: SITE_DESCRIPTION,
  url: SITE_URL,
  softwareHelp: 'https://github.com/mallikarjunr444-gif/Medicare',
  sameAs: ['https://github.com/mallikarjunr444-gif/Medicare'],
  featureList: [
    'Voice and text symptom sharing',
    'Multilingual consultation options',
    'Medical report review',
    'Preliminary triage guidance',
  ],
}

// Anonymous traffic analytics (Umami). Off unless the website id is set at build time.
const UMAMI_ID = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID
const UMAMI_SRC = process.env.NEXT_PUBLIC_UMAMI_SRC || 'https://cloud.umami.is/script.js'

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {UMAMI_ID && <script defer src={UMAMI_SRC} data-website-id={UMAMI_ID} />}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
      </head>
      <body className={`${FONT_VARS} font-sans antialiased`}>
        {/* Refraction filter for the .liquid-glass material (Chromium); other browsers use the blur fallback. */}
        <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
          <filter id="liquid-glass-refract" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.012 0.018" numOctaves="2" seed="7" result="noise" />
            <feGaussianBlur in="noise" stdDeviation="2" result="soft" />
            <feDisplacementMap in="SourceGraphic" in2="soft" scale="14" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
        {/* Skip link — appears only on keyboard focus, lets users bypass the nav */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100]
 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-primary-600 focus:text-white
 focus:shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
        >
          Skip to main content
        </a>
        <QueryProvider>
          <AuthProvider>
            <AccountLinkHandler />
            <ErrorBoundary>
              <div id="app-content">{children}</div>
            </ErrorBoundary>
          </AuthProvider>
          <Toaster
            position="top-center"
            containerStyle={{ top: 76 }}
            toastOptions={{
              className: ' ',
            }}
          />
        </QueryProvider>
      </body>
    </html>
  )
}
