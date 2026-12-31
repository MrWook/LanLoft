import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { ListSponsorsPayload } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

// The sponsors in their order, kept up to date over the live updates. The request starts when the function is called,
// so a page can start it next to its others and await the result later. The watchers are set up before the first
// await, since only then the component is still the current instance.
export default async function useSponsors() {
  const loading = useAsyncData('sponsors', async () => {
    const response = await useApiCall<ListSponsorsPayload>(
      '/general/sponsors',
      {},
    )
    return response?.sponsors ?? null
  })
  // a failed reload keeps the sponsors shown, so it neither hides the section nor empties the panel
  const sponsors = useLastLoaded(loading.data, [])
  useLiveUpdates(LiveUpdateTopic.SPONSORS, loading.refresh)
  await loading

  return { sponsors, refresh: loading.refresh }
}
