export type ControlPanelSection = 'primary' | 'toggles'

export interface ControlPanelContribution {
  id: string
  section: ControlPanelSection
  mount: (target: HTMLElement) => () => void
}

export interface ControlPanelHost {
  register(contribution: ControlPanelContribution): () => void
}

export interface SidebarContribution {
  id: string
  mount: (target: HTMLElement) => () => void
}

export interface SidebarHost {
  register(contribution: SidebarContribution): () => void
}

export type OverlayPosition = 'bottom-right'

export interface OverlayContribution {
  id: string
  position: OverlayPosition
  mount: (target: HTMLElement) => () => void
}

export interface OverlayHost {
  register(contribution: OverlayContribution): () => void
}

export interface Plugin {
  subscribe(): () => void
  dispose(): void
}
