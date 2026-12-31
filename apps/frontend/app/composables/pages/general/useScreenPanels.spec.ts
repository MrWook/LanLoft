// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { screen, waitFor } from '@testing-library/vue'
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useApiCall from '~/composables/utils/useApiCall'
import useScreenPanels from './useScreenPanels'

vi.mock('~/composables/utils/useApiCall')

const panel = (id: number): ScreenPanelItem => ({
  id,
  title: `Panel ${id}`,
  markup: 'Text',
  imageUrl: null,
  showFrom: null,
  showUntil: null,
})

// shows the titles of the panels the composable returns and the next start
const Host = defineComponent({
  async setup() {
    const { panels, nextShowFrom } = await useScreenPanels()
    return () => [
      h(
        'p',
        { 'data-testid': 'titles' },
        panels.value.map(({ title }) => title).join(','),
      ),
      h('p', { 'data-testid': 'next' }, nextShowFrom.value ?? 'none'),
    ]
  },
})

describe('useScreenPanels', () => {
  it('should load the public list and follow the screen panels topic', async () => {
    vi.mocked(useApiCall).mockResolvedValue({
      panels: [panel(1)],
      nextShowFrom: null,
    })
    await renderAsyncComponent(Host)

    expect(useApiCall).toHaveBeenCalledWith('/general/screen/panels', {})
    expect(screen.getByTestId('titles')).toHaveTextContent('Panel 1')

    vi.mocked(useApiCall).mockResolvedValue({
      panels: [panel(2), panel(3)],
      nextShowFrom: null,
    })
    publishLiveUpdate(LiveUpdateTopic.SCREEN_PANELS)

    await waitFor(() => {
      expect(screen.getByTestId('titles')).toHaveTextContent('Panel 2,Panel 3')
    })
  })

  it('should keep the panels when a reload fails', async () => {
    vi.mocked(useApiCall).mockResolvedValue({
      panels: [panel(1)],
      nextShowFrom: null,
    })
    await renderAsyncComponent(Host)

    vi.mocked(useApiCall).mockResolvedValue(null)
    publishLiveUpdate(LiveUpdateTopic.SCREEN_PANELS)
    await vi.waitFor(() => {
      expect(useApiCall).toHaveBeenCalledTimes(2)
    })

    expect(screen.getByTestId('titles')).toHaveTextContent('Panel 1')
  })

  it('should return the next start and follow the settings, which name the panels on show', async () => {
    vi.mocked(useApiCall).mockResolvedValue({
      panels: [],
      nextShowFrom: '2026-12-23T21:00:00.000Z',
    })
    await renderAsyncComponent(Host)

    expect(screen.getByTestId('next')).toHaveTextContent(
      '2026-12-23T21:00:00.000Z',
    )

    vi.mocked(useApiCall).mockResolvedValue({
      panels: [panel(4)],
      nextShowFrom: null,
    })
    publishLiveUpdate(LiveUpdateTopic.SETTINGS)

    await waitFor(() => {
      expect(screen.getByTestId('titles')).toHaveTextContent('Panel 4')
    })
    expect(screen.getByTestId('next')).toHaveTextContent('none')
  })
})
