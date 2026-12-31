// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import {
  TournamentMatchStage,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import type {
  TournamentDetails,
  TournamentDetailsTeam,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import {
  createDetails,
  createMatch,
  createMember,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import useUser from '~/composables/useUser'
import TournamentTeams from './TournamentTeams.vue'

const { REGISTRATION, CHECK_IN, RUNNING, DONE, DRAFT } = TournamentStatus

// Team 3 has the captain 30 (user 30), the member 31 and the guest 32. The user is 31 unless a spec says otherwise.
const crowdedTeam = (overrides: Partial<TournamentDetailsTeam> = {}) =>
  createTeam(3, {
    name: 'Crowd',
    members: [
      createMember(30, { isCaptain: true }),
      createMember(31),
      createMember(32, { userId: null, isGuest: true, name: 'Guest Gerd' }),
    ],
    ...overrides,
  })

// The team of a single player: the captain is its only member
const soloTeam = createTeam(3, {
  name: 'Solo',
  members: [createMember(30, { isCaptain: true })],
})

const logInAs = (userId: number | null, ...permissions: string[]) => {
  grantPermissions(...permissions)
  useUser().user.value.userId = userId
}

const renderTeams = (details: TournamentDetails) => {
  return renderComponent(TournamentTeams, {
    props: { details },
    global: {
      mocks: {
        // with the parameters, so the specs see what the cards put into the texts
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })
}

const cardOf = (name: string) => {
  const card = screen
    .getAllByTestId('team-card')
    .find(
      (element) =>
        within(element).getByTestId('team-name').textContent.trim() === name,
    )
  if (!card) {
    throw new Error(`no card of the team ${name}`)
  }
  return card
}

const namesOfCards = () =>
  screen
    .getAllByTestId('team-card')
    .map((card) => within(card).getByTestId('team-name').textContent.trim())

describe('TournamentTeams', () => {
  describe('the cards', () => {
    it('should tell when there are no teams yet', () => {
      renderTeams(createDetails())

      expect(screen.getByTestId('teams-empty')).toHaveTextContent(
        'pages.tournaments.teams.noTeams',
      )
      expect(screen.queryByTestId('team-card')).not.toBeInTheDocument()
    })

    it('should show the name, the status, the seed and the members of a team', () => {
      renderTeams(
        createDetails({
          teams: [
            crowdedTeam({ seed: 2, status: TournamentTeamStatus.CHECKED_IN }),
          ],
        }),
      )

      const card = within(cardOf('Crowd'))
      expect(card.getByTestId('team-status')).toHaveTextContent(
        'pages.tournaments.teamStatuses.checkedIn',
      )
      expect(card.getByTestId('team-seed')).toHaveTextContent(
        'pages.tournaments.teams.seed {"n":2}',
      )
      expect(card.getByTestId('team-member-count')).toHaveTextContent(
        'pages.tournaments.teams.members {"n":3,"size":5}',
      )
      expect(
        card.getAllByTestId('team-member').map((member) => member.textContent),
      ).toEqual([
        expect.stringContaining('Player 30'),
        expect.stringContaining('Player 31'),
        expect.stringContaining('Guest Gerd'),
      ])
    })

    it('should mark the captain and the guests', () => {
      renderTeams(createDetails({ teams: [crowdedTeam()] }))

      const [captain, member, guest] = within(cardOf('Crowd')).getAllByTestId(
        'team-member',
      )
      expect(within(captain).getByTestId('team-captain')).toHaveTextContent(
        'pages.tournaments.teams.captain',
      )
      expect(
        within(member).queryByTestId('team-captain'),
      ).not.toBeInTheDocument()
      expect(within(member).queryByTestId('team-guest')).not.toBeInTheDocument()
      expect(within(guest).getByTestId('team-guest')).toHaveTextContent(
        'pages.tournaments.teams.guest',
      )
    })

    it('should leave out the seed of an unseeded team', () => {
      renderTeams(createDetails({ teams: [createTeam(1, { seed: null })] }))

      expect(screen.queryByTestId('team-seed')).not.toBeInTheDocument()
    })

    it('should mark a team with fewer members than needed to play', () => {
      renderTeams(
        createDetails({
          tournament: { teamSize: 5, minTeamSize: 3 },
          teams: [
            createTeam(1, {
              name: 'Two',
              members: [
                createMember(10, { isCaptain: true }),
                createMember(11),
              ],
            }),
            crowdedTeam(),
          ],
        }),
      )

      expect(
        within(cardOf('Two')).getByTestId('team-incomplete'),
      ).toHaveTextContent('pages.tournaments.teams.incomplete')
      expect(
        within(cardOf('Two')).getByTestId('team-incomplete-hint'),
      ).toHaveTextContent('pages.tournaments.teams.incompleteHint {"min":3}')
      expect(
        within(cardOf('Crowd')).queryByTestId('team-incomplete'),
      ).not.toBeInTheDocument()
      expect(
        within(cardOf('Crowd')).queryByTestId('team-incomplete-hint'),
      ).not.toBeInTheDocument()
    })

    it('should show the teams of the seeds first, the others by name', () => {
      renderTeams(
        createDetails({
          teams: [
            createTeam(1, { name: 'Zeta' }),
            createTeam(2, { name: 'Beta', seed: 2 }),
            createTeam(3, { name: 'Alpha' }),
            createTeam(4, { name: 'Gamma', seed: 1 }),
          ],
        }),
      )

      expect(namesOfCards()).toEqual(['Gamma', 'Beta', 'Alpha', 'Zeta'])
    })

    it('should list the teams that did not start apart from the ones that play', () => {
      renderTeams(
        createDetails({
          tournament: { status: RUNNING },
          teams: [
            createTeam(1, {
              name: 'Out',
              status: TournamentTeamStatus.NOT_STARTED,
            }),
            createTeam(2, {
              name: 'In',
              seed: 1,
              status: TournamentTeamStatus.PLAYING,
            }),
          ],
        }),
      )

      const notStarted = screen.getByTestId('teams-not-started')
      expect(notStarted).toHaveTextContent(
        'pages.tournaments.teams.notStartedHint',
      )
      expect(within(notStarted).getAllByTestId('team-card')).toHaveLength(1)
      expect(within(notStarted).getByTestId('team-name')).toHaveTextContent(
        'Out',
      )
      expect(
        within(screen.getByTestId('teams-playing')).getByTestId('team-name'),
      ).toHaveTextContent('In')
    })

    it('should not show a section for the teams that did not start when there are none', () => {
      renderTeams(createDetails({ teams: [createTeam(1)] }))

      expect(screen.queryByTestId('teams-not-started')).not.toBeInTheDocument()
    })

    it('should mark the team of the user', () => {
      logInAs(31, 'tournamentJoin')
      renderTeams(
        createDetails({ teams: [crowdedTeam(), createTeam(1)], ownTeamId: 3 }),
      )

      expect(within(cardOf('Crowd')).getByTestId('team-own')).toHaveTextContent(
        'pages.tournaments.teams.ownTeam',
      )
      expect(
        within(cardOf('Team 1')).queryByTestId('team-own'),
      ).not.toBeInTheDocument()
    })
  })

  describe('joining and leaving', () => {
    const openTeams = [
      createTeam(1, { name: 'Open' }),
      crowdedTeam({
        name: 'Full',
        members: Array.from({ length: 5 }, (_, index) =>
          createMember(50 + index, { isCaptain: index === 0 }),
        ),
      }),
    ]

    it('should hold the join while the own action runs', () => {
      logInAs(5, 'tournamentTeamJoin')
      renderComponent(TournamentTeams, {
        props: {
          details: createDetails({
            tournament: { status: REGISTRATION },
            teams: openTeams,
          }),
          isOwnPending: true,
        },
      })

      expect(within(cardOf('Open')).getByTestId('team-join')).toBeDisabled()
    })

    it.each([[REGISTRATION], [CHECK_IN]])(
      'should offer a user without a team to join a team with a free slot during %s',
      async (status) => {
        logInAs(5, 'tournamentTeamJoin')
        const view = renderTeams(
          createDetails({ tournament: { status }, teams: openTeams }),
        )

        await userEvent.click(within(cardOf('Open')).getByTestId('team-join'))

        expect(
          within(cardOf('Open')).getByTestId('team-join'),
        ).toHaveTextContent('pages.tournaments.teams.join')
        expect(view.emitted('join')).toEqual([[openTeams[0]]])
      },
    )

    it('should not offer to join a full team, it says that it is full', () => {
      logInAs(5, 'tournamentTeamJoin')
      renderTeams(createDetails({ teams: openTeams }))

      const full = within(cardOf('Full'))
      expect(full.queryByTestId('team-join')).not.toBeInTheDocument()
      expect(full.getByTestId('team-full')).toHaveTextContent(
        'pages.tournaments.teams.teamFull',
      )
    })

    it.each([
      [
        'has no permission',
        () => {
          logInAs(5, 'tournamentLeave')
        },
        REGISTRATION,
      ],
      [
        'is not logged in',
        () => {
          // the permission stays granted, so it is the login that keeps the button away
          logInAs(null, 'tournamentTeamJoin')
          useUser().user.value.isLoggedIn = false
        },
        REGISTRATION,
      ],
      [
        'is in a team already',
        () => {
          logInAs(5, 'tournamentTeamJoin')
        },
        REGISTRATION,
      ],
      [
        'has to wait for the sign-ups',
        () => {
          logInAs(5, 'tournamentTeamJoin')
        },
        DRAFT,
      ],
      [
        'is too late',
        () => {
          logInAs(5, 'tournamentTeamJoin')
        },
        RUNNING,
      ],
      [
        'is over',
        () => {
          logInAs(5, 'tournamentTeamJoin')
        },
        DONE,
      ],
    ])('should not offer to join when the user %s', (name, login, status) => {
      login()
      renderTeams(
        createDetails({
          tournament: { status },
          teams: openTeams,
          ownTeamId: name === 'is in a team already' ? 1 : null,
        }),
      )

      expect(screen.queryByTestId('team-join')).not.toBeInTheDocument()
      expect(screen.queryByTestId('team-full')).not.toBeInTheDocument()
    })

    it('should not offer to join in a tournament of single players', () => {
      logInAs(5, 'tournamentTeamJoin')
      renderTeams(
        createDetails({
          tournament: { teamSize: 1, minTeamSize: 1 },
          teams: [createTeam(1)],
        }),
      )

      expect(screen.queryByTestId('team-join')).not.toBeInTheDocument()
      expect(screen.queryByTestId('team-full')).not.toBeInTheDocument()
    })

    it('should offer a member to leave on the card of their team', async () => {
      logInAs(31, 'tournamentLeave')
      const view = renderTeams(
        createDetails({ teams: [crowdedTeam()], ownTeamId: 3 }),
      )

      await userEvent.click(within(cardOf('Crowd')).getByTestId('team-leave'))

      expect(view.emitted('leave')).toHaveLength(1)
    })

    it('should not offer to leave a team that is not the own one, or after the start', () => {
      logInAs(31, 'tournamentLeave')
      renderTeams(
        createDetails({
          tournament: { status: RUNNING },
          teams: [crowdedTeam(), createTeam(1)],
          ownTeamId: 3,
        }),
      )

      expect(screen.queryByTestId('team-leave')).not.toBeInTheDocument()
    })

    it('should not offer to leave a team of someone else', () => {
      logInAs(31, 'tournamentLeave')
      renderTeams(
        createDetails({ teams: [crowdedTeam(), createTeam(1)], ownTeamId: 3 }),
      )

      expect(
        within(cardOf('Team 1')).queryByTestId('team-leave'),
      ).not.toBeInTheDocument()
    })
  })

  describe('the captain', () => {
    const captainPermissions = ['tournamentTeamKick', 'tournamentTeamRename']

    it('should be able to remove the other members, but not themself', async () => {
      logInAs(30, ...captainPermissions)
      const team = crowdedTeam()
      const view = renderTeams(createDetails({ teams: [team], ownTeamId: 3 }))

      const [captain, member, guest] = within(cardOf('Crowd')).getAllByTestId(
        'team-member',
      )
      expect(within(captain).queryByTestId('team-kick')).not.toBeInTheDocument()
      expect(within(guest).getByTestId('team-kick')).toBeInTheDocument()
      await userEvent.click(within(member).getByTestId('team-kick'))

      expect(view.emitted('kick')).toEqual([[team, team.members[1]]])
    })

    it('should not be offered to a member who is not the captain', () => {
      logInAs(31, ...captainPermissions)
      renderTeams(createDetails({ teams: [crowdedTeam()], ownTeamId: 3 }))

      expect(screen.queryByTestId('team-kick')).not.toBeInTheDocument()
      expect(screen.queryByTestId('team-rename')).not.toBeInTheDocument()
    })

    it('should not be offered to the captain of another team', () => {
      logInAs(30, ...captainPermissions)
      renderTeams(
        createDetails({
          teams: [
            crowdedTeam(),
            createTeam(1, {
              members: [
                createMember(10, { isCaptain: true }),
                createMember(11),
              ],
            }),
          ],
          ownTeamId: 3,
        }),
      )

      expect(
        within(cardOf('Team 1')).queryByTestId('team-kick'),
      ).not.toBeInTheDocument()
      expect(
        within(cardOf('Team 1')).queryByTestId('team-rename'),
      ).not.toBeInTheDocument()
    })

    it('should not be offered without the permission', () => {
      logInAs(30, 'tournamentLeave')
      renderTeams(createDetails({ teams: [crowdedTeam()], ownTeamId: 3 }))

      expect(screen.queryByTestId('team-kick')).not.toBeInTheDocument()
      expect(screen.queryByTestId('team-rename')).not.toBeInTheDocument()
    })

    it.each([[RUNNING], [DONE]])(
      'should not be offered once the tournament is %s',
      (status) => {
        logInAs(30, ...captainPermissions)
        renderTeams(
          createDetails({
            tournament: { status },
            teams: [crowdedTeam()],
            ownTeamId: 3,
          }),
        )

        expect(screen.queryByTestId('team-kick')).not.toBeInTheDocument()
        expect(screen.queryByTestId('team-rename')).not.toBeInTheDocument()
      },
    )

    it('should be able to rename the team', async () => {
      logInAs(30, ...captainPermissions)
      const team = crowdedTeam()
      const view = renderTeams(createDetails({ teams: [team], ownTeamId: 3 }))

      await userEvent.click(within(cardOf('Crowd')).getByTestId('team-rename'))

      expect(view.emitted('rename')).toEqual([[team]])
    })

    it('should not be able to rename the team of a single player, it is named after them', () => {
      logInAs(30, ...captainPermissions)
      renderTeams(
        createDetails({
          tournament: { teamSize: 1, minTeamSize: 1 },
          teams: [soloTeam],
          ownTeamId: 3,
        }),
      )

      expect(screen.queryByTestId('team-rename')).not.toBeInTheDocument()
    })
  })

  describe('the admin', () => {
    const adminPermissions = [
      'tournamentTeamAdd',
      'tournamentTeamEdit',
      'tournamentTeamRemove',
      'tournamentMemberAdd',
      'tournamentMemberRemove',
      'tournamentSeedsEdit',
    ]

    it('should be able to add a team', async () => {
      logInAs(1, ...adminPermissions)
      const view = renderTeams(createDetails({ tournament: { status: DRAFT } }))

      await userEvent.click(screen.getByTestId('teams-add-team'))

      expect(screen.getByTestId('teams-add-team')).toHaveTextContent(
        'pages.tournaments.admin.addTeam',
      )
      expect(view.emitted('addTeam')).toHaveLength(1)
    })

    it('should not offer to add a team when the tournament is full', () => {
      logInAs(1, ...adminPermissions)
      renderTeams(
        createDetails({
          tournament: { maxTeams: 2 },
          teams: [createTeam(1), createTeam(2)],
        }),
      )

      expect(screen.queryByTestId('teams-add-team')).not.toBeInTheDocument()
    })

    it.each([[RUNNING], [DONE]])(
      'should not offer to add a team, edit the seeds or change a team once it is %s',
      (status) => {
        logInAs(1, ...adminPermissions)
        renderTeams(
          createDetails({
            tournament: { status },
            teams: [crowdedTeam({ status: TournamentTeamStatus.PLAYING })],
          }),
        )

        expect(screen.queryByTestId('teams-add-team')).not.toBeInTheDocument()
        expect(screen.queryByTestId('teams-edit-seeds')).not.toBeInTheDocument()
        expect(screen.queryByTestId('team-add-member')).not.toBeInTheDocument()
        expect(
          screen.queryByTestId('team-remove-member'),
        ).not.toBeInTheDocument()
        expect(screen.queryByTestId('team-remove')).not.toBeInTheDocument()
        expect(screen.queryByTestId('team-check-in')).not.toBeInTheDocument()
      },
    )

    it('should be able to open the seeds of teams', async () => {
      logInAs(1, ...adminPermissions)
      const view = renderTeams(createDetails({ teams: [createTeam(1)] }))

      await userEvent.click(screen.getByTestId('teams-edit-seeds'))

      expect(screen.getByTestId('teams-edit-seeds')).toHaveTextContent(
        'pages.tournaments.admin.seeds',
      )
      expect(view.emitted('editSeeds')).toHaveLength(1)
    })

    it('should not offer seeds without a team', () => {
      logInAs(1, ...adminPermissions)
      renderTeams(createDetails())

      expect(screen.queryByTestId('teams-edit-seeds')).not.toBeInTheDocument()
    })

    it('should show nothing of it without the permissions', () => {
      logInAs(1, 'tournamentJoin')
      renderTeams(createDetails({ teams: [crowdedTeam()] }))

      expect(screen.queryByTestId('teams-add-team')).not.toBeInTheDocument()
      expect(screen.queryByTestId('teams-edit-seeds')).not.toBeInTheDocument()
      expect(screen.queryByTestId('team-add-member')).not.toBeInTheDocument()
      expect(screen.queryByTestId('team-remove-member')).not.toBeInTheDocument()
      expect(screen.queryByTestId('team-remove')).not.toBeInTheDocument()
      expect(screen.queryByTestId('team-check-in')).not.toBeInTheDocument()
    })

    it('should be able to add a member to a team with a free slot', async () => {
      logInAs(1, ...adminPermissions)
      const team = crowdedTeam()
      const view = renderTeams(createDetails({ teams: [team] }))

      await userEvent.click(
        within(cardOf('Crowd')).getByTestId('team-add-member'),
      )

      expect(view.emitted('addMember')).toEqual([[team]])
    })

    it('should not offer to add a member to a full team', () => {
      logInAs(1, ...adminPermissions)
      renderTeams(
        createDetails({
          tournament: { teamSize: 2, minTeamSize: 2 },
          teams: [
            createTeam(1, {
              members: [
                createMember(10, { isCaptain: true }),
                createMember(11),
              ],
            }),
          ],
        }),
      )

      expect(screen.queryByTestId('team-add-member')).not.toBeInTheDocument()
    })

    it('should be able to remove a member, the captain too', async () => {
      logInAs(1, ...adminPermissions)
      const team = crowdedTeam()
      const view = renderTeams(createDetails({ teams: [team] }))

      const members = within(cardOf('Crowd')).getAllByTestId('team-member')
      members.forEach((member) => {
        expect(
          within(member).getByTestId('team-remove-member'),
        ).toBeInTheDocument()
      })
      await userEvent.click(
        within(members[0]).getByTestId('team-remove-member'),
      )

      expect(view.emitted('removeMember')).toEqual([[team, team.members[0]]])
      expect(view.emitted('kick')).toBeUndefined()
    })

    it('should be able to remove a team', async () => {
      logInAs(1, ...adminPermissions)
      const team = crowdedTeam()
      const view = renderTeams(createDetails({ teams: [team] }))

      await userEvent.click(within(cardOf('Crowd')).getByTestId('team-remove'))

      expect(view.emitted('removeTeam')).toEqual([[team]])
    })

    it('should be able to rename a team in every status', async () => {
      logInAs(1, ...adminPermissions)
      const team = crowdedTeam({ status: TournamentTeamStatus.PLAYING })
      const view = renderTeams(
        createDetails({ tournament: { status: RUNNING }, teams: [team] }),
      )

      await userEvent.click(within(cardOf('Crowd')).getByTestId('team-rename'))

      expect(view.emitted('rename')).toEqual([[team]])
    })

    it('should be able to rename the team of a single player', async () => {
      logInAs(1, ...adminPermissions)
      const view = renderTeams(
        createDetails({
          tournament: { teamSize: 1, minTeamSize: 1 },
          teams: [soloTeam],
        }),
      )

      await userEvent.click(within(cardOf('Solo')).getByTestId('team-rename'))

      expect(view.emitted('rename')).toEqual([[soloTeam]])
    })

    it.each([
      [
        TournamentTeamStatus.REGISTERED,
        true,
        'pages.tournaments.teams.checkIn',
      ],
      [
        TournamentTeamStatus.CHECKED_IN,
        false,
        'pages.tournaments.teams.checkOut',
      ],
    ])(
      'should be able to check a %s team in or out',
      async (teamStatus, checkedIn, text) => {
        logInAs(1, ...adminPermissions)
        const team = crowdedTeam({ status: teamStatus })
        const view = renderTeams(
          createDetails({ tournament: { status: CHECK_IN }, teams: [team] }),
        )

        await userEvent.click(
          within(cardOf('Crowd')).getByTestId('team-check-in'),
        )

        expect(
          within(cardOf('Crowd')).getByTestId('team-check-in'),
        ).toHaveTextContent(text)
        expect(view.emitted('adminCheckIn')).toEqual([[team, checkedIn]])
      },
    )

    it('should hold the check-in of a team while it runs', () => {
      logInAs(1, ...adminPermissions)
      const team = crowdedTeam()
      renderComponent(TournamentTeams, {
        props: {
          details: createDetails({
            tournament: { status: CHECK_IN },
            teams: [team, createTeam(4, { name: 'Other' })],
          }),
          isCheckInPending: (pending: TournamentDetailsTeam) =>
            pending.id === team.id,
        },
      })

      expect(
        within(cardOf('Crowd')).getByTestId('team-check-in'),
      ).toBeDisabled()
      expect(within(cardOf('Other')).getByTestId('team-check-in')).toBeEnabled()
    })

    it('should not offer to check a team in while the tournament is a draft', () => {
      logInAs(1, ...adminPermissions)
      renderTeams(
        createDetails({
          tournament: { status: DRAFT },
          teams: [crowdedTeam()],
        }),
      )

      expect(screen.queryByTestId('team-check-in')).not.toBeInTheDocument()
    })

    describe('dropping a team out', () => {
      const playing = crowdedTeam({ status: TournamentTeamStatus.PLAYING })
      const swissDetails = (
        overrides: Parameters<typeof createDetails>[0] = {},
      ) =>
        createDetails({
          tournament: { mode: TournamentMode.SWISS, status: RUNNING },
          teams: [playing],
          ...overrides,
        })

      it('should drop out a playing team of a running Swiss tournament', async () => {
        logInAs(1, 'tournamentTeamWithdraw')
        const view = renderTeams(swissDetails())

        await userEvent.click(
          within(cardOf('Crowd')).getByTestId('team-withdraw'),
        )

        expect(view.emitted('withdraw')).toEqual([[playing]])
      })

      it.each([
        ['another mode', { tournament: { status: RUNNING } }],
        [
          'a tournament that is not running',
          { tournament: { mode: TournamentMode.SWISS, status: DONE } },
        ],
        [
          'a team that dropped out',
          {
            teams: [crowdedTeam({ status: TournamentTeamStatus.WITHDRAWN })],
          },
        ],
        [
          'the top cut',
          {
            matches: [createMatch(1, { stage: TournamentMatchStage.PLAYOFFS })],
          },
        ],
      ])('should not offer it in %s', (_name, overrides) => {
        logInAs(1, 'tournamentTeamWithdraw')
        renderTeams(swissDetails(overrides))

        expect(screen.queryByTestId('team-withdraw')).not.toBeInTheDocument()
      })

      it('should not offer it without the permission', () => {
        logInAs(1, ...adminPermissions)
        renderTeams(swissDetails())

        expect(screen.queryByTestId('team-withdraw')).not.toBeInTheDocument()
      })
    })
  })
})
