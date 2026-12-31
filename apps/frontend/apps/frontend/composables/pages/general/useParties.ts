import useApiCall from '~/composables/utils/useApiCall'
import type { ListPartiesPayload } from '@repo/shared/src/api/general/parties/listParties.schema'
import type { PartyDetailPayload } from '@repo/shared/src/api/general/parties/partyDetail.schema'
import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'
import type { PartyRecapLivePayload } from '@repo/shared/src/api/general/parties/partyRecapLive.schema'

export default function useParties() {
  const apiBasePath = '/general/parties'

  const apiLive = async () => {
    return await useApiCall<PartyRecapLivePayload>(`${apiBasePath}/live`, {})
  }
  const apiList = async () => {
    return await useApiCall<ListPartiesPayload>(apiBasePath, {})
  }
  const apiDetail = async (id: number) => {
    return await useApiCall<PartyDetailPayload>(`${apiBasePath}/${id}`, {})
  }

  const live = ref<PartyRecap | null>(null)
  const parties = ref<ListPartiesPayload['parties']>([])

  const load = async () => {
    // Both requests run at once.
    const livePromise = apiLive()
    const listPromise = apiList()
    const livePayload = await livePromise
    const listPayload = await listPromise
    // A failed reload keeps what is shown.
    if (livePayload) {
      live.value = livePayload.recap
    }
    if (listPayload) {
      parties.value = listPayload.parties
    }
  }

  return { live, parties, load, apiDetail }
}
