export const T = 2
export const LOOP_SECONDS = T
export const WORDMARK = 'PARAGON TECH'

const S = (2 * Math.PI) / T
// Minimum exterior clearance, measured in units of the mark size.
export const g_min = 0.008
// Base offset gap of the text path from the infinity centerline, in units of the mark size.
export const G_BASE = 0.12

const TAU = Math.PI * 2
const LINE_COUNT = 14
const HALF_WIDTH = 0.17
const DEPTH = 0.3
const Y_STRETCH = 1.32
const CAMERA_DISTANCE = 4.2

type Vec3 = [number, number, number]

export type DrawOptions = {
  width: number
  height: number
  t: number
  samples?: number
  wordmarkFamily?: string
  minLineWidth?: number
  infinityText?: boolean
}

function curve(t: number): Vec3 {
  const s = Math.sin(t)
  const c = Math.cos(t)
  const den = 1 + s * s
  return [c / den, (Y_STRETCH * s * c) / den, DEPTH * s]
}

function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

function makeRotation(yaw: number, pitch: number, roll: number) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw)
  const cp = Math.cos(pitch), sp = Math.sin(pitch)
  const cr = Math.cos(roll), sr = Math.sin(roll)
  return (v: Vec3): Vec3 => {
    const x1 = v[0] * cy + v[2] * sy
    const z1 = -v[0] * sy + v[2] * cy
    const y2 = v[1] * cp - z1 * sp
    const z2 = v[1] * sp + z1 * cp
    return [x1 * cr - y2 * sr, x1 * sr + y2 * cr, z2]
  }
}

type Chunk = {
  depth: number
  occlude: boolean
  pad: number[]
  lines: { width: number; alpha: number; points: number[] }[]
}

export function drawMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  phase: number,
  samples = 360,
  minLineWidth = 0.5,
) {
  const angle = TAU * phase
  const breathe = 1 + 0.055 * Math.sin(angle)
  const rotate = makeRotation(0.32 * Math.sin(angle), 0.34 + 0.12 * Math.cos(angle), -0.12 + 0.04 * Math.sin(angle))
  const scale = size * breathe

  const project = (p: Vec3) => {
    const r = rotate(p)
    const k = CAMERA_DISTANCE / (CAMERA_DISTANCE - r[2])
    return { x: cx + r[0] * scale * k, y: cy - r[1] * scale * k, z: r[2], k }
  }

  const offsets = Array.from({ length: LINE_COUNT }, (_, i) => (2 * i) / (LINE_COUNT - 1) - 1)

  const frames = Array.from({ length: samples + 1 }, (_, j) => {
    const t = (TAU * j) / samples
    const c = curve(t)
    const tangent = normalize(
      (() => {
        const a = curve(t + 1e-3)
        const b = curve(t - 1e-3)
        return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] as Vec3
      })(),
    )
    const n0 = normalize([-tangent[1], tangent[0], 0])
    const b0 = cross(tangent, n0)
    const twist = 2 * t + Math.PI * phase
    const w: Vec3 = [
      Math.cos(twist) * n0[0] + Math.sin(twist) * b0[0],
      Math.cos(twist) * n0[1] + Math.sin(twist) * b0[1],
      Math.cos(twist) * n0[2] + Math.sin(twist) * b0[2],
    ]
    const facing = Math.abs(rotate(cross(tangent, w))[2])
    const points = offsets.map((o) =>
      project([c[0] + o * HALF_WIDTH * w[0], c[1] + o * HALF_WIDTH * w[1], c[2] + o * HALF_WIDTH * w[2]]),
    )
    const padWidth = HALF_WIDTH + 0.035
    const edgeA = project([c[0] + padWidth * w[0], c[1] + padWidth * w[1], c[2] + padWidth * w[2]])
    const edgeB = project([c[0] - padWidth * w[0], c[1] - padWidth * w[1], c[2] - padWidth * w[2]])
    return { t, c, facing, points, edgeA, edgeB, depth: rotate(c)[2] }
  })

  const step = Math.max(2, Math.round(samples / 120))
  const chunks: Chunk[] = []
  for (let j0 = 0; j0 < samples; j0 += step) {
    const j1 = Math.min(samples, j0 + step)
    const mid = frames[Math.round((j0 + j1) / 2)]
    const tm = (frames[j0].t + frames[j1].t) / 2
    const radial = Math.min(1, Math.abs(mid.c[0]))
    const depthShade = 0.72 + 0.28 * ((mid.depth / DEPTH + 1) / 2)
    const shade = (0.26 + 0.74 * Math.pow(mid.facing, 0.75)) * depthShade

    const pad: number[] = []
    for (let j = j0; j <= j1; j++) pad.push(frames[j].edgeA.x, frames[j].edgeA.y)
    for (let j = j1; j >= j0; j--) pad.push(frames[j].edgeB.x, frames[j].edgeB.y)

    const lines = offsets.map((offset, i) => {
      const edge = Math.abs(offset)
      const pulse = Math.pow(0.5 + 0.5 * Math.cos(3 * tm - 3 * TAU * phase - edge * 1.4), 14)
      let width = size * 0.0068 * (0.5 + 0.85 * Math.pow(edge, 1.4)) * (0.62 + 0.55 * radial) * mid.points[i].k
      let alpha = Math.min(1, shade * (0.82 + 0.18 * edge) + pulse * 0.62)
      if (width < minLineWidth) {
        alpha *= width / minLineWidth
        width = minLineWidth
      }
      const points: number[] = []
      for (let j = j0; j <= j1; j++) points.push(frames[j].points[i].x, frames[j].points[i].y)
      return { width, alpha, points }
    })

    chunks.push({ depth: mid.depth, occlude: radial < 0.42, pad, lines })
  }

  chunks.sort((p, q) => p.depth - q.depth)

  ctx.save()
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#ffffff'
  ctx.fillStyle = '#000000'
  for (const chunk of chunks) {
    if (chunk.occlude) {
      ctx.globalAlpha = 1
      ctx.beginPath()
      ctx.moveTo(chunk.pad[0], chunk.pad[1])
      for (let k = 2; k < chunk.pad.length; k += 2) ctx.lineTo(chunk.pad[k], chunk.pad[k + 1])
      ctx.closePath()
      ctx.fill()
    }
    for (const line of chunk.lines) {
      ctx.globalAlpha = line.alpha
      ctx.lineWidth = line.width
      ctx.beginPath()
      ctx.moveTo(line.points[0], line.points[1])
      for (let k = 2; k < line.points.length; k += 2) ctx.lineTo(line.points[k], line.points[k + 1])
      ctx.stroke()
    }
  }
  ctx.restore()
}

export function drawWordmark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  targetWidth: number,
  family: string,
) {
  const tracking = 0.1
  const chars = WORDMARK.split('')
  ctx.save()
  ctx.font = `800 100px ${family}`
  const raw = chars.reduce((sum, ch) => sum + ctx.measureText(ch).width, 0) + tracking * 100 * (chars.length - 1)
  const size = (100 * targetWidth) / raw
  ctx.font = `800 ${size}px ${family}`
  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'middle'
  let x = cx - targetWidth / 2
  for (const ch of chars) {
    ctx.fillText(ch, x, cy)
    x += ctx.measureText(ch).width + tracking * size
  }
  ctx.restore()
}

type GlyphMetrics = { characters: string[]; advances: number[]; totalAdvance: number }
type PathPoint = { x: number; y: number; distance: number }
type PathLayout = { path: PathPoint[]; length: number; centerline: { x: number; y: number }[] }

const glyphMetrics = new Map<string, GlyphMetrics>()
const TEXT_REPEATS = 4
const TEXT_TRACKING = 0.08
const PATH_SAMPLES = 1024
const ENVELOPE_BINS = 1024
const SMOOTH_WINDOW = 4
const DILATE_WINDOW = 4
const RIBBON_EXTENT = HALF_WIDTH + 0.035
const CAP_HALF_HEIGHT = 0.37
const GLYPH_RADIUS = 0.5
// Low-frequency exterior disturbance: amplitude (fraction of mark radius), integer wave number k, integer multiple of S.
const DISTURBANCE = [
  { amplitude: 0.02, k: 2, omega: 1 },
  { amplitude: 0.02, k: 3, omega: -2 },
  { amplitude: 0.02, k: 5, omega: 3 },
]
const DISTURBANCE_MAX = DISTURBANCE.reduce((sum, term) => sum + term.amplitude, 0)

function disturbance(theta: number, psi: number) {
  let total = 0
  for (const term of DISTURBANCE) total += term.amplitude * Math.sin(term.k * theta + term.omega * psi)
  return total
}

function buildPath(
  project: (theta: number) => { x: number; y: number },
  cx: number,
  cy: number,
  size: number,
  psi: number,
  gap: number,
): PathLayout {
  const lobe = (from: number, to: number) =>
    Array.from({ length: PATH_SAMPLES + 1 }, (_, j) => {
      const theta = from + ((to - from) * j) / PATH_SAMPLES
      return { theta, ...project(theta) }
    })
  const lobes = [lobe(-Math.PI / 2, Math.PI / 2), lobe(Math.PI / 2, (3 * Math.PI) / 2)]

  // P(theta, t) = L(theta) + (g + D(theta, t)) * N(theta), with N pointing away from the lobe centre.
  const generated: { x: number; y: number }[] = []
  const centerline: { x: number; y: number }[] = []
  for (const points of lobes) {
    const mx = points.reduce((sum, p) => sum + p.x, 0) / points.length
    const my = points.reduce((sum, p) => sum + p.y, 0) / points.length
    for (let j = 0; j < points.length; j++) {
      const a = points[Math.max(0, j - 1)]
      const b = points[Math.min(points.length - 1, j + 1)]
      const tx = b.x - a.x
      const ty = b.y - a.y
      const tl = Math.hypot(tx, ty) || 1
      let nx = -ty / tl
      let ny = tx / tl
      if (nx * (points[j].x - mx) + ny * (points[j].y - my) < 0) {
        nx = -nx
        ny = -ny
      }
      const offset = gap + size * disturbance(points[j].theta, psi)
      generated.push({ x: points[j].x + nx * offset, y: points[j].y + ny * offset })
      centerline.push({ x: points[j].x, y: points[j].y })
    }
  }

  // A conservative radial envelope joins the two lobes without allowing their disturbed contours to cross.
  const radii = new Array<number>(ENVELOPE_BINS).fill(-1)
  for (const point of generated) {
    const dx = point.x - cx
    const dy = point.y - cy
    const angle = Math.atan2(dy, dx)
    const bin = Math.floor(((angle + Math.PI) / TAU) * ENVELOPE_BINS) % ENVELOPE_BINS
    radii[bin] = Math.max(radii[bin], Math.hypot(dx, dy))
  }
  const known = radii.map((radius, index) => (radius >= 0 ? index : -1)).filter((index) => index >= 0)
  const filled = radii.slice()
  for (let index = 0; index < ENVELOPE_BINS; index++) {
    if (radii[index] >= 0) continue
    let previous = known.length - 1
    for (let slot = 0; slot < known.length; slot++) {
      if (known[slot] < index) previous = slot
      else break
    }
    const next = (previous + 1) % known.length
    const start = known[previous]
    const end = known[next]
    const span = (end - start + ENVELOPE_BINS) % ENVELOPE_BINS || ENVELOPE_BINS
    const offset = (index - start + ENVELOPE_BINS) % ENVELOPE_BINS
    filled[index] = radii[start] + (radii[end] - radii[start]) * (offset / span)
  }

  // Dilation preserves the conservative clearance before the contour is smoothed.
  const wrap = (index: number) => (index + ENVELOPE_BINS) % ENVELOPE_BINS
  const dilated = filled.map((_, index) => {
    let maximum = 0
    for (let offset = -DILATE_WINDOW; offset <= DILATE_WINDOW; offset++) {
      maximum = Math.max(maximum, filled[wrap(index + offset)])
    }
    return maximum
  })
  const smooth = dilated.map((_, index) => {
    let sum = 0
    for (let offset = -SMOOTH_WINDOW; offset <= SMOOTH_WINDOW; offset++) sum += dilated[wrap(index + offset)]
    return sum / (2 * SMOOTH_WINDOW + 1)
  })

  // Increasing angle runs clockwise on screen, so glyph tops face outward.
  const path: PathPoint[] = Array.from({ length: ENVELOPE_BINS + 1 }, (_, i) => {
    const phi = -Math.PI + (TAU * i) / ENVELOPE_BINS
    const r = smooth[i % ENVELOPE_BINS]
    return { x: cx + r * Math.cos(phi), y: cy + r * Math.sin(phi), distance: 0 }
  })
  let length = 0
  for (let j = 1; j < path.length; j++) {
    length += Math.hypot(path[j].x - path[j - 1].x, path[j].y - path[j - 1].y)
    path[j].distance = length
  }
  return { path, length, centerline }
}

function expandPath(layout: PathLayout, cx: number, cy: number, expansion: number): PathLayout {
  const path = layout.path.map((point) => {
    const dx = point.x - cx
    const dy = point.y - cy
    const radius = Math.hypot(dx, dy) || 1
    return { x: point.x + (dx / radius) * expansion, y: point.y + (dy / radius) * expansion, distance: 0 }
  })
  let length = 0
  for (let index = 1; index < path.length; index++) {
    length += Math.hypot(path[index].x - path[index - 1].x, path[index].y - path[index - 1].y)
    path[index].distance = length
  }
  return { ...layout, path, length }
}

function pointAtDistance(path: PathPoint[], length: number, distance: number) {
  const d = ((distance % length) + length) % length
  let low = 0
  let high = path.length - 1
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (path[mid].distance < d) low = mid
    else high = mid
  }
  const a = path[low]
  const b = path[high]
  const progress = (d - a.distance) / (b.distance - a.distance || 1)
  return { x: a.x + (b.x - a.x) * progress, y: a.y + (b.y - a.y) * progress, angle: Math.atan2(b.y - a.y, b.x - a.x) }
}

export function drawInfinityWordmark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  family: string,
) {
  const cx = width / 2
  const cy = height / 2
  const psi = S * t
  const flow = (t / T) % 1
  const angle = psi
  const breathe = 1 + 0.055 * Math.sin(angle)
  const rotate = makeRotation(0.32 * Math.sin(angle), 0.34 + 0.12 * Math.cos(angle), -0.12 + 0.04 * Math.sin(angle))
  const size = Math.min(width * 0.335, height * 0.335) * breathe
  const project = (theta: number) => {
    const r = rotate(curve(theta))
    const k = CAMERA_DISTANCE / (CAMERA_DISTANCE - r[2])
    return { x: cx + r[0] * size * k, y: cy - r[1] * size * k }
  }

  let metrics = glyphMetrics.get(family)
  if (!metrics) {
    ctx.save()
    ctx.font = `800 100px ${family}`
    const characters = [...`${WORDMARK} • `.repeat(TEXT_REPEATS)]
    const advances = characters.map((c) => ctx.measureText(c).width + 100 * TEXT_TRACKING)
    ctx.restore()
    metrics = { characters, advances, totalAdvance: advances.reduce((sum, a) => sum + a, 0) }
    if (glyphMetrics.size >= 24) glyphMetrics.clear()
    glyphMetrics.set(family, metrics)
  }

  const ribbon = size * RIBBON_EXTENT
  const dMax = size * DISTURBANCE_MAX
  const sampledGap = ribbon + dMax + size * g_min
  const sampled = buildPath(project, cx, cy, size, psi, sampledGap)
  const fontSize = (sampled.length * 1.1 * 100) / metrics.totalAdvance

  const minimumGap = ribbon + fontSize * CAP_HALF_HEIGHT + size * g_min
  const gEff = Math.max(size * G_BASE, minimumGap + dMax)
  const { path, length, centerline } = expandPath(sampled, cx, cy, gEff - sampledGap)

  const spacing = length / ((metrics.totalAdvance * fontSize) / 100)
  const required = ribbon + fontSize * GLYPH_RADIUS + size * g_min
  ctx.save()
  ctx.font = `800 ${fontSize}px ${family}`
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const travel = length * flow
  let distance = 0
  for (let index = 0; index < metrics.characters.length; index++) {
    const advance = ((metrics.advances[index] * fontSize) / 100) * spacing
    const point = pointAtDistance(path, length, distance + advance / 2 + travel)
    distance += advance

    let nearest = Infinity
    for (let j = 0; j < centerline.length; j += 3) {
      const d = Math.hypot(point.x - centerline[j].x, point.y - centerline[j].y)
      if (d < nearest) nearest = d
    }
    if (nearest < required) continue

    ctx.save()
    ctx.translate(point.x, point.y)
    ctx.rotate(point.angle)
    ctx.fillText(metrics.characters[index], 0, 0)
    ctx.restore()
  }
  ctx.restore()
}

export function renderFrame(ctx: CanvasRenderingContext2D, options: DrawOptions) {
  const { width, height, t, samples, wordmarkFamily, minLineWidth, infinityText } = options
  const phase = (t / T) % 1
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, width, height)

  if (infinityText) {
    const flow = (S * t) / TAU
    const size = wordmarkFamily
      ? Math.min(width * 0.335, height * 0.335)
      : Math.min(width * 0.37, height * 0.62)
    drawMark(ctx, width / 2, height / 2, size, flow, samples, minLineWidth)
    drawInfinityWordmark(ctx, width, height, t, wordmarkFamily ?? 'Arial, sans-serif')
    return
  }

  if (wordmarkFamily) {
    const size = Math.min(width * 0.335, height * 0.335)
    drawMark(ctx, width / 2, height * 0.41, size, phase, samples, minLineWidth)
    drawWordmark(ctx, width / 2, height * 0.815, Math.min(width, height) * 0.8, wordmarkFamily)
    return
  }

  const size = Math.min(width * 0.37, height * 0.62)
  drawMark(ctx, width / 2, height / 2, size, phase, samples, minLineWidth)
}
