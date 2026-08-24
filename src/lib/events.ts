export const BOOKS_UPDATED = 'books-updated'
export const BOOKMARKS_UPDATED = 'bookmarks-updated'
export const OPEN_BOOKMARKS = 'open-bookmarks'

export type AppEvent =
  | typeof BOOKS_UPDATED
  | typeof BOOKMARKS_UPDATED
  | typeof OPEN_BOOKMARKS

export const emitAppEvent = (event: AppEvent) =>
  window.dispatchEvent(new CustomEvent(event))
