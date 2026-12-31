import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useSettings from '~/composables/useSettings'

// Keeps a view of the timetable up to date. It holds the starts of the tournaments, so it follows their topic as well,
// and whether it lists them at all is a setting: the settings reload app-wide (plugins/settingsAndPermissions), so a
// view refetches once the switch flipped, as the list it holds was answered under the old value.
const useTimetableLiveUpdates = (refresh: () => Promise<void>): void => {
  useLiveUpdates(
    [LiveUpdateTopic.TIMETABLE, LiveUpdateTopic.TOURNAMENTS],
    refresh,
  )
  const { settings } = useSettings()
  watch(
    () => settings.value.config.timetableShowTournaments,
    () => {
      void refresh()
    },
  )
}

export default useTimetableLiveUpdates
