import { effect, signal, untracked } from '@preact/signals-react'
import * as THREE from 'three'

export class PlaneModel {
  readonly canvas = signal<HTMLCanvasElement | null>(null)
  readonly wireframe = signal(false)

  setCanvas = (el: HTMLCanvasElement | null): void => {
    this.canvas.value = el
  }

  toggleWireframe(): void {
    this.wireframe.value = !this.wireframe.value
  }

  setWireframe(value: boolean): void {
    this.wireframe.value = value
  }

  #canvas: HTMLCanvasElement | null = null
  #renderer: THREE.WebGLRenderer | null = null
  #scene: THREE.Scene | null = null
  #camera: THREE.PerspectiveCamera | null = null
  #mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null = null
  #resizeObserver: ResizeObserver | null = null
  #frame = 0

  subscribe(): () => void {
    const dispose = effect(() => {
      const canvas = this.canvas.value
      const wireframe = this.wireframe.value

      if (canvas !== this.#canvas) {
        this.#detach()
        if (canvas) this.#attach(canvas)
      }
      if (this.#mesh) {
        untracked(() => {
          this.#mesh!.material.wireframe = wireframe
        })
      }
    })
    return () => {
      dispose()
      this.#detach()
    }
  }

  #attach(canvas: HTMLCanvasElement): void {
    this.#canvas = canvas

    // renderer
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.#renderer = renderer

    // camera
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
    camera.position.set(3, 3, 3)
    camera.lookAt(0, 0, 0)
    this.#camera = camera
    this.#scene = scene

    // plane mesh
    const geometry = new THREE.PlaneGeometry(2, 2, 20, 20)
    const material = new THREE.MeshStandardMaterial({
      color: '#4f8cff',
      side: THREE.DoubleSide,
      wireframe: this.wireframe.peek(),
    })
    const mesh = new THREE.Mesh(geometry, material)
    scene.add(mesh)
    this.#mesh = mesh

    // grid
    scene.add(new THREE.GridHelper(4, 20, 0x888888, 0x444444))

    // lights
    const ambient = new THREE.AmbientLight(0xffffff, 1.2)
    const dir = new THREE.DirectionalLight(0xffffff, 2)
    dir.position.set(5, 10, 7)
    scene.add(ambient, dir)

    // resize
    const ro = new ResizeObserver(() => this.#resize())
    ro.observe(canvas)
    this.#resizeObserver = ro
    this.#resize()

    // render loop
    const tick = () => {
      renderer.render(scene, camera)
      this.#frame = requestAnimationFrame(tick)
    }
    tick()
  }

  #resize(): void {
    const canvas = this.#canvas
    const renderer = this.#renderer
    const camera = this.#camera
    if (!canvas || !renderer || !camera) return
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (w === 0 || h === 0) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }

  #detach(): void {
    cancelAnimationFrame(this.#frame)
    this.#frame = 0
    this.#resizeObserver?.disconnect()
    this.#resizeObserver = null
    this.#mesh?.geometry.dispose()
    this.#mesh?.material.dispose()
    this.#renderer?.dispose()
    this.#mesh = null
    this.#scene = null
    this.#camera = null
    this.#renderer = null
    this.#canvas = null
  }
}
