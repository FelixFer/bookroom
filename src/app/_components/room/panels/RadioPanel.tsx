'use client'

import { AMBIENT_PRESETS, type AmbientChannel } from '@/lib/ambient-audio'
import { useSanctuary } from '@/app/_components/room/SanctuaryContext'
import { Button } from '@/app/_components/Button'

const CHANNELS: { key: AmbientChannel; label: string; emoji: string; hint: string }[] = [
  { key: 'rain', label: 'Rain', emoji: '🌧️', hint: 'Gentle rainfall against the window' },
  { key: 'hearth', label: 'Fireplace', emoji: '🔥', hint: 'Soft embers and a quiet crackle' },
  { key: 'night', label: 'Night Hum', emoji: '🌙', hint: 'A low, warm tone for late chapters' },
]

export const RadioPanel = () => {
  const { mix, audioPlaying, toggleAudio, setChannel, applyPreset, openRelax } = useSanctuary()

  return (
    <div className="flex flex-col gap-5">
      <div className="panel-card--shelf flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-room-text">
            {audioPlaying ? 'Playing softly' : 'The room is quiet'}
          </p>
          <p className="text-xs text-room-muted">
            {audioPlaying
              ? 'Soft background sounds will stay on while you read.'
              : 'Add gentle background sounds to settle in with a book.'}
          </p>
        </div>
        <Button
          variant={audioPlaying ? 'soft' : 'filled'}
          size="s"
          onClick={toggleAudio}
        >
          {audioPlaying ? 'Mute' : 'Listen'}
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-room-muted">
          Moods
        </p>
        <div className="grid grid-cols-3 gap-2">
          {AMBIENT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.mix)}
              className="panel-card--shelf flex cursor-pointer flex-col items-center gap-1 text-center transition hover:brightness-95 dark:hover:brightness-110"
            >
              <span className="text-lg" aria-hidden="true">{preset.emoji}</span>
              <span className="text-[11px] font-medium text-room-text">{preset.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-room-muted">
          Mix
        </p>
        {CHANNELS.map(({ key, label, emoji, hint }) => {
          const pct = Math.round(mix[key] * 100)
          return (
            <label key={key} className="panel-card--shelf flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-room-text">
                  <span aria-hidden="true">{emoji} </span>
                  {label}
                </span>
                <span className="font-mono text-xs text-room-muted">{pct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={pct}
                onChange={(e) => setChannel(key, Number(e.target.value) / 100)}
                className="w-full cursor-pointer accent-amber-700 dark:accent-amber-400"
                aria-label={label}
              />
              <span className="text-[11px] text-room-muted">{hint}</span>
            </label>
          )
        })}
      </div>

      <Button variant="outline" size="s" onClick={openRelax}>
        Sit by the window →
      </Button>
    </div>
  )
}
