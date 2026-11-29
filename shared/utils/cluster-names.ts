export function normalizeClusterName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036F]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
}

export function splitClusterAliases(value: string | null | undefined): string[] {
  if (!value) {
    return []
  }

  return value
    .split(/[,;|]/)
    .map(alias => alias.trim())
    .filter(Boolean)
}
