import type { CommandHost } from './command-host'

export function subscribeCommandShortcuts(host: CommandHost): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (isTextInput(event.target)) return

    const pressed = normalizeKeyEvent(event)
    if (!pressed) return

    for (const command of host.commands.value) {
      if (!host.isAvailable(command)) continue
      if (!command.keybindings?.some(({ key }) => key.toLowerCase() === pressed)) continue

      event.preventDefault()
      event.stopPropagation()
      host.execute(command.id).catch(console.error)
      return
    }
  }

  window.addEventListener('keydown', onKeyDown, { capture: true })
  return () => window.removeEventListener('keydown', onKeyDown, { capture: true })
}

function normalizeKeyEvent(event: KeyboardEvent): string | null {
  const parts: string[] = []
  if (event.metaKey || event.ctrlKey) parts.push('mod')
  if (event.altKey) parts.push('alt')
  if (event.shiftKey) parts.push('shift')

  const key = event.key.toLowerCase()
  if (['meta', 'control', 'alt', 'shift'].includes(key)) return null
  parts.push(key === ' ' ? 'space' : key)

  return parts.join('+')
}

function isTextInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable
    || target instanceof HTMLInputElement
    || target instanceof HTMLTextAreaElement
    || target instanceof HTMLSelectElement
}
