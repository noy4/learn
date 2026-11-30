import { computed } from "@preact/signals-react"
import type { TerrainModel } from "./terrain-model"
import type { ImageryModel } from "./imagery-model"

export function createAttributions(terrain: TerrainModel, imagery: ImageryModel) {
  return computed(() => [
    terrain.selected.value?.attribution,
    imagery.selected.value?.attribution
  ].filter((v): v is string => Boolean(v)))
}
