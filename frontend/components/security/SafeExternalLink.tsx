'use client'

import React, { useState } from 'react'
import { apiClient } from '@/lib/api'

interface SafeExternalLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string
  children: React.ReactNode
}

export function SafeExternalLink({ href, children, onClick, ...props }: Readonly<SafeExternalLinkProps>) {
  const [warning, setWarning] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const handleClick = async (event: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (event.defaultPrevented) return
    event.preventDefault()
    const u = new URL(href, window.location.origin)
    if (u.protocol !== 'https:' && u.protocol !== 'http:' && u.protocol !== 'mailto:' && u.protocol !== 'tel:') return
    if (u.origin === window.location.origin) {
      window.location.href = u.toString()
      return
    }
    setPending(true)
    try {
      const { data } = await apiClient.post('/api/v1/security/scan', {
        url: u.toString(), external_consent: true,
      })
      if (data.status === 'malicious') {
        setWarning('Blocked: this link is reported malicious or confirmed unsafe. Do not open it.')
        return
      }
      if (data.status === 'suspicious') {
        setWarning('Warning: this link has suspicious characteristics. Verify the destination before continuing.')
        const continueLink = window.confirm(`${data.message}\n\nOpen this external link anyway?`)
        if (!continueLink) return
      }
      window.open(u.toString(), '_blank', 'noopener,noreferrer')
    } catch {
      setWarning('The safety check could not run. The link was not opened.')
    } finally {
      setPending(false)
    }
  }

  return (
    <span className="inline">
      <a
        {...props}
        href={href}
        onClick={handleClick}
        aria-busy={pending}
        aria-disabled={pending || undefined}
      >
        {pending ? 'Checking link…' : children}
      </a>
      {warning && <span className="mt-1 block text-xs font-semibold text-red-700" role="alert">{warning}</span>}
    </span>
  )
}
