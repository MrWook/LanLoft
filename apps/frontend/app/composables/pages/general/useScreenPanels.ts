import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { ListScreenPanelsPayload } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

// The custom panels of the big screen, kept up to date over the live updates. Like useSponsors, the request starts when
// the function is called and the watchers are set up before the first await, while the component is still current.
export default async function useScreenPanels() {
  const loading = useAsyncData('screenPanels', async () => {
    const response = await useApiCall<ListScreenPanelsPayload>(
      '/general/screen/panels',
      {},
    )
    return response?.panels ?? null
  })
  // a failed reload keeps the panels, so the screen doesn't skip them for a hiccup of the network
  const panels = useLastLoaded(loading.data, [])
  useLiveUpdates(LiveUpdateTopic.SCREEN_PANELS, loading.refresh)
  await loading

  return { panels, refresh: loading.refresh }
}
