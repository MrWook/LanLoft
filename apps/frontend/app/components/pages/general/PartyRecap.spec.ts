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
      podium: [
        { place: 1, name: 'Red' },
        { place: 2, name: 'Blue' },
        { place: 3, name: 'Green' },
      ],
    },
    // Both losers of the semi finals share the third place.
    {
      name: 'Rocket Cup',
      game: null,
      podium: [
        { place: 1, name: 'Fast' },
        { place: 2, name: 'Faster' },
        { place: 3, name: 'Slow' },
        { place: 3, name: 'Slower' },
      ],
    },
    // A draw in a round robin puts two teams on the first place and the next one on the third.
    {
      name: 'League',
      game: null,
      podium: [
        { place: 1, name: 'Anna' },
        { place: 1, name: 'Ben' },
        { place: 3, name: 'Cleo' },
      ],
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
      discountGiven: 0,
    },
  ],
  discounts: [],
  totalGiven: 0,
  balance: {
    topUps: 5000,
    payouts: 1000,
    spent: 2500,
    outstanding: 1500,
    debt: 0,
  },
}

// The default $t returns the key alone, so the counts of the plural texts would not show.
const withNamed = {
  global: {
    mocks: {
      $t: (key: string, named?: Record<string, unknown>) =>
        named ? `${key} ${Object.values(named).map(String).join(' ')}` : key,
    },
  },
}

describe('PartyRecap', () => {
  it('should render top games, podiums, polls and orders', () => {
    renderComponent(PartyRecapView, { props: { recap }, ...withNamed })

    const games = screen.getAllByTestId('recap-game')
    expect(games).toHaveLength(2)
    expect(games[0]).toHaveTextContent('Counter-Strike 2')
    expect(games[0]).toHaveTextContent('pages.recap.players 12')

    const tournaments = screen.getAllByTestId('recap-tournament')
    expect(tournaments).toHaveLength(3)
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
    expect(poll).toHaveTextContent('pages.recap.votes 9')

    const orders = screen.getByTestId('recap-orders')
    expect(orders).toHaveTextContent('31')
    expect(orders).toHaveTextContent('Cola')
    expect(orders).toHaveTextContent('pages.recap.pieces 40')
    expect(screen.getByTestId('recap-top-items')).toHaveTextContent(
      'pages.recap.topItems',
    )

    expect(screen.getByTestId('recap-attendees')).toHaveTextContent('40')
    expect(screen.getByTestId('recap-attendees')).toHaveTextContent('35')
  })

  it('should give the teams of a shared first place the same medal', () => {
    renderComponent(PartyRecapView, { props: { recap } })

    const places = within(
      screen.getAllByTestId('recap-tournament')[2],
    ).getAllByTestId('recap-place')

    expect(places).toHaveLength(2)
    expect(places[0]).toHaveTextContent('Anna')
    expect(places[0]).toHaveTextContent('Ben')
    expect(places[0].querySelector('.v-icon')).toHaveClass('text-amber')
    expect(places[1]).toHaveTextContent('Cleo')
    expect(places[1].querySelector('.v-icon')).toHaveClass(
      'text-brown-lighten-1',
    )
  })

  // The colour of the medal alone tells the place to nobody who can't see it.
  it('should name each place in words', () => {
    renderComponent(PartyRecapView, { props: { recap }, ...withNamed })

    const labels = within(
      screen.getAllByTestId('recap-tournament')[2],
    ).getAllByTestId('recap-place-label')

    expect(labels.map((label) => label.textContent.trim())).toEqual([
      'pages.recap.place 1',
      'pages.recap.place 3',
    ])
  })

  it('should list the choices of a poll by votes with their share and mark the winner', () => {
    renderComponent(PartyRecapView, {
      props: {
        recap: {
          ...recap,
          polls: [
            {
              question: 'Breakfast?',
              options: [
                { label: 'Rolls', votes: 1 },
                { label: 'Cereal', votes: 6 },
                { label: 'Nothing', votes: 3 },
              ],
            },
          ],
        },
      },
      ...withNamed,
    })

    const options = screen.getAllByTestId('recap-poll-option')
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining('Cereal'),
      expect.stringContaining('Nothing'),
      expect.stringContaining('Rolls'),
    ])
    expect(options[0]).toHaveTextContent(/pages\.recap\.votes 6 · 60\s?%/)
    expect(options[2]).toHaveTextContent(/pages\.recap\.votes 1 · 10\s?%/)
    expect(
      within(options[0]).getByTestId('recap-poll-winner'),
    ).toBeInTheDocument()
    expect(options[0]).toHaveTextContent('pages.recap.pollWinner')
    expect(
      within(options[1]).queryByTestId('recap-poll-winner'),
    ).not.toBeInTheDocument()
  })

  it('should mark every choice of a tie as a winner and keep their order', () => {
    renderComponent(PartyRecapView, {
      props: {
        recap: {
          ...recap,
          polls: [
            {
              question: 'Pizza or burger?',
              options: [
                { label: 'Pizza', votes: 4 },
                { label: 'Burger', votes: 4 },
              ],
            },
          ],
        },
      },
    })

    const options = screen.getAllByTestId('recap-poll-option')
    expect(options[0]).toHaveTextContent('Pizza')
    expect(options[1]).toHaveTextContent('Burger')
    expect(screen.getAllByTestId('recap-poll-winner')).toHaveLength(2)
  })

  it('should name no winner and no share of a poll nobody voted in', () => {
    renderComponent(PartyRecapView, {
      props: {
        recap: {
          ...recap,
          polls: [
            {
              question: 'Pizza or burger?',
              options: [
                { label: 'Pizza', votes: 0 },
                { label: 'Burger', votes: 0 },
              ],
            },
          ],
        },
      },
    })

    expect(screen.queryByTestId('recap-poll-winner')).not.toBeInTheDocument()
    expect(screen.getByTestId('recap-poll')).not.toHaveTextContent('%')
  })

  it('should give a shared third place to the teams that tie on it', () => {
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

  it('should show the ratings card', () => {
    renderComponent(PartyRecapView, {
      props: {
        recap: {
          ...empty,
          ratings: {
            food: { average: 4.2, count: 5 },
            network: { average: null, count: 0 },
            organisation: { average: 3, count: 2 },
            overall: { average: 5, count: 1 },
          },
        },
      },
    })

    const card = within(screen.getByTestId('recap-ratings'))
    expect(card.getByTestId('rating-summary-food')).toHaveTextContent('4.2')
    expect(card.getByTestId('rating-summary-organisation')).toHaveTextContent(
      '3',
    )
    expect(card.getByTestId('rating-summary-network')).not.toHaveTextContent(
      /\d/,
    )
  })

  it('should say that nobody rated the party', () => {
    renderComponent(PartyRecapView, {
      props: {
        recap: {
          ...empty,
          ratings: {
            food: { average: null, count: 0 },
            network: { average: null, count: 0 },
            organisation: { average: null, count: 0 },
            overall: { average: null, count: 0 },
          },
        },
      },
    })

    expect(screen.getByText('feedback.noRatings')).toBeInTheDocument()
  })

  it('should render a recap without ratings', () => {
    renderComponent(PartyRecapView, { props: { recap: empty } })

    expect(screen.queryByTestId('recap-ratings')).not.toBeInTheDocument()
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

  it('should list the sponsors in order and link the ones with a link', () => {
    renderComponent(PartyRecapView, {
      props: {
        recap: {
          ...recap,
          sponsors: [
            { name: 'Acme', link: 'https://acme.example' },
            { name: 'Globex', link: null },
          ],
        },
      },
    })

    const sponsors = screen.getAllByTestId('recap-sponsor')
    expect(sponsors.map((sponsor) => sponsor.textContent.trim())).toEqual([
      'Acme',
      'Globex',
    ])
    expect(within(sponsors[0]).getByRole('link')).toHaveAttribute(
      'href',
      'https://acme.example',
    )
    expect(within(sponsors[1]).queryByRole('link')).not.toBeInTheDocument()
  })

  it('should show no sponsor block for a recap without sponsors', () => {
    renderComponent(PartyRecapView, { props: { recap } })

    expect(screen.queryByTestId('recap-sponsors')).not.toBeInTheDocument()
  })

  it('should show the top downloads', () => {
    renderComponent(PartyRecapView, {
      props: {
        recap: {
          ...recap,
          downloads: [
            { name: 'Map Pack', fetchCount: 12 },
            { name: 'Voice Client', fetchCount: 3 },
          ],
        },
      },
      ...withNamed,
    })

    const rows = screen.getAllByTestId('recap-download')
    expect(
      rows.map((row) => row.textContent.replace(/\s+/g, ' ').trim()),
    ).toEqual([
      '1. Map Packpages.recap.fetches 12',
      '2. Voice Clientpages.recap.fetches 3',
    ])
  })

  it('should render a recap without downloads', () => {
    renderComponent(PartyRecapView, { props: { recap } })
    expect(screen.queryByTestId('recap-downloads')).not.toBeInTheDocument()

    renderComponent(PartyRecapView, {
      props: { recap: { ...recap, downloads: [] } },
    })
    expect(screen.queryByTestId('recap-downloads')).not.toBeInTheDocument()
  })

  it('should show the sponsors section with the clicks', () => {
    renderComponent(PartyRecapView, {
      props: {
        recap: {
          ...recap,
          sponsorClicks: [
            { name: 'Acme', clicks: 12 },
            { name: 'Globex', clicks: 0 },
          ],
        },
      },
    })

    const rows = screen.getAllByTestId('recap-sponsor-click')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByText('Acme')).toBeInTheDocument()
    expect(within(rows[0]).getByText('12')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Globex')).toBeInTheDocument()
    expect(within(rows[1]).getByText('0')).toBeInTheDocument()
  })

  it('should render a recap without sponsor clicks', () => {
    renderComponent(PartyRecapView, { props: { recap } })

    expect(screen.queryByTestId('recap-sponsor-clicks')).not.toBeInTheDocument()
  })

  it('should word the empty states of an archived party as over', () => {
    renderComponent(PartyRecapView, { props: { recap: empty } })

    expect(screen.getByTestId('recap-games-empty')).toHaveTextContent(
      'pages.recap.noGames',
    )
    expect(screen.getByTestId('recap-games-empty')).not.toHaveTextContent(
      'pages.recap.noGamesLive',
    )
    expect(screen.getByText('pages.recap.topGames')).toBeInTheDocument()
  })

  it('should word the empty states of the running party as still to come', () => {
    renderComponent(PartyRecapView, { props: { recap: empty, isLive: true } })

    expect(screen.getByText('pages.recap.topGamesLive')).toBeInTheDocument()
    expect(screen.getByTestId('recap-games-empty')).toHaveTextContent(
      'pages.recap.noGamesLive',
    )
    expect(screen.getByTestId('recap-tournaments-empty')).toHaveTextContent(
      'pages.recap.noTournamentsLive',
    )
    expect(screen.getByTestId('recap-polls-empty')).toHaveTextContent(
      'pages.recap.noPollsLive',
    )
    expect(screen.getByTestId('recap-orders-empty')).toHaveTextContent(
      'pages.recap.noOrdersLive',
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
