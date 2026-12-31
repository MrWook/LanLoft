import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { ListScreenPanelsPayload } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'

// The custom panels of the big screen, kept up to date over the live updates. Like useSponsors, the request starts when
// the function is called and the watchers are set up before the first await, while the component is still current.
// The list holds only the panels the screenPanels setting names whose window is open, so it follows SETTINGS as well,
// and nextShowFrom tells the screen when to fetch it again for a panel that has not started yet.
export default async function useScreenPanels() {
  const loading = useAsyncData('screenPanels', () =>
    useApiCall<ListScreenPanelsPayload>('/general/screen/panels', {}),
  )
  // a failed reload keeps the panels, so the screen doesn't skip them for a hiccup of the network
  const payload = useLastLoaded(loading.data, {
    panels: [],
    nextShowFrom: null,
  })
  const panels = computed(() => payload.value.panels)
  const nextShowFrom = computed(() => payload.value.nextShowFrom)
  useLiveUpdates(
    [LiveUpdateTopic.SCREEN_PANELS, LiveUpdateTopic.SETTINGS],
    loading.refresh,
  )
  await loading

  return { panels, nextShowFrom, refresh: loading.refresh }
}
