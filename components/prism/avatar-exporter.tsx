'use client'

import { useEffect, useRef, useState } from 'react'
import { GIFEncoder } from 'gifenc'
import { Download, Loader2 } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { LOOP_SECONDS, PrismLogo, type PrismLogoHandle } from '@/components/prism/prism-logo'

const FRAMES = 96
const OUTPUT_SIZE = 128
const PALETTE = Array.from({ length: 16 }, (_, i) => {
  const value = Math.round((i * 255) / 15)
  return [value, value, value]
})

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

async function encodeLoop(handle: PrismLogoHandle, onProgress: (progress: number) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = OUTPUT_SIZE
  canvas.height = OUTPUT_SIZE
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('GIF export could not start.')
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'

  const encoder = GIFEncoder()
  const frameDelay = Math.round((LOOP_SECONDS * 1000) / FRAMES)
  const indices = new Uint8Array(OUTPUT_SIZE * OUTPUT_SIZE)

  for (let frame = 0; frame < FRAMES; frame++) {
    const source = handle.renderFrame(frame / FRAMES)
    if (!source) throw new Error('The animated mark is not ready yet.')
    context.fillStyle = '#000000'
    context.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE)
    const crop = Math.min(source.width, source.height)
    context.drawImage(
      source,
      (source.width - crop) / 2,
      (source.height - crop) / 2,
      crop,
      crop,
      0,
      0,
      OUTPUT_SIZE,
      OUTPUT_SIZE,
    )

    const { data } = context.getImageData(0, 0, OUTPUT_SIZE, OUTPUT_SIZE)
    for (let pixel = 0, channel = 0; pixel < indices.length; pixel++, channel += 4) {
      const luminance = (data[channel] * 0.299 + data[channel + 1] * 0.587 + data[channel + 2] * 0.114) / 17
      indices[pixel] = Math.min(15, Math.round(luminance))
    }
    encoder.writeFrame(indices, OUTPUT_SIZE, OUTPUT_SIZE, {
      palette: PALETTE,
      delay: frameDelay,
      repeat: 0,
    })
    onProgress((frame + 1) / FRAMES)
    if (frame % 4 === 3) await nextTick()
  }

  encoder.finish()
  return new Blob([encoder.bytes() as BlobPart], { type: 'image/gif' })
}

export function AvatarExporter() {
  const handleRef = useRef<PrismLogoHandle | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<{ url: string; kb: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url)
  }, [result])

  const downloadGif = async () => {
    const handle = handleRef.current
    if (!handle || progress !== null) return
    setError(null)
    setProgress(0)
    try {
      const blob = await encodeLoop(handle, setProgress)
      const url = URL.createObjectURL(blob)
      setResult({ url, kb: Math.round(blob.size / 1024) })
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'prism-logo.gif'
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'GIF export failed. Please try again.')
    } finally {
      handle.release()
      setProgress(null)
    }
  }

  const busy = progress !== null

  return (
    <div className="flex flex-col gap-8">
      <div className="mx-auto aspect-square w-full max-w-[420px] overflow-hidden border border-border">
        <PrismLogo handleRef={handleRef} speed={1} />
      </div>

      <div className="flex flex-wrap items-center gap-x-8 gap-y-6">
        <div className="flex flex-col gap-3">
          <span className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Profile scale</span>
          <div className="flex items-end gap-4">
            <div className="size-12 overflow-hidden border border-border">
              <PrismLogo speed={1} />
            </div>
            <div className="size-24 overflow-hidden border border-border">
              <PrismLogo speed={1} />
            </div>
          </div>
          <span className="text-xs text-muted-foreground">48 px · 96 px</span>
        </div>

        <div className="flex flex-1 flex-col items-start gap-3">
          <Button onClick={downloadGif} disabled={busy} className="rounded-none uppercase tracking-[0.22em]" size="lg">
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
            {busy ? `Rendering ${Math.round((progress ?? 0) * 100)}%` : 'Download GIF'}
          </Button>
          <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
            Square {OUTPUT_SIZE} px · {LOOP_SECONDS} second seamless loop · compact 16-tone palette.
          </p>
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        </div>
      </div>

      {result && (
        <div className="flex items-center gap-6 border-t border-border pt-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={result.url} alt="Preview of the downloaded looping logo GIF" width={96} height={96} className="size-24 border border-border" />
          <div className="flex flex-col gap-3">
            <span className="text-xs uppercase tracking-[0.24em] text-muted-foreground">
              prism-logo.gif · {result.kb} KB
            </span>
            <a
              href={result.url}
              download="prism-logo.gif"
              className={cn(buttonVariants({ variant: 'outline' }), 'rounded-none uppercase tracking-[0.22em]')}
            >
              <Download aria-hidden />
              Download again
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
