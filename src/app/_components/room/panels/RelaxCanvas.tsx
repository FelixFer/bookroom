'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'

export type RitualBurst = {
  id: number
  kind: 'firefly' | 'lantern' | 'leaf'
}

export type RelaxCanvasProps = {
  isDark: boolean
  showRain: boolean
  showFireflies: boolean
  breathingActive: boolean
  breathPhaseProgress: number
  bursts: RitualBurst[]
}

const W = 418
const H = 235
const FRAME_MS = 72
const HERO_STAR = { x: 224, y: 47 }
const STREETLAMP = { x: 211, y: 174 }
const SMOKESTACKS = [
  { x: 249, y: 109 },
  { x: 254, y: 106 },
  { x: 266, y: 104 },
]
const TWINKLE_STARS = [
  { x: 114, y: 26, phase: 0.2 },
  { x: 162, y: 39, phase: 1.7 },
  { x: 274, y: 22, phase: 3.1 },
  { x: 318, y: 44, phase: 4.5 },
  { x: 194, y: 18, phase: 2.3 },
  { x: 256, y: 63, phase: 5.4 },
]

type RainDrop = {
  x: number
  y: number
  vy: number
  vx: number
  len: number
  near: boolean
  targetY: number
}

type RainSplash = {
  active: boolean
  x: number
  y: number
  age: number
}

type AmbientFirefly = {
  baseX: number
  baseY: number
  ampX: number
  ampY: number
  speed: number
  phase: number
  size: number
}

type SmokePuff = {
  stackIdx: number
  x: number
  y: number
  age: number
  maxAge: number
}

type ActiveBurst = {
  active: boolean
  kind: 'firefly' | 'lantern' | 'leaf'
  age: number
  duration: number
  originX: number
  originY: number
  seed: number
}

type CanvasLiveState = {
  isDark: boolean
  showRain: boolean
  showFireflies: boolean
  breathingActive: boolean
  breathPhaseProgress: number
}

type ParticlePool = {
  rain: RainDrop[]
  splashes: RainSplash[]
  fireflies: AmbientFirefly[]
  smoke: SmokePuff[]
  bursts: ActiveBurst[]
  haloLevel: number
  timeSec: number
}

function subscribeReducedMotion(callback: () => void) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  mq.addEventListener('change', callback)
  return () => mq.removeEventListener('change', callback)
}

function getReducedMotionSnapshot() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function getReducedMotionServerSnapshot() {
  return false
}

function pickRainTargetY(x: number, near: boolean): number {
  if (!near) return H + 12
  if (x >= 209 && x <= 280) {
    return 174 + Math.random() * 58
  }
  if (x >= 52 && x <= 386) {
    return 160 + Math.random() * 19
  }
  return H + 10
}

function createPool(): ParticlePool {
  const rain: RainDrop[] = []
  for (let i = 0; i < 68; i++) {
    const near = i >= 32
    const x = Math.random() * (W + 40)
    rain.push({
      x,
      y: Math.random() * H,
      vy: near ? 128 + Math.random() * 38 : 84 + Math.random() * 26,
      vx: near ? -34 : -22,
      len: near ? 7 : 4,
      near,
      targetY: pickRainTargetY(x, near),
    })
  }

  const splashes: RainSplash[] = []
  for (let i = 0; i < 18; i++) {
    splashes.push({ active: false, x: 0, y: 0, age: 0 })
  }

  const fireflies: AmbientFirefly[] = []
  const zones = [
    [68, 128],
    [104, 152],
    [142, 134],
    [186, 166],
    [224, 184],
    [260, 168],
    [304, 148],
    [346, 132],
    [122, 186],
    [288, 188],
    [206, 140],
    [244, 154],
    [164, 198],
    [328, 174],
  ]
  for (let i = 0; i < zones.length; i++) {
    const [bx, by] = zones[i]
    fireflies.push({
      baseX: bx + (Math.random() - 0.5) * 14,
      baseY: by + (Math.random() - 0.5) * 12,
      ampX: 3 + Math.random() * 6,
      ampY: 3 + Math.random() * 5,
      speed: 0.45 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      size: i % 3 === 0 ? 2 : 1,
    })
  }

  const smoke: SmokePuff[] = []
  for (let i = 0; i < 12; i++) {
    const stackIdx = i % SMOKESTACKS.length
    const maxAge = 4.6 + (i % 4) * 0.9
    smoke.push({
      stackIdx,
      x: SMOKESTACKS[stackIdx].x,
      y: SMOKESTACKS[stackIdx].y,
      age: (i / 12) * maxAge,
      maxAge,
    })
  }

  const bursts: ActiveBurst[] = []
  for (let i = 0; i < 12; i++) {
    bursts.push({
      active: false,
      kind: 'firefly',
      age: 0,
      duration: 5.5,
      originX: 210,
      originY: 218,
      seed: 0,
    })
  }

  return {
    rain,
    splashes,
    fireflies,
    smoke,
    bursts,
    haloLevel: 0,
    timeSec: 0,
  }
}

function activateBurst(pool: ParticlePool, burst: RitualBurst) {
  let slot = pool.bursts.find((b) => !b.active)
  if (!slot) {
    slot = pool.bursts.reduce((oldest, curr) =>
      curr.age / curr.duration > oldest.age / oldest.duration ? curr : oldest,
    )
  }

  slot.active = true
  slot.kind = burst.kind
  slot.age = 0
  slot.seed = ((burst.id * 9301 + 49297) % 233280) / 233280

  if (burst.kind === 'firefly') {
    slot.duration = 5.5
    slot.originX = 202 + slot.seed * 16
    slot.originY = 218
  } else if (burst.kind === 'lantern') {
    slot.duration = 9.0
    slot.originX = 190 + slot.seed * 40
    slot.originY = 210
  } else {
    slot.duration = 7.0
    slot.originX = 40
    slot.originY = 122 + (slot.seed - 0.5) * 10
  }
}

function drawPixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.fillStyle = color
  const ir = Math.max(1, Math.floor(r))
  const ix = Math.floor(cx)
  const iy = Math.floor(cy)
  for (let dy = -ir; dy <= ir; dy++) {
    const span = Math.floor(Math.sqrt(ir * ir - dy * dy))
    if (span >= 0) {
      ctx.fillRect(ix - span, iy + dy, span * 2 + 1, 1)
    }
  }
}

function drawPixelCross(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  arm: number,
  color: string,
) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const a = Math.floor(arm)
  ctx.fillStyle = color
  ctx.fillRect(ix - a, iy, a * 2 + 1, 1)
  ctx.fillRect(ix, iy - a, 1, a * 2 + 1)
}

function drawBreathHalo(ctx: CanvasRenderingContext2D, level: number, isDark: boolean) {
  if (level <= 0.01) return

  // Hero 4-point star glow at (224, 47)
  const outerStarR = 5 + level * 11
  const innerStarR = 2 + level * 5
  const starArm = 2 + level * 6

  drawPixelDisc(
    ctx,
    HERO_STAR.x,
    HERO_STAR.y,
    outerStarR,
    isDark
      ? `rgba(186, 218, 255, ${(0.08 * level).toFixed(3)})`
      : `rgba(255, 245, 210, ${(0.12 * level).toFixed(3)})`,
  )
  drawPixelDisc(
    ctx,
    HERO_STAR.x,
    HERO_STAR.y,
    innerStarR,
    `rgba(255, 246, 204, ${(0.18 * level).toFixed(3)})`,
  )
  drawPixelCross(
    ctx,
    HERO_STAR.x,
    HERO_STAR.y,
    starArm,
    `rgba(255, 252, 232, ${(0.55 * level).toFixed(3)})`,
  )
  ctx.fillStyle = `rgba(255, 255, 255, ${(0.85 * level).toFixed(3)})`
  ctx.fillRect(HERO_STAR.x, HERO_STAR.y, 1, 1)

  // Hillside streetlamp aura at (211, 174)
  drawPixelDisc(
    ctx,
    STREETLAMP.x,
    STREETLAMP.y,
    5 + level * 10,
    `rgba(255, 218, 120, ${(0.11 * level).toFixed(3)})`,
  )
  drawPixelDisc(
    ctx,
    STREETLAMP.x,
    STREETLAMP.y,
    2 + level * 4,
    `rgba(255, 238, 170, ${(0.24 * level).toFixed(3)})`,
  )

  // Gentle peripheral vignette band
  const edgeAlpha = (0.14 * level).toFixed(3)
  ctx.fillStyle = isDark ? `rgba(8, 12, 28, ${edgeAlpha})` : `rgba(24, 18, 10, ${edgeAlpha})`
  ctx.fillRect(0, 0, W, 6)
  ctx.fillRect(0, H - 6, W, 6)
  ctx.fillRect(0, 6, 8, H - 12)
  ctx.fillRect(W - 8, 6, 8, H - 12)
}

function drawFireflyBurst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  alpha: number,
  t: number,
) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)

  // Soft trailing sparks
  for (let i = 1; i <= 5; i++) {
    const trailT = Math.max(0, t - i * 0.03)
    const tx = Math.floor(x - Math.sin(trailT * 10) * i * 0.7)
    const ty = Math.floor(y + i * 3)
    const ta = Math.max(0, alpha * (0.45 - i * 0.08))
    if (ta > 0.02) {
      ctx.fillStyle = `rgba(255, 224, 118, ${ta.toFixed(3)})`
      ctx.fillRect(tx, ty, 1, 1)
    }
  }

  // Pixel cross halo
  ctx.fillStyle = `rgba(255, 225, 110, ${(alpha * 0.42).toFixed(3)})`
  ctx.fillRect(ix - 1, iy, 4, 2)
  ctx.fillRect(ix, iy - 1, 2, 4)

  // Glowing 2x2 core
  ctx.fillStyle = `rgba(255, 248, 200, ${alpha.toFixed(3)})`
  ctx.fillRect(ix, iy, 2, 2)
}

function drawLanternBurst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  alpha: number,
  distant: boolean,
) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)

  if (distant) {
    drawPixelDisc(ctx, ix + 1, iy + 2, 4, `rgba(255, 185, 82, ${(alpha * 0.25).toFixed(3)})`)
    ctx.fillStyle = `rgba(255, 168, 70, ${(alpha * 0.9).toFixed(3)})`
    ctx.fillRect(ix, iy, 3, 4)
    ctx.fillStyle = `rgba(255, 244, 194, ${alpha.toFixed(3)})`
    ctx.fillRect(ix + 1, iy + 1, 1, 2)
    return
  }

  // Stepped outer aura
  drawPixelDisc(ctx, ix + 2, iy + 3, 6, `rgba(255, 175, 70, ${(alpha * 0.2).toFixed(3)})`)
  drawPixelDisc(ctx, ix + 2, iy + 3, 4, `rgba(255, 205, 102, ${(alpha * 0.34).toFixed(3)})`)

  // Top dark wood rim
  ctx.fillStyle = `rgba(124, 58, 26, ${(alpha * 0.95).toFixed(3)})`
  ctx.fillRect(ix + 1, iy, 3, 1)

  // Warm 5x5 tangerine-amber paper body
  ctx.fillStyle = `rgba(255, 152, 58, ${(alpha * 0.96).toFixed(3)})`
  ctx.fillRect(ix, iy + 1, 5, 5)

  // Inner bright paper glow
  ctx.fillStyle = `rgba(255, 214, 108, ${alpha.toFixed(3)})`
  ctx.fillRect(ix + 1, iy + 1, 3, 4)

  // Candle flame center
  ctx.fillStyle = `rgba(255, 248, 212, ${alpha.toFixed(3)})`
  ctx.fillRect(ix + 2, iy + 3, 1, 2)

  // Bottom wood ring
  ctx.fillStyle = `rgba(107, 47, 20, ${(alpha * 0.95).toFixed(3)})`
  ctx.fillRect(ix + 1, iy + 6, 3, 1)
}

function drawLeafBurst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  alpha: number,
  flipped: boolean,
) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)

  // Faint wind wisp behind leaf
  ctx.fillStyle = `rgba(235, 244, 224, ${(alpha * 0.26).toFixed(3)})`
  ctx.fillRect(ix - 5, iy + 1, 3, 1)

  if (!flipped) {
    // 4x3 pixel leaf (warm sage + amber body + stem)
    ctx.fillStyle = `rgba(108, 80, 48, ${alpha.toFixed(3)})`
    ctx.fillRect(ix, iy + 2, 1, 1)
    ctx.fillStyle = `rgba(217, 164, 91, ${alpha.toFixed(3)})`
    ctx.fillRect(ix + 1, iy + 1, 2, 2)
    ctx.fillStyle = `rgba(143, 179, 105, ${alpha.toFixed(3)})`
    ctx.fillRect(ix + 2, iy, 2, 2)
  } else {
    ctx.fillStyle = `rgba(108, 80, 48, ${alpha.toFixed(3)})`
    ctx.fillRect(ix, iy, 1, 1)
    ctx.fillStyle = `rgba(217, 164, 91, ${alpha.toFixed(3)})`
    ctx.fillRect(ix + 1, iy, 2, 2)
    ctx.fillStyle = `rgba(143, 179, 105, ${alpha.toFixed(3)})`
    ctx.fillRect(ix + 2, iy + 1, 2, 2)
  }
}

function drawStaticFrame(
  ctx: CanvasRenderingContext2D,
  state: CanvasLiveState,
  latestBurst: RitualBurst | null,
) {
  ctx.clearRect(0, 0, W, H)

  if (state.showRain) {
    ctx.fillStyle = state.isDark ? 'rgba(130, 165, 210, 0.12)' : 'rgba(180, 205, 228, 0.16)'
    ctx.fillRect(0, 0, W, H)
    if (state.isDark) {
      drawPixelDisc(ctx, STREETLAMP.x, STREETLAMP.y, 11, 'rgba(255, 222, 138, 0.16)')
    }
  }

  if (state.showFireflies) {
    const spots = [
      [82, 134],
      [126, 164],
      [178, 152],
      [234, 176],
      [284, 154],
      [332, 138],
      [152, 192],
      [268, 188],
    ]
    for (let i = 0; i < spots.length; i++) {
      const [fx, fy] = spots[i]
      drawPixelCross(ctx, fx, fy, 1, 'rgba(255, 233, 122, 0.35)')
      ctx.fillStyle = '#ffe97a'
      ctx.fillRect(fx, fy, 1, 1)
    }
    drawPixelCross(ctx, HERO_STAR.x, HERO_STAR.y, 3, 'rgba(255, 250, 225, 0.55)')
  }

  if (state.breathingActive) {
    drawBreathHalo(ctx, 0.35 + state.breathPhaseProgress * 0.55, state.isDark)
  }

  if (latestBurst) {
    if (latestBurst.kind === 'firefly') {
      drawFireflyBurst(ctx, 214, 106, 0.92, 0.5)
    } else if (latestBurst.kind === 'lantern') {
      drawLanternBurst(ctx, 212, 86, 0.95, false)
    } else {
      drawLeafBurst(ctx, 214, 142, 0.95, false)
    }
  }
}

function stepAndRender(
  ctx: CanvasRenderingContext2D,
  pool: ParticlePool,
  state: CanvasLiveState,
  dtSec: number,
) {
  pool.timeSec += dtSec
  const t = pool.timeSec

  ctx.clearRect(0, 0, W, H)

  // 1. Subtle distant smokestack wisps + night red aviation beacons
  for (let i = 0; i < pool.smoke.length; i++) {
    const puff = pool.smoke[i]
    puff.age += dtSec
    if (puff.age >= puff.maxAge) {
      puff.age = 0
      puff.x = SMOKESTACKS[puff.stackIdx].x
      puff.y = SMOKESTACKS[puff.stackIdx].y
    }
    const p = puff.age / puff.maxAge
    const px = Math.floor(puff.x + p * 7 + Math.sin(t * 0.7 + i) * 1.2)
    const py = Math.floor(puff.y - p * 14)
    const alpha = Math.sin(p * Math.PI) * (state.isDark ? 0.22 : 0.3)
    if (alpha > 0.02) {
      ctx.fillStyle = state.isDark
        ? `rgba(165, 185, 220, ${alpha.toFixed(3)})`
        : `rgba(240, 246, 255, ${alpha.toFixed(3)})`
      ctx.fillRect(px, py, p > 0.5 ? 2 : 1, 1)
    }
  }

  if (state.isDark) {
    const blink = Math.sin(t * 2.5) > 0.35
    if (blink) {
      ctx.fillStyle = 'rgba(255, 92, 82, 0.85)'
      for (let i = 0; i < SMOKESTACKS.length; i++) {
        ctx.fillRect(SMOKESTACKS[i].x, SMOKESTACKS[i].y, 1, 1)
      }
    }
  }

  // 2. Roof- and lane-aware pixel rain
  if (state.showRain) {
    if (state.isDark) {
      drawPixelDisc(ctx, STREETLAMP.x, STREETLAMP.y, 10, 'rgba(255, 222, 138, 0.13)')
    }

    for (let i = 0; i < pool.rain.length; i++) {
      const drop = pool.rain[i]
      drop.x += drop.vx * dtSec
      drop.y += drop.vy * dtSec

      if (drop.y >= drop.targetY || drop.x < -8) {
        if (drop.near && drop.y >= drop.targetY && drop.targetY < H - 1 && drop.x >= 0 && drop.x < W) {
          const splash = pool.splashes.find((s) => !s.active)
          if (splash) {
            splash.active = true
            splash.x = Math.floor(drop.x)
            splash.y = Math.floor(drop.targetY)
            splash.age = 0
          }
        }
        drop.x = Math.random() * (W + 46)
        drop.y = -6 - Math.random() * 24
        drop.targetY = pickRainTargetY(drop.x, drop.near)
      }

      const ix = Math.floor(drop.x)
      const iy = Math.floor(drop.y)
      ctx.fillStyle = drop.near
        ? state.isDark
          ? 'rgba(210, 232, 255, 0.46)'
          : 'rgba(232, 244, 255, 0.56)'
        : state.isDark
          ? 'rgba(180, 210, 245, 0.25)'
          : 'rgba(214, 234, 252, 0.34)'

      // Draw crisp stepped diagonal 1px streak
      for (let s = 0; s < drop.len; s++) {
        const sx = ix - Math.floor(s / 3)
        const sy = iy + s
        if (sy >= 0 && sy < H && sx >= 0 && sx < W) {
          ctx.fillRect(sx, sy, 1, 1)
        }
      }
    }

    // 2-frame roof & lane splash ticks
    for (let i = 0; i < pool.splashes.length; i++) {
      const sp = pool.splashes[i]
      if (!sp.active) continue
      sp.age += dtSec
      if (sp.age >= 0.18) {
        sp.active = false
        continue
      }
      ctx.fillStyle = state.isDark ? 'rgba(220, 238, 255, 0.52)' : 'rgba(240, 248, 255, 0.65)'
      if (sp.age < 0.09) {
        ctx.fillRect(sp.x, sp.y, 2, 1)
      } else {
        ctx.fillRect(sp.x - 1, sp.y - 1, 1, 1)
        ctx.fillRect(sp.x + 2, sp.y - 1, 1, 1)
      }
    }
  }

  // 3. Night fireflies & subtle star twinkle
  if (state.showFireflies) {
    for (let i = 0; i < TWINKLE_STARS.length; i++) {
      const st = TWINKLE_STARS[i]
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.4 + st.phase)
      if (pulse > 0.72) {
        ctx.fillStyle = `rgba(235, 244, 255, ${((pulse - 0.72) * 2.2).toFixed(3)})`
        ctx.fillRect(st.x, st.y, 1, 1)
      }
    }

    const heroPulse = 0.5 + 0.5 * Math.sin(t * 1.7)
    if (heroPulse > 0.4) {
      drawPixelCross(
        ctx,
        HERO_STAR.x,
        HERO_STAR.y,
        heroPulse > 0.8 ? 3 : 2,
        `rgba(255, 250, 224, ${(0.25 + heroPulse * 0.45).toFixed(3)})`,
      )
    }

    for (let i = 0; i < pool.fireflies.length; i++) {
      const f = pool.fireflies[i]
      const glow = 0.5 + 0.5 * Math.sin(t * f.speed * 2.1 + f.phase)
      const fx = Math.floor(f.baseX + Math.sin(t * f.speed + f.phase) * f.ampX)
      const fy = Math.floor(f.baseY + Math.cos(t * f.speed * 0.85 + f.phase) * f.ampY)
      const alpha = 0.18 + glow * 0.78

      if (glow > 0.55) {
        drawPixelCross(ctx, fx, fy, 1, `rgba(255, 233, 122, ${(alpha * 0.35).toFixed(3)})`)
      }
      ctx.fillStyle = `rgba(255, 238, 140, ${alpha.toFixed(3)})`
      ctx.fillRect(fx, fy, f.size, f.size)
    }
  }

  // 4. Arrival Hush breath halo (smooth ease in/out)
  const targetHalo = state.breathingActive ? 0.18 + state.breathPhaseProgress * 0.82 : 0
  pool.haloLevel += (targetHalo - pool.haloLevel) * Math.min(1, dtSec * 4.5)
  if (pool.haloLevel > 0.01) {
    drawBreathHalo(ctx, pool.haloLevel, state.isDark)
  }

  // 5. Active ritual bursts (firefly whisper, finished book sky lantern, leaf on the wind)
  for (let i = 0; i < pool.bursts.length; i++) {
    const b = pool.bursts[i]
    if (!b.active) continue
    b.age += dtSec
    if (b.age >= b.duration) {
      b.active = false
      continue
    }

    const p = b.age / b.duration
    const fadeIn = Math.min(1, p / 0.12)
    const fadeOut = p > 0.8 ? Math.max(0, (1 - p) / 0.2) : 1
    const alpha = fadeIn * fadeOut

    if (b.kind === 'firefly') {
      const easedY = 1 - Math.pow(1 - p, 1.45)
      const x = b.originX + Math.sin(p * Math.PI * 3.2 + b.seed * 6) * 20 + (b.seed - 0.5) * 24 * p
      const y = b.originY - easedY * 182
      drawFireflyBurst(ctx, x, y, alpha, p)
    } else if (b.kind === 'lantern') {
      const x = b.originX + Math.sin(p * Math.PI * 2.1 + b.seed * 5) * 14 + (b.seed - 0.5) * 18 * p
      const y = b.originY - p * 224
      drawLanternBurst(ctx, x, y, alpha, y < 56)
    } else {
      const x = b.originX + p * 352
      const y =
        b.originY +
        p * 40 +
        Math.sin(p * Math.PI * 3.6 + b.seed * 4) * 14 +
        Math.cos(p * Math.PI * 6.5) * 4
      const flipped = Math.floor(b.age * 3.2) % 2 === 1
      drawLeafBurst(ctx, x, y, alpha, flipped)
    }
  }
}

export const RelaxCanvas = ({
  isDark,
  showRain,
  showFireflies,
  breathingActive,
  breathPhaseProgress,
  bursts,
}: RelaxCanvasProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const poolRef = useRef<ParticlePool | null>(null)
  const seenBurstIdsRef = useRef<Set<number>>(new Set())
  const stateRef = useRef<CanvasLiveState>({
    isDark,
    showRain,
    showFireflies,
    breathingActive,
    breathPhaseProgress,
  })

  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  )

  useEffect(() => {
    stateRef.current = {
      isDark,
      showRain,
      showFireflies,
      breathingActive,
      breathPhaseProgress,
    }
  }, [isDark, showRain, showFireflies, breathingActive, breathPhaseProgress])

  useEffect(() => {
    if (!poolRef.current) {
      poolRef.current = createPool()
    }
    const pool = poolRef.current
    for (let i = 0; i < bursts.length; i++) {
      const burst = bursts[i]
      if (!seenBurstIdsRef.current.has(burst.id)) {
        seenBurstIdsRef.current.add(burst.id)
        activateBurst(pool, burst)
      }
    }
  }, [bursts])

  useEffect(() => {
    if (!reducedMotion) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.imageSmoothingEnabled = false
    const latestBurst = bursts.length > 0 ? bursts[bursts.length - 1] : null
    drawStaticFrame(
      ctx,
      { isDark, showRain, showFireflies, breathingActive, breathPhaseProgress },
      latestBurst,
    )
  }, [reducedMotion, isDark, showRain, showFireflies, breathingActive, breathPhaseProgress, bursts])

  useEffect(() => {
    if (reducedMotion) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.imageSmoothingEnabled = false

    if (!poolRef.current) {
      poolRef.current = createPool()
    }
    const pool = poolRef.current

    let rafId = 0
    let lastTime = 0
    let accMs = FRAME_MS
    let hidden = document.hidden

    const loop = (now: number) => {
      if (hidden) return
      if (lastTime === 0) lastTime = now
      const delta = Math.min(140, now - lastTime)
      lastTime = now
      accMs += delta

      if (accMs >= FRAME_MS) {
        const dtSec = Math.min(0.14, accMs / 1000)
        accMs %= FRAME_MS
        stepAndRender(ctx, pool, stateRef.current, dtSec)
      }

      rafId = window.requestAnimationFrame(loop)
    }

    const onVisibilityChange = () => {
      hidden = document.hidden
      if (hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
      } else {
        lastTime = 0
        accMs = FRAME_MS
        rafId = window.requestAnimationFrame(loop)
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    if (!hidden) {
      rafId = window.requestAnimationFrame(loop)
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [reducedMotion])

  return (
    <canvas
      ref={canvasRef}
      className="relax-canvas"
      width={W}
      height={H}
      aria-hidden="true"
    />
  )
}
