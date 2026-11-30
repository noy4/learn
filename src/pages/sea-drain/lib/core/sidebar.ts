import { signal } from '@preact/signals-react'

export class SidebarModel {
  readonly open = signal(true)

  setOpen = (open: boolean): void => {
    this.open.value = open
  }
}
