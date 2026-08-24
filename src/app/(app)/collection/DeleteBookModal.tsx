'use client'

import { deleteJson } from '@/lib/api'
import type { UserBookItem } from '@/types/book'
import { Button } from '@/app/_components/Button'
import { FormError } from '@/app/_components/FormField'
import { RoomModal } from '@/app/_components/room/RoomModal'
import { useSubmit } from '@/hooks/useSubmit'

type Props = {
  book: UserBookItem | null;
  onClose: () => void;
  onDeleted: (id: string) => void;
};

export const DeleteBookModal = ({ book, onClose, onDeleted }: Props) => {
  const { handleSubmit: handleConfirm, loading, error } = useSubmit(async () => {
    if (!book) return
    await deleteJson(`/api/books/${book.id}`)
    onDeleted(book.id)
    onClose()
  })

  return (
    <RoomModal open={book !== null} title="REMOVE BOOK" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-kanban-muted">
          Remove <span className="font-semibold text-kanban-text">{book?.title}</span> from your collection?
        </p>
        <FormError error={error} />
        <div className="flex gap-3">
          <Button variant="filled" color="danger" loading={loading} onClick={() => handleConfirm()} className="flex-1">
            Remove
          </Button>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </RoomModal>
  )
}
