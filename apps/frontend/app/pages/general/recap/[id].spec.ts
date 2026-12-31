// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import PartyPage from './[id].vue'

vi.mock('~/composables/utils/useApiCall')

const recap: PartyRecap = {
  version: 1,
  topGames: [{ name: 'Trackmania', players: 7 }],
  tournaments: [],
  polls: [],
  orders: { count: 0, topItems: [] },
  attendees: { registered: 12, checkedIn: null },
}

describe('archived party page', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    useRoute().params.id = '7'
  })

  it('should show the name, the days and the recap of the party', async () => {
    vi.mocked(useApiCall).mockResolvedValue({
      id: 7,
      name: 'LanLoft 2025',
      start: '2025-11-21T00:00:00.000Z',
      end: '2025-11-23T00:00:00.000Z',
      createdAt: '2025-11-23T20:00:00.000Z',
      recap,
    })
    renderComponent(PartyPage)

    expect(await screen.findByTestId('recap-game')).toHaveTextContent(
      'Trackmania',
    )
    expect(vi.mocked(useApiCall).mock.calls[0][0]).toBe('/general/parties/7')
    expect(screen.getByTestId('page-header-title')).toHaveTextContent(
      'LanLoft 2025',
    )
    expect(screen.getByTestId('party-days')).toHaveTextContent('21.11.2025')
    expect(screen.getByTestId('party-days')).toHaveTextContent('23.11.2025')
  })

  it('should say so when the party does not exist', async () => {
    vi.mocked(useApiCall).mockImplementation(
      async (_url, _options, _messagePath, onError) => {
        onError?.('notFound')
        return null
      },
    )
    renderComponent(PartyPage)

    expect(await screen.findByTestId('party-not-found')).toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  // A request that failed is no proof the party is gone, so the page offers a retry instead.
  it('should say that the load failed and load again on retry', async () => {
    vi.mocked(useApiCall).mockImplementation(
      async (_url, _options, _messagePath, onError) => {
        onError?.('internalServerError')
        return null
      },
    )
    renderComponent(PartyPage)

    await userEvent.click(await screen.findByTestId('load-failed-retry'))
    expect(screen.queryByTestId('party-not-found')).not.toBeInTheDocument()

    vi.mocked(useApiCall).mockResolvedValue({
      id: 7,
      name: 'LanLoft 2025',
      start: '2025-11-21T00:00:00.000Z',
      end: '2025-11-23T00:00:00.000Z',
      createdAt: '2025-11-23T20:00:00.000Z',
      recap,
    })
    await userEvent.click(screen.getByTestId('load-failed-retry'))

    expect(await screen.findByTestId('recap-game')).toHaveTextContent(
      'Trackmania',
    )
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  // The retry button keeps its place while the next answer is on its way, so the focus does not fall to the page.
  it('should keep the failed state on screen while a retry loads', async () => {
    vi.mocked(useApiCall).mockImplementation(
      async (_url, _options, _messagePath, onError) => {
        onError?.('internalServerError')
        return null
      },
    )
    renderComponent(PartyPage)
    const retry = await screen.findByTestId('load-failed-retry')

    vi.mocked(useApiCall).mockReturnValue(new Promise(() => undefined))
    await userEvent.click(retry)

    expect(screen.getByTestId('load-failed')).toBeInTheDocument()
  })

  it('should show a spinner while the party loads', async () => {
    vi.mocked(useApiCall).mockReturnValue(new Promise(() => undefined))
    renderComponent(PartyPage)

    expect(await screen.findByTestId('party-loading')).toBeInTheDocument()
    expect(screen.queryByTestId('party-not-found')).not.toBeInTheDocument()
    expect(screen.queryByTestId('party-recap')).not.toBeInTheDocument()
  })

  it('should not ask the server for an id that is no number', async () => {
    useRoute().params.id = 'abc'
    renderComponent(PartyPage)

    expect(await screen.findByTestId('party-not-found')).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })
})
