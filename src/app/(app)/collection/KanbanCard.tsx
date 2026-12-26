'use client'

import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import type { UserBookItem } from '@/types/book'
import { Button } from '@/app/_components/Button'
import { BookCover } from '@/app/_components/BookCover'
import { getBookmarkColor } from '@/lib/bookmarks'

type Props = {
  book: UserBookItem;
  onEdit: (book: UserBookItem) => void;
  onDelete: (book: UserBookItem) => void;
  selectionMode: boolean;
  selected: boolean;
  onToggleSelect: (id: string) => void;
};

export const KanbanCard = ({ book, onEdit, onDelete, selectionMode, selected, onToggleSelect }: Props) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: book.id })

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0 : 1,
  }

  const bookmarkColor = getBookmarkColor(book.bookmarkSlot)

  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        backgroundColor: 'var(--kanban-card-bg)',
        borderTopColor: selected ? 'var(--kanban-amber)' : 'var(--kanban-border)',
        borderRightColor: selected ? 'var(--kanban-amber)' : 'var(--kanban-border)',
        borderBottomColor: selected ? 'var(--kanban-amber)' : 'var(--kanban-border)',
        borderLeftColor: selected ? 'var(--kanban-amber)' : (bookmarkColor ?? 'var(--kanban-border)'),
        borderLeftWidth: (selected || bookmarkColor) ? '3px' : undefined,
        boxShadow: '2px 2px 0 var(--kanban-shadow)',
      }}
      data-book-id={book.id}
      className={`group relative flex gap-2 border p-2.5 ${selectionMode ? 'cursor-pointer' : ''}`}
      onClick={selectionMode ? () => onToggleSelect(book.id) : undefined}
      onKeyDown={selectionMode ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onToggleSelect(book.id)
        }
      } : undefined}
      role={selectionMode ? 'button' : undefined}
      tabIndex={0}
      aria-pressed={selectionMode ? selected : undefined}
      aria-label={selectionMode ? `${selected ? 'Deselect' : 'Select'} ${book.title}` : undefined}
    >

      {book.bookmarkSlot && !selectionMode &&
        <div
          className='bookmark-card-book'
          style={{ backgroundColor: bookmarkColor }}
        />
      }

      {/* Selection check badge */}
      {selectionMode && selected && (
        <div
          className='absolute left-1.5 top-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold'
          style={{ backgroundColor: 'var(--kanban-amber)', color: 'var(--kanban-rod)' }}
          aria-hidden='true'
        >
          ✓
        </div>
      )}

      {/* Drag handle */}
      <div
        {...listeners}
        {...attributes}
        suppressHydrationWarning
        className={`flex cursor-grab items-start pt-0.5 active:cursor-grabbing ${selectionMode ? 'opacity-0 pointer-events-none' : ''}`}
        style={{ color: 'var(--kanban-muted)' }}
        aria-label='Drag'
      >
        ⠿
      </div>

      {/* Cover */}
      <BookCover
        coverUrl={book.coverUrl}
        title={book.title}
        className='h-16 w-11 shrink-0 object-cover'
        placeholderClassName='h-16 w-11 text-xl bg-(--kanban-card-placeholder)'
      />

      {/* Info */}
      <div className={`min-w-0 flex-1 ${!selectionMode ? 'pr-16' : ''}`}>
        <p
          className='line-clamp-2 text-sm font-medium leading-tight'
          style={{ color: 'var(--kanban-text)' }}
        >
          {book.title}
        </p>
        {book.author && (
          <p
            className='mt-0.5 truncate text-xs'
            style={{ color: 'var(--kanban-muted)' }}
          >
            {book.author}
          </p>
        )}
        {(book.rating || book.favorite || book.currentPage != null) && (
          <div className='mt-1 flex flex-wrap items-center gap-1.5'>
            {book.rating && (
              <span className='text-xs text-amber-500' aria-label={`Rated ${book.rating} out of 5`}>
                <span aria-hidden='true'>
                  {'★'.repeat(book.rating)}
                  {'☆'.repeat(5 - book.rating)}
                </span>
              </span>
            )}
            {book.favorite && (
              <span className='text-xs' style={{ color: 'var(--color-danger)' }} aria-label='Favorite' title='Favorite'>
                ♥
              </span>
            )}
            {book.currentPage != null && (book.status === 'READING' || book.status === 'RE_READING' || book.status === 'ON_HOLD') && (
              <span className='text-[11px]' style={{ color: 'var(--kanban-muted)' }}>
                p.{book.currentPage}{book.pageCount ? `/${book.pageCount}` : ''}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Actions — shown on hover, hidden in selection mode */}
      {!selectionMode && (
        <div className='absolute right-1.5 top-1.5 flex gap-1 opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100'>
          <Button variant='icon' size='xs' onClick={() => onEdit(book)} aria-label='Edit'>✏</Button>
          <Button variant='icon' color='danger' size='xs' onClick={() => onDelete(book)} aria-label='Delete'>✕</Button>
        </div>
      )}
    </div>
  )
}

export const KanbanCardOverlay = ({ book }: { book: UserBookItem }) => {
  const bookmarkColor = getBookmarkColor(book.bookmarkSlot)
  return (
    <div
      className='flex w-64 gap-2 border p-2.5'
      style={{
        backgroundColor: 'var(--kanban-card-bg)',
        borderTopColor: 'var(--kanban-amber)',
        borderRightColor: 'var(--kanban-amber)',
        borderBottomColor: 'var(--kanban-amber)',
        borderLeftColor: bookmarkColor ?? 'var(--kanban-amber)',
        borderLeftWidth: bookmarkColor ? '3px' : undefined,
        outline: '2px solid var(--kanban-amber)',
        boxShadow: '3px 3px 0 var(--kanban-rod)',
      }}
    >
      {book.bookmarkSlot &&
        <div
          className='bookmark-card-book'
          style={{ backgroundColor: bookmarkColor }}
        />
      }
      <div className='flex cursor-grabbing items-start pt-0.5' style={{ color: 'var(--kanban-muted)' }}>⠿</div>
      <BookCover
        coverUrl={book.coverUrl}
        title={book.title}
        className='h-16 w-11 shrink-0 object-cover'
        placeholderClassName='h-16 w-11 text-xl bg-(--kanban-card-placeholder)'
      />
      <div className='min-w-0 flex-1'>
        <p className='line-clamp-2 text-sm font-medium leading-tight' style={{ color: 'var(--kanban-text)' }}>
          {book.title}
        </p>
        {book.author && (
          <p className='mt-0.5 truncate text-xs' style={{ color: 'var(--kanban-muted)' }}>
            {book.author}
          </p>
        )}
        {book.rating && (
          <p className='mt-1 text-xs text-amber-500'>
            {'★'.repeat(book.rating)}{'☆'.repeat(5 - book.rating)}
          </p>
        )}
      </div>
    </div>
  )
}
