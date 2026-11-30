import { signal } from '@preact/signals-react'
import type { Command, CommandsHost } from './command'
import { subscribeCommandShortcuts } from './command-shortcuts'

export class CommandHost implements CommandsHost {
  readonly commands = signal<readonly Command[]>([])

  subscribe(): () => void {
    return subscribeCommandShortcuts(this)
  }

  register(command: Command | readonly Command[]): () => void {
    const registered = Array.isArray(command) ? command : [command]
    const ids = new Set(registered.map((v) => v.id))

    this.commands.value = [
      ...this.commands.value.filter((v) => !ids.has(v.id)),
      ...registered,
    ]

    return () => {
      this.commands.value = this.commands.value.filter(
        (v) => !registered.some((registeredItem) => registeredItem === v),
      )
    }
  }

  find(id: string): Command | undefined {
    return this.commands.value.find((v) => v.id === id)
  }

  isAvailable(command: Command): boolean {
    return command.when?.() !== false
  }

  async execute(id: string): Promise<unknown> {
    const command = this.find(id)
    if (!command) throw new Error(`Command "${id}" not found`)
    if (!this.isAvailable(command))
      throw new Error(`Command "${id}" is not available`)
    return command.action()
  }
}
