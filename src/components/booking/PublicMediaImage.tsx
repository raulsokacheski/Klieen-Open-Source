'use client'

import Image from 'next/image'

type SizedProps = {
  src: string
  alt: string
  width: number
  height: number
  className?: string
  priority?: boolean
  sizes?: string
}

export function PublicMediaImage({
  src,
  alt,
  width,
  height,
  className,
  priority,
  sizes,
}: SizedProps) {
  return (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={height}
      className={className}
      sizes={sizes ?? `${width}px`}
      priority={priority}
      unoptimized
    />
  )
}

type FillProps = {
  src: string
  alt: string
  className?: string
  priority?: boolean
  /** Largura exibida em CSS — usado pelo next/image para gerar thumbnail adequado. */
  displayWidth: number
}

export function PublicMediaImageFill({
  src,
  alt,
  className,
  priority,
  displayWidth,
}: FillProps) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      className={className}
      sizes={`${displayWidth}px`}
      priority={priority}
      unoptimized
    />
  )
}
