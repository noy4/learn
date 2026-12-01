import { effect, signal } from '@preact/signals-react'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import * as THREE from 'three'
import { metersPerUnit } from '#lib/terrain'
import { SeaDrainControls } from './SeaDrainControls'
import { SeaLevelGuide } from './SeaLevelGuide'
import { WaterStyleControl } from './WaterStyleControl'
import type { AppModel } from '../../core/app-model'
import type { Plugin } from '../../core/plugin'

const PLAYBACK_SPEED = 500

export type WaterStyle = 'transparent' | 'depth'

export class SeaDrainPlugin implements Plugin {
  readonly waterStyle = signal<WaterStyle>('depth')
  readonly seaLevel = signal(0)
  readonly minSeaLevel = signal(0)
  readonly playing = signal(false)

  #frame = 0
  #lastTime = 0
  #animationTarget: number | null = null
  #animationStart = 0
  #animationStartedAt = 0
  #animationDuration = 0
  #seaLevelUniform = { value: 0 }
  #mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null
  #depthMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null

  constructor(private readonly ctx: AppModel) { }

  subscribe(): () => void {
    const { terrain } = this.ctx
    const disposers = [
      // sync min sea level
      effect(() => {
        this.#setMinSeaLevel(terrain.selected.value?.min)
      }),
      this.ctx.terrain.addSurfaceShaderContribution('sea-drain', (shader) => {
        shader.uniforms.uSeaLevel = this.#seaLevelUniform
        shader.uniforms.uSeaFloorColor = { value: new THREE.Color('#294e5d') }
        shader.uniforms.uExposedSeaFloorColor = { value: new THREE.Color('#b8a37a') }
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float aElev;\nvarying float vElev;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvElev = aElev;')
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uSeaLevel;\nuniform vec3 uSeaFloorColor;\nuniform vec3 uExposedSeaFloorColor;\nvarying float vElev;')
          .replace('#include <color_fragment>', '#include <color_fragment>\nfloat belowSea = 1.0 - smoothstep(-0.5, 0.5, vElev);\nfloat submerged = 1.0 - smoothstep(uSeaLevel - 0.5, uSeaLevel + 0.5, vElev);\nfloat exposed = belowSea * (1.0 - submerged);\ndiffuseColor.rgb = mix(diffuseColor.rgb, uSeaFloorColor, submerged);\ndiffuseColor.rgb = mix(diffuseColor.rgb, uExposedSeaFloorColor, exposed);')
      }),
      effect(() => {
        this.#seaLevelUniform.value = this.seaLevel.value
        this.ctx.viewer.value?.requestRender()
      }),
      effect(() => this.#updateSurface()),
      effect(() => this.#updateDepth()),
      this.ctx.controlPanel.register({
        id: 'sea-drain',
        section: 'primary',
        mount: (target) => {
          const root = createRoot(target)
          root.render(createElement(SeaDrainControls, { plugin: this }))
          return () => root.unmount()
        },
      }),
      this.ctx.sidebarPanel.register({
        id: 'sea-drain-water-style',
        mount: (target) => {
          const root = createRoot(target)
          root.render(createElement(WaterStyleControl, { plugin: this }))
          return () => root.unmount()
        },
      }),
      this.ctx.overlay.register({
        id: 'sea-level-guide',
        position: 'bottom-right',
        mount: (target) => {
          const root = createRoot(target)
          root.render(createElement(SeaLevelGuide, { plugin: this }))
          return () => root.unmount()
        },
      }),
    ]
    return () => disposers.forEach((fn) => fn())
  }

  #setMinSeaLevel(value = 0): void {
    const minSeaLevel = Math.min(0, value)
    if (minSeaLevel === this.minSeaLevel.peek()) return
    this.minSeaLevel.value = minSeaLevel
    this.setSeaLevel(this.seaLevel.peek())
  }

  togglePlayback(): void {
    if (this.playing.value) {
      this.pause()
      return
    }
    if (this.seaLevel.value <= this.minSeaLevel.value) {
      this.seaLevel.value = 0
    }

    this.#animationTarget = null
    this.playing.value = true
    this.#lastTime = performance.now()
    this.#frame = requestAnimationFrame(this.#tick)
  }

  setWaterStyle(style: WaterStyle): void {
    this.waterStyle.value = style
  }

  reset(): void {
    this.pause()
    this.seaLevel.value = 0
  }

  pause(): void {
    if (this.#frame) cancelAnimationFrame(this.#frame)
    this.#frame = 0
    this.#animationTarget = null
    this.playing.value = false
  }

  animateToSeaLevel(value: number): void {
    const target = Math.max(this.minSeaLevel.value, Math.min(0, Math.round(value)))
    if (target === this.seaLevel.value) return

    this.pause()
    this.#animationStart = this.seaLevel.value
    this.#animationTarget = target
    this.#animationDuration = 1200
    this.#animationStartedAt = performance.now()
    this.#frame = requestAnimationFrame(this.#animateTick)
  }

  setSeaLevel(value: number): void {
    const seaLevel = Math.max(this.minSeaLevel.value, Math.min(0, Math.round(value)))
    if (seaLevel !== this.seaLevel.value) this.seaLevel.value = seaLevel
    if (seaLevel <= this.minSeaLevel.value) this.pause()
  }

  dispose(): void {
    this.pause()
    this.#mesh?.removeFromParent()
    this.#mesh?.geometry.dispose()
    this.#mesh?.material.dispose()
    this.#mesh = null
    this.#depthMesh?.removeFromParent()
    this.#depthMesh?.material.dispose()
    this.#depthMesh = null
  }

  #updateSurface(): void {
    const viewer = this.ctx.viewer.value
    const terrain = this.ctx.terrain.geometry.value
    const dataset = this.ctx.dataset.dataset.value
    const seaLevel = this.seaLevel.value
    const exaggeration = this.ctx.terrain.exaggeration.value
    const style = this.waterStyle.value

    if (!viewer || !terrain || !dataset) return
    if (!this.#mesh) {
      if (!terrain.boundingBox) terrain.computeBoundingBox()
      const bounds = terrain.boundingBox
      if (!bounds) return
      const size = bounds.getSize(new THREE.Vector3())
      const material = new THREE.MeshStandardMaterial({
        color: 0x1687c9,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        roughness: 0.25,
        metalness: 0.05,
        side: THREE.DoubleSide,
      })
      this.#mesh = new THREE.Mesh(new THREE.PlaneGeometry(size.x, size.z), material)
      this.#mesh.rotation.x = -Math.PI / 2
      viewer.scene.add(this.#mesh)
    }

    const units = metersPerUnit({
      ...dataset.bounds,
      width: dataset.elevation.width,
      height: dataset.elevation.height,
    })
    this.#mesh.visible = style === 'transparent'
    this.#mesh.position.y = (seaLevel / units) * exaggeration
    viewer.requestRender()
  }

  #updateDepth(): void {
    const viewer = this.ctx.viewer.value
    const geometry = this.ctx.terrain.geometry.value
    const dataset = this.ctx.dataset.dataset.value
    const seaLevel = this.seaLevel.value
    const exaggeration = this.ctx.terrain.exaggeration.value
    const style = this.waterStyle.value

    if (!viewer || !geometry || !dataset) return
    if (!this.#depthMesh) {
      const material = new THREE.ShaderMaterial({
        depthWrite: true,
        side: THREE.DoubleSide,
        uniforms: {
          uSea: { value: seaLevel },
          uExaggeration: { value: exaggeration },
          uMetersPerUnit: { value: 1 },
        },
        vertexShader: `
          attribute float aElev;
          uniform float uSea;
          uniform float uExaggeration;
          uniform float uMetersPerUnit;
          varying float vHeight;
          void main() {
            vHeight = aElev;
            float y = (max(aElev, uSea) / uMetersPerUnit) * uExaggeration;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, y, position.z, 1.0);
          }
        `,
        fragmentShader: `
          precision highp float;
          uniform float uSea;
          varying float vHeight;
          void main() {
            if (vHeight >= uSea) discard;
            float depth = uSea - vHeight;
            float t = clamp(depth / 6500.0, 0.0, 1.0);
            vec3 color = mix(vec3(0.30, 0.72, 0.84), vec3(0.10, 0.38, 0.63), smoothstep(0.0, 0.22, t));
            color = mix(color, vec3(0.03, 0.10, 0.26), smoothstep(0.35, 1.0, t));
            float band = abs(fract(depth / 1000.0 + 0.5) - 0.5);
            color += smoothstep(0.47, 0.5, band) * 0.045;
            gl_FragColor = vec4(color, 1.0);
          }
        `,
      })
      this.#depthMesh = new THREE.Mesh(geometry, material)
      viewer.scene.add(this.#depthMesh)
    }

    this.#depthMesh.geometry = geometry
    this.#depthMesh.visible = style === 'depth'
    this.#depthMesh.material.uniforms.uSea.value = seaLevel
    this.#depthMesh.material.uniforms.uExaggeration.value = exaggeration
    this.#depthMesh.material.uniforms.uMetersPerUnit.value = metersPerUnit({
      ...dataset.bounds,
      width: dataset.elevation.width,
      height: dataset.elevation.height,
    })
    viewer.requestRender()
  }

  #animateTick = (time: number): void => {
    if (this.#animationTarget === null) return
    const progress = Math.min(1, (time - this.#animationStartedAt) / this.#animationDuration)
    const eased = 1 - Math.pow(1 - progress, 3)
    this.setSeaLevel(
      this.#animationStart + (this.#animationTarget - this.#animationStart) * eased,
    )
    if (progress < 1) {
      this.#frame = requestAnimationFrame(this.#animateTick)
      return
    }
    this.#animationTarget = null
    this.#frame = 0
  }

  #tick = (time: number): void => {
    if (!this.playing.value) return
    const elapsed = Math.min(time - this.#lastTime, 100)
    this.#lastTime = time
    this.seaLevel.value = Math.max(
      this.minSeaLevel.value,
      this.seaLevel.value - (PLAYBACK_SPEED * elapsed) / 1000,
    )
    if (this.seaLevel.value <= this.minSeaLevel.value) {
      this.pause()
      return
    }
    this.#frame = requestAnimationFrame(this.#tick)
  }
}
