'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useTheme } from '../ThemeContext'
import { ROOM_HOTSPOTS, type HotspotId } from './hotspots'
import { RoomHotspot } from './RoomHotspot'
import { RoomDrawer } from './RoomDrawer'
import { RoomModal } from './RoomModal'
import { MobileRoomMap } from './MobileRoomMap'
import { formatClock, useSanctuary } from './SanctuaryContext'
import { RelaxOverlay } from './panels/RelaxOverlay'
import { StatsPanel } from './panels/StatsPanel'
import { CatPanel } from './panels/CatPanel'
import { ReadingTablePanel } from './panels/ReadingTablePanel'
import { SessionPanel } from './panels/SessionPanel'
import { RadioPanel } from './panels/RadioPanel'
import { DiscoverPanel } from './panels/DiscoverPanel'
import { NotebookPanel } from './panels/NotebookPanel'
import { TrashPanel } from './panels/TrashPanel'
import { AddBookPanel } from './panels/AddBookPanel'
import { WhisperLanternPanel } from './panels/WhisperLanternPanel'

const MODAL_HOTSPOTS = new Set<HotspotId>(['statspaper', 'cat', 'bookshelf-left'])
const DRAWER_HOTSPOTS = new Set<HotspotId>([
  'reading-table',
  'mug',
  'radio',
  'globe',
  'notebook',
  'trash',
  'lantern',
])

const MODAL_TITLES: Record<string, string> = {
  statspaper: '📊 Reading Stats',
  cat: '🐱 Surprise Me',
  'bookshelf-left': '📚 Add Book',
}

const DRAWER_TITLES: Record<string, string> = {
  'reading-table': '📖 Reading Table',
  mug: '🍵 Brew & Read',
  radio: '🎧 Room Ambience',
  globe: '🔍 Discover Books',
  notebook: '📋 My Notes',
  trash: '🍃 Abandoned Corner',
  lantern: '🏮 Whisper Lantern',
}

export const RoomScene = () => {
  const [activeDrawer, setActiveDrawer] = useState<HotspotId | null>(null)
  const [activeModal, setActiveModal] = useState<HotspotId | null>(null)
  const [relaxOpen, setRelaxOpen] = useState(false)

  const router = useRouter()
  const { toggleTheme } = useTheme()
  const {
    audioPlaying,
    sessionStatus,
    sessionMode,
    targetMinutes,
    elapsedSeconds,
  } = useSanctuary()

  useEffect(() => {
    const onOpenRelax = () => {
      setActiveDrawer(null)
      setActiveModal(null)
      setRelaxOpen(true)
    }
    const onOpenSessionDrawer = () => {
      setRelaxOpen(false)
      setActiveModal(null)
      setActiveDrawer('mug')
    }
    window.addEventListener('open-relax', onOpenRelax)
    window.addEventListener('open-session-drawer', onOpenSessionDrawer)
    return () => {
      window.removeEventListener('open-relax', onOpenRelax)
      window.removeEventListener('open-session-drawer', onOpenSessionDrawer)
    }
  }, [])

  const isMobile = useSyncExternalStore(
    (callback) => {
      const mq = window.matchMedia('(max-width: 767px)')
      mq.addEventListener('change', callback)
      return () => mq.removeEventListener('change', callback)
    },
    () => window.matchMedia('(max-width: 767px)').matches,
    () => false,
  )

  const handleHotspot = (id: string) => {
    const hid = id as HotspotId
    if (hid === 'bookshelf-right') {
      router.push('/collection')
      return
    }
    if (hid === 'window') {
      setRelaxOpen(true)
      return
    }
    if (hid === 'lamp') {
      toggleTheme()
      return
    }
    if (MODAL_HOTSPOTS.has(hid)) {
      setActiveModal(hid)
      return
    }
    if (DRAWER_HOTSPOTS.has(hid)) {
      setActiveDrawer(hid)
    }
  }

  const clockSeconds =
    sessionMode === 'timer' ? Math.max(0, targetMinutes * 60 - elapsedSeconds) : elapsedSeconds

  const badges: Partial<Record<HotspotId, string>> = {
    ...(audioPlaying ? { radio: '♪' } : {}),
    ...(sessionStatus === 'running' || sessionStatus === 'paused'
      ? { mug: formatClock(clockSeconds) }
      : sessionStatus === 'checkin'
        ? { mug: '✓' }
        : {}),
  }

  const sharedOverlays = (
    <>
      <RelaxOverlay open={relaxOpen} onClose={() => setRelaxOpen(false)} />
      <RoomModal
        open={activeModal !== null}
        title={MODAL_TITLES[activeModal ?? ''] ?? ''}
        onClose={() => setActiveModal(null)}
      >
        {activeModal === 'statspaper' && <StatsPanel />}
        {activeModal === 'cat' && <CatPanel />}
        {activeModal === 'bookshelf-left' && <AddBookPanel onClose={() => setActiveModal(null)} />}
      </RoomModal>
      <RoomDrawer
        open={activeDrawer !== null}
        title={DRAWER_TITLES[activeDrawer ?? ''] ?? ''}
        onClose={() => setActiveDrawer(null)}
      >
        {activeDrawer === 'reading-table' && <ReadingTablePanel />}
        {activeDrawer === 'mug' && <SessionPanel />}
        {activeDrawer === 'radio' && <RadioPanel />}
        {activeDrawer === 'globe' && <DiscoverPanel />}
        {activeDrawer === 'notebook' && <NotebookPanel />}
        {activeDrawer === 'trash' && <TrashPanel />}
        {activeDrawer === 'lantern' && <WhisperLanternPanel />}
      </RoomDrawer>
    </>
  )

  if (isMobile) {
    return (
      <>
        <MobileRoomMap badges={badges} onHotspot={handleHotspot} />
        {sharedOverlays}
      </>
    )
  }

  return (
    <>
      <div className="room-container">
        <div className="room-inner">
          <Image
            className="room-bg"
            src="/room-day.png"
            alt="Cozy pixel-art room in daylight"
            fill
            sizes="100vw"
            draggable={false}
            unoptimized
            priority
          />
          <Image
            className="room-bg room-bg--night"
            src="/room-night.png"
            alt="Cozy pixel-art room at night"
            fill
            sizes="100vw"
            draggable={false}
            unoptimized
            priority
          />
          {ROOM_HOTSPOTS.map((h) => (
            <RoomHotspot
              key={h.id}
              {...h}
              badge={badges[h.id]}
              onClick={handleHotspot}
            />
          ))}
        </div>
      </div>
      {sharedOverlays}
    </>
  )
}
