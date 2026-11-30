import { effect, signal } from '@preact/signals-react'
import type { SidebarContribution, SidebarHost as SidebarHostContract } from './plugin'

export class SidebarHost implements SidebarHostContract {
  readonly contributions = signal<readonly SidebarContribution[]>([])
  readonly slot = signal<HTMLElement | null>(null)

  setSlot = (target: HTMLElement | null): void => {
    this.slot.value = target
  }

  register(contribution: SidebarContribution): () => void {
    this.contributions.value = [
      ...this.contributions.value.filter((item) => item.id !== contribution.id),
      contribution,
    ]
    return () => {
      this.contributions.value = this.contributions.value.filter((item) => item !== contribution)
    }
  }

  subscribe(): () => void {
    const dispose = effect(() => {
      const target = this.slot.value
      const contributions = this.contributions.value
      if (!target) return

      const disposers = contributions.map((contribution) => {
        const container = document.createElement('div')
        container.dataset.sidebarContribution = contribution.id
        target.append(container)
        const unmount = contribution.mount(container)
        return () => {
          unmount()
          container.remove()
        }
      })
      return () => disposers.forEach((fn) => fn())
    })
    return () => {
      dispose()
      this.slot.value = null
    }
  }
}
