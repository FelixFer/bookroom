import { describe, expect, it } from 'vitest'
import { getBookmarkColor } from '@/lib/bookmarks'

describe('bookmark colors', () => {
  it.each([
    [1, '#4C7DFF'],
    [2, '#3FAF7A'],
    [3, '#D94A4A'],
    [4, '#9C72D9'],
    [5, '#D9A441'],
  ])('maps slot %i to its color', (slot, color) => {
    expect(getBookmarkColor(slot)).toBe(color)
  })

  it('returns undefined for null and out-of-range slots', () => {
    expect(getBookmarkColor(null)).toBeUndefined()
    expect(getBookmarkColor(0)).toBeUndefined()
    expect(getBookmarkColor(6)).toBeUndefined()
  })
})
