'use client'

import { useDialogDismiss } from '@/hooks/useDialogDismiss'

type Props = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
};

export const RoomModal = ({ open, title, onClose, children }: Props) => {
  const closeRef = useDialogDismiss(open, onClose)

  return (
    <>
      <div
        className={`room-backdrop${open ? ' room-backdrop--open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`room-modal${open ? ' room-modal--open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="room-drawer__header">
          <span className="room-drawer__title">{title}</span>
          <button
            ref={closeRef}
            className="room-drawer__close"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        <div className="room-modal__content">{children}</div>
      </div>
    </>
  )
}
