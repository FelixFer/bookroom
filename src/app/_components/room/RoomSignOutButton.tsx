'use client'

import { signOut } from 'next-auth/react'
import { DarkModeToggle } from './DarkModeToggle'
import { BookMarkTrigger } from './BookmarkTrigger'
import { usePathname } from 'next/navigation'
import { useSanctuary } from './SanctuaryContext'
import { ambientAudio, DEFAULT_AMBIENT_MIX } from '@/lib/ambient-audio'

type Props = { userName: string }

export const RoomSignOutButton = ({ userName }: Props) => {
  const initial = userName.trim().charAt(0).toUpperCase() || '?'
  const path = usePathname()
  const isCollection = path === '/collection'
  const { audioPlaying, toggleAudio, clearSessionStorage, resetSession } = useSanctuary()

  const handleSignOut = () => {
    clearSessionStorage()
    resetSession()
    if (audioPlaying) toggleAudio()
    ambientAudio.apply(false, DEFAULT_AMBIENT_MIX).catch(() => {})
    signOut({ callbackUrl: '/' })
  }

  return (
    <div className="room-signout-group">
      {isCollection && <BookMarkTrigger classname="bookmark--in-group" />}
      <DarkModeToggle />
      <button
        className="room-signout"
        onClick={handleSignOut}
        aria-label="Sign out"
      >
        <span className="room-signout__avatar">{initial}</span>
        <span className="room-signout__name" title={userName || undefined}>{userName || 'Sign out'}</span>
        <span aria-hidden="true">⏻</span>
      </button>
    </div>
  )
}
