import { cn } from 'cn'
import type { AppModel } from '../lib/core/app-model'

export function CommandPalette({ model }: { model: AppModel }) {
  const palette = model.commandPalette
  if (!palette.open.value) return null

  const commands = palette.results.value
  const selectedIndex = palette.selectedIndex.value

  return (
    <div
      className="fixed inset-0 z-(--z-command-palette) flex items-start justify-center px-4 pt-[20vh]"
      role="dialog"
      aria-modal="true"
      aria-label="コマンドパレット"
      onKeyDown={palette.handleKeyDown}
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/30 backdrop-blur-xs"
        aria-label="コマンドパレットを閉じる"
        onClick={palette.close}
      />
      <div className="pointer-events-auto relative flex max-h-[60vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border bg-bg-2-glass shadow-xl backdrop-blur-bg">
        <input
          ref={palette.setInput}
          value={palette.query.value}
          onChange={(event) => palette.setQuery(event.currentTarget.value)}
          className="w-full border-b bg-transparent px-4 py-3 text-sm outline-none"
          placeholder="コマンドを検索"
          role="combobox"
          aria-expanded="true"
          aria-controls="command-list"
          aria-activedescendant={commands[selectedIndex] ? `command-${commands[selectedIndex].id}` : undefined}
        />
        <div id="command-list" className="overflow-y-auto p-1.5" role="listbox">
          {commands.map((command, index) => (
            <button
              id={`command-${command.id}`}
              key={command.id}
              type="button"
              role="option"
              aria-selected={index === selectedIndex}
              className={cn(
                'flex w-full items-center justify-between gap-4 rounded-md px-3 py-2 text-left text-sm',
                index === selectedIndex ? 'bg-accent text-on-accent' : 'hover:bg-bg-3',
              )}
              onMouseEnter={() => palette.select(index)}
              onClick={() => palette.execute(command).catch(console.error)}
            >
              <span>
                <span className="block">{command.title}</span>
                {command.description && (
                  <span className="mt-0.5 block text-xs opacity-65">{command.description}</span>
                )}
              </span>
              {command.keybindings?.length ? (
                <kbd className="shrink-0 text-xs opacity-65">{command.keybindings[0].key}</kbd>
              ) : null}
            </button>
          ))}
          {!commands.length && (
            <div className="py-8 text-center text-sm text-muted">該当するコマンドがありません</div>
          )}
        </div>
      </div>
    </div>
  )
}
