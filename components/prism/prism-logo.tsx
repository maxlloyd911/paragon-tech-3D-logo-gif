'use client'

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'

/** Seconds for one seamless loop at speed = 1. */
export const LOOP_SECONDS = 5

export type PrismLogoHandle = {
  /** Renders the loop at phase u (0..1) and returns the WebGL canvas. */
  renderFrame: (u: number) => HTMLCanvasElement | null
  /** Hands control back to the live animation after exporting. */
  release: () => void
}

export type PrismLogoProps = {
  /** CSS size (number = px). Omit to fill the parent container. */
  size?: number | string
  /** 1 = a 5 second loop. 0.5 = a 10 second loop. */
  speed?: number
  showAxes?: boolean
  showGrid?: boolean
  /** Receives an imperative handle used by the GIF exporter. */
  handleRef?: React.MutableRefObject<PrismLogoHandle | null>
  className?: string
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

const D = 3.4 // 4D viewing distance
const SCALE = 0.82
const AXIS_LENGTH = 2.2

const VERTS = Array.from({ length: 16 }, (_, i) => ({
  x: i & 1 ? 1 : -1,
  y: i & 2 ? 1 : -1,
  z: i & 4 ? 1 : -1,
  w: i & 8 ? 1 : -1,
}))

type Edge = [number, number]
const OUTER: Edge[] = []
const INNER: Edge[] = []
const LINKS: Edge[] = []
for (let a = 0; a < 16; a++) {
  for (let b = a + 1; b < 16; b++) {
    const diff = a ^ b
    if (diff && (diff & (diff - 1)) === 0) {
      if (diff === 8) LINKS.push([a, b])
      else if (a & 8) INNER.push([a, b])
      else OUTER.push([a, b])
    }
  }
}

function buildGrid() {
  const extent = 3.2
  const step = 0.4
  const pieces = 28
  const pos: number[] = []
  const col: number[] = []
  const shade = (x: number, z: number) => {
    const r = Math.hypot(x, z) / extent
    const f = Math.max(0, 1 - r * r)
    return 0.2 * f * f
  }
  const push = (x: number, z: number) => {
    pos.push(x, 0, z)
    const s = shade(x, z)
    col.push(s, s, s)
  }
  for (let k = -extent; k <= extent + 1e-6; k += step) {
    for (let p = 0; p < pieces; p++) {
      const a = -extent + (2 * extent * p) / pieces
      const b = -extent + (2 * extent * (p + 1)) / pieces
      push(a, k)
      push(b, k)
      push(k, a)
      push(k, b)
    }
  }
  return { positions: new Float32Array(pos), colors: new Float32Array(col) }
}

function buildAxes() {
  const L = AXIS_LENGTH
  const positive = new Float32Array([0, 0, 0, L, 0, 0, 0, 0, 0, 0, L, 0, 0, 0, 0, 0, 0, L])
  const negative = new Float32Array([0, 0, 0, -L, 0, 0, 0, 0, 0, 0, -L, 0, 0, 0, 0, 0, 0, -L])
  const ticks: number[] = []
  const t = 0.05
  for (let v = 0.55; v < L; v += 0.55) {
    ticks.push(v, -t, 0, v, t, 0)
    ticks.push(-t, v, 0, t, v, 0)
    ticks.push(0, -t, v, 0, t, v)
    ticks.push(-v, -t, 0, -v, t, 0)
    ticks.push(-t, -v, 0, t, -v, 0)
    ticks.push(0, -t, -v, 0, t, -v)
  }
  return { positive, negative, ticks: new Float32Array(ticks) }
}

const GLYPHS: Record<'X' | 'Y' | 'Z', number[]> = {
  X: [-0.5, 0.5, 0, 0.5, -0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0],
  Y: [-0.5, 0.5, 0, 0, 0, 0, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, -0.5, 0],
  Z: [-0.5, 0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0],
}

/* ------------------------------------------------------------------ */
/* Line helpers                                                        */
/* ------------------------------------------------------------------ */

function useSegments(opts: {
  positions: Float32Array
  colors?: Float32Array
  opacity: number
  width: number
}) {
  const { positions, colors, opacity, width } = opts
  const size = useThree((s) => s.size)

  const obj = useMemo(() => {
    const geometry = new LineSegmentsGeometry()
    geometry.setPositions(positions)
    if (colors) geometry.setColors(colors)
    const material = new LineMaterial({
      color: 0xffffff,
      linewidth: width,
      transparent: true,
      opacity,
      vertexColors: Boolean(colors),
      depthWrite: false,
    })
    const line = new LineSegments2(geometry, material)
    line.frustumCulled = false
    return line
    // geometry is created once; width/opacity/resolution are synced below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positions, colors])

  useEffect(() => {
    const m = obj.material as LineMaterial
    m.linewidth = width
    m.opacity = opacity
    m.resolution.set(size.width, size.height)
  }, [obj, width, opacity, size.width, size.height])

  useEffect(
    () => () => {
      obj.geometry.dispose()
      ;(obj.material as LineMaterial).dispose()
    },
    [obj],
  )

  return obj
}

function Segments(props: {
  positions: Float32Array
  colors?: Float32Array
  opacity: number
  width: number
}) {
  const obj = useSegments(props)
  return <primitive object={obj} />
}

function AxisLabel({
  letter,
  position,
  scale,
  width,
}: {
  letter: 'X' | 'Y' | 'Z'
  position: [number, number, number]
  scale: number
  width: number
}) {
  const positions = useMemo(() => new Float32Array(GLYPHS[letter]), [letter])
  const obj = useSegments({ positions, opacity: 0.85, width })
  return (
    <group position={position} scale={scale}>
      <primitive object={obj} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

type SceneProps = {
  speed: number
  showAxes: boolean
  showGrid: boolean
  handleRef?: React.MutableRefObject<PrismLogoHandle | null>
}

const FOV = 26
const SPHERE = new THREE.SphereGeometry(1, 16, 12)
const DOT_MATERIAL = new THREE.MeshBasicMaterial({ color: 0xffffff })

function Scene({ speed, showAxes, showGrid, handleRef }: SceneProps) {
  const size = useThree((s) => s.size)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera

  const compact = size.width > 0 && size.width < 140
  const lineWidth = compact ? 1.9 : Math.min(2.2, Math.max(1.25, size.width / 420 + 0.6))
  const dotPx = lineWidth * 1.9

  const outerPos = useMemo(() => new Float32Array(OUTER.length * 6), [])
  const innerPos = useMemo(() => new Float32Array(INNER.length * 6), [])
  const linkPos = useMemo(() => new Float32Array(LINKS.length * 6), [])

  const grid = useMemo(buildGrid, [])
  const axes = useMemo(buildAxes, [])

  const outer = useSegments({ positions: outerPos, opacity: 1, width: lineWidth })
  const inner = useSegments({ positions: innerPos, opacity: 1, width: lineWidth })
  const links = useSegments({ positions: linkPos, opacity: 0.6, width: lineWidth })

  const tesseract = useRef<THREE.Group>(null)
  const labels = useRef<THREE.Group>(null)
  const dots = useRef<THREE.InstancedMesh>(null)
  const override = useRef<number | null>(null)
  const reducedMotion = useRef(false)
  const scratch = useMemo(() => new THREE.Object3D(), [])
  const projected = useMemo(() => new Float32Array(16 * 3), [])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedMotion.current = mq.matches
    const onChange = () => (reducedMotion.current = mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const apply = (u: number) => {
    const turn = u * Math.PI * 0.5 // 90 degrees maps the tesseract onto itself
    const c = Math.cos(turn)
    const s = Math.sin(turn)

    for (let i = 0; i < 16; i++) {
      const v = VERTS[i]
      const x = v.x * c - v.w * s
      const w = v.x * s + v.w * c
      const f = (D / (D + w)) * SCALE
      projected[i * 3] = x * f
      projected[i * 3 + 1] = v.y * f
      projected[i * 3 + 2] = v.z * f
    }

    const write = (edges: Edge[], target: Float32Array, line: LineSegments2) => {
      edges.forEach(([a, b], k) => {
        target.set(projected.subarray(a * 3, a * 3 + 3), k * 6)
        target.set(projected.subarray(b * 3, b * 3 + 3), k * 6 + 3)
      })
      line.geometry.setPositions(target)
    }
    write(OUTER, outerPos, outer)
    write(INNER, innerPos, inner)
    write(LINKS, linkPos, links)

    const tau = u * Math.PI * 2
    const dist = (compact ? 12.6 : 12.4) + Math.sin(tau) * 0.5
    const az = 0.62
    const el = compact ? 0.22 : 0.3
    camera.position.set(
      Math.sin(az) * Math.cos(el) * dist,
      Math.sin(el) * dist,
      Math.cos(az) * Math.cos(el) * dist,
    )
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()

    if (tesseract.current) {
      tesseract.current.rotation.y = turn
      tesseract.current.position.y = Math.sin(tau) * 0.04
    }

    if (dots.current) {
      const worldPerPx = (2 * dist * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / Math.max(1, size.height)
      const r = dotPx * 0.5 * worldPerPx
      for (let i = 0; i < 16; i++) {
        scratch.position.set(projected[i * 3], projected[i * 3 + 1], projected[i * 3 + 2])
        scratch.scale.setScalar(r)
        scratch.updateMatrix()
        dots.current.setMatrixAt(i, scratch.matrix)
      }
      dots.current.instanceMatrix.needsUpdate = true
    }

    labels.current?.children.forEach((child) => child.quaternion.copy(camera.quaternion))
  }

  const applyRef = useRef(apply)
  applyRef.current = apply

  useFrame((state) => {
    if (override.current !== null) return
    const u = reducedMotion.current ? 0.06 : ((state.clock.elapsedTime * speed) / LOOP_SECONDS) % 1
    applyRef.current(u)
  })

  useEffect(() => {
    if (!handleRef) return
    handleRef.current = {
      renderFrame: (u: number) => {
        override.current = u
        applyRef.current(u)
        gl.render(scene, camera)
        return gl.domElement
      },
      release: () => {
        override.current = null
      },
    }
    return () => {
      handleRef.current = null
    }
  }, [handleRef, gl, scene, camera])

  const labelScale = compact ? 0.62 : 0.28
  const labelWidth = compact ? 1.6 : Math.max(1.1, lineWidth * 0.8)
  const labelOffset = AXIS_LENGTH + (compact ? 0.45 : 0.4)

  return (
    <>
      <color attach="background" args={['#000000']} />

      {showGrid && !compact && <Segments positions={grid.positions} colors={grid.colors} opacity={1} width={1} />}

      {showAxes && (
        <>
          <Segments positions={axes.positive} opacity={0.5} width={Math.max(1, lineWidth * 0.7)} />
          <Segments positions={axes.negative} opacity={0.2} width={Math.max(1, lineWidth * 0.7)} />
          {!compact && <Segments positions={axes.ticks} opacity={0.35} width={1} />}
          <group ref={labels}>
            <AxisLabel letter="X" position={[labelOffset, 0, 0]} scale={labelScale} width={labelWidth} />
            <AxisLabel letter="Y" position={[0, labelOffset, 0]} scale={labelScale} width={labelWidth} />
            <AxisLabel letter="Z" position={[0, 0, labelOffset]} scale={labelScale} width={labelWidth} />
          </group>
        </>
      )}

      <group ref={tesseract}>
        <primitive object={links} />
        <primitive object={outer} />
        <primitive object={inner} />
        <instancedMesh ref={dots} args={[SPHERE, DOT_MATERIAL, 16]} frustumCulled={false} />
      </group>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Public component                                                    */
/* ------------------------------------------------------------------ */

export function PrismLogo({
  size,
  speed = 1,
  showAxes = true,
  showGrid = true,
  handleRef,
  className,
}: PrismLogoProps) {
  const dimension = typeof size === 'number' ? `${size}px` : size
  return (
    <div
      className={className}
      style={{ width: dimension ?? '100%', height: dimension ?? '100%', background: '#000' }}
      role="img"
      aria-label="Animated four dimensional prism logo on a three axis Cartesian plane"
    >
      <Canvas
        dpr={[1, 2]}
        camera={{ fov: FOV, near: 0.1, far: 60, position: [0, 3, 9] }}
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      >
        <Scene speed={speed} showAxes={showAxes} showGrid={showGrid} handleRef={handleRef} />
      </Canvas>
    </div>
  )
}
