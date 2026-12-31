import type {
  ListScreenPanelsPayload,
  ScreenPanelItem,
} from '@repo/shared/src/api/general/screen/screenPanels.schema'
import {
  customPanelId,
  isCustomPanel,
} from '@repo/shared/src/api/admin/settings/settingsTypes'

// The panels a guest may read: the ones the screenPanels setting names whose window has begun and not ended. A panel
// left out of the setting is a draft, and one whose window begins later may be a reveal, so neither leaves the server
// early; the start of the next one tells the screen when to ask again.
const panelsOnShow = (
  panels: readonly ScreenPanelItem[],
  setting: string | null,
  now: Date,
): ListScreenPanelsPayload => {
  const namedIds = new Set(
    (setting ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(isCustomPanel)
      .map(customPanelId),
  )
  const time = now.getTime()
  const shown: ScreenPanelItem[] = []
  const laterStarts: number[] = []
  for (const panel of panels) {
    const hasEnded =
      panel.showUntil !== null && Date.parse(panel.showUntil) < time
    if (!namedIds.has(panel.id) || hasEnded) {
      continue
    }
    const showFrom = panel.showFrom === null ? null : Date.parse(panel.showFrom)
    if (showFrom !== null && showFrom > time) {
      laterStarts.push(showFrom)
    } else {
      shown.push(panel)
    }
  }
  return {
    panels: shown,
    nextShowFrom: laterStarts.length
      ? new Date(Math.min(...laterStarts)).toISOString()
      : null,
  }
}

export default panelsOnShow
