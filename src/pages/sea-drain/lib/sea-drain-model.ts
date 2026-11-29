import { signal } from '@preact/signals-react'

const PLAYBACK_SPEED = 500

export class SeaDrainModel {
  readonly seaLevel = signal(0)
  readonly minSeaLevel = signal(0)
  readonly playing = signal(false)
  readonly markersVisible = signal(true)

  #frame = 0
  #lastTime = 0

  toggleMarkers(): void {
    this.markersVisible.value = !this.markersVisible.value
  }

  setMinSeaLevel(value: number): void {
    this.minSeaLevel.value = Math.min(0, value)
    this.setSeaLevel(this.seaLevel.value)
  }

  togglePlayback(): void {
    if (this.playing.value) {
      this.pause()
      return
    }
    if (this.seaLevel.value <= this.minSeaLevel.value) return

    this.playing.value = true
    this.#lastTime = performance.now()
    this.#frame = requestAnimationFrame(this.#tick)
  }

  reset(): void {
    this.pause()
    this.seaLevel.value = 0
  }

  pause(): void {
    if (this.#frame) cancelAnimationFrame(this.#frame)
    this.#frame = 0
    this.playing.value = false
  }

  setSeaLevel(value: number): void {
    this.seaLevel.value = Math.max(this.minSeaLevel.value, Math.min(0, Math.round(value)))
    if (this.seaLevel.value <= this.minSeaLevel.value) this.pause()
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
