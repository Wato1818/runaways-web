<script setup lang="ts">
import type { ClusterResult, IsochronePoint } from '~~/shared/types/clusters'
import type { PairPlotImages, PairPlotPhase } from '~/composables/usePairPlots'
import { usePairPlots } from '~/composables/usePairPlots'

const props = defineProps<{
  result: ClusterResult
  rank: number
  tidalRadiusPc: number | null
  clusterDistancePc: number | null
  isochrone: IsochronePoint[]
}>()

const { generatePairPlots } = usePairPlots()

const state = ref<'loading' | 'ready' | 'error'>('loading')
const phase = ref<PairPlotPhase>('loading-runtime')
const plots = ref<PairPlotImages | null>(null)
const errorMessage = ref('')
const zoomedPlot = ref<{ url: string, label: string } | null>(null)
let requestId = 0

const loadingLabel = computed(() => {
  if (phase.value === 'loading-packages') {
    return 'Loading Python plotting packages…'
  }

  if (phase.value === 'rendering') {
    return 'Generating Python pair plots…'
  }

  return 'Loading Python runtime…'
})

async function loadPlots() {
  const currentRequest = ++requestId

  state.value = 'loading'
  phase.value = 'loading-runtime'
  plots.value = null
  errorMessage.value = ''
  zoomedPlot.value = null

  if (!props.clusterDistancePc) {
    state.value = 'error'
    errorMessage.value = 'Cluster distance is missing. Import clusters_data.csv so Python plots can use dist84.'
    return
  }

  if (!props.isochrone.length) {
    state.value = 'error'
    errorMessage.value = 'Isochrone data is missing for this cluster, so the Python CMD plot cannot be generated.'
    return
  }

  try {
    const result = await generatePairPlots({
      result: props.result,
      rank: props.rank,
      clusterDistancePc: props.clusterDistancePc,
      tidalRadiusPc: props.tidalRadiusPc,
      isochrone: props.isochrone
    }, (nextPhase) => {
      if (currentRequest === requestId) {
        phase.value = nextPhase
      }
    })

    if (currentRequest !== requestId) {
      return
    }

    plots.value = result
    state.value = 'ready'
  }
  catch (error) {
    if (currentRequest !== requestId) {
      return
    }

    state.value = 'error'
    errorMessage.value = error instanceof Error ? error.message : 'Python pair plots are unavailable.'
  }
}

function zoomPlot(url: string, label: string) {
  zoomedPlot.value = { url, label }
}

function closeZoom() {
  zoomedPlot.value = null
}

onKeyStroke('Escape', () => {
  if (zoomedPlot.value) {
    closeZoom()
  }
})

onMounted(loadPlots)

watch(
  () => [props.result.id, props.rank, props.clusterDistancePc, props.tidalRadiusPc, props.isochrone.length],
  loadPlots
)
</script>

<template>
  <div class="grid gap-4 p-4 md:grid-cols-2">
    <div
      v-if="state === 'loading'"
      class="border border-gray-200 rounded-lg border-dashed p-6 text-sm text-gray-500 md:col-span-2 dark:border-gray-800"
    >
      {{ loadingLabel }}
    </div>

    <div
      v-else-if="state === 'error'"
      class="border border-amber-300 rounded-lg bg-amber-50 p-6 text-sm text-amber-800 md:col-span-2 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300"
    >
      {{ errorMessage }}
    </div>

    <template v-else-if="plots">
      <section class="border border-gray-200 rounded-lg p-4 dark:border-gray-800">
        <h3 class="mb-3 text-sm font-semibold">
          CMD
        </h3>
        <button
          type="button"
          class="block w-full cursor-zoom-in"
          :aria-label="`Zoom CMD plot for pair ${rank}`"
          @click="zoomPlot(plots.cmdUrl, `CMD plot for pair ${rank}`)"
        >
          <img
            :src="plots.cmdUrl"
            :alt="`Python CMD plot for pair ${rank}`"
            loading="lazy"
            class="h-auto w-full rounded bg-white"
          >
        </button>
      </section>

      <section class="border border-gray-200 rounded-lg p-4 dark:border-gray-800">
        <h3 class="mb-3 text-sm font-semibold">
          Position
        </h3>
        <button
          type="button"
          class="block w-full cursor-zoom-in"
          :aria-label="`Zoom position plot for pair ${rank}`"
          @click="zoomPlot(plots.positionUrl, `Position plot for pair ${rank}`)"
        >
          <img
            :src="plots.positionUrl"
            :alt="`Python position plot for pair ${rank}`"
            loading="lazy"
            class="h-auto w-full rounded bg-white"
          >
        </button>
      </section>
    </template>

    <Teleport to="body">
      <div
        v-if="zoomedPlot"
        class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4"
        role="dialog"
        aria-modal="true"
        :aria-label="zoomedPlot.label"
        @click.self="closeZoom"
      >
        <button
          type="button"
          class="absolute right-4 top-4 h-10 w-10 flex items-center justify-center rounded-full bg-white/90 text-2xl text-gray-900 leading-none shadow"
          aria-label="Close zoomed plot"
          @click="closeZoom"
        >
          ×
        </button>

        <img
          :src="zoomedPlot.url"
          :alt="zoomedPlot.label"
          class="max-h-[90vh] max-w-[90vw] rounded-lg bg-white object-contain shadow-2xl"
        >

        <p class="mt-3 max-w-2xl text-center text-sm text-white">
          {{ zoomedPlot.label }}
        </p>
      </div>
    </Teleport>
  </div>
</template>
