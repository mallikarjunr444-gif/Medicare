'use client'

import { useEffect } from 'react'

// The root layout hardcodes lang="en"; set the real page language once mounted.
export function SetDocumentLang({ lang }: { lang: string }) {
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  return null
}
