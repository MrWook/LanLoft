// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { type TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import { createDetails } from '~~/tests/utils/tournamentDetails'
import TournamentOverview from './TournamentOverview.vue'

const renderOverview = (details: TournamentDetails = createDetails()) => {
  return renderComponent(TournamentOverview, {
    props: { details },
    global: {
      mocks: {
        // with the parameters, so the specs see what the settings put into the texts
        $t: (key: string, params: Record<string, unknown> = {}) =>
          Object.keys(params).length > 0
            ? `${key} ${JSON.stringify(params)}`
            : key,
      },
    },
  })
}

const settings = () =>
  within(screen.getByTestId('tournament-settings'))
    .getAllByRole('listitem')
    .map((item) => item.textContent?.trim())

describe('TournamentOverview', () => {
  it('should show the description as markdown', () => {
    renderOverview(
      createDetails({
        tournament: { description: 'Bring **your own** mouse' },
      }),
    )

    const description = screen.getByTestId('tournament-description')
    expect(description).toHaveTextContent(
      'pages.tournaments.overview.description',
    )
    expect(
      within(description).getByTestId('markdown-view').innerHTML,
    ).toContain('<strong>your own</strong>')
  })

  it('should leave out the description when there is none', () => {
    renderOverview(createDetails({ tournament: { description: '' } }))

    expect(
      screen.queryByTestId('tournament-description'),
    ).not.toBeInTheDocument()
  })

  it('should show the rules as markdown', () => {
    renderOverview(createDetails({ tournament: { rules: '- no cheating' } }))

    const rules = screen.getByTestId('tournament-rules')
    expect(rules).toHaveTextContent('pages.tournaments.overview.rules')
    expect(within(rules).getByTestId('markdown-view').innerHTML).toContain(
      '<li>no cheating</li>',
    )
  })

  it('should say that there are no rules yet', () => {
    renderOverview(createDetails({ tournament: { rules: '' } }))

    const rules = screen.getByTestId('tournament-rules')
    expect(rules).toHaveTextContent('pages.tournaments.overview.noRules')
    expect(within(rules).queryByTestId('markdown-view')).not.toBeInTheDocument()
  })

  it('should list the settings of the mode in words, the team size first', () => {
    renderOverview(
      createDetails({
        tournament: {
          mode: TournamentMode.SINGLE_ELIMINATION,
          settings: {
            ...createDetails().tournament.settings,
            bestOf: 3,
            thirdPlaceMatch: true,
          },
        },
      }),
    )

    expect(screen.getByTestId('tournament-settings')).toHaveTextContent(
      'pages.tournaments.overview.settings',
    )
    expect(settings()).toEqual([
      'pages.tournaments.settings.teamSize {"n":5}',
      'pages.tournaments.settings.bestOf {"n":3}',
      'pages.tournaments.settings.thirdPlaceMatch',
      'pages.tournaments.settings.maxTeams {"n":16}',
    ])
  })

  it('should name the number of players that makes a team play when it is lower than the team size', () => {
    renderOverview(
      createDetails({ tournament: { teamSize: 5, minTeamSize: 4 } }),
    )

    expect(settings()).toContain(
      'pages.tournaments.settings.minTeamSize {"n":4}',
    )
  })

  it('should not name the minimum when it is the team size', () => {
    renderOverview(
      createDetails({ tournament: { teamSize: 5, minTeamSize: 5 } }),
    )

    expect(settings().join()).not.toContain('minTeamSize')
  })

  it('should say that any number of teams fit when there is no limit', () => {
    renderOverview(createDetails({ tournament: { maxTeams: null } }))

    expect(settings()).toContain('pages.tournaments.settings.unlimitedTeams')
    expect(settings().join()).not.toContain('settings.maxTeams')
  })
})
