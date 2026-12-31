// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { screen, waitFor } from '@testing-library/vue'
import type { SponsorEntry } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useApiCall from '~/composables/utils/useApiCall'
import useSponsors from './useSponsors'

vi.mock('~/composables/utils/useApiCall')

const sponsor = (id: number): SponsorEntry => ({
  id,
  name: `Sponsor ${id}`,
  link: null,
  logoUrl: null,
})

// shows the names of the sponsors the composable returns
const Host = defineComponent({
  async setup() {
    const { sponsors } = await useSponsors()
    return () =>
      h(
        'p',
        { 'data-testid': 'names' },
        sponsors.value.map(({ name }) => name).join(','),
      )
  },
})

describe('useSponsors', () => {
  it('should load the public list and follow the sponsors topic', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ sponsors: [sponsor(1)] })
    await renderAsyncComponent(Host)

    expect(useApiCall).toHaveBeenCalledWith('/general/sponsors', {})
    expect(screen.getByTestId('names')).toHaveTextContent('Sponsor 1')

    vi.mocked(useApiCall).mockResolvedValue({
      sponsors: [sponsor(2), sponsor(3)],
    })
    publishLiveUpdate(LiveUpdateTopic.SPONSORS)

    await waitFor(() => {
      expect(screen.getByTestId('names')).toHaveTextContent(
        'Sponsor 2,Sponsor 3',
      )
    })
  })

  it('should keep the sponsors when a reload fails', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ sponsors: [sponsor(1)] })
    await renderAsyncComponent(Host)

    vi.mocked(useApiCall).mockResolvedValue(null)
    publishLiveUpdate(LiveUpdateTopic.SPONSORS)
    await vi.waitFor(() => {
      expect(useApiCall).toHaveBeenCalledTimes(2)
    })

    expect(screen.getByTestId('names')).toHaveTextContent('Sponsor 1')
  })
})
