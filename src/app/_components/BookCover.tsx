'use client'

import { useState } from 'react'
import Image from 'next/image'

type Props = {
  coverUrl: string | null;
  title: string;
  className: string;
  placeholderClassName?: string;
};

const isOpenLibrary = (url: string) => {
  try {
    return new URL(url).hostname === 'covers.openlibrary.org'
  } catch {
    return false
  }
}

export const BookCover = ({ coverUrl, title, className, placeholderClassName }: Props) => {
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  const canRenderCover = Boolean(coverUrl) && failedUrl !== coverUrl

  if (canRenderCover && coverUrl) {
    const loaded = loadedUrl === coverUrl
    const handleLoad = () => setLoadedUrl(coverUrl)
    const handleError = () => setFailedUrl(coverUrl)
    const skeletonClass = `book-cover-skeleton ${loaded ? 'is-loaded' : ''} ${className}`

    if (isOpenLibrary(coverUrl)) {
      return (
        <div className={skeletonClass}>
          <Image
            src={coverUrl}
            alt={title}
            className="h-full w-full object-cover"
            width={96}
            height={144}
            onLoad={handleLoad}
            onError={handleError}
          />
        </div>
      )
    }
    return (
      <div className={skeletonClass}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverUrl}
          alt={title}
          className="h-full w-full object-cover"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={handleLoad}
          onError={handleError}
        />
      </div>
    )
  }
  if (!placeholderClassName) return null
  return (
    <div className={`flex shrink-0 items-center justify-center ${placeholderClassName}`}>
      <span aria-hidden="true">📖</span>
    </div>
  )
}
