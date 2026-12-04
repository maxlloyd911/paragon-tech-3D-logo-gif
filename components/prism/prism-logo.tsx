'use client'

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'

export const LOOP_SECONDS = 8

export type PrismLogoHandle = {
  renderFrame: (phase: number) => HTMLCanvasElement | null
  release: () => void
}

export type PrismLogoProps = {
  size?: number | string
  speed?: number
  handleRef?: React.MutableRefObject<PrismLogoHandle | null>
  className?: string
}

const SAMPLES = 240
const HALF_WIDTH = 0.46
const FOV = 35

type Rail = {
  object: LineSegments2
  positions: Float32Array
}

function createRail(index: number, count: number): Rail {
  const positions = new Float32Array(SAMPLES * 6)
  const geometry = new LineSegmentsGeometry()
  geometry.setPositions(positions)
  const material = new LineMaterial({
    color: 0xffffff,
    linewidth: 1.7,
    transparent: true,
    opacity: index === 0 || index === count - 1 ? 0.72 : 0.94,
    depthWrite: false,
    resolution: new THREE.Vector2(1, 1),
  })
  const object = new LineSegments2(geometry, material)
  object.frustumCulled = false
  return { object, positions }
}

function pointAt(t: number, offset: number, out: THREE.Vector3) {
  const sin = Math.sin(t)
  const cos = Math.cos(t)
  const x = 2.55 * sin
  const y = 1.38 * Math.sin(2 * t)
  const dx = 2.55 * cos
  const dy = 2.76 * Math.cos(2 * t)
  const tangentLength = Math.hypot(dx, dy) || 1
  const nx = -dy / tangentLength
  const ny = dx / tangentLength
  const z = 0.92 * cos + offset * 0.16 * sin
  out.set(x + nx * offset, y + ny * offset, z)
  return out
}

function Scene({ speed = 1, handleRef }: Pick<PrismLogoProps, 'speed' | 'handleRef'>) {
  const { size, gl, scene, camera } = useThree()
  const compact = size.width <= 56
  const medium = size.width <= 120
  const railCount = compact ? 3 : medium ? 5 : 9
  const group = useRef<THREE.Group>(null)
  const phaseOverride = useRef<number | null>(null)
  const reducedMotion = useRef(false)
  const rails = useMemo(() => Array.from({ length: railCount }, (_, i) => createRail(i, railCount)), [railCount])
  const point = useMemo(() => new THREE.Vector3(), [])
  const camera3d = camera as THREE.PerspectiveCamera

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedMotion.current = media.matches
    const update = () => { reducedMotion.current = media.matches }
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const applyPhase = (phase: number) => {
    const loopAngle = phase * Math.PI * 2
    const yaw = Math.sin(loopAngle) * 0.16
    const tau = Math.PI * 2
    for (let railIndex = 0; railIndex < rails.length; railIndex++) {
      const { object, positions } = rails[railIndex]
      const offset = ((railIndex / (rails.length - 1)) * 2 - 1) * HALF_WIDTH
      for (let sample = 0; sample < SAMPLES; sample++) {
        const a = (sample / SAMPLES) * tau
        pointAt(a, offset, point)
        const x = point.x
        const y = point.y
        point.x = x * Math.cos(yaw) + point.z * Math.sin(yaw)
        point.z = -x * Math.sin(yaw) + point.z * Math.cos(yaw)
        const j = sample * 6
        positions[j] = point.x
        positions[j + 1] = point.y
        positions[j + 2] = point.z

        pointAt(a + tau / SAMPLES, offset, point)
        const nextX = point.x
        point.x = nextX * Math.cos(yaw) + point.z * Math.sin(yaw)
        point.z = -nextX * Math.sin(yaw) + point.z * Math.cos(yaw)
        positions[j + 3] = point.x
        positions[j + 4] = point.y
        positions[j + 5] = point.z
      }
      object.geometry.setPositions(positions)
      const material = object.material as LineMaterial
      material.resolution.set(size.width, size.height)
    }
    camera3d.position.set(0, 0, 10.4 + Math.sin(loopAngle) * 0.14)
    camera3d.lookAt(0, 0, 0)
    camera3d.updateMatrixWorld()
    if (group.current) {
      group.current.rotation.z = Math.sin(loopAngle) * 0.025
      group.current.scale.setScalar(1 + Math.sin(loopAngle) * 0.01)
    }
  }

  const applyRef = useRef(applyPhase)
  applyRef.current = applyPhase

  useFrame((state) => {
    if (phaseOverride.current !== null) return
    const phase = reducedMotion.current ? 0.12 : (state.clock.elapsedTime * speed) / LOOP_SECONDS % 1
    applyRef.current(phase)
  })

  useEffect(() => {
    if (!handleRef) return
    handleRef.current = {
      renderFrame: (phase) => {
        phaseOverride.current = phase
        applyRef.current(phase)
        gl.render(scene, camera)
        return gl.domElement
      },
      release: () => { phaseOverride.current = null },
    }
    return () => { handleRef.current = null }
  }, [handleRef, gl, scene, camera])

  useEffect(() => () => {
    rails.forEach(({ object }) => {
      object.geometry.dispose()
      ;(object.material as LineMaterial).dispose()
    })
  }, [rails])

  return (
    <>
      <color attach="background" args={['#000000']} />
      <group ref={group}>
        {rails.map((rail, i) => <primitive key={i} object={rail.object} />)}
      </group>
    </>
  )
}

export function PrismLogo({ size, speed = 1, handleRef, className }: PrismLogoProps) {
  const dimension = typeof size === 'number' ? `${size}px` : size
  return (
    <div
      className={className}
      style={{ width: dimension ?? '100%', height: dimension ?? '100%', background: '#000' }}
      role="img"
      aria-label="Paragon Tech's animated continuous ribbon mark"
    >
      <Canvas
        dpr={[1, 1.5]}
        camera={{ fov: FOV, near: 0.1, far: 40, position: [0, 0, 10.4] }}
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      >
        <Scene speed={speed} handleRef={handleRef} />
      </Canvas>
    </div>
  )
}
