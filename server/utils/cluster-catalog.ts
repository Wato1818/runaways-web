import { arrayContains, eq } from 'drizzle-orm'
import { normalizeClusterName } from '~~/shared/utils/cluster-names'
import { clusterCatalog } from '../db/schema'
import { db } from './db'

const catalogFields = {
  catalogId: clusterCatalog.catalogId,
  name: clusterCatalog.name,
  allNames: clusterCatalog.allNames,
  data: clusterCatalog.data
}

export async function findClusterCatalogEntry(name: string) {
  const normalizedName = normalizeClusterName(name)
  if (!normalizedName) {
    return null
  }

  let [entry] = await db
    .select(catalogFields)
    .from(clusterCatalog)
    .where(eq(clusterCatalog.normalizedName, normalizedName))
    .limit(1)

  if (!entry) {
    [entry] = await db
      .select(catalogFields)
      .from(clusterCatalog)
      .where(arrayContains(clusterCatalog.normalizedAliases, [normalizedName]))
      .limit(1)
  }

  return entry ?? null
}

export function catalogTidalRadiusPc(entry: { data: Record<string, string | null> } | null): number | null {
  const raw = entry?.data?.rtpc
  if (raw === null || raw === undefined || raw === '') {
    return null
  }

  const value = Number(raw)
  return Number.isFinite(value) && value > 0 ? value : null
}
