import { persisted } from '#lib/persisted'
import type { CommandsHost } from './command'

export class SidebarModel {
  readonly enabled = persisted('sea-drain:sidebar-enabled', false)
  readonly open = persisted('sea-drain:sidebar-open', false)

  setOpen = (open: boolean): void => {
    this.open.value = open
  }

  toggle = (): void => {
    this.open.value = !this.open.value
  }

  subscribe(commands: CommandsHost): () => void {
    return commands.register([
      {
        id: 'sea-drain:toggle-sidebar',
        title: 'サイドバーを切り替え',
        keybindings: [{ key: 'Mod+B' }],
        action: this.toggle,
      },
      {
        id: 'sea-drain:toggle-sidebar-enabled',
        title: 'サイドバーUIを切り替え',
        action: () => {
          this.enabled.value = !this.enabled.value
        },
      },
    ])
  }
}
