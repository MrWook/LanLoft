import useApiCall from '~/composables/utils/useApiCall'
import useLoadFailed from '~/composables/utils/useLoadFailed'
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
  // The page of a party says itself that the party does not exist, so it leaves out that toast. The answer tells that
  // from a request that failed, which only a retry helps.
  const apiDetail = async (
    id: number,
  ): Promise<
    | { status: 'found'; party: PartyDetailPayload }
    | { status: 'notFound' }
    | { status: 'failed' }
  > => {
    // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object.
    const refusal = { isNotFound: false }
    const party = await useApiCall<PartyDetailPayload>(
      `${apiBasePath}/${id}`,
      {},
      undefined,
      (code) => {
        refusal.isNotFound = code === 'notFound'
        return refusal.isNotFound
      },
    )
    if (party) {
      return { status: 'found', party }
    }
    return refusal.isNotFound ? { status: 'notFound' } : { status: 'failed' }
  }

  const live = ref<PartyRecap | null>(null)
  const parties = ref<ListPartiesPayload['parties']>([])
  // An empty list means no party was archived only once the list arrived, not while it loads or after it failed.
  const isListLoaded = ref(false)
  // The last answer of the list, undefined while the first load is on its way, so a first load that failed says so
  // instead of loading forever.
  const lastList = shallowRef<ListPartiesPayload | null>()
  const isListLoadFailed = useLoadFailed(lastList)

  const newestLive = useNewestRequest()
  const newestList = useNewestRequest()
  const load = async () => {
    // Both requests run at once.
    const livePromise = newestLive(apiLive)
    const listPromise = newestList(apiList)
    const livePayload = await livePromise
    const listPayload = await listPromise
    if (listPayload !== undefined) {
      lastList.value = listPayload
    }
    // An answer older than the newest load is dropped, a failed reload keeps what is shown.
    if (livePayload) {
      live.value = livePayload.recap
    }
    if (listPayload) {
      parties.value = listPayload.parties
      isListLoaded.value = true
    }
  }

  return { live, parties, isListLoaded, isListLoadFailed, load, apiDetail }
}
