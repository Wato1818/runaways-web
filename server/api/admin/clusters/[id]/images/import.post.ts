import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { eq } from 'drizzle-orm'
import * as z from 'zod'
import { imageCategoryFor, imageSortRank, prettyImageLabel } from '~~/shared/utils/image-labels'
import { clusterImages, clusters } from '../../../../../db/schema'
import { requireAdmin } from '../../../../../utils/auth'
import { imageMimeFor, isImageExtension, saveClusterImage } from '../../../../../utils/uploads'

const idSchema = z.string().uuid()

interface SourceFile {
  filename: string
  directory: string
  category: 'cluster' | 'corespray'
}

export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const parsedId = idSchema.safeParse(getRouterParam(event, 'id'))
  if (!parsedId.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid cluster id' })
  }

  const clusterId = parsedId.data

  const [cluster] = await db
    .select({ id: clusters.id, name: clusters.name })
    .from(clusters)
    .where(eq(clusters.id, clusterId))

  if (!cluster) {
    throw createError({ statusCode: 404, statusMessage: 'Cluster not found' })
  }

  const folder = cluster.name.trim().replace(/\s+/g, '_')
  const dataRoot = resolve(process.env.RUNAWAYS_DATA_DIR || '../runaways/data')
  const plotsDirectory = join(dataRoot, folder, 'plots')

  let entries
  try {
    entries = await readdir(plotsDirectory, { withFileTypes: true })
  }
  catch {
    throw createError({
      statusCode: 404,
      statusMessage: `No plots folder found at ${plotsDirectory}`
    })
  }

  const sources: SourceFile[] = entries
    .filter(entry => entry.isFile() && isImageExtension(entry.name))
    .map(entry => ({
      filename: entry.name,
      directory: plotsDirectory,
      category: imageCategoryFor(entry.name)
    }))

  for (const subfolder of ['corespray', 'core_spray', 'corespray_plots']) {
    const directory = join(plotsDirectory, subfolder)

    try {
      const subEntries = await readdir(directory, { withFileTypes: true })
      sources.push(...subEntries
        .filter(entry => entry.isFile() && isImageExtension(entry.name))
        .map(entry => ({
          filename: entry.name,
          directory,
          category: 'corespray' as const
        })))
    }
    catch {
      // Optional subfolder is not present.
    }
  }

  if (!sources.length) {
    throw createError({ statusCode: 404, statusMessage: 'No image files found in plots folder' })
  }

  sources.sort((a, b) =>
    a.category.localeCompare(b.category)
    || imageSortRank(a.filename) - imageSortRank(b.filename)
    || a.filename.localeCompare(b.filename)
  )

  const existing = await db
    .select({
      originalName: clusterImages.originalName,
      category: clusterImages.category,
      sortOrder: clusterImages.sortOrder
    })
    .from(clusterImages)
    .where(eq(clusterImages.clusterId, clusterId))

  const existingNames = new Set(existing.map(image => image.originalName))
  const nextOrders = new Map<'cluster' | 'corespray', number>()

  for (const image of existing) {
    nextOrders.set(image.category, Math.max(nextOrders.get(image.category) ?? 0, image.sortOrder + 1))
  }

  function nextOrder(category: 'cluster' | 'corespray') {
    const order = nextOrders.get(category) ?? 0
    nextOrders.set(category, order + 1)
    return order
  }

  let imported = 0
  let skipped = 0
  let failed = 0

  for (const source of sources) {
    if (existingNames.has(source.filename)) {
      skipped += 1
      continue
    }

    try {
      const data = await readFile(join(source.directory, source.filename))
      const mimeType = imageMimeFor(source.filename)
      if (!mimeType) {
        failed += 1
        continue
      }

      const saved = await saveClusterImage(clusterId, data, source.filename, mimeType)
      await db.insert(clusterImages).values({
        clusterId,
        storagePath: saved.storagePath,
        originalName: saved.originalName,
        label: prettyImageLabel(source.filename),
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
        category: source.category,
        sortOrder: nextOrder(source.category)
      })

      existingNames.add(source.filename)
      imported += 1
    }
    catch {
      failed += 1
    }
  }

  return { imported, skipped, failed }
})
