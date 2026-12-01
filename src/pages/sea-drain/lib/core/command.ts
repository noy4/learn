export interface CommandKeybinding {
  key: string
}

export interface Command {
  id: string
  title: string
  description?: string
  keywords?: readonly string[]
  showInPalette?: boolean
  when?: () => boolean
  keybindings?: readonly CommandKeybinding[]
  action: () => unknown | Promise<unknown>
}

export interface CommandsHost {
  register(command: Command | readonly Command[]): () => void
  execute(id: string): Promise<unknown>
}
