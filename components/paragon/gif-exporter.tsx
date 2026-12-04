'use client'

import { useEffect, useState } from 'react'
import { GIFEncoder } from 'gifenc'
import { Download, Loader2 } from 'lucide-react'
import { display } from '@/app/fonts'
import { Button } from '@/components/ui/button'
import { LOOP_SECONDS, TEXT_LOOP_SECONDS, drawParagon } from '@/lib/paragon/render'

const SIZE = 256
const SUPERSAMPLE = 2
const FRAMES = TEXT_LOOP_SECONDS * 60
const LEVELS = 16
const PALETTE = Array.from({ length: LEVELS }, (_, i) => {
  const value = Math.round((i * 255) / (LEVELS - 1))
  return [value, value, value]
})
const FILENAME = 'paragon-logo.gif'

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

async function encodeGif(onProgress: (value: number) => void) {
  const family = display.style.fontFamily
  await document.fonts.load(`800 40px ${family}`).catch(() => document.fonts.ready)

  const large = document.createElement('canvas')
  large.width = SIZE * SUPERSAMPLE
  large.height = SIZE * SUPERSAMPLE
  const largeCtx = large.getContext('2d')
  const small = document.createElement('canvas')
  small.width = SIZE
  small.height = SIZE
  const smallCtx = small.getContext('2d', { willReadFrequently: true })
  if (!largeCtx || !smallCtx) throw new Error('Canvas is unavailable in this browser.')
  smallCtx.imageSmoothingQuality = 'high'

  const encoder = GIFEncoder()
  const indices = new Uint8Array(SIZE * SIZE)

  for (let frame = 0; frame < FRAMES; frame++) {
    drawParagon(largeCtx, {
      width: large.width,
      height: large.height,
      phase: ((frame / FRAMES) * (TEXT_LOOP_SECONDS / LOOP_SECONDS)) % 1,
      textPhase: frame / FRAMES,
      samples: 300,
      minLineWidth: 1.1,
      infinityText: true,
      wordmarkFamily: family,
    })
    smallCtx.drawImage(large, 0, 0, SIZE, SIZE)
    const { data } = smallCtx.getImageData(0, 0, SIZE, SIZE)
    for (let p = 0, c = 0; p < indices.length; p++, c += 4) {
      const luminance = data[c] * 0.299 + data[c + 1] * 0.587 + data[c + 2] * 0.114
      indices[p] = Math.round((luminance / 255) * (LEVELS - 1))
    }
    encoder.writeFrame(indices, SIZE, SIZE, {
      palette: frame === 0 ? PALETTE : undefined,
      delay: frame % 3 === 2 ? 1 : 2,
      repeat: 0,
    })
    onProgress((frame + 1) / FRAMES)
    if (frame % 4 === 3) await nextTick()
  }

  encoder.finish()
  return new Blob([encoder.bytes()], { type: 'image/gif' })
}

function triggerDownload(url: string) {
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = FILENAME
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}

export function GifExporter() {
  const [status, setStatus] = useState<'idle' | 'encoding' | 'ready' | 'error'>('idle')
  const [progress, setProgress] = useState(0)
  const [file, setFile] = useState<{ url: string; bytes: number } | null>(null)

  useEffect(() => () => {
    if (file) URL.revokeObjectURL(file.url)
  }, [file])

  const handleDownload = async () => {
    setFile(null)
    setStatus('encoding')
    setProgress(0)
    try {
      const blob = await encodeGif(setProgress)
      const url = URL.createObjectURL(blob)
      setFile({ url, bytes: blob.size })
      setStatus('ready')
      triggerDownload(url)
    } catch {
      setStatus('error')
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-6">
        <Button
          size="lg"
          onClick={handleDownload}
          disabled={status === 'encoding'}
          className="h-12 gap-3 rounded-none px-7 font-display text-sm font-bold uppercase tracking-[0.2em]"
        >
          {status === 'encoding' ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="size-4" aria-hidden="true" />
          )}
          {status === 'encoding' ? `Rendering ${Math.round(progress * 100)}%` : 'Download GIF'}
        </Button>
        {file && (
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={file.url} alt="Exported Paragon Tech GIF" width={48} height={48} className="size-12" />
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
              {FILENAME} · {Math.round(file.bytes / 1024)} KB
            </p>
          </div>
        )}
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground" aria-live="polite">
        {status === 'error'
          ? 'The GIF could not be rendered. Please try again.'
          : `${SIZE}×${SIZE} px · ${TEXT_LOOP_SECONDS}s seamless loop · slow text orbit · 60 fps · ${LEVELS}-tone grayscale.`}
      </p>
    </div>
  )
}
