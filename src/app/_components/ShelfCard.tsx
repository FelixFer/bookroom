import { getBookmarkColor } from '@/lib/bookmarks'

type Props = {
  bookmarkSlot: number | null;
  className?: string;
  children: React.ReactNode;
};

export const ShelfCard = ({ bookmarkSlot, className = '', children }: Props) => {
  const bookmarkColor = getBookmarkColor(bookmarkSlot)
  return (
    <div
      className={`panel-card--shelf relative flex gap-3 ${className}`.trim()}
      style={bookmarkColor ? { borderLeftColor: bookmarkColor, borderLeftWidth: '3px' } : undefined}
    >
      {bookmarkSlot && (
        <div className="bookmark-card-book" style={{ backgroundColor: bookmarkColor, left: '24px' }} />
      )}
      {children}
    </div>
  )
}
