import pairPlotsScript from './pair_plots.py?raw'

const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.29.5/full/'

interface PairPlotRequestPayload {
  result: Record<string, unknown>
  rank: number
  clusterDistancePc: number
  tidalRadiusPc: number | null
  isochrone: [number, number][]
}

interface GenerateMessage {
  type: 'generate'
  id: number
  payload: PairPlotRequestPayload
}

interface PyodideModule {
  loadPyodide: (options: { indexURL: string }) => Promise<Pyodide>
}

interface Pyodide {
  loadPackage: (names: string[]) => Promise<void>
  runPythonAsync: (code: string) => Promise<unknown>
  globals: {
    get: (name: string) => unknown
  }
}

type PairPlotGenerator = (payloadJson: string) => string

let runtimePromise: Promise<PairPlotGenerator> | null = null
let queue = Promise.resolve()

const workerGlobal = globalThis as unknown as {
  postMessage: (message: unknown) => void
}

function post(message: unknown) {
  workerGlobal.postMessage(message)
}

function loadRuntime(onPackagesLoading: () => void) {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      const moduleUrl = `${PYODIDE_INDEX_URL}pyodide.mjs`
      const pyodideModule = await import(/* @vite-ignore */ moduleUrl) as PyodideModule
      const pyodide = await pyodideModule.loadPyodide({ indexURL: PYODIDE_INDEX_URL })
      onPackagesLoading()
      await pyodide.loadPackage(['numpy', 'matplotlib'])
      await pyodide.runPythonAsync(pairPlotsScript)
      return pyodide.globals.get('generate_pair_plots') as PairPlotGenerator
    })().catch((error) => {
      runtimePromise = null
      throw error
    })
  }

  return runtimePromise
}

async function handleGenerate(id: number, payload: PairPlotRequestPayload) {
  post({ type: 'status', id, phase: 'loading-runtime' })

  const generate = await loadRuntime(() => {
    post({ type: 'status', id, phase: 'loading-packages' })
  })

  post({ type: 'status', id, phase: 'rendering' })
  const response = generate(JSON.stringify(payload))
  const parsed = JSON.parse(response) as { position: string, cmd: string }

  post({
    type: 'result',
    id,
    position: parsed.position,
    cmd: parsed.cmd
  })
}

globalThis.addEventListener('message', (event: MessageEvent<GenerateMessage>) => {
  const data = event.data
  if (data?.type !== 'generate') {
    return
  }

  queue = queue
    .then(() => handleGenerate(data.id, data.payload))
    .catch((error) => {
      post({
        type: 'error',
        id: data.id,
        message: error instanceof Error ? error.message : String(error)
      })
    })
})
