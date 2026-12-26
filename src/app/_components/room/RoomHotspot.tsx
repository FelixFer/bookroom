'use client'

type Props = {
  id: string;
  label: string;
  top: number;
  left: number;
  width: number;
  height: number;
  badge?: string;
  onClick: (id: string) => void;
};

export const RoomHotspot = ({
  id,
  label,
  top,
  left,
  width,
  height,
  badge,
  onClick,
}: Props) => (
  <button
    className="room-hotspot"
    data-id={id}
    aria-label={badge ? `${label} (${badge})` : label}
    style={{
      top: `${top}%`,
      left: `${left}%`,
      width: `${width}%`,
      height: `${height}%`,
    }}
    onClick={() => onClick(id)}
  >
    {badge && <span className="room-hotspot__badge" aria-hidden="true">{badge}</span>}
    <span className="room-hotspot__label">{label}</span>
  </button>
)
