import { useIntervalFn } from '@vueuse/core'
import useApiCall from '~/composables/utils/useApiCall'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import type { SimulationStatusPayload } from '@repo/shared/src/api/admin/simulation/simulation.schema'

const apiBasePath = '/admin/simulation'
const refreshInterval = 5000

const initial: SimulationStatusPayload = {
  available: false,
  running: false,
  startedAt: null,
  counts: {},
  refused: 0,
  errors: 0,
}

// One ask for the status without the poll of the card, for a page that only needs to know whether there is a card.
export const loadSimulationStatus = () =>
  useApiCall<SimulationStatusPayload>(`${apiBasePath}/`, {})

export default function usePartySimulation() {
  const loaded = ref<SimulationStatusPayload | null>(null)
  // a failed reload keeps the last status instead of claiming the simulation is off
  const status = useLastLoaded(loaded, initial)

  // True while the last poll failed, so a server that is down toasts once instead of every 5 seconds.
  let hasFailed = false

  const load = async () => {
    const payload = await useApiCall<SimulationStatusPayload>(
      `${apiBasePath}/`,
      {},
      undefined,
      () => {
        const isRepeat = hasFailed
        hasFailed = true
        return isRepeat
      },
    )
    if (payload) {
      hasFailed = false
    }
    loaded.value = payload
  }

  // a second click during the request would send the same call twice
  const isPending = ref(false)

  // the route answers with the new status, so no reload is needed
  const send = async (action: 'start' | 'stop') => {
    if (isPending.value) {
      return
    }
    isPending.value = true
    try {
      const payload = await useApiCall<SimulationStatusPayload>(
        `${apiBasePath}/${action}`,
        { method: 'post' },
        // no success text: the card shows the state itself
        `pages.settings.simulation.${action}`,
      )
      if (payload) {
        loaded.value = payload
      }
    } finally {
      isPending.value = false
    }
  }

  const start = () => send('start')
  const stop = () => send('stop')

  // the simulation changes on its own and publishes no topic, so the card polls while it is mounted
  if (!import.meta.server) {
    useIntervalFn(() => void load(), refreshInterval, {
      immediateCallback: true,
    })
  }

  return { status, isPending, load, start, stop }
}
