import useApiCall from '~/composables/utils/useApiCall'
import useNewestRequest from '~/composables/utils/useNewestRequest'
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
  // The page of a party says itself that the party does not exist, so it leaves out that toast.
  const apiDetail = async (id: number) => {
    return await useApiCall<PartyDetailPayload>(
      `${apiBasePath}/${id}`,
      {},
      undefined,
      (code) => code === 'notFound',
    )
  }

  const live = ref<PartyRecap | null>(null)
  const parties = ref<ListPartiesPayload['parties']>([])
  // An empty list means no party was archived only once the list arrived, not while it loads or after it failed.
  const isListLoaded = ref(false)

  const newestLive = useNewestRequest()
  const newestList = useNewestRequest()
  const load = async () => {
    // Both requests run at once.
    const livePromise = newestLive(apiLive)
    const listPromise = newestList(apiList)
    const livePayload = await livePromise
    const listPayload = await listPromise
    // An answer older than the newest load is dropped, a failed reload keeps what is shown.
    if (livePayload) {
      live.value = livePayload.recap
    }
    if (listPayload) {
      parties.value = listPayload.parties
      isListLoaded.value = true
    }
  }

  return { live, parties, isListLoaded, load, apiDetail }
}
