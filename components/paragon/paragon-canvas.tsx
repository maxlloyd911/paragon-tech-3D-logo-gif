'use client'

import { useEffect, useRef } from 'react'
import { display } from '@/app/fonts'
import { LOOP_SECONDS, drawParagon } from '@/lib/paragon/render'
import { cn } from '@/lib/utils'

type ParagonCanvasProps = {
  variant?: 'mark' | 'lockup'
  samples?: number
  className?: string
  label?: string
  circularText?: boolean
}

export function ParagonCanvas({
  variant = 'mark',
  samples = 360,
  className,
  label = 'Paragon Tech animated infinity ribbon',
  circularText = false,
}: ParagonCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let ratio = 1
    let frame = 0
    let visible = true

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      ratio = Math.min(window.devicePixelRatio || 1, 2)
      width = rect.width
      height = rect.height
      canvas.width = Math.max(1, Math.round(width * ratio))
      canvas.height = Math.max(1, Math.round(height * ratio))
    }

    const render = (now: number) => {
      if (visible && width > 0) {
        const phase = reducedMotion ? 0.12 : (now / 1000 / LOOP_SECONDS) % 1
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
        drawParagon(ctx, {
          width,
          height,
          phase,
          samples,
          minLineWidth: 0.55 / ratio + 0.15,
          wordmarkFamily: variant === 'lockup' ? display.style.fontFamily : undefined,
          circularText,
        })
      }
      frame = requestAnimationFrame(render)
    }

    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    })
    intersectionObserver.observe(canvas)
    resize()
    frame = requestAnimationFrame(render)

    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
    }
  }, [variant, samples, circularText])

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={circularText ? 'Paragon Tech infinity mark encircled by moving circular text' : label}
      className={cn('block size-full', className)}
    />
  )
}
