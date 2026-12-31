// @vitest-environment jsdom
/* eslint-disable vue/one-component-per-file -- test stubs */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, type PropType, toValue } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import {
  type TournamentDetails,
  type TournamentDetailsTeam,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import grantPermissions from '~~/tests/utils/grantPermissions'
import {
  createDetails,
  createMember,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import useUser from '~/composables/useUser'
import TournamentPage from './[id].vue'

const api = vi.hoisted(() => ({
  apiDetails: vi.fn(),
  apiDelete: vi.fn(),
  apiSetStatus: vi.fn(),
  apiStart: vi.fn(),
  apiReset: vi.fn(),
  apiSignUp: vi.fn(),
  apiJoinTeam: vi.fn(),
  apiLeave: vi.fn(),
  apiCheckIn: vi.fn(),
  apiKickMember: vi.fn(),
  apiAdminEditTeam: vi.fn(),
  apiAdminRemoveTeam: vi.fn(),
  apiAdminRemoveMember: vi.fn(),
}))
// The requests are mocked, the permissions follow the logged in user like in the app
vi.mock('~/composables/pages/gaming/useTournaments', async (importOriginal) => {
  const { default: useTournaments } =
    await importOriginal<
      typeof import('~/composables/pages/gaming/useTournaments')
    >()
  return { default: () => ({ ...useTournaments(), ...api }) }
})

const { REGISTRATION, CHECK_IN, RUNNING, DONE, DRAFT } = TournamentStatus

const crowd = createTeam(3, {
  name: 'Crowd',
  members: [createMember(30, { isCaptain: true }), createMember(31)],
})

// Shows that the page hands the details down and lets a test emit what the header emits
const TournamentHeader = defineComponent({
  props: {
    details: { type: Object as PropType<TournamentDetails>, required: true },
  },
  emits: [
    'edit',
    'delete',
    'status',
    'start',
    'reset',
    'signUp',
    'leave',
    'checkIn',
  ],
  setup:
    (props, { emit }) =>
    () =>
      h('div', { 'data-testid': 'header-stub' }, [
        h(
          'span',
          { 'data-testid': 'header-name' },
          props.details.tournament.name,
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('edit')
            },
          },
          'header edit',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('delete')
            },
          },
          'header delete',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('status', CHECK_IN)
            },
          },
          'header status',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('start')
            },
          },
          'header start',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('reset')
            },
          },
          'header reset',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('signUp')
            },
          },
          'header sign up',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('leave')
            },
          },
          'header leave',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('checkIn', true)
            },
          },
          'header check in',
        ),
      ]),
})

const TournamentOverview = defineComponent({
  props: {
    details: { type: Object as PropType<TournamentDetails>, required: true },
  },
  setup: (props) => () =>
    h('div', { 'data-testid': 'overview-stub' }, props.details.tournament.name),
})

// The teams of the details and a button for each of the events
const TournamentTeams = defineComponent({
  props: {
    details: { type: Object as PropType<TournamentDetails>, required: true },
  },
  emits: [
    'join',
    'leave',
    'rename',
    'kick',
    'addTeam',
    'editSeeds',
    'removeMember',
    'removeTeam',
    'addMember',
    'adminCheckIn',
  ],
  setup:
    (props, { emit }) =>
    () => {
      const [team] = props.details.teams
      return h('div', { 'data-testid': 'teams-stub' }, [
        h(
          'span',
          { 'data-testid': 'teams-names' },
          props.details.teams.map((t) => t.name).join(),
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('join', team)
            },
          },
          'teams join',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('leave')
            },
          },
          'teams leave',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('rename', team)
            },
          },
          'teams rename',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('kick', team, team.members[1])
            },
          },
          'teams kick',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('addTeam')
            },
          },
          'teams add team',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('editSeeds')
            },
          },
          'teams edit seeds',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('removeMember', team, team.members[0])
            },
          },
          'teams remove member',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('removeTeam', team)
            },
          },
          'teams remove team',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('addMember', team)
            },
          },
          'teams add member',
        ),
        h(
          'button',
          {
            onClick: () => {
              emit('adminCheckIn', team, true)
            },
          },
          'teams admin check in',
        ),
      ])
    },
})

// The dialogs show that the page opens them for the right data and let a test emit their events
const DialogTournament = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    data: {
      type: Object as PropType<TournamentDetails['tournament']>,
      default: undefined,
    },
  },
  emits: ['edit'],
  setup:
    (props, { emit }) =>
    () =>
      props.modelValue
        ? h('div', { 'data-testid': 'dialog-tournament' }, [
            h(
              'span',
              { 'data-testid': 'dialog-tournament-name' },
              props.data?.name,
            ),
            h(
              'button',
              {
                onClick: () => {
                  emit('edit', { id: 7 })
                },
              },
              'dialog tournament edit',
            ),
          ])
        : null,
})

const DialogTournamentTeam = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    tournamentId: { type: Number, required: true },
    teamSize: { type: Number, required: true },
    asAdmin: { type: Boolean, required: true },
    team: {
      type: Object as PropType<TournamentDetailsTeam>,
      default: undefined,
    },
  },
  emits: ['save'],
  setup:
    (props, { emit }) =>
    () =>
      props.modelValue
        ? h(
            'div',
            {
              'data-testid': 'dialog-team',
              'data-tournament-id': props.tournamentId,
              'data-team-size': props.teamSize,
              'data-as-admin': String(props.asAdmin),
              'data-team': props.team?.name ?? '',
            },
            [
              h(
                'button',
                {
                  onClick: () => {
                    emit('save')
                  },
                },
                'dialog team save',
              ),
            ],
          )
        : null,
})

const DialogTournamentMember = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    tournamentId: { type: Number, required: true },
    teamId: { type: Number, required: true },
  },
  emits: ['save'],
  setup:
    (props, { emit }) =>
    () =>
      props.modelValue
        ? h(
            'div',
            {
              'data-testid': 'dialog-member',
              'data-tournament-id': props.tournamentId,
              'data-team-id': props.teamId,
            },
            [
              h(
                'button',
                {
                  onClick: () => {
                    emit('save')
                  },
                },
                'dialog member save',
              ),
            ],
          )
        : null,
})

const DialogTournamentSeeds = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    tournamentId: { type: Number, required: true },
    teams: { type: Array as PropType<TournamentDetailsTeam[]>, required: true },
  },
  emits: ['save'],
  setup:
    (props, { emit }) =>
    () =>
      props.modelValue
        ? h(
            'div',
            {
              'data-testid': 'dialog-seeds',
              'data-tournament-id': props.tournamentId,
            },
            [
              h(
                'span',
                { 'data-testid': 'dialog-seeds-teams' },
                props.teams.map((team) => team.name).join(),
              ),
              h(
                'button',
                {
                  onClick: () => {
                    emit('save')
                  },
                },
                'dialog seeds save',
              ),
            ],
          )
        : null,
})

const stubs = {
  TournamentHeader,
  TournamentOverview,
  TournamentTeams,
  DialogTournament,
  DialogTournamentTeam,
  DialogTournamentMember,
  DialogTournamentSeeds,
}

const renderPage = () =>
  renderAsyncComponent(TournamentPage, { global: { stubs } })

const click = async (name: string) => {
  await userEvent.click(screen.getByRole('button', { name }))
}
const confirm = async (name: string) => {
  await userEvent.click(await screen.findByRole('button', { name }))
  await flushPromises()
}
const tabButton = (tab: string) =>
  screen.getByRole('tab', { name: `pages.tournaments.tabs.${tab}` })
const pageTitle = () => {
  const head = vi.mocked(useHead).mock.lastCall![0] as { title: unknown }
  return toValue(head.title)
}

describe('tournament page', () => {
  beforeEach(() => {
    useRoute().params.id = '7'
    api.apiDetails.mockResolvedValue(createDetails())
    for (const request of [
      api.apiDelete,
      api.apiSetStatus,
      api.apiStart,
      api.apiReset,
      api.apiSignUp,
      api.apiJoinTeam,
      api.apiLeave,
      api.apiCheckIn,
      api.apiKickMember,
      api.apiAdminEditTeam,
      api.apiAdminRemoveTeam,
      api.apiAdminRemoveMember,
    ]) {
      request.mockResolvedValue(true)
    }
  })

  describe('loading', () => {
    it('should load the tournament of the id in the address', async () => {
      await renderPage()

      expect(api.apiDetails).toHaveBeenCalledExactlyOnceWith(7)
      expect(useAsyncData).toHaveBeenCalledWith(
        'tournament-7',
        expect.any(Function),
      )
      expect(screen.getByTestId('header-name')).toHaveTextContent('CS2 Cup')
    })

    it('should name the tournament in the page title', async () => {
      await renderPage()

      expect(pageTitle()).toBe('CS2 Cup')
    })

    it('should throw a fatal not found error for a tournament that does not exist', async () => {
      api.apiDetails.mockResolvedValue(null)
      const errorHandler = vi.fn()

      await renderAsyncComponent(TournamentPage, {
        global: { stubs, config: { errorHandler } },
      })

      expect(createError).toHaveBeenCalledExactlyOnceWith({
        statusCode: 404,
        fatal: true,
      })
      expect(errorHandler).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 404, fatal: true }),
        expect.anything(),
        expect.anything(),
      )
      expect(screen.queryByTestId('header-stub')).not.toBeInTheDocument()
    })

    it.each([['abc'], ['7x'], ['0'], ['-3']])(
      'should not ask for the tournament %s, it can not exist',
      async (id) => {
        useRoute().params.id = id
        const errorHandler = vi.fn()

        await renderAsyncComponent(TournamentPage, {
          global: { stubs, config: { errorHandler } },
        })

        expect(api.apiDetails).not.toHaveBeenCalled()
        expect(createError).toHaveBeenCalledWith({
          statusCode: 404,
          fatal: true,
        })
        expect(errorHandler).toHaveBeenCalled()
      },
    )
  })

  describe('keeping up to date', () => {
    it('should reload the tournament on a live update', async () => {
      await renderPage()
      api.apiDetails.mockResolvedValue(
        createDetails({ tournament: { name: 'CS2 Cup 2' } }),
      )

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect(api.apiDetails).toHaveBeenCalledTimes(2)
      expect(screen.getByTestId('header-name')).toHaveTextContent('CS2 Cup 2')
      expect(pageTitle()).toBe('CS2 Cup 2')
    })

    it('should keep the tournament when reloading fails', async () => {
      await renderPage()
      api.apiDetails.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect(screen.getByTestId('header-name')).toHaveTextContent('CS2 Cup')
    })

    it.each([
      ['logs in', null, 5],
      ['logs out', 5, null],
    ])(
      'should reload the tournament when the user %s, it holds their team',
      async (_name, userIdBefore, userIdAfter) => {
        const { user } = useUser()
        user.value.userId = userIdBefore
        await renderPage()

        user.value.userId = userIdAfter
        await flushPromises()

        expect(api.apiDetails).toHaveBeenCalledTimes(2)
      },
    )
  })

  describe('the tabs', () => {
    const panelOf = (tab: string) =>
      ({
        overview: 'overview-stub',
        teams: 'teams-stub',
        matches: 'tournament-matches',
        standings: 'tournament-standings',
      })[tab]!

    it.each([
      [DRAFT, 'overview'],
      [REGISTRATION, 'overview'],
      [CHECK_IN, 'overview'],
      [RUNNING, 'matches'],
      [DONE, 'matches'],
    ])('should open the tab of a tournament in %s: %s', async (status, tab) => {
      api.apiDetails.mockResolvedValue(
        createDetails({ tournament: { status } }),
      )

      await renderPage()

      expect(tabButton(tab)).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByTestId(panelOf(tab))).toBeInTheDocument()
      expect(
        screen.getAllByTestId(
          /^(overview-stub|teams-stub|tournament-matches|tournament-standings)$/,
        ),
      ).toHaveLength(1)
    })

    it('should fill the overview and the teams with the details', async () => {
      api.apiDetails.mockResolvedValue(createDetails({ teams: [crowd] }))
      await renderPage()

      expect(screen.getByTestId('overview-stub')).toHaveTextContent('CS2 Cup')
      await userEvent.click(tabButton('teams'))

      expect(screen.getByTestId('teams-names')).toHaveTextContent('Crowd')
    })

    it('should open the tab of the query', async () => {
      useRoute().query.tab = 'teams'

      await renderPage()

      expect(screen.getByTestId('teams-stub')).toBeInTheDocument()
      expect(screen.queryByTestId('overview-stub')).not.toBeInTheDocument()
      expect(tabButton('teams')).toHaveAttribute('aria-selected', 'true')
    })

    it('should open the matches and the standings of a tournament that started', async () => {
      api.apiDetails.mockResolvedValue(
        createDetails({ tournament: { status: RUNNING } }),
      )
      useRoute().query.tab = 'standings'

      await renderPage()

      expect(screen.getByTestId('tournament-standings')).toBeInTheDocument()
      expect(screen.queryByTestId('tournament-matches')).not.toBeInTheDocument()
    })

    it.each([['unknown'], [''], ['constructor']])(
      'should fall back to the default for the tab "%s"',
      async (tab) => {
        useRoute().query.tab = tab

        await renderPage()

        expect(screen.getByTestId('overview-stub')).toBeInTheDocument()
      },
    )

    it.each([['matches'], ['standings']])(
      'should fall back to the default for %s before the start',
      async (tab) => {
        useRoute().query.tab = tab

        await renderPage()

        expect(screen.getByTestId('overview-stub')).toBeInTheDocument()
        expect(screen.queryByTestId(panelOf(tab))).not.toBeInTheDocument()
        expect(tabButton(tab)).toBeDisabled()
      },
    )

    it('should only enable the matches and the standings once the tournament started', async () => {
      api.apiDetails.mockResolvedValue(
        createDetails({ tournament: { status: RUNNING } }),
      )

      await renderPage()

      expect(tabButton('overview')).toBeEnabled()
      expect(tabButton('teams')).toBeEnabled()
      expect(tabButton('matches')).toBeEnabled()
      expect(tabButton('standings')).toBeEnabled()
    })

    it('should put the tab into the query without a new history entry, keeping the rest', async () => {
      useRoute().query.other = '1'
      await renderPage()

      await userEvent.click(tabButton('teams'))

      expect(screen.getByTestId('teams-stub')).toBeInTheDocument()
      expect(navigateTo).toHaveBeenCalledExactlyOnceWith(
        { query: { other: '1', tab: 'teams' } },
        { replace: true },
      )
    })

    it('should follow a change of the query, e.g. the way back', async () => {
      await renderPage()

      useRoute().query.tab = 'teams'
      await flushPromises()

      expect(screen.getByTestId('teams-stub')).toBeInTheDocument()
    })

    it('should follow the status of the tournament while no tab was chosen', async () => {
      await renderPage()
      api.apiDetails.mockResolvedValue(
        createDetails({ tournament: { status: RUNNING } }),
      )

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect(screen.getByTestId('tournament-matches')).toBeInTheDocument()
    })

    it('should leave the matches for the overview when a reset takes them away', async () => {
      api.apiDetails.mockResolvedValue(
        createDetails({ tournament: { status: RUNNING } }),
      )
      await renderPage()
      await userEvent.click(tabButton('standings'))
      api.apiDetails.mockResolvedValue(
        createDetails({ tournament: { status: CHECK_IN } }),
      )

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect(screen.getByTestId('overview-stub')).toBeInTheDocument()
      expect(
        screen.queryByTestId('tournament-standings'),
      ).not.toBeInTheDocument()
    })

    it('should keep the chosen tab when the tournament changes', async () => {
      await renderPage()
      await userEvent.click(tabButton('teams'))
      api.apiDetails.mockResolvedValue(
        createDetails({ tournament: { status: RUNNING } }),
      )

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect(screen.getByTestId('teams-stub')).toBeInTheDocument()
    })
  })

  describe('the header actions', () => {
    it('should open the tournament in the dialog to edit it and reload once it is saved', async () => {
      grantPermissions('tournamentEdit')
      await renderPage()
      expect(screen.queryByTestId('dialog-tournament')).not.toBeInTheDocument()

      await click('header edit')
      expect(screen.getByTestId('dialog-tournament-name')).toHaveTextContent(
        'CS2 Cup',
      )
      await click('dialog tournament edit')

      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    it('should move the status and reload', async () => {
      await renderPage()

      await click('header status')

      expect(api.apiSetStatus).toHaveBeenCalledExactlyOnceWith(7, CHECK_IN)
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    it('should not reload when moving the status failed', async () => {
      api.apiSetStatus.mockResolvedValue(null)
      await renderPage()

      await click('header status')

      expect(api.apiDetails).toHaveBeenCalledTimes(1)
    })

    it.each([
      ['start', 'apiStart', 'startDialog'],
      ['reset', 'apiReset', 'resetDialog'],
    ] as const)(
      'should ask before it does %s and reload',
      async (action, request, dialog) => {
        await renderPage()

        await click(`header ${action}`)
        expect(
          await screen.findByText(`pages.tournaments.admin.${dialog}.header`),
        ).toBeInTheDocument()
        expect(api[request]).not.toHaveBeenCalled()
        await confirm(`pages.tournaments.admin.${dialog}.confirm`)

        expect(api[request]).toHaveBeenCalledExactlyOnceWith(7)
        expect(api.apiDetails).toHaveBeenCalledTimes(2)
      },
    )

    it('should not start when the question is cancelled', async () => {
      await renderPage()

      await click('header start')
      await userEvent.click(
        await screen.findByRole('button', { name: 'form.cancel' }),
      )

      expect(api.apiStart).not.toHaveBeenCalled()
    })

    it('should not reload when starting failed', async () => {
      api.apiStart.mockResolvedValue(null)
      await renderPage()

      await click('header start')
      await confirm('pages.tournaments.admin.startDialog.confirm')

      expect(api.apiStart).toHaveBeenCalledOnce()
      expect(api.apiDetails).toHaveBeenCalledTimes(1)
    })

    it('should ask before it deletes the tournament and go back to the list', async () => {
      await renderPage()

      await click('header delete')
      await screen.findByText('pages.tournaments.admin.deleteDialog.header')
      expect(api.apiDelete).not.toHaveBeenCalled()
      await confirm('pages.tournaments.admin.deleteDialog.confirm')

      expect(api.apiDelete).toHaveBeenCalledExactlyOnceWith(7)
      expect(navigateTo).toHaveBeenCalledExactlyOnceWith('/gaming/tournaments')
      // the tournament is gone, there is nothing to load
      expect(api.apiDetails).toHaveBeenCalledTimes(1)
    })

    it('should stay on the page when deleting failed', async () => {
      api.apiDelete.mockResolvedValue(null)
      await renderPage()

      await click('header delete')
      await confirm('pages.tournaments.admin.deleteDialog.confirm')

      expect(navigateTo).not.toHaveBeenCalled()
    })

    it('should sign a single player up right away and reload', async () => {
      api.apiDetails.mockResolvedValue(
        createDetails({ tournament: { teamSize: 1, minTeamSize: 1 } }),
      )
      await renderPage()

      await click('header sign up')

      expect(api.apiSignUp).toHaveBeenCalledExactlyOnceWith(7)
      expect(screen.queryByTestId('dialog-team')).not.toBeInTheDocument()
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    it('should ask for the name of the team of a team tournament', async () => {
      await renderPage()

      await click('header sign up')

      expect(api.apiSignUp).not.toHaveBeenCalled()
      const dialog = screen.getByTestId('dialog-team')
      expect(dialog).toHaveAttribute('data-tournament-id', '7')
      expect(dialog).toHaveAttribute('data-team-size', '5')
      expect(dialog).toHaveAttribute('data-as-admin', 'false')
      expect(dialog).toHaveAttribute('data-team', '')
      await click('dialog team save')
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    it('should ask before the user leaves and reload', async () => {
      await renderPage()

      await click('header leave')
      expect(
        await screen.findByText('pages.tournaments.teams.leaveDialog.header'),
      ).toBeInTheDocument()
      expect(api.apiLeave).not.toHaveBeenCalled()
      await confirm('pages.tournaments.teams.leaveDialog.confirm')

      expect(api.apiLeave).toHaveBeenCalledExactlyOnceWith(7)
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    it('should check the team in and reload', async () => {
      await renderPage()

      await click('header check in')

      expect(api.apiCheckIn).toHaveBeenCalledExactlyOnceWith(7, true)
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })
  })

  describe('the team actions', () => {
    const withTeams = async (status = REGISTRATION) => {
      api.apiDetails.mockResolvedValue(
        createDetails({
          tournament: { status },
          teams: [crowd, createTeam(4)],
        }),
      )
      await renderPage()
      await userEvent.click(tabButton('teams'))
    }

    it('should join the team and reload', async () => {
      await withTeams()

      await click('teams join')

      expect(api.apiJoinTeam).toHaveBeenCalledExactlyOnceWith(7, 3)
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    it('should not reload when joining failed', async () => {
      api.apiJoinTeam.mockResolvedValue(null)
      await withTeams()

      await click('teams join')

      expect(api.apiDetails).toHaveBeenCalledTimes(1)
    })

    it('should ask before the user leaves from their team as well', async () => {
      await withTeams()

      await click('teams leave')
      await confirm('pages.tournaments.teams.leaveDialog.confirm')

      expect(api.apiLeave).toHaveBeenCalledExactlyOnceWith(7)
    })

    it('should ask before the captain removes a member, then reload', async () => {
      await withTeams()

      await click('teams kick')
      expect(
        await screen.findByText(
          'pages.tournaments.teams.removeMemberDialog.header',
        ),
      ).toBeInTheDocument()
      expect(api.apiKickMember).not.toHaveBeenCalled()
      await confirm('pages.tournaments.teams.removeMemberDialog.confirm')

      expect(api.apiKickMember).toHaveBeenCalledExactlyOnceWith(7, 3, 31)
      expect(api.apiAdminRemoveMember).not.toHaveBeenCalled()
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    it('should ask before an admin removes a member, then reload', async () => {
      await withTeams()

      await click('teams remove member')
      await confirm('pages.tournaments.teams.removeMemberDialog.confirm')

      expect(api.apiAdminRemoveMember).toHaveBeenCalledExactlyOnceWith(7, 30)
      expect(api.apiKickMember).not.toHaveBeenCalled()
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    it('should ask before an admin removes a team, then reload', async () => {
      await withTeams()

      await click('teams remove team')
      expect(
        await screen.findByText(
          'pages.tournaments.admin.removeTeamDialog.header',
        ),
      ).toBeInTheDocument()
      expect(api.apiAdminRemoveTeam).not.toHaveBeenCalled()
      await confirm('pages.tournaments.admin.removeTeamDialog.confirm')

      expect(api.apiAdminRemoveTeam).toHaveBeenCalledExactlyOnceWith(7, 3)
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    it('should not remove a team when the question is cancelled', async () => {
      await withTeams()

      await click('teams remove team')
      await userEvent.click(
        await screen.findByRole('button', { name: 'form.cancel' }),
      )

      expect(api.apiAdminRemoveTeam).not.toHaveBeenCalled()
    })

    it('should check a team in as an admin and reload', async () => {
      await withTeams(CHECK_IN)

      await click('teams admin check in')

      expect(api.apiAdminEditTeam).toHaveBeenCalledExactlyOnceWith(7, 3, {
        checkedIn: true,
      })
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    it('should rename the team as its captain', async () => {
      await withTeams()

      await click('teams rename')

      const dialog = screen.getByTestId('dialog-team')
      expect(dialog).toHaveAttribute('data-team', 'Crowd')
      expect(dialog).toHaveAttribute('data-as-admin', 'false')
      await click('dialog team save')
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    it('should rename the team as an admin', async () => {
      grantPermissions('tournamentTeamEdit')
      await withTeams()

      await click('teams rename')

      expect(screen.getByTestId('dialog-team')).toHaveAttribute(
        'data-as-admin',
        'true',
      )
    })

    it('should add a team as an admin, without the name of a team', async () => {
      await withTeams()

      await click('teams rename')
      await click('dialog team save')
      await click('teams add team')

      const dialog = screen.getByTestId('dialog-team')
      expect(dialog).toHaveAttribute('data-as-admin', 'true')
      expect(dialog).toHaveAttribute('data-team', '')
      await click('dialog team save')
      expect(api.apiDetails).toHaveBeenCalledTimes(3)
    })

    it('should add a member to the team of the card', async () => {
      await withTeams()

      await click('teams add member')

      expect(screen.getByTestId('dialog-member')).toHaveAttribute(
        'data-team-id',
        '3',
      )
      expect(screen.getByTestId('dialog-member')).toHaveAttribute(
        'data-tournament-id',
        '7',
      )
      await click('dialog member save')
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    it('should edit the seeds of the teams', async () => {
      await withTeams()

      await click('teams edit seeds')

      expect(
        within(screen.getByTestId('dialog-seeds')).getByTestId(
          'dialog-seeds-teams',
        ),
      ).toHaveTextContent('Crowd,Team 4')
      await click('dialog seeds save')
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })
  })
})
