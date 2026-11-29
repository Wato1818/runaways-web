import type { ResultRow } from '../schemas/clusters'

export type IsochronePoint = [color: number, mag: number]

export interface ClusterSummary {
  id: string
  name: string
  tidalRadiusPc: number | null
  resultCount: number
  createdAt: string
}

export interface ClusterResult extends ResultRow {
  id: string
  clusterId: string
}

export type ClusterImageCategory = 'cluster' | 'corespray'

export interface ClusterImage {
  id: string
  url: string
  label: string
  originalName: string
  category: ClusterImageCategory
  sortOrder: number
}

export interface ClusterCatalogEntry {
  catalogId: number
  name: string
  allNames: string | null
  data: Record<string, string | null>
}

export interface UploadResult {
  cluster: {
    id: string
    name: string
  }
  inserted: number
  replaced: boolean
}
