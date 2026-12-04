export const LOOP_SECONDS = 4
export const WORDMARK = 'PARAGON TECH'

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

type InfinityGlyphLayout = {
  characters: string[]
  advances: number[]
  fontSize: number
  path: { x: number; y: number; distance: number }[]
  length: number
  crossings: { x: number; y: number }[]
  crossingClearance: number
}

type InfinityGlyphMetrics = {
  characters: string[]
  advances: number[]
  totalAdvance: number
}

const infinityGlyphMetrics = new Map<string, InfinityGlyphMetrics>()
const INFINITY_TEXT_REPEATS = 3
const INFINITY_TEXT_TRACKING = 0.08
const INFINITY_TEXT_ORBIT_SCALE = 1.3
const INFINITY_TEXT_VERTICAL_SCALE = 1.75
const INFINITY_TEXT_CROSSING_CLEARANCE = 0.42
const INFINITY_PATH_SAMPLES = 720

function createInfinityGlyphLayout(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  markPhase: number,
  family: string,
): InfinityGlyphLayout {
  const cx = width / 2
  const cy = height / 2
  const angle = TAU * markPhase
  const breathe = 1 + 0.055 * Math.sin(angle)
  const rotate = makeRotation(
    0.32 * Math.sin(angle),
    0.34 + 0.12 * Math.cos(angle),
    -0.12 + 0.04 * Math.sin(angle),
  )
  const size = Math.min(width * 0.335, height * 0.335) * breathe
  const project = (t: number) => {
    const point = curve(t)
    const rotated = rotate([
      point[0] * INFINITY_TEXT_ORBIT_SCALE,
      point[1] * INFINITY_TEXT_ORBIT_SCALE * INFINITY_TEXT_VERTICAL_SCALE,
      point[2] * INFINITY_TEXT_ORBIT_SCALE,
    ])
    const perspective = CAMERA_DISTANCE / (CAMERA_DISTANCE - rotated[2])
    return {
      x: cx + rotated[0] * size * perspective,
      y: cy - rotated[1] * size * perspective,
      distance: 0,
    }
  }
  const basePath = Array.from({ length: INFINITY_PATH_SAMPLES + 1 }, (_, index) =>
    project((TAU * index) / INFINITY_PATH_SAMPLES),
  )
  const path = basePath.map((point, index) => {
    const previous = basePath[(index - 1 + INFINITY_PATH_SAMPLES) % INFINITY_PATH_SAMPLES]
    const next = basePath[(index + 1) % INFINITY_PATH_SAMPLES]
    const tangentX = next.x - previous.x
    const tangentY = next.y - previous.y
    const tangentLength = Math.hypot(tangentX, tangentY) || 1
    let normalX = -tangentY / tangentLength
    let normalY = tangentX / tangentLength
    const radialX = point.x - cx
    const radialY = point.y - cy
    if (normalX * radialX + normalY * radialY < 0) {
      normalX *= -1
      normalY *= -1
    }
    const theta = (TAU * index) / INFINITY_PATH_SAMPLES
    const disturbance =
      size *
      (0.012 * Math.sin(3 * theta + TAU * markPhase) +
        0.01 * Math.sin(5 * theta - 2 * TAU * markPhase) +
        0.008 * Math.sin(2 * theta + 3 * TAU * markPhase))
    return {
      x: point.x + normalX * disturbance,
      y: point.y + normalY * disturbance,
      distance: 0,
    }
  })

  let length = 0
  for (let index = 1; index < path.length; index++) {
    length += Math.hypot(path[index].x - path[index - 1].x, path[index].y - path[index - 1].y)
    path[index].distance = length
  }

  let metrics = infinityGlyphMetrics.get(family)
  if (!metrics) {
    ctx.save()
    ctx.font = `800 100px ${family}`
    const characters = [...(`${WORDMARK} • `.repeat(INFINITY_TEXT_REPEATS))]
    const advances = characters.map(
      (character) => ctx.measureText(character).width + 100 * INFINITY_TEXT_TRACKING,
    )
    ctx.restore()
    metrics = {
      characters,
      advances,
      totalAdvance: advances.reduce((sum, advance) => sum + advance, 0),
    }
    if (infinityGlyphMetrics.size >= 24) infinityGlyphMetrics.clear()
    infinityGlyphMetrics.set(family, metrics)
  }

  return {
    ...metrics,
    fontSize: (length * 0.92 * 100) / metrics.totalAdvance,
    path,
    length,
    crossings: [project(Math.PI / 2), project((3 * Math.PI) / 2)],
    crossingClearance: size * INFINITY_TEXT_CROSSING_CLEARANCE,
  }
}

function pointAtDistance(layout: InfinityGlyphLayout, distance: number) {
  const normalizedDistance = ((distance % layout.length) + layout.length) % layout.length
  let low = 0
  let high = layout.path.length - 1

  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2)
    if (layout.path[middle].distance < normalizedDistance) low = middle
    else high = middle
  }

  const start = layout.path[low]
  const end = layout.path[high]
  const segmentLength = end.distance - start.distance || 1
  const progress = (normalizedDistance - start.distance) / segmentLength

  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress,
    angle: Math.atan2(end.y - start.y, end.x - start.x),
  }
}

export function drawInfinityWordmark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  markPhase: number,
  textPhase: number,
  family: string,
) {
  const layout = createInfinityGlyphLayout(ctx, width, height, markPhase, family)

  ctx.save()
  ctx.font = `800 ${layout.fontSize}px ${family}`
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  let distance = 0
  for (let index = 0; index < layout.characters.length; index++) {
    const advance = layout.advances[index] * layout.fontSize / 100
    const point = pointAtDistance(layout, distance + advance / 2 + layout.length * textPhase)
    ctx.save()
    ctx.translate(point.x, point.y)
    ctx.rotate(point.angle)
    if (
      layout.crossings.every(
        (crossing) => Math.hypot(point.x - crossing.x, point.y - crossing.y) >= layout.crossingClearance,
      )
    ) {
      ctx.fillText(layout.characters[index], 0, 0)
    }
    ctx.restore()
    distance += advance
  }
  ctx.restore()
}

export function drawParagon(ctx: CanvasRenderingContext2D, options: DrawOptions) {
  const { width, height, phase, samples, wordmarkFamily, minLineWidth, infinityText, textPhase } = options
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, width, height)

  if (infinityText) {
    const size = wordmarkFamily
      ? Math.min(width * 0.335, height * 0.335)
      : Math.min(width * 0.37, height * 0.62)
    drawMark(ctx, width / 2, height / 2, size, phase, samples, minLineWidth)
    drawInfinityWordmark(ctx, width, height, phase, textPhase ?? phase, wordmarkFamily ?? 'Arial, sans-serif')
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
