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

export default function usePartySimulation() {
  const loaded = ref<SimulationStatusPayload | null>(null)
  // a failed reload keeps the last status instead of claiming the simulation is off
  const status = useLastLoaded(loaded, initial)

  const load = async () => {
    loaded.value = await useApiCall<SimulationStatusPayload>(
      `${apiBasePath}/`,
      {},
    )
  }

  // the route answers with the new status, so no reload is needed
  const send = async (action: 'start' | 'stop') => {
    const payload = await useApiCall<SimulationStatusPayload>(
      `${apiBasePath}/${action}`,
      { method: 'post' },
      // no success text: the card shows the state itself
      `pages.settings.simulation.${action}`,
    )
    if (payload) {
      loaded.value = payload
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

  return { status, load, start, stop }
}
