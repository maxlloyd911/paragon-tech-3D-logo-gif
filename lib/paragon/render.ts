export const LOOP_SECONDS = 4
export const WORDMARK = 'PARAGON TECH'

// Shared angular velocity (rad/s) for the infinity's flow and the text's travel: two revolutions per loop.
export const S = (2 * Math.PI * 2) / LOOP_SECONDS
// Minimum clearance margin between letters and the infinity ribbon, in units of the mark size.
export const G_MIN = 0.008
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
  phase: number
  samples?: number
  wordmarkFamily?: string
  minLineWidth?: number
  infinityText?: boolean
  textPhase?: number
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
const PATH_SAMPLES = 360
const ENVELOPE_BINS = 720
const SMOOTH_WINDOW = 60
const DILATE_WINDOW = 60
const RIBBON_EXTENT = HALF_WIDTH * 0.85
const CAP_HALF_HEIGHT = 0.37
const GLYPH_RADIUS = 0.5
// Low-frequency exterior disturbance: amplitude (fraction of mark radius), integer wave number k, integer multiple of S.
const DISTURBANCE = [
  { amplitude: 0.02, k: 3, omega: 1 },
  { amplitude: 0.02, k: 5, omega: -2 },
  { amplitude: 0.02, k: 2, omega: 3 },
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
  bounds?: { width: number; height: number; margin: number },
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
      let gx = points[j].x + nx * offset
      let gy = points[j].y + ny * offset
      if (bounds) {
        gx = Math.min(bounds.width - bounds.margin, Math.max(bounds.margin, gx))
        gy = Math.min(bounds.height - bounds.margin, Math.max(bounds.margin, gy))
      }
      generated.push({ x: gx, y: gy })
      centerline.push({ x: points[j].x, y: points[j].y })
    }
  }

  // The outer loop of the generated points is their convex hull: one non-crossing curve that never folds back
  // on itself at the waist, so letters cannot pile up there.
  const sorted = generated.slice().sort((p, q) => p.x - q.x || p.y - q.y)
  const turn = (o: { x: number; y: number }, p: { x: number; y: number }, q: { x: number; y: number }) =>
    (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x)
  const half = (points: { x: number; y: number }[]) => {
    const chain: { x: number; y: number }[] = []
    for (const point of points) {
      while (chain.length >= 2 && turn(chain[chain.length - 2], chain[chain.length - 1], point) <= 0) chain.pop()
      chain.push(point)
    }
    chain.pop()
    return chain
  }
  const hull = [...half(sorted), ...half(sorted.slice().reverse())]
  const filled = Array.from({ length: ENVELOPE_BINS }, (_, i) => {
    const phi = -Math.PI + (TAU * (i + 0.5)) / ENVELOPE_BINS
    const ux = Math.cos(phi)
    const uy = Math.sin(phi)
    let best = 0
    for (let j = 0; j < hull.length; j++) {
      const p0 = hull[j]
      const p1 = hull[(j + 1) % hull.length]
      const ex = p1.x - p0.x
      const ey = p1.y - p0.y
      const den = ux * ey - uy * ex
      if (Math.abs(den) < 1e-9) continue
      const ox = p0.x - cx
      const oy = p0.y - cy
      const t = (ox * ey - oy * ex) / den
      const w = (ox * uy - oy * ux) / den
      if (t > 0 && w >= -1e-6 && w <= 1 + 1e-6) best = Math.max(best, t)
    }
    return best
  })

  // Dilate then average with the same window: smooth, and never closer to the figure than the generated points.
  const wrap = (i: number) => (i + ENVELOPE_BINS) % ENVELOPE_BINS
  const dilated = filled.map((_, i) => {
    let m = 0
    for (let w = -DILATE_WINDOW; w <= DILATE_WINDOW; w++) m = Math.max(m, filled[wrap(i + w)])
    return m
  })
  const smooth = dilated.map((_, i) => {
    let sum = 0
    for (let w = -SMOOTH_WINDOW; w <= SMOOTH_WINDOW; w++) sum += dilated[wrap(i + w)]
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
  flow: number,
  family: string,
) {
  const cx = width / 2
  const cy = height / 2
  const psi = TAU * flow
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
  const sizing = buildPath(project, cx, cy, size, psi, ribbon + dMax + size * G_MIN)
  const fontSize = (sizing.length * 1.1 * 100) / metrics.totalAdvance

  const gMin = ribbon + fontSize * CAP_HALF_HEIGHT + size * G_MIN
  const gEff = Math.max(size * G_BASE, gMin + dMax)
  const { path, length, centerline } = buildPath(project, cx, cy, size, psi, gEff, { width, height, margin: fontSize * GLYPH_RADIUS })

  const spacing = length / ((metrics.totalAdvance * fontSize) / 100)
  const required = ribbon + fontSize * GLYPH_RADIUS + size * G_MIN
  const fadeBand = size * 0.03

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
    const visibility = Math.min(1, Math.max(0, (nearest - required) / fadeBand))
    if (visibility <= 0) continue

    ctx.save()
    ctx.globalAlpha = visibility
    ctx.translate(point.x, point.y)
    ctx.rotate(point.angle)
    ctx.fillText(metrics.characters[index], 0, 0)
    ctx.restore()
  }
  ctx.restore()
}

export function drawParagon(ctx: CanvasRenderingContext2D, options: DrawOptions) {
  const { width, height, phase, samples, wordmarkFamily, minLineWidth, infinityText } = options
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, width, height)

  if (infinityText) {
    // One shared clock: psi = S * t drives both the infinity's flow and the text's travel.
    const flow = (S * phase * LOOP_SECONDS) / TAU
    const size = wordmarkFamily
      ? Math.min(width * 0.335, height * 0.335)
      : Math.min(width * 0.37, height * 0.62)
    drawMark(ctx, width / 2, height / 2, size, flow, samples, minLineWidth)
    drawInfinityWordmark(ctx, width, height, flow, wordmarkFamily ?? 'Arial, sans-serif')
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
