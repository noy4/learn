import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export type Vec3 = readonly [number, number, number]

export interface ViewerOptions {
  view?: {
    /** Where the camera starts; also used by `resetCamera()`. */
    position?: Vec3
    target?: Vec3
    fov?: number
    minDistance?: number
    maxDistance?: number
  }
}

const DEFAULT_VIEW = {
  position: [1, 1.5, 3] as Vec3,
  target: [0, 0, 0] as Vec3,
  fov: 32,
  minDistance: 0.5,
  maxDistance: 8,
}

/**
 * Renderer + camera + orbit controls + lights for an on-demand 3D canvas.
 * Owns the boilerplate; callers only add content and call `requestRender()`.
 */
export class Viewer {
  readonly renderer: THREE.WebGLRenderer
  readonly scene: THREE.Scene
  readonly camera: THREE.PerspectiveCamera
  readonly controls: OrbitControls

  #canvas: HTMLCanvasElement
  #view: typeof DEFAULT_VIEW
  #frame = 0
  #needsRender = false
  #resizeObserver: ResizeObserver

  constructor(canvas: HTMLCanvasElement, options: ViewerOptions = {}) {
    this.#canvas = canvas
    this.#view = { ...DEFAULT_VIEW, ...options.view }
    this.#resizeObserver = new ResizeObserver(this.#resize)

    // renderer
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

    // scene
    this.scene = new THREE.Scene()

    // camera
    this.camera = new THREE.PerspectiveCamera(this.#view.fov, 1, 0.01, 100)
    this.camera.position.set(...this.#view.position)

    // controls
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = false
    this.controls.minDistance = this.#view.minDistance
    this.controls.maxDistance = this.#view.maxDistance
    this.controls.maxPolarAngle = Math.PI * 0.495
    this.controls.target.set(...this.#view.target)
    this.controls.addEventListener('change', this.requestRender)
    this.controls.update()
    canvas.style.touchAction = 'none'

    // lights
    this.scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x2a2620, 1.4))
    const sun = new THREE.DirectionalLight(0xfff2dc, 2.2)
    sun.position.set(-4, 6, 6)
    this.scene.add(sun)

    // lifecycle
    window.addEventListener('resize', this.#onResize)
    this.#resizeObserver.observe(canvas)
    this.#resize()
    this.requestRender()
  }

  requestRender = (): void => {
    this.#needsRender = true
    if (this.#frame) return
    this.#frame = requestAnimationFrame(this.#renderFrame)
  }

  resetCamera(): void {
    this.camera.position.set(...this.#view.position)
    this.controls.target.set(...this.#view.target)
    this.controls.update()
    this.requestRender()
  }

  dispose(): void {
    window.removeEventListener('resize', this.#onResize)
    this.#resizeObserver.disconnect()
    if (this.#frame) cancelAnimationFrame(this.#frame)
    this.#frame = 0
    this.#needsRender = false

    this.controls.removeEventListener('change', this.requestRender)
    this.controls.dispose()
    this.renderer.dispose()
  }

  #renderFrame = (): void => {
    this.#frame = 0
    if (!this.#needsRender) return
    this.#needsRender = false
    this.renderer.render(this.scene, this.camera)
  }

  #resize = (): void => {
    const w = this.#canvas.clientWidth
    const h = this.#canvas.clientHeight
    if (w === 0 || h === 0) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.requestRender()
  }

  #onResize = (): void => {
    this.#resize()
  }
}
