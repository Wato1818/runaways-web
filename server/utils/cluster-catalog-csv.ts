import { parse } from 'csv-parse/sync'
import { normalizeClusterName, splitClusterAliases } from '~~/shared/utils/cluster-names'

const MAX_ROWS = 20000

export interface CatalogCsvRow {
  catalogId: number
  name: string
  allNames: string | null
  normalizedName: string
  normalizedAliases: string[]
  data: Record<string, string | null>
}

export interface CatalogCsvError {
  row: number
  message: string
}

export interface ParsedClusterCatalogCsv {
  rows: CatalogCsvRow[]
  errors: CatalogCsvError[]
}

function headerKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]+/g, '')
}

function findHeader(headers: string[], name: string): string | undefined {
  return headers.find(header => headerKey(header) === name)
}

export function parseClusterCatalogCsv(input: string): ParsedClusterCatalogCsv {
  const records = parse(input, {
    columns: true,
    bom: true,
    skip_empty_lines: true,
    trim: true
  }) as Record<string, string>[]

  if (!records.length) {
    return { rows: [], errors: [{ row: 1, message: 'CSV contains no data rows' }] }
  }

  const headers = Object.keys(records[0]!)
  const nameHeader = findHeader(headers, 'name')
  const idHeader = findHeader(headers, 'id')
  const allNamesHeader = findHeader(headers, 'allnames')

  const missing = [
    !nameHeader && 'Name',
    !idHeader && 'ID'
  ].filter(Boolean)

  if (missing.length) {
    return { rows: [], errors: [{ row: 1, message: `Missing columns: ${missing.join(', ')}` }] }
  }

  if (records.length > MAX_ROWS) {
    return { rows: [], errors: [{ row: 1, message: `CSV has too many rows (max ${MAX_ROWS})` }] }
  }

  const rows: CatalogCsvRow[] = []
  const errors: CatalogCsvError[] = []
  const seenIds = new Set<number>()

  records.forEach((record, index) => {
    const row = index + 2
    const data: Record<string, string | null> = {}

    for (const header of headers) {
      const value = record[header]?.trim()
      data[header] = value || null
    }

    const name = data[nameHeader!] ?? ''
    if (!name) {
      errors.push({ row, message: 'Name is required' })
      return
    }

    const rawId = data[idHeader!] ?? ''
    const catalogId = Number(rawId)
    if (!rawId || !Number.isInteger(catalogId) || catalogId < 0) {
      errors.push({ row, message: `Invalid ID: ${rawId || '(empty)'}` })
      return
    }

    if (seenIds.has(catalogId)) {
      errors.push({ row, message: `Duplicate cluster ID: ${catalogId}` })
      return
    }

    const allNames = allNamesHeader ? data[allNamesHeader] : null
    const normalizedAliases = [...new Set(
      [name, ...splitClusterAliases(allNames)].map(normalizeClusterName).filter(Boolean)
    )]

    seenIds.add(catalogId)
    rows.push({
      catalogId,
      name,
      allNames,
      normalizedName: normalizeClusterName(name),
      normalizedAliases,
      data
    })
  })

  return { rows, errors }
}
