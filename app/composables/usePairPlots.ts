import type { ClusterResult, IsochronePoint } from '~~/shared/types/clusters'

export type PairPlotPhase = 'loading-runtime' | 'loading-packages' | 'rendering'

export interface PairPlotRequest {
  result: ClusterResult
  rank: number
  clusterDistancePc: number
  tidalRadiusPc: number | null
  isochrone: IsochronePoint[]
}

export interface PairPlotImages {
  positionUrl: string
  cmdUrl: string
}

interface PendingRequest {
  resolve: (images: PairPlotImages) => void
  reject: (error: Error) => void
  onStatus?: (phase: PairPlotPhase) => void
}

type WorkerResponse
  = | { type: 'status', id: number, phase: PairPlotPhase }
    | { type: 'result', id: number, position: string, cmd: string }
    | { type: 'error', id: number, message: string }

const cache = new Map<string, PairPlotImages>()
const pendingRequests = new Map<number, PendingRequest>()

let worker: Worker | null = null
let nextRequestId = 0

function base64ToBlob(value: string, mimeType: string) {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }

  return new Blob([bytes], { type: mimeType })
}

function rejectPending(message: string) {
  for (const request of pendingRequests.values()) {
    request.reject(new Error(message))
  }

  pendingRequests.clear()
}

function handleMessage(event: MessageEvent<WorkerResponse>) {
  const response = event.data
  const request = pendingRequests.get(response.id)

  if (!request) {
    return
  }

  if (response.type === 'status') {
    request.onStatus?.(response.phase)
    return
  }

  pendingRequests.delete(response.id)

  if (response.type === 'error') {
    request.reject(new Error(response.message))
    return
  }

  request.resolve({
    positionUrl: URL.createObjectURL(base64ToBlob(response.position, 'image/svg+xml')),
    cmdUrl: URL.createObjectURL(base64ToBlob(response.cmd, 'image/svg+xml'))
  })
}

function ensureWorker() {
  if (!import.meta.client) {
    throw new Error('Python plots are only available in the browser')
  }

  if (!worker) {
    worker = new Worker(new URL('../workers/pair-plots.worker.ts', import.meta.url), {
      type: 'module'
    })

    worker.addEventListener('message', handleMessage)
    worker.addEventListener('error', (event) => {
      rejectPending(event.message || 'Python worker failed')
      worker?.terminate()
      worker = null
    })
  }

  return worker
}

export function usePairPlots() {
  async function generatePairPlots(
    request: PairPlotRequest,
    onStatus?: (phase: PairPlotPhase) => void
  ) {
    const cacheKey = [
      request.result.id,
      request.rank,
      request.clusterDistancePc,
      request.tidalRadiusPc ?? '',
      request.isochrone.length
    ].join('|')

    const cached = cache.get(cacheKey)
    if (cached) {
      return cached
    }

    const id = nextRequestId
    nextRequestId += 1

    return new Promise<PairPlotImages>((resolve, reject) => {
      pendingRequests.set(id, { resolve, reject, onStatus })
      ensureWorker().postMessage({
        type: 'generate',
        id,
        payload: request
      })
    }).then((images) => {
      cache.set(cacheKey, images)
      return images
    })
  }

  return { generatePairPlots }
}
