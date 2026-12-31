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

// A page that already asked for the status passes it, so the card shows it before its own first poll arrives.
export default function usePartySimulation(
  initialStatus: SimulationStatusPayload | null = null,
) {
  const loaded = ref<SimulationStatusPayload | null>(null)
  // a failed reload keeps the last status instead of claiming the simulation is off
  const status = useLastLoaded(loaded, initialStatus ?? initial)
  // when the shown status arrived, so a status the failed polls left behind shows its age
  const lastUpdatedAt = ref<Date | null>(initialStatus ? new Date() : null)

  // True while the last poll failed, so the card says that its status may be old.
  const hasFailed = ref(false)
  // True from the first failure of a streak, so a server that is down toasts once instead of every 5 seconds.
  let isFailureToasted = false

  const load = async () => {
    const payload = await useApiCall<SimulationStatusPayload>(
      `${apiBasePath}/`,
      {},
      undefined,
      () => {
        const isRepeat = isFailureToasted
        isFailureToasted = true
        return isRepeat
      },
    )
    hasFailed.value = payload === null
    if (payload) {
      isFailureToasted = false
      lastUpdatedAt.value = new Date()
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
        lastUpdatedAt.value = new Date()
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

  return { status, isPending, hasFailed, lastUpdatedAt, load, start, stop }
}
