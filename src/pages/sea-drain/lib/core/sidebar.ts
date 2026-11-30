import { signal } from '@preact/signals-react'
import type { CommandsHost } from './command'

export class SidebarModel {
  readonly open = signal(true)

  setOpen = (open: boolean): void => {
    this.open.value = open
  }

  toggle = (): void => {
    this.open.value = !this.open.value
  }

  subscribe(commands: CommandsHost): () => void {
    return commands.register({
      id: 'sea-drain:toggle-sidebar',
      title: 'サイドバーを切り替え',
      keybindings: [{ key: 'Mod+B' }],
      action: this.toggle,
    })
  }
}
