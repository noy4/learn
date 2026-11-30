export type ControlPanelSection = 'primary' | 'toggles'

export interface ControlPanelContribution {
  id: string
  section: ControlPanelSection
  mount: (target: HTMLElement) => () => void
}

export interface ControlPanelHost {
  register(contribution: ControlPanelContribution): () => void
}

export interface Plugin {
  subscribe(): () => void
  dispose(): void
}
