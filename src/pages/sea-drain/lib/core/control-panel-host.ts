import { effect, signal } from '@preact/signals-react'
import type {
  ControlPanelContribution,
  ControlPanelHost as ControlPanelHostContract,
  ControlPanelSection,
} from './plugin'

export class ControlPanelHost implements ControlPanelHostContract {
  readonly contributions = signal<readonly ControlPanelContribution[]>([])

  readonly #slots = {
    primary: signal<HTMLElement | null>(null),
    toggles: signal<HTMLElement | null>(null),
  }

  readonly slotRefs = {
    primary: (target: HTMLElement | null) => {
      this.#slots.primary.value = target
    },
    toggles: (target: HTMLElement | null) => {
      this.#slots.toggles.value = target
    },
  }

  register(contribution: ControlPanelContribution): () => void {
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
    const disposers = (Object.keys(this.#slots) as ControlPanelSection[]).map((section) =>
      effect(() => {
        const target = this.#slots[section].value
        const contributions = this.contributions.value.filter(
          (item) => item.section === section,
        )
        if (!target) return

        const disposers = contributions.map((contribution) => {
          const container = document.createElement('div')
          container.dataset.controlPanelContribution = contribution.id
          target.append(container)
          const dispose = contribution.mount(container)
          return () => {
            dispose()
            container.remove()
          }
        })
        return () => disposers.forEach((fn) => fn())
      }),
    )
    return () => {
      disposers.forEach((fn) => fn())
      for (const slot of Object.values(this.#slots))
        slot.value = null
    }
  }
}
