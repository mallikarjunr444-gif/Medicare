'use client'

import { Fragment, useEffect, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from 'react'

/** Flips to true once the element first scrolls into view. */
function useShown<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShown(true)
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true)
          io.disconnect()
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    io.observe(node)
    return () => io.disconnect()
  }, [])

  return [ref, shown] as const
}

/** Fades a block in once as it scrolls into view. Pure CSS motion, disabled for reduced-motion users. */
export function Reveal({ children, className = '', as: Tag = 'div' }: { children: ReactNode; className?: string; as?: ElementType }) {
  const [ref, shown] = useShown<HTMLElement>()
  return (
    <Tag ref={ref} data-in={shown} className={`reveal ${className}`}>
      {children}
    </Tag>
  )
}

/** Plain text that rises word by word, like Apple's headline entrances. */
export function TextReveal({ children, className = '', as: Tag = 'div' }: { children: string; className?: string; as?: ElementType }) {
  const [ref, shown] = useShown<HTMLElement>()
  return (
    <Tag ref={ref} data-in={shown} className={className}>
      {children.split(' ').map((word, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="word" style={{ '--d': `${i * 70}ms` } as CSSProperties}>{word}</span>
        </Fragment>
      ))}
    </Tag>
  )
}
