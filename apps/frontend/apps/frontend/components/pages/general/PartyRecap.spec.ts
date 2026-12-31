// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import PartyRecapView from './PartyRecap.vue'

const empty: PartyRecap = {
  version: 1,
  topGames: [],
  tournaments: [],
  polls: [],
  orders: { count: 0, topItems: [] },
  attendees: { registered: 0, checkedIn: null },
}

const recap: PartyRecap = {
  version: 1,
  topGames: [
    { name: 'Counter-Strike 2', players: 12 },
    { name: 'Trackmania', players: 7 },
  ],
  tournaments: [
    {
      name: 'CS Cup',
      game: 'Counter-Strike 2',
      podium: ['Red', 'Blue', 'Green'],
    },
    // both losers of the semi finals share the third place
    {
      name: 'Rocket Cup',
      game: null,
      podium: ['Fast', 'Faster', 'Slow', 'Slower'],
    },
  ],
  polls: [
    {
      question: 'Pizza or burger?',
      options: [
        { label: 'Pizza', votes: 9 },
        { label: 'Burger', votes: 4 },
      ],
    },
  ],
  orders: { count: 31, topItems: [{ name: 'Cola', amount: 40 }] },
  attendees: { registered: 40, checkedIn: 35 },
}

const money: PartyRecap['money'] = {
  itemTotals: [{ itemId: 1, name: 'Cola', ordered: 0, ready: 0, done: 40 }],
  revenue: [
    {
      paymentMethodId: 1,
      name: 'Bar',
      orders: 4,
      total: 1050,
      unpaidTotal: 250,
    },
  ],
  balance: { topUps: 5000, payouts: 1000, spent: 2500, outstanding: 1500 },
}

describe('PartyRecap', () => {
  it('should render top games, podiums, polls and orders', () => {
    renderComponent(PartyRecapView, { props: { recap } })

    const games = screen.getAllByTestId('recap-game')
    expect(games).toHaveLength(2)
    expect(games[0]).toHaveTextContent('Counter-Strike 2')
    expect(games[0]).toHaveTextContent('12')

    const tournaments = screen.getAllByTestId('recap-tournament')
    expect(tournaments).toHaveLength(2)
    expect(tournaments[0]).toHaveTextContent('CS Cup')
    expect(tournaments[0]).toHaveTextContent('Counter-Strike 2')
    const places = within(tournaments[0]).getAllByTestId('recap-place')
    expect(places.map((place) => place.textContent)).toEqual([
      expect.stringContaining('Red'),
      expect.stringContaining('Blue'),
      expect.stringContaining('Green'),
    ])

    const poll = screen.getByTestId('recap-poll')
    expect(poll).toHaveTextContent('Pizza or burger?')
    expect(poll).toHaveTextContent('Pizza')
    expect(poll).toHaveTextContent('9')

    const orders = screen.getByTestId('recap-orders')
    expect(orders).toHaveTextContent('31')
    expect(orders).toHaveTextContent('Cola')
    expect(orders).toHaveTextContent('40')

    expect(screen.getByTestId('recap-attendees')).toHaveTextContent('40')
    expect(screen.getByTestId('recap-attendees')).toHaveTextContent('35')
  })

  it('should give a shared third place to everyone behind the second', () => {
    renderComponent(PartyRecapView, { props: { recap } })

    const places = within(
      screen.getAllByTestId('recap-tournament')[1],
    ).getAllByTestId('recap-place')

    expect(places).toHaveLength(3)
    expect(places[2]).toHaveTextContent('Slow')
    expect(places[2]).toHaveTextContent('Slower')
  })

  it('should not show a check-in count that is not known', () => {
    renderComponent(PartyRecapView, {
      props: {
        recap: { ...recap, attendees: { registered: 4, checkedIn: null } },
      },
    })

    expect(screen.getByTestId('recap-attendees')).not.toHaveTextContent(
      'pages.recap.checkedIn',
    )
  })

  it('should show the money section only when money is present', () => {
    const view = renderComponent(PartyRecapView, { props: { recap } })

    expect(screen.queryByTestId('recap-money')).not.toBeInTheDocument()

    view.unmount()
    renderComponent(PartyRecapView, { props: { recap: { ...recap, money } } })

    const section = screen.getByTestId('recap-money')
    expect(section).toHaveTextContent('pages.recap.money')
    // the amounts in euros, formatted from the cents
    expect(within(section).getByTestId('report-revenue-sum')).toHaveTextContent(
      'currency 10.5',
    )
    expect(within(section).getByTestId('report-balance')).toHaveTextContent(
      'currency 15',
    )
  })

  it('should show empty states', () => {
    renderComponent(PartyRecapView, { props: { recap: empty } })

    expect(screen.getByTestId('recap-games-empty')).toBeInTheDocument()
    expect(screen.getByTestId('recap-tournaments-empty')).toBeInTheDocument()
    expect(screen.getByTestId('recap-polls-empty')).toBeInTheDocument()
    expect(screen.getByTestId('recap-orders-empty')).toBeInTheDocument()
    expect(screen.queryByTestId('recap-game')).not.toBeInTheDocument()
  })
})
