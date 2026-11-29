<script setup lang="ts">
import type { ClusterCatalogEntry } from '~~/shared/types/clusters'
import { splitClusterAliases } from '~~/shared/utils/cluster-names'

const props = defineProps<{
  metadata: ClusterCatalogEntry | null
  clusterName: string
}>()

const summaryFields: { key: string, label: string }[] = [
  { key: 'Type', label: 'Type' },
  { key: 'N', label: 'Stars (N)' },
  { key: 'CST', label: 'Concentration (CST)' },
  { key: 'RAdeg', label: 'RA (deg)' },
  { key: 'DEdeg', label: 'Dec (deg)' },
  { key: 'GLON', label: 'GLON (deg)' },
  { key: 'GLAT', label: 'GLAT (deg)' },
  { key: 'dist50', label: 'Distance (pc)' },
  { key: 'RV', label: 'Radial velocity (km/s)' },
  { key: 'e_RV', label: 'RV error' },
  { key: 'pmRA', label: 'PM RA (mas/yr)' },
  { key: 'e_pmRA', label: 'PM RA error' },
  { key: 'pmDE', label: 'PM Dec (mas/yr)' },
  { key: 'e_pmDE', label: 'PM Dec error' },
  { key: 'Plx', label: 'Parallax (mas)' },
  { key: 'e_Plx', label: 'Parallax error' },
  { key: 'logAge50', label: 'log(Age)' },
  { key: 'AV50', label: 'A_V (mag)' },
  { key: 'r50pc', label: 'r50 (pc)' },
  { key: 'rcpc', label: 'rc (pc)' },
  { key: 'rtpc', label: 'rt (pc)' },
  { key: 'rtotpc', label: 'rtot (pc)' }
]

const aliases = computed(() => splitClusterAliases(props.metadata?.allNames))

const summary = computed(() => {
  const data = props.metadata?.data
  if (!data) {
    return []
  }

  return summaryFields
    .filter(field => data[field.key] !== null && data[field.key] !== '')
    .map(field => ({
      label: field.label,
      value: formatValue(field.key, data[field.key] ?? null)
    }))
})

const allFields = computed(() => {
  const data = props.metadata?.data
  if (!data) {
    return []
  }

  return Object.entries(data)
    .filter(([, value]) => value !== null && value !== '')
    .map(([key, value]) => ({
      key,
      value: formatValue(key, value)
    }))
})

function formatValue(key: string, value: string | null) {
  if (value === null || value === '') {
    return '—'
  }

  const number = Number(value)
  if (!Number.isFinite(number)) {
    return value
  }

  if (key.startsWith('logAge')) {
    return number.toFixed(2)
  }

  if (['RAdeg', 'DEdeg', 'GLON', 'GLAT', 'pmRA', 'pmDE', 'e_pmRA', 'e_pmDE', 'Plx', 'e_Plx'].includes(key)) {
    return number.toFixed(3)
  }

  if (['N', 'n_RV', 'Ndist', 'minClSize', 'isMerged', 'isGMMMemb', 'NXmatches'].includes(key)) {
    return String(number)
  }

  if (Math.abs(number) >= 1000) {
    return number.toFixed(1)
  }

  if (Math.abs(number) >= 1) {
    return number.toFixed(2)
  }

  return number.toPrecision(3)
}
</script>

<template>
  <section v-if="metadata" class="border border-gray-200 rounded-xl p-4 space-y-4 dark:border-gray-800">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="space-y-1">
        <h2 class="text-lg font-semibold">
          {{ metadata.name }}
        </h2>
        <p v-if="aliases.length" class="max-w-3xl text-xs text-gray-500">
          {{ aliases.join(' · ') }}
        </p>
      </div>
      <span class="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300">
        Catalog ID {{ metadata.catalogId }}
      </span>
    </div>

    <dl class="grid gap-x-6 gap-y-2 text-sm lg:grid-cols-3 sm:grid-cols-2">
      <div v-for="field in summary" :key="field.label" class="flex items-baseline justify-between gap-3">
        <dt class="text-gray-500">
          {{ field.label }}
        </dt>
        <dd class="text-right font-medium">
          {{ field.value }}
        </dd>
      </div>
    </dl>

    <details class="border-t border-gray-200 pt-3 dark:border-gray-800">
      <summary class="cursor-pointer text-sm font-medium">
        All catalog fields
      </summary>
      <dl class="grid mt-3 gap-x-6 gap-y-1 text-xs lg:grid-cols-3 sm:grid-cols-2">
        <div v-for="field in allFields" :key="field.key" class="flex items-baseline justify-between gap-3">
          <dt class="text-gray-500">
            {{ field.key }}
          </dt>
          <dd class="text-right">
            {{ field.value }}
          </dd>
        </div>
      </dl>
    </details>

    <DataSourceCitation class="border-t border-gray-200 pt-3 dark:border-gray-800" />
  </section>

  <p v-else class="border border-gray-300 rounded-xl border-dashed p-4 text-sm text-gray-500 dark:border-gray-700">
    No catalog data matched {{ clusterName }}. Import clusters_data.csv from the admin dashboard.
  </p>
</template>
