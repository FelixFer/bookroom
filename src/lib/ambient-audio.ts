export type AmbientChannel = 'rain' | 'hearth' | 'night'

export type AmbientMix = Record<AmbientChannel, number>

export const DEFAULT_AMBIENT_MIX: AmbientMix = {
  rain: 0.45,
  hearth: 0.2,
  night: 0,
}

export const AMBIENT_PRESETS: { id: string; label: string; emoji: string; mix: AmbientMix }[] = [
  { id: 'rainy', label: 'Rainy Window', emoji: '🌧️', mix: { rain: 0.55, hearth: 0.15, night: 0 } },
  { id: 'hearth', label: 'Fireside', emoji: '🔥', mix: { rain: 0.15, hearth: 0.6, night: 0.15 } },
  { id: 'study', label: 'Late Night', emoji: '🌙', mix: { rain: 0.1, hearth: 0.1, night: 0.45 } },
]

function createPinkNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
  const length = ctx.sampleRate * seconds
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const out = buffer.getChannelData(0)
  let b0 = 0
  let b1 = 0
  let b2 = 0
  let b3 = 0
  let b4 = 0
  let b5 = 0
  let b6 = 0
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1
    b0 = 0.99886 * b0 + white * 0.0555179
    b1 = 0.99332 * b1 + white * 0.0750759
    b2 = 0.96900 * b2 + white * 0.1538520
    b3 = 0.86650 * b3 + white * 0.3104856
    b4 = 0.55000 * b4 + white * 0.5329522
    b5 = -0.7616 * b5 - white * 0.0168980
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06
    b6 = white * 0.115926
  }
  return buffer
}

function createBrownNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
  const length = ctx.sampleRate * seconds
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const out = buffer.getChannelData(0)
  let last = 0
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1
    last = (last + 0.02 * white) / 1.02
    out[i] = last * 1.4
  }
  return buffer
}

function createCrackleBuffer(ctx: AudioContext, seconds = 5): AudioBuffer {
  const length = ctx.sampleRate * seconds
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const out = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    if (Math.random() < 0.00045) {
      const amp = 0.15 + Math.random() * 0.4
      const decay = 40 + Math.floor(Math.random() * 140)
      for (let j = 0; j < decay && i + j < length; j++) {
        out[i + j] += (Math.random() * 2 - 1) * amp * (1 - j / decay)
      }
    }
  }
  return buffer
}

class AmbientAudioEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private channelGains: Record<AmbientChannel, GainNode> | null = null
  private pinkBuf: AudioBuffer | null = null
  private initialized = false
  private isPlaying = false
  private suspendTimer: number | null = null
  private sfxUntil = 0

  private cancelSuspend() {
    if (this.suspendTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.suspendTimer)
      this.suspendTimer = null
    }
  }

  private scheduleSuspend(delayMs = 850) {
    if (typeof window === 'undefined') return
    this.cancelSuspend()
    this.suspendTimer = window.setTimeout(() => {
      this.suspendTimer = null
      if (!this.isPlaying && this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {})
      }
    }, Math.max(0, Math.ceil(delayMs)))
  }

  private scheduleSfxSuspendIfIdle(ctx: AudioContext, durationSec: number) {
    const endAt = ctx.currentTime + durationSec + 0.25
    if (endAt > this.sfxUntil) {
      this.sfxUntil = endAt
    }
    if (!this.isPlaying) {
      const waitMs = Math.max(250, (this.sfxUntil - ctx.currentTime) * 1000)
      this.scheduleSuspend(waitMs)
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null

    if (!this.ctx) {
      this.ctx = new AudioCtx()
    }

    if (!this.initialized && this.ctx) {
      const ctx = this.ctx
      const master = ctx.createGain()
      master.gain.value = 0.0001
      master.connect(ctx.destination)
      this.masterGain = master

      const pinkBufL = createPinkNoiseBuffer(ctx)
      const pinkBufR = createPinkNoiseBuffer(ctx)
      this.pinkBuf = pinkBufL
      const brownBuf = createBrownNoiseBuffer(ctx)
      const crackleBuf = createCrackleBuffer(ctx)

      // 1. Rain on Window — uncorrelated stereo pink noise with gentle breeze swell
      const rainGain = ctx.createGain()
      rainGain.gain.value = 0
      rainGain.connect(master)

      const rainSrcL = ctx.createBufferSource()
      rainSrcL.buffer = pinkBufL
      rainSrcL.loop = true

      const rainSrcR = ctx.createBufferSource()
      rainSrcR.buffer = pinkBufR
      rainSrcR.loop = true

      const rainMerger = ctx.createChannelMerger(2)
      rainSrcL.connect(rainMerger, 0, 0)
      rainSrcR.connect(rainMerger, 0, 1)

      const rainFilter = ctx.createBiquadFilter()
      rainFilter.type = 'bandpass'
      rainFilter.frequency.value = 1050
      rainFilter.Q.value = 0.55

      const rainSoftener = ctx.createBiquadFilter()
      rainSoftener.type = 'lowpass'
      rainSoftener.frequency.value = 2800

      const rainLfo = ctx.createOscillator()
      const rainLfoDepth = ctx.createGain()
      rainLfo.frequency.value = 0.11
      rainLfoDepth.gain.value = 260
      rainLfo.connect(rainLfoDepth)
      rainLfoDepth.connect(rainFilter.frequency)

      rainMerger.connect(rainFilter)
      rainFilter.connect(rainSoftener)
      rainSoftener.connect(rainGain)
      rainSrcL.start()
      rainSrcR.start()
      rainLfo.start()

      // 2. Warm Hearth — deep ember rumble + light organic crackle
      const hearthGain = ctx.createGain()
      hearthGain.gain.value = 0
      hearthGain.connect(master)

      const rumbleSrc = ctx.createBufferSource()
      rumbleSrc.buffer = brownBuf
      rumbleSrc.loop = true
      const rumbleFilter = ctx.createBiquadFilter()
      rumbleFilter.type = 'lowpass'
      rumbleFilter.frequency.value = 210
      const rumbleLevel = ctx.createGain()
      rumbleLevel.gain.value = 0.55
      rumbleSrc.connect(rumbleFilter)
      rumbleFilter.connect(rumbleLevel)
      rumbleLevel.connect(hearthGain)
      rumbleSrc.start()

      const crackleSrc = ctx.createBufferSource()
      crackleSrc.buffer = crackleBuf
      crackleSrc.loop = true
      const crackleFilter = ctx.createBiquadFilter()
      crackleFilter.type = 'bandpass'
      crackleFilter.frequency.value = 1800
      crackleFilter.Q.value = 1.2
      const crackleLevel = ctx.createGain()
      crackleLevel.gain.value = 0.45
      crackleSrc.connect(crackleFilter)
      crackleFilter.connect(crackleLevel)
      crackleLevel.connect(hearthGain)
      crackleSrc.start()

      // 3. Quiet Study Hum — warm soft low-passed fifth drone
      const nightGain = ctx.createGain()
      nightGain.gain.value = 0
      nightGain.connect(master)

      const droneFilter = ctx.createBiquadFilter()
      droneFilter.type = 'lowpass'
      droneFilter.frequency.value = 340
      droneFilter.connect(nightGain)

      const freqs = [130.81, 196.0, 261.63]
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator()
        const g = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = f + idx * 0.18
        g.gain.value = idx === 0 ? 0.07 : 0.04
        osc.connect(g)
        g.connect(droneFilter)
        osc.start()
      })

      this.channelGains = { rain: rainGain, hearth: hearthGain, night: nightGain }
      this.initialized = true
    }

    return this.ctx
  }

  private prepareSfx(durationSec: number): AudioContext | null {
    this.cancelSuspend()
    const ctx = this.ensureContext()
    if (!ctx) return null
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    this.scheduleSfxSuspendIfIdle(ctx, durationSec)
    return ctx
  }

  public async apply(playing: boolean, mix: AmbientMix) {
    this.isPlaying = playing
    if (!playing && !this.ctx) return
    if (playing) {
      this.cancelSuspend()
    }

    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain || !this.channelGains) return

    if (playing && ctx.state === 'suspended') {
      await ctx.resume().catch(() => {})
      if (!this.isPlaying) return
    }

    const now = ctx.currentTime
    const fade = 0.25

    this.channelGains.rain.gain.cancelScheduledValues(now)
    this.channelGains.rain.gain.setTargetAtTime(mix.rain * 0.55, now, fade)

    this.channelGains.hearth.gain.cancelScheduledValues(now)
    this.channelGains.hearth.gain.setTargetAtTime(mix.hearth * 0.65, now, fade)

    this.channelGains.night.gain.cancelScheduledValues(now)
    this.channelGains.night.gain.setTargetAtTime(mix.night * 0.55, now, fade)

    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setTargetAtTime(playing ? 0.9 : 0.0001, now, fade)

    if (!playing) {
      const sfxRemainingMs = Math.max(0, (this.sfxUntil - now) * 1000)
      this.scheduleSuspend(Math.max(850, sfxRemainingMs))
    }
  }

  public playGentleChime() {
    const ctx = this.prepareSfx(1.35)
    if (!ctx) return
    const now = ctx.currentTime
    ;[523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.001, now + i * 0.16)
      gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.16 + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 1.1)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.onended = () => {
        osc.disconnect()
        gain.disconnect()
      }
      osc.start(now + i * 0.16)
      osc.stop(now + i * 0.16 + 1.15)
    })
  }

  public playBreezeSwell(durationSec = 6) {
    const duration = Math.max(1.2, durationSec)
    const ctx = this.prepareSfx(duration + 0.15)
    if (!ctx || !this.pinkBuf) return

    const now = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.pinkBuf
    src.loop = true

    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.4
    bp.frequency.setValueAtTime(360, now)
    bp.frequency.exponentialRampToValueAtTime(700, now + duration * 0.42)
    bp.frequency.exponentialRampToValueAtTime(320, now + duration)

    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1350

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.11, now + duration * 0.42)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

    src.connect(bp)
    bp.connect(lp)
    lp.connect(gain)
    gain.connect(ctx.destination)

    src.onended = () => {
      src.disconnect()
      bp.disconnect()
      lp.disconnect()
      gain.disconnect()
    }

    src.start(now)
    src.stop(now + duration + 0.05)
  }

  public playFireflyChime() {
    const ctx = this.prepareSfx(1.65)
    if (!ctx) return

    const now = ctx.currentTime
    const notes = [
      { freq: 587.33, offset: 0, peak: 0.062, decay: 1.4 },
      { freq: 880.0, offset: 0.09, peak: 0.03, decay: 1.25 },
    ]

    notes.forEach(({ freq, offset, peak, decay }) => {
      const start = now + offset
      const osc = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.value = freq

      filter.type = 'lowpass'
      filter.frequency.value = 2400

      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + decay)

      osc.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)

      osc.onended = () => {
        osc.disconnect()
        filter.disconnect()
        gain.disconnect()
      }

      osc.start(start)
      osc.stop(start + decay + 0.05)
    })
  }

  public playLanternChime() {
    const ctx = this.prepareSfx(2.85)
    if (!ctx) return

    const now = ctx.currentTime
    const notes = [
      { freq: 369.99, offset: 0, peak: 0.055, decay: 2.1 },
      { freq: 440.0, offset: 0.22, peak: 0.058, decay: 2.1 },
      { freq: 587.33, offset: 0.46, peak: 0.068, decay: 2.25 },
    ]

    notes.forEach(({ freq, offset, peak, decay }) => {
      const start = now + offset
      const osc = ctx.createOscillator()
      const overtone = ctx.createOscillator()
      const overtoneGain = ctx.createGain()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.value = freq

      overtone.type = 'triangle'
      overtone.frequency.value = freq * 2
      overtoneGain.gain.value = 0.2

      filter.type = 'lowpass'
      filter.frequency.value = 2100

      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.045)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + decay)

      osc.connect(filter)
      overtone.connect(overtoneGain)
      overtoneGain.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)

      osc.onended = () => {
        osc.disconnect()
        overtone.disconnect()
        overtoneGain.disconnect()
        filter.disconnect()
        gain.disconnect()
      }

      osc.start(start)
      overtone.start(start)
      osc.stop(start + decay + 0.05)
      overtone.stop(start + decay + 0.05)
    })
  }

  public playLeafBreeze() {
    const duration = 4.4
    const ctx = this.prepareSfx(duration + 0.2)
    if (!ctx || !this.pinkBuf) return

    const now = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.pinkBuf
    src.loop = true

    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.7
    bp.frequency.setValueAtTime(480, now)
    bp.frequency.exponentialRampToValueAtTime(840, now + duration * 0.45)
    bp.frequency.exponentialRampToValueAtTime(380, now + duration)

    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1550

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.095, now + duration * 0.32)
    gain.gain.exponentialRampToValueAtTime(0.055, now + duration * 0.7)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

    const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null
    if (panner) {
      panner.pan.setValueAtTime(-0.5, now)
      panner.pan.linearRampToValueAtTime(0.5, now + duration)
    }

    src.connect(bp)
    bp.connect(lp)
    lp.connect(gain)
    if (panner) {
      gain.connect(panner)
      panner.connect(ctx.destination)
    } else {
      gain.connect(ctx.destination)
    }

    src.onended = () => {
      src.disconnect()
      bp.disconnect()
      lp.disconnect()
      gain.disconnect()
      panner?.disconnect()
    }

    src.start(now)
    src.stop(now + duration + 0.06)

    // Faint distant wind-chime whisper as the leaf catches the air
    const chimeStart = now + 0.45
    const chimeOsc = ctx.createOscillator()
    const chimeGain = ctx.createGain()
    chimeOsc.type = 'sine'
    chimeOsc.frequency.value = 659.25
    chimeGain.gain.setValueAtTime(0.0001, chimeStart)
    chimeGain.gain.exponentialRampToValueAtTime(0.022, chimeStart + 0.05)
    chimeGain.gain.exponentialRampToValueAtTime(0.0001, chimeStart + 1.45)
    chimeOsc.connect(chimeGain)
    chimeGain.connect(ctx.destination)
    chimeOsc.onended = () => {
      chimeOsc.disconnect()
      chimeGain.disconnect()
    }
    chimeOsc.start(chimeStart)
    chimeOsc.stop(chimeStart + 1.5)
  }
}

export const ambientAudio = new AmbientAudioEngine()
