// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, type PropType } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type {
  ListTournamentsPayloadSchema,
  TournamentListEntry,
} from '@repo/shared/src/api/gaming/tournaments/listTournaments.schema'
import type { TournamentTemplate } from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import {
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useUser from '~/composables/useUser'
import Tournaments from './index.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/pages/gaming/useTournaments', () => ({
  default: vi.fn(),
}))

const createTournament = (
  id: number,
  status: TournamentStatus,
  startsAt = '2019-11-22T18:00:00.000Z',
): TournamentListEntry => ({
  id,
  name: `Tournament ${id}`,
  gameName: null,
  gameEtiId: null,
  mode: TournamentMode.SINGLE_ELIMINATION,
  status,
  startsAt,
  teamSize: 1,
  maxTeams: null,
  teamCount: 0,
  matchSize: 2,
})

const tournaments: ListTournamentsPayloadSchema = [
  createTournament(1, TournamentStatus.DONE, '2019-11-21T18:00:00.000Z'),
  createTournament(
    2,
    TournamentStatus.REGISTRATION,
    '2019-11-22T16:00:00.000Z',
  ),
  createTournament(3, TournamentStatus.RUNNING, '2019-11-22T15:00:00.000Z'),
  createTournament(4, TournamentStatus.CHECK_IN, '2019-11-22T17:00:00.000Z'),
  createTournament(5, TournamentStatus.DRAFT, '2019-11-23T10:00:00.000Z'),
  createTournament(6, TournamentStatus.DONE, '2019-11-21T20:00:00.000Z'),
  createTournament(7, TournamentStatus.RUNNING, '2019-11-22T14:00:00.000Z'),
]

// Shows the tournament the page hands to the card
const TournamentCard = defineComponent({
  props: {
    tournament: {
      type: Object as PropType<TournamentListEntry>,
      required: true,
    },
  },
  setup: (props) => () =>
    h('div', { 'data-testid': 'tournament-card-stub' }, props.tournament.name),
})

// Shows that the page opens the dialog and lets a test emit its event
const DialogTournament = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
  },
  emits: ['save'],
  setup:
    (props, { emit }) =>
    () =>
      props.modelValue
        ? h('div', { 'data-testid': 'dialog-tournament' }, [
            h(
              'button',
              {
                onClick: () => {
                  emit('save', { id: 9 })
                },
              },
              'dialog save',
            ),
          ])
        : null,
})

const template: TournamentTemplate = {
  id: 3,
  name: 'Finals',
  gameName: null,
  mode: TournamentMode.SINGLE_ELIMINATION,
  teamSize: 1,
  minTeamSize: 1,
  maxTeams: null,
  description: '',
  rules: '',
  settings: {},
  startOffsetMinutes: null,
}

const mockTournaments = (isAllowedToAdd = false, isAllowedToList = false) => {
  const $tournaments = {
    apiList: vi.fn().mockResolvedValue(tournaments),
    apiTemplateList: vi.fn().mockResolvedValue([template]),
    apiTemplateRemove: vi.fn().mockResolvedValue(true),
    isAllowedToAdd: computed(() => isAllowedToAdd),
    isAllowedToListTemplates: computed(() => isAllowedToList),
    isAllowedToEditTemplate: computed(() => true),
    isAllowedToRemoveTemplate: computed(() => true),
  }
  vi.mocked(useTournaments).mockReturnValue(
    $tournaments as unknown as ReturnType<typeof useTournaments>,
  )
  return $tournaments
}

const renderPage = () =>
  renderAsyncComponent(Tournaments, {
    global: { stubs: { TournamentCard, DialogTournament } },
  })

const namesIn = (testId: string) => {
  const section = screen.queryByTestId(testId)
  if (!section) {
    return []
  }
  return within(section)
    .getAllByTestId('tournament-card-stub')
    .map((card) => card.textContent)
}

describe('tournaments page', () => {
  it('should set the page title', async () => {
    mockTournaments()

    await renderPage()

    expect(pageTitle()).toBe('menu.gaming.tournaments')
  })

  it('should show the header of the page', async () => {
    mockTournaments()

    await renderPage()

    expect(screen.getByTestId('page-header-title')).toHaveTextContent(
      'pages.tournaments.header',
    )
  })

  it('should group the tournaments into the running, open, upcoming and done ones', async () => {
    mockTournaments()

    await renderPage()

    // the next to start first
    expect(namesIn('tournaments-running')).toEqual([
      'Tournament 7',
      'Tournament 3',
    ])
    expect(namesIn('tournaments-open')).toEqual([
      'Tournament 2',
      'Tournament 4',
    ])
    expect(namesIn('tournaments-drafts')).toEqual(['Tournament 5'])
    // the latest first
    expect(namesIn('tournaments-done')).toEqual([
      'Tournament 6',
      'Tournament 1',
    ])
    expect(screen.queryByTestId('tournaments-empty')).not.toBeInTheDocument()
  })

  // the sign-up is the one section to act on, a phone would scroll past every running tournament to reach it
  it('should show the sections in the order open, running, drafts, done', async () => {
    mockTournaments()

    await renderPage()

    const order = [
      'tournaments-open',
      'tournaments-running',
      'tournaments-drafts',
      'tournaments-done',
    ]
    const sections = screen
      .getAllByTestId(/^tournaments-(running|open|drafts|done)$/)
      .map((section) => section.dataset.testid)
    expect(sections).toEqual(order)
    expect(
      within(screen.getByTestId('tournaments-running')).getByRole('heading', {
        name: 'pages.tournaments.sections.running',
      }),
    ).toBeInTheDocument()
    expect(
      within(screen.getByTestId('tournaments-open')).getByRole('heading', {
        name: 'pages.tournaments.sections.open',
      }),
    ).toBeInTheDocument()
    expect(
      within(screen.getByTestId('tournaments-drafts')).getByRole('heading', {
        name: 'pages.tournaments.sections.drafts',
      }),
    ).toBeInTheDocument()
    expect(
      within(screen.getByTestId('tournaments-done')).getByRole('heading', {
        name: 'pages.tournaments.sections.done',
      }),
    ).toBeInTheDocument()
  })

  it('should leave out a section without tournaments, the drafts when the API sent none', async () => {
    const $tournaments = mockTournaments()
    $tournaments.apiList.mockResolvedValue([tournaments[2]])

    await renderPage()

    expect(namesIn('tournaments-running')).toEqual(['Tournament 3'])
    expect(screen.queryByTestId('tournaments-open')).not.toBeInTheDocument()
    expect(screen.queryByTestId('tournaments-drafts')).not.toBeInTheDocument()
    expect(screen.queryByTestId('tournaments-done')).not.toBeInTheDocument()
  })

  describe('without tournaments', () => {
    it('should show a hint', async () => {
      const $tournaments = mockTournaments()
      $tournaments.apiList.mockResolvedValue([])

      await renderPage()

      expect(screen.getByTestId('tournaments-empty')).toHaveTextContent(
        'pages.tournaments.noTournaments',
      )
      expect(
        screen.queryByTestId('tournaments-running'),
      ).not.toBeInTheDocument()
    })

    it('should tell an admin how to add the first one', async () => {
      const $tournaments = mockTournaments(true)
      $tournaments.apiList.mockResolvedValue([])

      await renderPage()

      expect(screen.getByTestId('tournaments-empty')).toHaveTextContent(
        'pages.tournaments.noTournamentsHint',
      )
    })

    it('should not tell the others to add one', async () => {
      const $tournaments = mockTournaments()
      $tournaments.apiList.mockResolvedValue([])

      await renderPage()

      expect(screen.getByTestId('tournaments-empty')).not.toHaveTextContent(
        'pages.tournaments.noTournamentsHint',
      )
    })

    it('should show the hint when the list could not be loaded', async () => {
      const $tournaments = mockTournaments()
      $tournaments.apiList.mockResolvedValue(null)

      await renderPage()

      expect(screen.getByTestId('tournaments-empty')).toBeInTheDocument()
    })
  })

  describe('keeping up to date', () => {
    it('should reload the tournaments on a live update', async () => {
      const $tournaments = mockTournaments()
      await renderPage()
      $tournaments.apiList.mockResolvedValue([tournaments[1]])

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect($tournaments.apiList).toHaveBeenCalledTimes(2)
      expect(namesIn('tournaments-open')).toEqual(['Tournament 2'])
      expect(
        screen.queryByTestId('tournaments-running'),
      ).not.toBeInTheDocument()
    })

    it('should keep the tournaments when reloading fails', async () => {
      const $tournaments = mockTournaments()
      await renderPage()
      $tournaments.apiList.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect(namesIn('tournaments-running')).toEqual([
        'Tournament 7',
        'Tournament 3',
      ])
    })

    it.each([
      ['logs in', null, 5],
      ['logs out', 5, null],
    ])(
      'should reload the tournaments when the user %s',
      async (_name, userIdBefore, userIdAfter) => {
        const { user } = useUser()
        user.value.userId = userIdBefore
        const $tournaments = mockTournaments()
        await renderPage()

        user.value.userId = userIdAfter
        await flushPromises()

        expect($tournaments.apiList).toHaveBeenCalledTimes(2)
      },
    )
  })

  describe('adding', () => {
    it('should not offer to add a tournament without permission', async () => {
      mockTournaments()

      await renderPage()

      expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
      expect(screen.queryByTestId('dialog-tournament')).not.toBeInTheDocument()
    })

    it('should open the dialog and reload once a tournament is added', async () => {
      const $tournaments = mockTournaments(true)
      await renderPage()
      expect(screen.queryByTestId('dialog-tournament')).not.toBeInTheDocument()

      await userEvent.click(screen.getByTestId('dialog-open-add'))
      await userEvent.click(screen.getByRole('button', { name: 'dialog save' }))

      expect($tournaments.apiList).toHaveBeenCalledTimes(2)
    })
  })

  describe('the templates', () => {
    it('should list the templates for those who may', async () => {
      const $tournaments = mockTournaments(false, true)

      await renderPage()

      expect($tournaments.apiTemplateList).toHaveBeenCalledOnce()
      expect(screen.getByTestId('tournament-template')).toHaveTextContent(
        'Finals',
      )
    })

    it('should not load the templates without permission', async () => {
      const $tournaments = mockTournaments()

      await renderPage()

      expect($tournaments.apiTemplateList).not.toHaveBeenCalled()
      expect(
        screen.queryByTestId('tournament-templates'),
      ).not.toBeInTheDocument()
    })

    it('should reload the templates once one is deleted', async () => {
      const $tournaments = mockTournaments(false, true)
      await renderPage()

      await userEvent.click(screen.getByTestId('tournament-template-delete'))
      await userEvent.click(
        await screen.findByRole('button', {
          name: 'pages.tournaments.templates.deleteDialog.confirm',
        }),
      )
      await flushPromises()

      expect($tournaments.apiTemplateList).toHaveBeenCalledTimes(2)
    })
  })
})
