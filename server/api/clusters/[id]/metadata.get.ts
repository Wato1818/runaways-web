import { eq } from 'drizzle-orm'
import * as z from 'zod'
import { clusters } from '../../../db/schema'
import { findClusterCatalogEntry } from '../../../utils/cluster-catalog'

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

  return await findClusterCatalogEntry(cluster.name)
})
