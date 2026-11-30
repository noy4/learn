import { effect, signal, type Signal } from '@preact/signals-react'

export function persisted<T>(key: string, initial: T): Signal<T> {
  const state = signal(read(key, initial))

  effect(() => {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(key, JSON.stringify(state.value))
  })

  return state
}

function read<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback

  const stored = localStorage.getItem(key)
  if (stored === null) return fallback

  try {
    return JSON.parse(stored) as T
  }
  catch {
    return fallback
  }
}
