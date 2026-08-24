'use client'

import Image from 'next/image'
import { useTheme } from '../../ThemeContext'
import { useEscapeClose } from '@/hooks/useDialogDismiss'

type Props = {
  open: boolean;
  onClose: () => void;
};

export const RelaxOverlay = ({ open, onClose }: Props) => {
  const { isDark } = useTheme()
  const relaxBg = isDark ? '/room-relax-night.png' : '/room-relax-day.png'

  useEscapeClose(open, onClose)

  if (!open) return null

  return (
    <div
      className="relax-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Relax mode"
    >
      <Image
        className="room-bg"
        src={relaxBg}
        alt="Cozy pixel-art room"
        fill
        sizes="100vw"
        draggable={false}
        unoptimized
      />
      <p className="relax-overlay__hint">click anywhere or press Esc to return</p>
    </div>
  )
}
