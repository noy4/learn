import type { Dataset } from './data/dataset'
import type { Viewer } from './viewer'

export type PluginContext = {
  viewer: Viewer
  dataset: Dataset
  heights: Int16Array
  exaggeration: number
}
