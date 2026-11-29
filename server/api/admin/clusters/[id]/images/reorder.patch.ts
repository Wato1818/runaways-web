import { and, eq, inArray } from 'drizzle-orm'
import * as z from 'zod'
import { clusterImages } from '../../../../../db/schema'
import { requireAdmin } from '../../../../../utils/auth'

const idSchema = z.string().uuid()
const bodySchema = z.object({
  category: z.enum(['cluster', 'corespray']),
  imageIds: z.array(z.string().uuid()).min(1)
})

export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const parsedClusterId = idSchema.safeParse(getRouterParam(event, 'id'))
  if (!parsedClusterId.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid cluster id' })
  }

  const parsedBody = bodySchema.safeParse(await readBody(event))
  if (!parsedBody.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid image order' })
  }

  const { category, imageIds } = parsedBody.data
  if (new Set(imageIds).size !== imageIds.length) {
    throw createError({ statusCode: 400, statusMessage: 'Duplicate image ids' })
  }

  const images = await db
    .select({ id: clusterImages.id })
    .from(clusterImages)
    .where(and(
      eq(clusterImages.clusterId, parsedClusterId.data),
      eq(clusterImages.category, category),
      inArray(clusterImages.id, imageIds)
    ))

  if (images.length !== imageIds.length) {
    throw createError({ statusCode: 400, statusMessage: 'Image order does not match this cluster' })
  }

  await db.transaction(async (tx) => {
    for (const [index, imageId] of imageIds.entries()) {
      await tx.update(clusterImages)
        .set({ sortOrder: index })
        .where(eq(clusterImages.id, imageId))
    }
  })

  return { ok: true }
})
