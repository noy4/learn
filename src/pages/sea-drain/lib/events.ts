// ported from devframe

export interface EventsMap {
  [event: string]: any
}

export interface EventUnsubscribe {
  (): void
}

export interface EventEmitter<Events extends EventsMap> {
  /**
   * Calls each of the listeners registered for a given event.
   *
   * ```js
   * ee.emit('tick', tickType, tickDuration)
   * ```
   *
   * @param event The event name.
   * @param args The arguments for listeners.
   */
  emit: <K extends keyof Events>(
    event: K,
    ...args: Parameters<Events[K]>
  ) => void

  /**
   * Calls the listeners for a given event once and then removes the listener.
   *
   * @param event The event name.
   * @param args The arguments for listeners.
   */
  emitOnce: <K extends keyof Events>(
    event: K,
    ...args: Parameters<Events[K]>
  ) => void

  /**
   * Event names in keys and arrays with listeners in values.
   *
   * @internal
   */
  _listeners: Partial<{ [E in keyof Events]: Events[E][] }>

  /**
   * Add a listener for a given event.
   *
   * ```js
   * const unbind = ee.on('tick', (tickType, tickDuration) => {
   *   count += 1
   * })
   *
   * disable () {
   *   unbind()
   * }
   * ```
   *
   * @param event The event name.
   * @param cb The listener function.
   * @returns Unbind listener from event.
   */
  on: <K extends keyof Events>(event: K, cb: Events[K]) => EventUnsubscribe
  /**
   * Add a listener for a given event once.
   *
   * ```js
   * const unbind = ee.once('tick', (tickType, tickDuration) => {
   *   count += 1
   * })
   *
   * disable () {
   *   unbind()
   * }
   * ```
   *
   * @param event The event name.
   * @param cb The listener function.
   * @returns Unbind listener from event.
   */
  once: <K extends keyof Events>(event: K, cb: Events[K]) => EventUnsubscribe
}

/**
 * Create event emitter.
 */
export function createEventEmitter<
  Events extends EventsMap,
>(): EventEmitter<Events> {
  const _listeners: Partial<{ [E in keyof Events]: Events[E][] }> = {}

  function emit<K extends keyof Events>(
    event: K,
    ...args: Parameters<Events[K]>
  ) {
    const callbacks = _listeners[event] || []
    for (let i = 0, length = callbacks.length; i < length; i++) {
      const callback = callbacks[i]
      if (callback)
        callback(...args)
    }
  }
  function emitOnce<K extends keyof Events>(
    event: K,
    ...args: Parameters<Events[K]>
  ) {
    emit(event, ...args)
    delete _listeners[event]
  }
  function on<K extends keyof Events>(
    event: K,
    cb: Events[K],
  ): EventUnsubscribe {
    ; (_listeners[event] ||= [] as Events[K][]).push(cb)
    return () => {
      _listeners[event] = _listeners[event]?.filter(i => cb !== i) as Events[K][] | undefined
    }
  }
  function once<K extends keyof Events>(
    event: K,
    cb: Events[K],
  ) {
    const unsubscribe = on(event, ((...args: Parameters<Events[K]>) => {
      unsubscribe()
      return cb(...args)
    }) as Events[K])
    return unsubscribe
  }

  return {
    _listeners,
    emit,
    emitOnce,
    on,
    once,
  }
}
