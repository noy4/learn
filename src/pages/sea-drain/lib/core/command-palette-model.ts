import { computed, signal } from '@preact/signals-react'
import type { KeyboardEvent } from 'react'
import type { Command } from './command'
import type { CommandHost } from './command-host'

export class CommandPaletteModel {
  readonly open = signal(false)
  readonly query = signal('')
  readonly selectedIndex = signal(0)
  #input: HTMLInputElement | null = null

  constructor(private readonly commands: CommandHost) { }

  subscribe(): () => void {
    return this.commands.register({
      id: 'sea-drain:toggle-command-palette',
      title: 'コマンドパレットを切り替え',
      showInPalette: false,
      keybindings: [{ key: 'Mod+K' }],
      action: this.toggle,
    })
  }

  readonly results = computed(() => {
    const query = this.query.value.trim().toLocaleLowerCase()
    return this.commands.commands.value.filter((command) => {
      if (command.showInPalette === false || !this.commands.isAvailable(command)) return false
      if (!query) return true
      return [command.title, command.description, command.id, ...(command.keywords ?? [])]
        .filter(Boolean)
        .some((value) => value!.toLocaleLowerCase().includes(query))
    })
  })

  setInput = (input: HTMLInputElement | null): void => {
    this.#input = input
    if (input) requestAnimationFrame(() => input.focus())
  }

  setQuery = (query: string): void => {
    this.query.value = query
    this.selectedIndex.value = 0
  }

  openPalette = (): void => {
    this.query.value = ''
    this.selectedIndex.value = 0
    this.open.value = true
  }

  close = (): void => {
    this.open.value = false
  }

  toggle = (): void => {
    if (this.open.value) this.close()
    else this.openPalette()
  }

  select = (index: number): void => {
    this.selectedIndex.value = index
  }

  move = (offset: number): void => {
    const length = this.results.value.length
    if (!length) return
    this.selectedIndex.value = (this.selectedIndex.value + offset + length) % length
  }

  execute = async (command: Command): Promise<void> => {
    await this.commands.execute(command.id)
    this.close()
  }

  handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.query.value && event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      this.close()
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      this.move(1)
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      this.move(-1)
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const command = this.results.value[this.selectedIndex.value]
      if (command) this.execute(command).catch(console.error)
    }
    if (event.key === 'Escape') this.close()
  }
}
