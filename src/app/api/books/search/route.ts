import { requireAuth, ok, err } from '@/lib/server-utils'
import { extractIsbn13, normalizeOpenLibraryKey, normalizeSubjects } from '@/lib/book-validation'
import type { OpenLibSearchResult } from '@/types/book'

type RawOpenLibDoc = {
  key?: string;
  title?: string;
  author_name?: string[];
  cover_i?: number;
  first_publish_year?: number;
  number_of_pages_median?: number;
  isbn?: string[];
  subject?: string[];
}

export const GET = async (request: Request) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { searchParams } = new URL(request.url)
  const query = searchParams.get('q')?.trim()

  if (!query) return err('Query parameter "q" is required', 400)
  if (query.length > 200) return err('Search query is too long', 422)

  try {
    const fields =
      'key,title,author_name,cover_i,first_publish_year,number_of_pages_median,isbn,subject'
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=12&fields=${fields}`

    const response = await fetch(url, {
      headers: { 'User-Agent': 'BookRoom/1.0 (https://mybookroom.vercel.app)' },
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 3600 },
    })

    if (!response.ok) {
      return err('Failed to fetch from Open Library', 502)
    }

    const data = (await response.json()) as { docs?: RawOpenLibDoc[] }
    const docs: OpenLibSearchResult[] = (data.docs ?? [])
      .filter((doc): doc is RawOpenLibDoc & { key: string; title: string } =>
        Boolean(doc.key && doc.title),
      )
      .map((doc) => ({
        key: normalizeOpenLibraryKey(doc.key) ?? doc.key,
        title: doc.title,
        author: doc.author_name?.[0] ?? null,
        author_name: doc.author_name,
        cover_i: doc.cover_i,
        coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : null,
        first_publish_year: doc.first_publish_year,
        pageCount:
          typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 0
            ? Math.round(doc.number_of_pages_median)
            : null,
        isbn13: extractIsbn13(doc.isbn),
        subjects: normalizeSubjects(doc.subject),
      }))

    return ok({ docs })
  } catch {
    return err('Could not reach Open Library. Check your connection.', 502)
  }
}
