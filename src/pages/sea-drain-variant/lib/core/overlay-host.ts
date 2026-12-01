import { effect, signal } from '@preact/signals-react'
import type {
  OverlayContribution,
  OverlayHost as OverlayHostContract,
  OverlayPosition,
} from './plugin'

export class OverlayHost implements OverlayHostContract {
  readonly contributions = signal<readonly OverlayContribution[]>([])

  readonly #slots = {
    'bottom-right': signal<HTMLElement | null>(null),
  }

  readonly slotRefs = {
    'bottom-right': (target: HTMLElement | null) => {
      this.#slots['bottom-right'].value = target
    },
  }

  register(contribution: OverlayContribution): () => void {
    this.contributions.value = [
      ...this.contributions.value.filter((item) => item.id !== contribution.id),
      contribution,
    ]
    return () => {
      this.contributions.value = this.contributions.value.filter(
        (item) => item !== contribution,
      )
    }
  }

  subscribe(): () => void {
    const disposers = (Object.keys(this.#slots) as OverlayPosition[]).map((position) =>
      effect(() => {
        const target = this.#slots[position].value
        const contributions = this.contributions.value.filter(
          (item) => item.position === position,
        )
        if (!target) return

        const disposers = contributions.map((contribution) => {
          const container = document.createElement('div')
          container.dataset.overlayContribution = contribution.id
          target.append(container)
          const unmount = contribution.mount(container)
          return () => {
            unmount()
            container.remove()
          }
        })
        return () => disposers.forEach((fn) => fn())
      }),
    )
    return () => {
      disposers.forEach((fn) => fn())
      for (const slot of Object.values(this.#slots)) slot.value = null
    }
  }
}
