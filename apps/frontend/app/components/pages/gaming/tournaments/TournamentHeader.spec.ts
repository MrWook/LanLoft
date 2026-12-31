// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import { createDetails, createTeam } from '~~/tests/utils/tournamentDetails'
import TournamentHeader from './TournamentHeader.vue'

const { REGISTRATION, CHECK_IN, RUNNING, DONE, DRAFT } = TournamentStatus

const attendeePermissions = [
  'tournamentJoin',
  'tournamentLeave',
  'tournamentCheckIn',
]

// An attendee who is the captain of team 3
const withOwnTeam = (
  status: TournamentStatus,
  teamStatus = TournamentTeamStatus.REGISTERED,
) =>
  createDetails({
    tournament: { status },
    teams: [createTeam(3, { status: teamStatus })],
    ownTeamId: 3,
  })

const renderHeader = (details: TournamentDetails = createDetails()) => {
  return renderComponent(TournamentHeader, {
    props: { details },
    global: {
      mocks: {
        // with the parameters, so the specs see what the header puts into the texts
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })
}

const openAdminMenu = async () => {
  await userEvent.click(screen.getByTestId('tournament-admin-menu'))
}

describe('TournamentHeader', () => {
  describe('information', () => {
    it('should show the name as the title', () => {
      renderHeader()

      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        'CS2 Cup',
      )
    })

    it('should link back to the list', async () => {
      // a link to a route needs a router
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          { path: '/gaming/tournaments', component: { render: () => null } },
        ],
      })
      await router.push('/gaming/tournaments')

      renderComponent(TournamentHeader, {
        props: { details: createDetails() },
        global: { plugins: [router] },
      })

      expect(screen.getByTestId('button-back')).toHaveAttribute(
        'href',
        '/gaming/tournaments',
      )
    })

    it('should show the game, the mode, the status and when it starts', () => {
      renderHeader()

      expect(screen.getByTestId('tournament-game')).toHaveTextContent(
        'Counter-Strike 2',
      )
      expect(screen.getByTestId('tournament-mode')).toHaveTextContent(
        'pages.tournaments.modes.singleElimination',
      )
      expect(screen.getByTestId('tournament-status')).toHaveTextContent(
        'pages.tournaments.statuses.registration',
      )
      expect(screen.getByTestId('tournament-starts-at')).toHaveTextContent(
        'dateDayTime 2019-11-22T18:00:00.000Z',
      )
    })

    it('should leave out the game of a tournament without one', () => {
      renderHeader(
        createDetails({ tournament: { gameName: null, gameEtiId: null } }),
      )

      expect(screen.queryByTestId('tournament-game')).not.toBeInTheDocument()
    })

    it('should count the teams against the limit', () => {
      renderHeader(createDetails({ teams: [createTeam(1), createTeam(2)] }))

      expect(screen.getByTestId('tournament-teams')).toHaveTextContent(
        'pages.tournaments.teamCountMax {"n":2,"max":16}',
      )
    })

    it('should only count the teams of a tournament without a limit', () => {
      renderHeader(
        createDetails({
          tournament: { maxTeams: null },
          teams: [createTeam(1)],
        }),
      )

      expect(screen.getByTestId('tournament-teams')).toHaveTextContent(
        'pages.tournaments.teamCount {"n":1}',
      )
    })
  })

  describe('signing up', () => {
    it.each([[REGISTRATION], [CHECK_IN]])(
      'should offer an attendee without a team to sign up during %s',
      async (status) => {
        grantPermissions(...attendeePermissions)
        const view = renderHeader(createDetails({ tournament: { status } }))

        await userEvent.click(screen.getByTestId('tournament-sign-up'))

        expect(screen.getByTestId('tournament-sign-up')).toHaveTextContent(
          'pages.tournaments.teams.signUp',
        )
        expect(view.emitted('signUp')).toHaveLength(1)
        expect(screen.queryByTestId('tournament-leave')).not.toBeInTheDocument()
      },
    )

    it.each([[DRAFT], [RUNNING], [DONE]])(
      'should not offer to sign up while the tournament is %s',
      (status) => {
        grantPermissions(...attendeePermissions)
        renderHeader(createDetails({ tournament: { status } }))

        expect(
          screen.queryByTestId('tournament-sign-up'),
        ).not.toBeInTheDocument()
        expect(
          screen.queryByTestId('tournament-sign-up-hint'),
        ).not.toBeInTheDocument()
      },
    )

    it('should ask a visitor to log in instead', () => {
      renderHeader()

      expect(screen.queryByTestId('tournament-sign-up')).not.toBeInTheDocument()
      expect(screen.getByTestId('tournament-sign-up-hint')).toHaveTextContent(
        'pages.tournaments.teams.loginToSignUp',
      )
    })

    it('should tell a user without the permission', () => {
      grantPermissions('tournamentLeave')
      renderHeader()

      expect(screen.queryByTestId('tournament-sign-up')).not.toBeInTheDocument()
      expect(screen.getByTestId('tournament-sign-up-hint')).toHaveTextContent(
        'pages.tournaments.teams.noSignUpPermission',
      )
    })

    it('should not offer to sign up when the tournament is full', () => {
      grantPermissions(...attendeePermissions)
      renderHeader(
        createDetails({
          tournament: { maxTeams: 2 },
          teams: [createTeam(1), createTeam(2)],
        }),
      )

      expect(screen.queryByTestId('tournament-sign-up')).not.toBeInTheDocument()
      expect(screen.getByTestId('tournament-sign-up-hint')).toHaveTextContent(
        'pages.tournaments.teams.tournamentFull',
      )
    })

    it('should offer to sign up when the limit is not reached yet', () => {
      grantPermissions(...attendeePermissions)
      renderHeader(
        createDetails({
          tournament: { maxTeams: 3 },
          teams: [createTeam(1), createTeam(2)],
        }),
      )

      expect(screen.getByTestId('tournament-sign-up')).toBeInTheDocument()
    })

    it('should not offer to sign up to a member of a team', () => {
      grantPermissions(...attendeePermissions)
      renderHeader(withOwnTeam(REGISTRATION))

      expect(screen.queryByTestId('tournament-sign-up')).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('tournament-sign-up-hint'),
      ).not.toBeInTheDocument()
    })
  })

  describe('leaving', () => {
    it.each([[REGISTRATION], [CHECK_IN]])(
      'should offer a member to leave during %s',
      async (status) => {
        grantPermissions(...attendeePermissions)
        const view = renderHeader(withOwnTeam(status))

        await userEvent.click(screen.getByTestId('tournament-leave'))

        expect(screen.getByTestId('tournament-leave')).toHaveTextContent(
          'pages.tournaments.teams.leave',
        )
        expect(view.emitted('leave')).toHaveLength(1)
      },
    )

    it.each([[RUNNING], [DONE]])(
      'should not offer to leave a tournament that is %s',
      (status) => {
        grantPermissions(...attendeePermissions)
        renderHeader(withOwnTeam(status))

        expect(screen.queryByTestId('tournament-leave')).not.toBeInTheDocument()
      },
    )

    it('should not offer to leave without the permission', () => {
      grantPermissions('tournamentJoin')
      renderHeader(withOwnTeam(REGISTRATION))

      expect(screen.queryByTestId('tournament-leave')).not.toBeInTheDocument()
    })

    it('should not offer to leave without a team', () => {
      grantPermissions(...attendeePermissions)
      renderHeader(createDetails({ tournament: { status: REGISTRATION } }))

      expect(screen.queryByTestId('tournament-leave')).not.toBeInTheDocument()
    })
  })

  describe('while an own action runs', () => {
    it('should hold the sign-up', () => {
      grantPermissions(...attendeePermissions)
      renderComponent(TournamentHeader, {
        props: { details: createDetails(), isPending: true },
      })

      expect(screen.getByTestId('tournament-sign-up')).toBeDisabled()
    })

    it('should hold the check-in and the leave', () => {
      grantPermissions(...attendeePermissions)
      renderComponent(TournamentHeader, {
        props: { details: withOwnTeam(CHECK_IN), isPending: true },
      })

      expect(screen.getByTestId('tournament-check-in')).toBeDisabled()
      expect(screen.getByTestId('tournament-leave')).toBeDisabled()
    })
  })

  describe('checking in', () => {
    it('should offer a member to check the team in during the check-in', async () => {
      grantPermissions(...attendeePermissions)
      const view = renderHeader(withOwnTeam(CHECK_IN))

      await userEvent.click(screen.getByTestId('tournament-check-in'))

      expect(screen.getByTestId('tournament-check-in')).toHaveTextContent(
        'pages.tournaments.teams.checkIn',
      )
      expect(view.emitted('checkIn')).toEqual([[true]])
    })

    it('should offer a member of a checked in team to check it out', async () => {
      grantPermissions(...attendeePermissions)
      const view = renderHeader(
        withOwnTeam(CHECK_IN, TournamentTeamStatus.CHECKED_IN),
      )

      await userEvent.click(screen.getByTestId('tournament-check-in'))

      expect(screen.getByTestId('tournament-check-in')).toHaveTextContent(
        'pages.tournaments.teams.checkOut',
      )
      expect(view.emitted('checkIn')).toEqual([[false]])
    })

    it.each([[REGISTRATION], [RUNNING], [DONE]])(
      'should not offer to check in while the tournament is %s',
      (status) => {
        grantPermissions(...attendeePermissions)
        renderHeader(withOwnTeam(status))

        expect(
          screen.queryByTestId('tournament-check-in'),
        ).not.toBeInTheDocument()
      },
    )

    it('should not offer to check in without the permission', () => {
      grantPermissions('tournamentJoin', 'tournamentLeave')
      renderHeader(withOwnTeam(CHECK_IN))

      expect(
        screen.queryByTestId('tournament-check-in'),
      ).not.toBeInTheDocument()
    })

    it('should not offer a user without a team to check in', () => {
      grantPermissions(...attendeePermissions)
      renderHeader(createDetails({ tournament: { status: CHECK_IN } }))

      expect(
        screen.queryByTestId('tournament-check-in'),
      ).not.toBeInTheDocument()
    })
  })

  describe('the admin menu', () => {
    const adminPermissions = [
      'tournamentEdit',
      'tournamentDelete',
      'tournamentStatus',
      'tournamentStart',
      'tournamentReset',
    ]

    it('should not show a menu without an admin permission', () => {
      grantPermissions(...attendeePermissions)
      renderHeader()

      expect(
        screen.queryByTestId('tournament-admin-menu'),
      ).not.toBeInTheDocument()
    })

    it.each([[REGISTRATION], [CHECK_IN]])(
      'should offer to start the tournament during %s',
      async (status) => {
        grantPermissions(...adminPermissions)
        const view = renderHeader(createDetails({ tournament: { status } }))

        await openAdminMenu()
        await userEvent.click(await screen.findByTestId('tournament-start'))

        expect(view.emitted('start')).toHaveLength(1)
        expect(screen.queryByTestId('tournament-reset')).not.toBeInTheDocument()
      },
    )

    it('should not offer to start a draft, which has to open first', async () => {
      grantPermissions(...adminPermissions)
      renderHeader(createDetails({ tournament: { status: DRAFT } }))

      await openAdminMenu()

      expect(await screen.findByTestId('tournament-edit')).toBeInTheDocument()
      expect(screen.queryByTestId('tournament-start')).not.toBeInTheDocument()
    })

    it.each([[RUNNING], [DONE]])(
      'should offer to reset the tournament when it is %s',
      async (status) => {
        grantPermissions(...adminPermissions)
        const view = renderHeader(createDetails({ tournament: { status } }))

        await openAdminMenu()
        await userEvent.click(await screen.findByTestId('tournament-reset'))

        expect(view.emitted('reset')).toHaveLength(1)
        expect(screen.queryByTestId('tournament-start')).not.toBeInTheDocument()
        expect(
          screen.queryByTestId('tournament-status-draft'),
        ).not.toBeInTheDocument()
      },
    )

    it('should offer to edit and delete the tournament in every status', async () => {
      grantPermissions(...adminPermissions)
      const view = renderHeader(createDetails({ tournament: { status: DONE } }))

      await openAdminMenu()
      await userEvent.click(await screen.findByTestId('tournament-edit'))
      await openAdminMenu()
      await userEvent.click(await screen.findByTestId('tournament-delete'))

      expect(view.emitted('edit')).toHaveLength(1)
      expect(view.emitted('delete')).toHaveLength(1)
    })

    it.each([
      [DRAFT, ['registration', 'checkIn']],
      [REGISTRATION, ['draft', 'checkIn']],
      [CHECK_IN, ['draft', 'registration']],
    ])(
      'should move a tournament in %s to the other statuses before the start',
      async (status, targets) => {
        grantPermissions(...adminPermissions)
        const view = renderHeader(createDetails({ tournament: { status } }))

        await openAdminMenu()
        await screen.findByTestId('tournament-edit')

        for (const target of ['draft', 'registration', 'checkIn']) {
          if (targets.includes(target)) {
            expect(
              screen.getByTestId(`tournament-status-${target}`),
            ).toBeInTheDocument()
          } else {
            expect(
              screen.queryByTestId(`tournament-status-${target}`),
            ).not.toBeInTheDocument()
          }
        }
        await userEvent.click(
          screen.getByTestId(`tournament-status-${targets[0]}`),
        )
        expect(view.emitted('status')).toEqual([[targets[0]]])
      },
    )

    it('should only list what the permissions allow', async () => {
      grantPermissions('tournamentEdit')
      renderHeader()

      await openAdminMenu()

      expect(await screen.findByTestId('tournament-edit')).toBeInTheDocument()
      expect(screen.queryByTestId('tournament-delete')).not.toBeInTheDocument()
      expect(screen.queryByTestId('tournament-start')).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('tournament-status-draft'),
      ).not.toBeInTheDocument()
    })
  })
})
