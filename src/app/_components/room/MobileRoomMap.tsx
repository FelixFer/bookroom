'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import Image from 'next/image'
import { ROOM_HOTSPOTS, type HotspotDef, type HotspotId } from './hotspots'

const IMG_W = 1672
const IMG_H = 941
const MINIMAP_W = 78
const MINIMAP_H = Math.round(MINIMAP_W * (IMG_H / IMG_W))
const SWIPE_VELOCITY_THRESHOLD = 0.3

const ZONE_CENTERS = { left: 0.15, center: 0.50, right: 0.85 } as const
type Zone = keyof typeof ZONE_CENTERS
const ZONE_ORDER: Zone[] = ['left', 'center', 'right']

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function resolveStageWidth(measured: number): number {
  if (measured > 0) return measured
  return typeof window !== 'undefined' ? window.innerHeight * (IMG_W / IMG_H) : IMG_W
}

function zoneToOffset(zone: Zone, stageWidth: number): number {
  const imgW = resolveStageWidth(stageWidth)
  const vpW = typeof window !== 'undefined' ? window.innerWidth : 375
  const maxPan = Math.max(0, imgW - vpW)
  const raw = -(ZONE_CENTERS[zone] * imgW) + vpW / 2
  return clamp(raw, -maxPan, 0)
}

type DragState = {
  startX: number;
  startOffset: number;
  lastX: number;
  lastTime: number;
  velocity: number;
  hasMoved: boolean;
}

type HotspotProps = HotspotDef & {
  badge?: string;
  onTap: (id: HotspotId) => void;
  dragRef: React.RefObject<DragState | null>;
}

const MobileHotspot = ({
  id,
  label,
  top,
  left,
  width,
  height,
  badge,
  onTap,
  dragRef,
}: HotspotProps) => (
  <button
    className="room-map__hotspot"
    data-id={id}
    aria-label={badge ? `${label} (${badge})` : label}
    style={{
      top: `${top}%`,
      left: `${left}%`,
      width: `${width}%`,
      height: `${height}%`,
    }}
    onTouchEnd={(e) => {
      if (!dragRef.current?.hasMoved) {
        e.preventDefault()
        e.stopPropagation()
        onTap(id)
      }
    }}
    onClick={() => {
      onTap(id)
    }}
  >
    <span className="room-map__hotspot-pip" aria-hidden="true" />
    {badge && <span className="room-hotspot__badge" aria-hidden="true">{badge}</span>}
    <span className="room-map__hotspot-label">{label}</span>
  </button>
)

const MobileMapMinimap = ({
  offset,
  stageWidth,
  onPickZone,
}: {
  offset: number;
  stageWidth: number;
  onPickZone: (zone: Zone) => void;
}) => {
  const imgW = resolveStageWidth(stageWidth)
  const vpW = typeof window !== 'undefined' ? window.innerWidth : 375
  const rectW = Math.min(100, (vpW / imgW) * 100)
  const rectLeft = clamp((-offset / imgW) * 100, 0, Math.max(0, 100 - rectW))

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const frac = (e.clientX - rect.left) / rect.width
    if (frac < 0.33) onPickZone('left')
    else if (frac > 0.67) onPickZone('right')
    else onPickZone('center')
  }

  return (
    <button
      type="button"
      className="room-map__minimap"
      style={{ height: MINIMAP_H }}
      onClick={handleClick}
      aria-label="Room minimap — tap to jump to left, center, or right"
    >
      <Image
        className="room-map__minimap-img"
        src="/room-day.png"
        alt=""
        fill
        sizes="78px"
        unoptimized
      />
      <Image
        className="room-map__minimap-img room-map__minimap-img--night"
        src="/room-night.png"
        alt=""
        fill
        sizes="78px"
        unoptimized
      />
      <div
        className="room-map__minimap-rect"
        style={{ width: `${rectW}%`, left: `${rectLeft}%` }}
      />
    </button>
  )
}

type Props = {
  badges?: Partial<Record<HotspotId, string>>;
  onHotspot: (id: HotspotId) => void;
}

export const MobileRoomMap = ({ badges, onHotspot }: Props) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const drag = useRef<DragState | null>(null)

  const [offset, setOffset] = useState(0)
  const [isAnimating, setIsAnimating] = useState(false)
  const [activeZone, setActiveZone] = useState<Zone>('center')
  const [stageWidth, setStageWidth] = useState(0)
  const [showLabels, setShowLabels] = useState(false)

  const snapToZone = useCallback((zone: Zone) => {
    const measured = stageRef.current?.offsetWidth ?? 0
    setActiveZone(zone)
    setIsAnimating(true)
    setOffset(zoneToOffset(zone, measured))
    window.setTimeout(() => setIsAnimating(false), 320)
  }, [])

  useEffect(() => {
    const measured = stageRef.current?.offsetWidth ?? 0
    setStageWidth(measured)
    setOffset(zoneToOffset('center', measured))
  }, [])

  useEffect(() => {
    const handleResize = () => {
      const measured = stageRef.current?.offsetWidth ?? 0
      setStageWidth(measured)
      setOffset(zoneToOffset(activeZone, measured))
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [activeZone])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const handler = (e: TouchEvent) => {
      if (drag.current) e.preventDefault()
    }
    el.addEventListener('touchmove', handler, { passive: false })
    return () => el.removeEventListener('touchmove', handler)
  }, [])

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0]
    drag.current = {
      startX: touch.clientX,
      startOffset: offset,
      lastX: touch.clientX,
      lastTime: e.timeStamp,
      velocity: 0,
      hasMoved: false,
    }
    setIsAnimating(false)
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!drag.current) return
    const touch = e.touches[0]
    const dx = touch.clientX - drag.current.startX

    if (Math.abs(dx) > 8) drag.current.hasMoved = true

    const imgW = resolveStageWidth(stageRef.current?.offsetWidth ?? stageWidth)
    const maxPan = Math.max(0, imgW - window.innerWidth)
    const clamped = clamp(drag.current.startOffset + dx, -maxPan, 0)

    const dt = e.timeStamp - drag.current.lastTime
    if (dt > 0) {
      drag.current.velocity = (touch.clientX - drag.current.lastX) / dt
    }
    drag.current.lastX = touch.clientX
    drag.current.lastTime = e.timeStamp

    setOffset(clamped)
  }

  const handleTouchEnd = () => {
    if (!drag.current) return
    const { velocity } = drag.current
    drag.current = null

    const imgW = resolveStageWidth(stageRef.current?.offsetWidth ?? stageWidth)
    const vpW = window.innerWidth
    const currentCenterFraction = (-offset + vpW / 2) / imgW

    let targetZone: Zone

    if (Math.abs(velocity) >= SWIPE_VELOCITY_THRESHOLD) {
      const currentIdx = ZONE_ORDER.indexOf(activeZone)
      targetZone =
        velocity > 0
          ? ZONE_ORDER[Math.max(0, currentIdx - 1)]
          : ZONE_ORDER[Math.min(ZONE_ORDER.length - 1, currentIdx + 1)]
    } else {
      targetZone = ZONE_ORDER.reduce((best, z) =>
        Math.abs(ZONE_CENTERS[z] - currentCenterFraction) <
          Math.abs(ZONE_CENTERS[best] - currentCenterFraction)
          ? z
          : best,
      )
    }

    snapToZone(targetZone)
  }

  const goLeft = () => {
    const idx = ZONE_ORDER.indexOf(activeZone)
    if (idx > 0) snapToZone(ZONE_ORDER[idx - 1])
  }
  const goRight = () => {
    const idx = ZONE_ORDER.indexOf(activeZone)
    if (idx < ZONE_ORDER.length - 1) snapToZone(ZONE_ORDER[idx + 1])
  }
  const goCenter = () => snapToZone('center')

  return (
    <div
      className={`room-map${showLabels ? ' room-map--show-labels' : ''}`}
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <div
        ref={stageRef}
        className={`room-map__stage${isAnimating ? ' room-map__stage--animating' : ''}`}
        style={{ transform: `translateX(${offset}px)` }}
      >
        <Image
          className="room-map__image"
          src="/room-day.png"
          alt="Cozy pixel-art room in daylight"
          fill
          sizes="100vw"
          draggable={false}
          unoptimized
          priority
        />
        <Image
          className="room-map__image room-map__image--night"
          src="/room-night.png"
          alt="Cozy pixel-art room at night"
          fill
          sizes="100vw"
          draggable={false}
          unoptimized
          priority
        />
        {ROOM_HOTSPOTS.map((h) => (
          <MobileHotspot
            key={h.id}
            {...h}
            badge={badges?.[h.id]}
            onTap={onHotspot}
            dragRef={drag}
          />
        ))}
      </div>

      <button
        type="button"
        className={`room-map__labels-btn${showLabels ? ' room-map__labels-btn--active' : ''}`}
        onClick={() => setShowLabels((prev) => !prev)}
        aria-pressed={showLabels}
        aria-label={showLabels ? 'Hide room labels' : 'Show room labels'}
        title={showLabels ? 'Hide room labels' : 'Show room labels'}
      >
        Aa
      </button>

      <div className="room-map__nav">
        <button
          type="button"
          className="room-map__nav-btn"
          onClick={goLeft}
          disabled={activeZone === 'left'}
          aria-label="Pan to left bookshelf"
        >
          ←
        </button>
        <button
          type="button"
          className="room-map__nav-btn room-map__nav-btn--center"
          onClick={goCenter}
          aria-label="Center view"
        >
          ●
        </button>
        <button
          type="button"
          className="room-map__nav-btn"
          onClick={goRight}
          disabled={activeZone === 'right'}
          aria-label="Pan to collection shelf"
        >
          →
        </button>
      </div>

      <MobileMapMinimap
        offset={offset}
        stageWidth={stageWidth}
        onPickZone={snapToZone}
      />
    </div>
  )
}
