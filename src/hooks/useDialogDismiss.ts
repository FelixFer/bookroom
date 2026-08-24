'use client'

import { useEffect, useRef } from 'react'

export const useEscapeClose = (open: boolean, onClose: () => void) => {
  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])
}

export const useDialogDismiss = (open: boolean, onClose: () => void) => {
  const closeRef = useRef<HTMLButtonElement>(null)
  const returnRef = useRef<HTMLElement | null>(null)

  useEscapeClose(open, onClose)

  useEffect(() => {
    if (!open) return
    returnRef.current = document.activeElement as HTMLElement
    closeRef.current?.focus()
    return () => {
      returnRef.current?.focus()
    }
  }, [open])

  return closeRef
}
