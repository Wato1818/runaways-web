import { clusterCatalog } from '../../../db/schema'
import { requireAdmin } from '../../../utils/auth'
import { parseClusterCatalogCsv } from '../../../utils/cluster-catalog-csv'

const MAX_FILE_SIZE = 25 * 1024 * 1024
const BATCH_SIZE = 1000

export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const parts = await readMultipartFormData(event)
  const filePart = parts?.find(part => part.name === 'file')

  if (!filePart?.data?.length) {
    throw createError({ statusCode: 400, statusMessage: 'CSV file is required' })
  }

  if (filePart.data.length > MAX_FILE_SIZE) {
    throw createError({ statusCode: 413, statusMessage: 'CSV file is too large (max 25 MB)' })
  }

  const { rows, errors } = parseClusterCatalogCsv(filePart.data.toString('utf8'))

  if (errors.length) {
    throw createError({
      statusCode: 400,
      statusMessage: 'CSV validation failed',
      data: { errors: errors.slice(0, 50) }
    })
  }

  if (!rows.length) {
    throw createError({ statusCode: 400, statusMessage: 'CSV contains no valid rows' })
  }

  await db.transaction(async (tx) => {
    await tx.delete(clusterCatalog)

    for (let index = 0; index < rows.length; index += BATCH_SIZE) {
      await tx.insert(clusterCatalog).values(rows.slice(index, index + BATCH_SIZE))
    }
  })

  return { imported: rows.length }
})
