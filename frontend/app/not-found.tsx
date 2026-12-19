import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Page not found · MediCare' }

export default function NotFound() {
  return (
    <main id="main-content" className="mx-auto min-h-[100dvh] max-w-[720px] px-5 py-24 text-[#1d1d1f]">
      <h1 className="text-[34px] font-semibold leading-[1.3] sm:text-[44px]">Page not found</h1>
      <p className="mt-5 text-[19px] leading-[1.7] text-[#6e6e73]">This address does not exist on MediCare.</p>
      <Link href="/" className="mt-8 inline-flex min-h-11 items-center rounded-full bg-[#0071e3] px-6 text-white">Go to MediCare</Link>
    </main>
  )
}
