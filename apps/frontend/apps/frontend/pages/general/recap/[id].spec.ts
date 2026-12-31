// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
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
    vi.mocked(useApiCall).mockResolvedValue(null)
    renderComponent(PartyPage)

    expect(await screen.findByTestId('party-not-found')).toBeInTheDocument()
  })

  it('should not ask the server for an id that is no number', async () => {
    useRoute().params.id = 'abc'
    renderComponent(PartyPage)

    expect(await screen.findByTestId('party-not-found')).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })
})
