'use client'

import { useEffect, useState } from 'react'
import { RoomDrawer } from './RoomDrawer'
import { BookmarkPanel } from './panels/BookmarkPanel'
import { OPEN_BOOKMARKS } from '@/lib/events'

type Props = {
  classname?: string;
};

export const BookMarkTrigger = ({ classname }: Props) => {
  const [animating, setAnimating] = useState(false)
  const [showPanel, setShowPanel] = useState(false)

  useEffect(() => {
    const open = () => setShowPanel(true)
    window.addEventListener(OPEN_BOOKMARKS, open)
    return () => window.removeEventListener(OPEN_BOOKMARKS, open)
  }, [])

  function handleClick() {
    if (animating) return
    setAnimating(true)
    setShowPanel(true)
  }

  return (
    <>
      <button
        className={`bookmark${animating ? ' bookmark--clicked' : ''} ${classname}`}
        onClick={handleClick}
        onAnimationEnd={() => setAnimating(false)}
        aria-label="Open bookmarks"
      />
      <RoomDrawer
        open={showPanel}
        title="Bookmarks"
        onClose={() => setShowPanel(false)}
      >
        <BookmarkPanel isOpen={showPanel} />
      </RoomDrawer>
    </>
  )
}
