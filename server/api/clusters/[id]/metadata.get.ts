import { arrayContains, eq } from 'drizzle-orm'
import * as z from 'zod'
import { normalizeClusterName } from '~~/shared/utils/cluster-names'
import { clusterCatalog, clusters } from '../../../db/schema'

const idSchema = z.string().uuid()

export default defineEventHandler(async (event) => {
  const parsedId = idSchema.safeParse(getRouterParam(event, 'id'))
  if (!parsedId.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid cluster id' })
  }

  const [cluster] = await db
    .select({ name: clusters.name })
    .from(clusters)
    .where(eq(clusters.id, parsedId.data))

  if (!cluster) {
    throw createError({ statusCode: 404, statusMessage: 'Cluster not found' })
  }

  const normalizedName = normalizeClusterName(cluster.name)
  if (!normalizedName) {
    return null
  }

  const selectFields = {
    catalogId: clusterCatalog.catalogId,
    name: clusterCatalog.name,
    allNames: clusterCatalog.allNames,
    data: clusterCatalog.data
  }

  let [entry] = await db
    .select(selectFields)
    .from(clusterCatalog)
    .where(eq(clusterCatalog.normalizedName, normalizedName))
    .limit(1)

  if (!entry) {
    [entry] = await db
      .select(selectFields)
      .from(clusterCatalog)
      .where(arrayContains(clusterCatalog.normalizedAliases, [normalizedName]))
      .limit(1)
  }

  return entry ?? null
})
