'use client'

import { useEffect, useRef, useState } from 'react'
import { GIFEncoder } from 'gifenc'
import { Download, Loader2 } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { LOOP_SECONDS, PrismLogo, type PrismLogoHandle } from '@/components/prism/prism-logo'

const FRAMES = 100
const OUTPUT_SIZE = 192
const PALETTE = Array.from({ length: 16 }, (_, i) => {
  const v = Math.round((i * 255) / 15)
  return [v, v, v]
})

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

async function encodeLoop(handle: PrismLogoHandle, onProgress: (p: number) => void) {
  const out = document.createElement('canvas')
  out.width = OUTPUT_SIZE
  out.height = OUTPUT_SIZE
  const ctx = out.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('2D context unavailable')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const gif = GIFEncoder()
  const delay = Math.round((LOOP_SECONDS * 1000) / FRAMES)
  const index = new Uint8Array(OUTPUT_SIZE * OUTPUT_SIZE)

  for (let i = 0; i < FRAMES; i++) {
    const source = handle.renderFrame(i / FRAMES)
    if (!source) throw new Error('Canvas not ready')
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE)
    const side = Math.min(source.width, source.height)
    ctx.drawImage(
      source,
      (source.width - side) / 2,
      (source.height - side) / 2,
      side,
      side,
      0,
      0,
      OUTPUT_SIZE,
      OUTPUT_SIZE,
    )
    const { data } = ctx.getImageData(0, 0, OUTPUT_SIZE, OUTPUT_SIZE)
    for (let p = 0, q = 0; p < index.length; p++, q += 4) {
      const luma = (data[q] * 0.299 + data[q + 1] * 0.587 + data[q + 2] * 0.114) / 17
      index[p] = Math.min(15, Math.round(luma))
    }
    gif.writeFrame(index, OUTPUT_SIZE, OUTPUT_SIZE, { palette: PALETTE, delay, repeat: 0 })
    onProgress((i + 1) / FRAMES)
    if (i % 4 === 3) await nextTick()
  }

  gif.finish()
  return new Blob([gif.bytes() as BlobPart], { type: 'image/gif' })
}

export function AvatarExporter() {
  const handleRef = useRef<PrismLogoHandle | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [result, setResult] = useState<{ url: string; kb: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (result) URL.revokeObjectURL(result.url)
    }
  }, [result])

  const exportGif = async () => {
    const handle = handleRef.current
    if (!handle) return
    setError(null)
    setProgress(0)
    try {
      const blob = await encodeLoop(handle, setProgress)
      setResult({ url: URL.createObjectURL(blob), kb: Math.round(blob.size / 1024) })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      handle.release()
      setProgress(null)
    }
  }

  const busy = progress !== null

  return (
    <div className="flex flex-col gap-8">
      <div className="mx-auto aspect-square w-full max-w-[420px] border border-border">
        <PrismLogo handleRef={handleRef} showGrid={false} />
      </div>

      <div className="flex flex-wrap items-center gap-x-8 gap-y-6">
        <div className="flex flex-col gap-3">
          <span className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Avatar test</span>
          <div className="flex items-end gap-4">
            <div className="size-12 border border-border">
              <PrismLogo showGrid={false} />
            </div>
            <div className="size-24 border border-border">
              <PrismLogo showGrid={false} />
            </div>
          </div>
          <span className="text-xs text-muted-foreground">Live at 48px and 96px</span>
        </div>

        <div className="flex flex-1 flex-col items-start gap-3">
          <Button
            onClick={exportGif}
            disabled={busy}
            className="rounded-none uppercase tracking-[0.25em]"
            size="lg"
          >
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
            {busy ? `Recording ${Math.round((progress ?? 0) * 100)}%` : 'Export GIF'}
          </Button>
          <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
            Records the {LOOP_SECONDS} second loop frame by frame at {OUTPUT_SIZE}×{OUTPUT_SIZE}, 16 grays, ready
            for an email profile picture.
          </p>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
        </div>
      </div>

      {result && (
        <div className="flex items-center gap-6 border-t border-border pt-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={result.url} alt="Exported looping GIF avatar preview" width={96} height={96} className="size-24 border border-border" />
          <div className="flex flex-col gap-3">
            <span className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
              paragon-prism.gif · {result.kb} KB
            </span>
            <a
              href={result.url}
              download="paragon-prism.gif"
              className={cn(buttonVariants({ variant: 'outline' }), 'rounded-none uppercase tracking-[0.25em]')}
            >
              <Download aria-hidden />
              Download
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
