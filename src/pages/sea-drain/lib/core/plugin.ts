export interface Plugin {
  subscribe(): () => void
  dispose(): void
}
