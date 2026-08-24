import { ok, err } from '@/lib/server-utils'

export const GET = async (request: Request) => {
  const { searchParams } = new URL(request.url)
  const query = searchParams.get('q')?.trim()

  if (!query) return err('Query parameter "q" is required', 400)

  try {
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=12&fields=key,title,author_name,cover_i,first_publish_year`
    
    const response = await fetch(url)
    
    if (!response.ok) {
      console.error('Open Library search responded with', response.status, response.statusText)
      return err('Failed to fetch from Open Library', 502)
    }

    const data = (await response.json()) as { docs?: unknown[] }
    return ok({ docs: data.docs ?? [] })
  } catch (error) {
    console.error('Open Library search failed:', error)
    return err('Could not reach Open Library. Check your connection.', 502)
  }
}
