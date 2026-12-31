// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import type { ListGamesPayloadSchema } from '@repo/shared/src/api/admin/games/listGames.schema'
import type { TournamentTemplate } from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { toServedTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import type useTournaments from '~/composables/pages/gaming/useTournaments'
import useSettings from '~/composables/useSettings'
import DialogTournament from './DialogTournament.vue'

const { apiCreate, apiUpdate, apiTemplateList, apiListGames } = vi.hoisted(
  () => ({
    apiCreate: vi.fn<ReturnType<typeof useTournaments>['apiCreate']>(),
    apiUpdate: vi.fn<ReturnType<typeof useTournaments>['apiUpdate']>(),
    apiTemplateList:
      vi.fn<ReturnType<typeof useTournaments>['apiTemplateList']>(),
    apiListGames: vi.fn(),
  }),
)
vi.mock('~/composables/pages/gaming/useTournaments', () => ({
  default: () => ({
    apiCreate,
    apiUpdate,
    apiTemplateList,
    isAllowedToListTemplates: ref(true),
  }),
}))
vi.mock('~/composables/admin/useGames', () => ({
  default: () => ({ apiList: apiListGames }),
}))

type Tournament = TournamentDetails['tournament']

// Wall clocks of the party's zone, Europe/Berlin (UTC+1 in November), which the start field shows and reads whatever
// zone the machine running the spec is set to (try `TZ=America/New_York`)
const berlin = (wallClock: string) => new Date(`${wallClock}+01:00`)
const now = berlin('2019-11-22T14:00:00')
const isoDate = (wallClock: string) => berlin(wallClock).toISOString()

const games: ListGamesPayloadSchema = [
  { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: 'cs2' },
  { name: 'Quake 3', gamedigId: 'q3a', etiId: null },
]

const tournament: Tournament = {
  id: 7,
  name: 'CS2 Cup',
  gameName: 'Counter-Strike 2',
  gameEtiId: 'cs2',
  mode: TournamentMode.SINGLE_ELIMINATION,
  status: TournamentStatus.DRAFT,
  teamSize: 5,
  minTeamSize: 4,
  maxTeams: 16,
  startsAt: isoDate('2019-11-22T18:00:00'),
  description: 'Best of three',
  rules: '# Rules',
  // with every default filled in, as the details come
  settings: {
    matchSize: 2,
    advancePerMatch: 1,
    thirdPlaceMatch: true,
    bestOf: 3,
    groupCount: 2,
    advancePerGroup: 2,
    pointsWin: 3,
    pointsDraw: 1,
    pointsLoss: 0,
    rounds: 3,
    pointsPerRank: [10, 8, 6, 5, 4, 3, 2, 1],
    topCut: 0,
  },
  createdAt: isoDate('2019-11-20T12:00:00'),
}

// The tournament as the form was filled with it, which the edit sends along
const loaded = {
  name: 'CS2 Cup',
  gameName: 'Counter-Strike 2',
  mode: TournamentMode.SINGLE_ELIMINATION,
  startsAt: tournament.startsAt,
  teamSize: 5,
  minTeamSize: 4,
  maxTeams: 16,
  description: 'Best of three',
  rules: '# Rules',
  settings: tournament.settings,
}

const template: TournamentTemplate = {
  id: 3,
  name: 'Finals',
  gameName: 'Quake 3',
  mode: TournamentMode.ROUND_ROBIN,
  teamSize: 2,
  minTeamSize: 1,
  maxTeams: 8,
  description: 'Last year',
  rules: '# Rules',
  settings: { bestOf: 5, pointsWin: 5 },
  // two hours after the start of the party
  startOffsetMinutes: 120,
}

const renderDialog = async (data?: Tournament, modelValue = true) => {
  const view = renderComponent(DialogTournament, {
    props: { modelValue, data },
  })
  await flushPromises()
  return view
}

const dialog = 'pages.tournaments.dialog'
const validation = `${dialog}.validation`
const getField = (name: string) => screen.getByLabelText(`${dialog}.${name}`)
const queryField = (name: string) =>
  screen.queryByLabelText(`${dialog}.${name}`)
// the menu of a select is labelled with the select's label as well
const getMode = () => screen.getByRole('combobox', { name: `${dialog}.mode` })
const getGame = () => screen.getByRole('combobox', { name: `${dialog}.game` })

const type = async (name: string, value: string) => {
  const field = getField(name)
  await userEvent.clear(field)
  if (value) {
    await userEvent.type(field, value)
  }
}
// Sets the text in one go, without the empty field in between that clearing and typing pass through
const setValue = async (name: string, value: string) => {
  await fireEvent.update(getField(name), value)
}
const selectMode = async (mode: TournamentMode) => {
  await userEvent.click(getMode())
  await userEvent.click(
    await screen.findByRole('option', {
      name: `pages.tournaments.modes.${mode}`,
    }),
  )
}
const selectGame = async (name: string) => {
  await userEvent.click(getGame())
  await userEvent.click(await screen.findByRole('option', { name }))
}
const submit = async (name = 'form.submit') => {
  await userEvent.click(screen.getByRole('button', { name }))
}
const fillName = async () => {
  await type('name', 'CS2 Cup')
}

// the fields that belong to one mode's settings, in the order of the dialog
const settingFields = [
  'matchSize',
  'advancePerMatch',
  'bestOf',
  'groupCount',
  'advancePerGroup',
  'pointsWin',
  'pointsDraw',
  'pointsLoss',
  'rounds',
  'pointsPerRank',
  'thirdPlaceMatch',
  'topCut',
]

describe('DialogTournament', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    apiCreate.mockReset()
    apiUpdate.mockReset()
    apiTemplateList.mockReset().mockResolvedValue([])
    useSettings().settings.value.config.lanPartyStart = berlin(
      '2019-11-22T16:00:00',
    )
    apiListGames.mockReset().mockResolvedValue(games)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('adding', () => {
    it('should open an empty form for a single elimination starting in an hour', async () => {
      await renderDialog()

      expect(await screen.findByText(`${dialog}.header`)).toBeInTheDocument()
      expect(getField('name')).toHaveValue('')
      expect(getField('startsAt')).toHaveValue('2019-11-22T15:00')
      expect(getField('startsAt')).toHaveAttribute('type', 'datetime-local')
      expect(getField('teamSize')).toHaveValue(1)
      expect(getField('minTeamSize')).toHaveValue(1)
      expect(getField('maxTeams')).toHaveValue(null)
      expect(getField('description')).toHaveValue('')
      expect(getField('rules')).toHaveValue('')
      expect(
        screen.getByText('pages.tournaments.modes.singleElimination'),
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'form.submit' })).toBeVisible()
      expect(
        screen.queryByTestId('tournament-dialog-locked'),
      ).not.toBeInTheDocument()
    })

    it('should describe the chosen mode', async () => {
      await renderDialog()

      expect(
        screen.getByText(
          'pages.tournaments.modeDescriptions.singleElimination',
        ),
      ).toBeInTheDocument()

      await selectMode(TournamentMode.ROUND_ROBIN)

      expect(
        screen.getByText('pages.tournaments.modeDescriptions.roundRobin'),
      ).toBeInTheDocument()
    })

    it('should offer every mode', async () => {
      await renderDialog()

      await userEvent.click(getMode())

      const options = await screen.findAllByRole('option')
      expect(options.map((option) => option.textContent)).toEqual(
        Object.values(TournamentMode).map(
          (mode) => `pages.tournaments.modes.${mode}`,
        ),
      )
    })

    it('should move a default start that passed while the page stayed open', async () => {
      const view = await renderDialog(undefined, false)
      vi.setSystemTime(berlin('2019-11-22T17:30:00'))

      await view.rerender({ modelValue: true })

      expect(getField('startsAt')).toHaveValue('2019-11-22T18:30')
    })

    describe('games', () => {
      it('should load the games once the dialog opens', async () => {
        const view = await renderDialog(undefined, false)

        expect(apiListGames).not.toHaveBeenCalled()

        await view.rerender({ modelValue: true })
        await flushPromises()

        expect(apiListGames).toHaveBeenCalledOnce()
      })

      it('should offer the games', async () => {
        await renderDialog()

        await userEvent.click(getGame())

        const options = await screen.findAllByRole('option')
        expect(options.map((option) => option.textContent)).toEqual([
          'Counter-Strike 2',
          'Quake 3',
        ])
      })
    })

    describe('settings of the mode', () => {
      it.each([
        [
          TournamentMode.SINGLE_ELIMINATION,
          ['matchSize', 'advancePerMatch', 'bestOf', 'thirdPlaceMatch'],
        ],
        [
          TournamentMode.PLACEMENT_ELIMINATION,
          ['matchSize', 'advancePerMatch', 'bestOf'],
        ],
        [TournamentMode.DOUBLE_ELIMINATION, ['bestOf']],
        [
          TournamentMode.GROUPS_PLAYOFFS,
          [
            'groupCount',
            'advancePerGroup',
            'pointsWin',
            'pointsDraw',
            'pointsLoss',
            'bestOf',
            'thirdPlaceMatch',
          ],
        ],
        [
          TournamentMode.FFA_RANK_POINTS,
          ['rounds', 'matchSize', 'pointsPerRank'],
        ],
        [TournamentMode.FFA_SCORE, ['rounds', 'matchSize']],
        [
          TournamentMode.ROUND_ROBIN,
          ['pointsWin', 'pointsDraw', 'pointsLoss', 'bestOf'],
        ],
      ])('should show only the fields of %s', async (mode, shown) => {
        await renderDialog({ ...tournament, mode })

        settingFields.forEach((field) => {
          if (shown.includes(field)) {
            expect(queryField(field), field).toBeInTheDocument()
          } else {
            expect(queryField(field), field).not.toBeInTheDocument()
          }
        })
      })

      it('offers the swiss settings', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()

        await selectMode(TournamentMode.SWISS)

        settingFields.forEach((field) => {
          if (['rounds', 'bestOf', 'topCut'].includes(field)) {
            expect(queryField(field), field).toBeInTheDocument()
          } else {
            expect(queryField(field), field).not.toBeInTheDocument()
          }
        })
        // an empty number of rounds follows the teams, it has no default of its own
        expect(getField('rounds')).toHaveAttribute('placeholder', '')
        expect(screen.getByText(`${dialog}.roundsSwissHint`)).toBeVisible()

        await fillName()
        await type('rounds', '5')
        await userEvent.click(
          screen.getByRole('combobox', { name: `${dialog}.topCut` }),
        )
        await userEvent.click(await screen.findByRole('option', { name: '4' }))
        await submit()

        expect(apiCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            mode: TournamentMode.SWISS,
            settings: { rounds: 5, topCut: 4 },
          }),
        )
      })

      it('should switch to the fields of free-for-all with rank points', async () => {
        await renderDialog()
        expect(queryField('advancePerMatch')).toBeInTheDocument()
        expect(queryField('rounds')).not.toBeInTheDocument()

        await selectMode(TournamentMode.FFA_RANK_POINTS)

        expect(queryField('rounds')).toBeInTheDocument()
        expect(queryField('pointsPerRank')).toBeInTheDocument()
        expect(queryField('advancePerMatch')).not.toBeInTheDocument()
        expect(queryField('thirdPlaceMatch')).not.toBeInTheDocument()
      })

      it('should show the default of a field that is empty', async () => {
        await renderDialog()

        expect(getField('matchSize')).toHaveAttribute('placeholder', '2')
        expect(getField('advancePerMatch')).toHaveAttribute('placeholder', '1')
        expect(getField('bestOf')).toHaveAttribute('placeholder', '1')

        await selectMode(TournamentMode.FFA_RANK_POINTS)

        expect(getField('rounds')).toHaveAttribute('placeholder', '3')
        expect(getField('pointsPerRank')).toHaveAttribute(
          'placeholder',
          '10, 8, 6, 5, 4, 3, 2, 1',
        )
        // an empty match size is not a default of 2 here
        expect(getField('matchSize')).toHaveAttribute('placeholder', '')
      })

      it('should explain that an empty match size of free-for-all means one heat', async () => {
        await renderDialog()

        expect(screen.queryByText(`${dialog}.matchSizeHint`)).toBeNull()

        await selectMode(TournamentMode.FFA_SCORE)

        expect(screen.getByText(`${dialog}.matchSizeHint`)).toBeInTheDocument()
        expect(screen.getByText(`${dialog}.matchSizeHint`)).toBeVisible()
      })

      it('should explain the points per rank', async () => {
        await renderDialog()

        await selectMode(TournamentMode.FFA_RANK_POINTS)

        expect(
          screen.getByText(`${dialog}.pointsPerRankHint`),
        ).toBeInTheDocument()
      })

      it('should drop the settings typed for the mode before', async () => {
        await renderDialog()
        await type('matchSize', '4')
        await type('bestOf', '3')

        await selectMode(TournamentMode.FFA_SCORE)

        expect(getField('matchSize')).toHaveValue(null)

        await selectMode(TournamentMode.SINGLE_ELIMINATION)

        expect(getField('matchSize')).toHaveValue(null)
        expect(getField('bestOf')).toHaveValue(null)
      })

      it('should drop the third place match when the mode changes', async () => {
        await renderDialog()
        await userEvent.click(getField('thirdPlaceMatch'))
        expect(getField('thirdPlaceMatch')).toBeChecked()

        await selectMode(TournamentMode.GROUPS_PLAYOFFS)

        expect(getField('thirdPlaceMatch')).not.toBeChecked()
      })
    })

    describe('third place match', () => {
      it('should offer it for a match size of two and for an empty one', async () => {
        await renderDialog()

        expect(queryField('thirdPlaceMatch')).toBeInTheDocument()

        await type('matchSize', '2')

        expect(queryField('thirdPlaceMatch')).toBeInTheDocument()
      })

      it('should offer it for groups, which always play 1v1', async () => {
        await renderDialog()

        await selectMode(TournamentMode.GROUPS_PLAYOFFS)

        expect(queryField('thirdPlaceMatch')).toBeInTheDocument()
      })

      it('should not offer it for another match size, nor send it', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()
        await fillName()

        await type('matchSize', '4')

        expect(queryField('thirdPlaceMatch')).not.toBeInTheDocument()

        await submit()

        expect(apiCreate).toHaveBeenCalledOnce()
        expect(apiCreate.mock.calls[0][0].settings).toEqual({ matchSize: 4 })
      })

      it('should not send a choice made before the match size changed', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()
        await fillName()
        await userEvent.click(getField('thirdPlaceMatch'))

        await type('matchSize', '4')
        await submit()

        expect(apiCreate.mock.calls[0][0].settings).toEqual({ matchSize: 4 })
      })

      it('should not bring back a choice when the match size is two again', async () => {
        await renderDialog()
        await userEvent.click(getField('thirdPlaceMatch'))
        expect(getField('thirdPlaceMatch')).toBeChecked()

        await type('matchSize', '4')
        await type('matchSize', '2')

        expect(getField('thirdPlaceMatch')).not.toBeChecked()
      })

      it('should not offer it for a tournament with another match size', async () => {
        await renderDialog({
          ...tournament,
          settings: {
            ...tournament.settings,
            matchSize: 4,
            thirdPlaceMatch: false,
          },
        })

        expect(queryField('matchSize')).toHaveValue(4)
        expect(queryField('thirdPlaceMatch')).not.toBeInTheDocument()
      })
    })

    describe('saving', () => {
      it('should create the tournament with trimmed texts, emit it and close', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        const view = await renderDialog()

        await type('name', ' CS2 Cup ')
        await selectGame('Counter-Strike 2')
        await fireEvent.update(getField('startsAt'), '2019-11-22T18:30')
        await type('teamSize', '5')
        await type('minTeamSize', '4')
        await type('maxTeams', '16')
        await type('description', 'Best of three ')
        await type('rules', '# Rules ')
        await submit()

        expect(apiCreate).toHaveBeenCalledOnce()
        expect(apiCreate).toHaveBeenCalledWith({
          name: 'CS2 Cup',
          gameName: 'Counter-Strike 2',
          mode: TournamentMode.SINGLE_ELIMINATION,
          startsAt: isoDate('2019-11-22T18:30:00'),
          teamSize: 5,
          minTeamSize: 4,
          maxTeams: 16,
          description: 'Best of three',
          rules: '# Rules',
          settings: {},
        })
        expect(view.emitted('save')).toEqual([[{ id: 8 }]])
        expect(view.emitted('update:modelValue')).toEqual([[false]])
        expect(getField('name')).toHaveValue('')
      })

      it('should create a tournament without a game and without a limit of teams', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()

        await fillName()
        await submit()

        expect(apiCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            gameName: null,
            maxTeams: null,
            teamSize: 1,
            minTeamSize: 1,
          }),
        )
      })

      it('should send only the settings that are set, and only those of the mode', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()

        await fillName()
        await type('matchSize', '4')
        await type('advancePerMatch', '2')
        await type('bestOf', '3')
        await submit()

        expect(apiCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            mode: TournamentMode.SINGLE_ELIMINATION,
            settings: { matchSize: 4, advancePerMatch: 2, bestOf: 3 },
          }),
        )
      })

      it('should create a single elimination with a third place match', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()

        await fillName()
        await userEvent.click(getField('thirdPlaceMatch'))
        await submit()

        expect(apiCreate).toHaveBeenCalledWith(
          expect.objectContaining({ settings: { thirdPlaceMatch: true } }),
        )
      })

      it('should create a group stage with its settings', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()

        await fillName()
        await selectMode(TournamentMode.GROUPS_PLAYOFFS)
        await type('groupCount', '4')
        await type('advancePerGroup', '1')
        await type('pointsWin', '2')
        await type('pointsDraw', '0')
        await userEvent.click(getField('thirdPlaceMatch'))
        await submit()

        expect(apiCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            mode: TournamentMode.GROUPS_PLAYOFFS,
            settings: {
              groupCount: 4,
              advancePerGroup: 1,
              pointsWin: 2,
              pointsDraw: 0,
              thirdPlaceMatch: true,
            },
          }),
        )
      })

      it('should create a free-for-all with an empty match size as null', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()

        await fillName()
        await selectMode(TournamentMode.FFA_RANK_POINTS)
        await submit()

        expect(apiCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            mode: TournamentMode.FFA_RANK_POINTS,
            settings: { matchSize: null },
          }),
        )
      })

      it('should create a free-for-all with the points per rank as numbers', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()

        await fillName()
        await selectMode(TournamentMode.FFA_RANK_POINTS)
        await type('rounds', '5')
        await type('matchSize', '4')
        await type('pointsPerRank', '5, 3,1')
        await submit()

        expect(apiCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            settings: {
              rounds: 5,
              matchSize: 4,
              pointsPerRank: [5, 3, 1],
            },
          }),
        )
      })

      it('should create a round robin with the points and the best of', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()

        await fillName()
        await selectMode(TournamentMode.ROUND_ROBIN)
        await type('pointsLoss', '1')
        await type('bestOf', '2')
        await submit()

        expect(apiCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            mode: TournamentMode.ROUND_ROBIN,
            settings: { pointsLoss: 1, bestOf: 2 },
          }),
        )
      })

      it('should stay open when creating fails', async () => {
        apiCreate.mockResolvedValue(null)
        const view = await renderDialog()

        await fillName()
        await submit()

        expect(apiCreate).toHaveBeenCalledOnce()
        expect(view.emitted('save')).toBeUndefined()
        expect(view.emitted('update:modelValue')).toBeUndefined()
        expect(getField('name')).toHaveValue('CS2 Cup')
      })
    })

    describe('validation', () => {
      it('should require a name, spaces alone do not count', async () => {
        await renderDialog()
        await type('name', '   ')

        await submit()

        expect(
          await screen.findAllByText('form.validation.required'),
        ).toHaveLength(1)
        expect(apiCreate).not.toHaveBeenCalled()
      })

      it('should require a start', async () => {
        await renderDialog()
        await fillName()
        await fireEvent.update(getField('startsAt'), '')

        await submit()

        expect(
          await screen.findByText('form.validation.required'),
        ).toBeInTheDocument()
        expect(apiCreate).not.toHaveBeenCalled()
      })

      it.each([
        ['teamSize', '0'],
        ['teamSize', '17'],
        ['teamSize', ''],
        ['minTeamSize', '0'],
        ['maxTeams', '1'],
        ['maxTeams', '257'],
        ['bestOf', '10'],
        ['bestOf', '0'],
        ['matchSize', '1'],
        ['matchSize', '65'],
      ])('should refuse %s %s', async (field, value) => {
        await renderDialog()
        await fillName()
        await type(field, value)

        await submit()

        expect(
          await screen.findByText(
            value === '' ? 'form.validation.required' : `${validation}.range`,
          ),
        ).toBeInTheDocument()
        expect(apiCreate).not.toHaveBeenCalled()
      })

      it('should refuse a minimum above the size of a team', async () => {
        await renderDialog()
        await fillName()
        await type('teamSize', '3')
        await type('minTeamSize', '4')

        await submit()

        expect(
          await screen.findByText(`${validation}.minTeamSize`),
        ).toBeInTheDocument()
        expect(apiCreate).not.toHaveBeenCalled()
      })

      it('should accept a minimum as high as the size of a team', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()
        await fillName()
        await type('teamSize', '3')
        await type('minTeamSize', '3')

        await submit()

        expect(apiCreate).toHaveBeenCalledOnce()
      })

      it('should refuse more teams advancing from a match of four than the match allows', async () => {
        await renderDialog()
        await fillName()
        await type('matchSize', '4')
        await type('advancePerMatch', '3')

        await submit()

        expect(
          await screen.findByText(`${validation}.advanceInvalid`),
        ).toBeInTheDocument()
        expect(apiCreate).not.toHaveBeenCalled()
      })

      it('should refuse advancing teams that do not divide the match', async () => {
        await renderDialog()
        await fillName()
        await type('matchSize', '6')
        await type('advancePerMatch', '4')

        await submit()

        expect(
          await screen.findByText(`${validation}.advanceInvalid`),
        ).toBeInTheDocument()
        expect(apiCreate).not.toHaveBeenCalled()
      })

      it('should refuse advancing teams in a match of two', async () => {
        await renderDialog()
        await fillName()
        await type('advancePerMatch', '2')

        await submit()

        expect(
          await screen.findByText(`${validation}.advanceInvalid`),
        ).toBeInTheDocument()
        expect(apiCreate).not.toHaveBeenCalled()
      })

      it('should accept two of a match of four advancing', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()
        await fillName()
        await type('matchSize', '4')
        await type('advancePerMatch', '2')

        await submit()

        expect(apiCreate).toHaveBeenCalledOnce()
      })

      it('should not offer a third place match for placement matches', async () => {
        await renderDialog()

        await selectMode(TournamentMode.PLACEMENT_ELIMINATION)

        expect(queryField('thirdPlaceMatch')).not.toBeInTheDocument()
      })

      it('should refuse groups of which fewer than two teams advance', async () => {
        await renderDialog()
        await fillName()
        await selectMode(TournamentMode.GROUPS_PLAYOFFS)
        await type('groupCount', '1')
        await type('advancePerGroup', '1')

        await submit()

        expect(
          await screen.findByText(`${validation}.groupsInvalid`),
        ).toBeInTheDocument()
        expect(apiCreate).not.toHaveBeenCalled()
      })

      it('should accept a single group of which two advance', async () => {
        apiCreate.mockResolvedValue({ id: 8 })
        await renderDialog()
        await fillName()
        await selectMode(TournamentMode.GROUPS_PLAYOFFS)
        await type('groupCount', '1')
        await type('advancePerGroup', '2')

        await submit()

        expect(apiCreate).toHaveBeenCalledOnce()
      })

      it.each(['a, b', '10, , 5', '1001', '1.5'])(
        'should refuse the points per rank "%s"',
        async (points) => {
          await renderDialog()
          await fillName()
          await selectMode(TournamentMode.FFA_RANK_POINTS)
          await type('pointsPerRank', points)

          await submit()

          expect(
            await screen.findByText(`${validation}.pointsPerRankInvalid`),
          ).toBeInTheDocument()
          expect(apiCreate).not.toHaveBeenCalled()
        },
      )

      it('should refuse a match size of one in free-for-all', async () => {
        await renderDialog()
        await fillName()
        await selectMode(TournamentMode.FFA_SCORE)
        await type('matchSize', '1')

        await submit()

        expect(
          await screen.findByText(`${validation}.range`),
        ).toBeInTheDocument()
        expect(apiCreate).not.toHaveBeenCalled()
      })

      describe('of fields that depend on each other', () => {
        const advanceInvalid = `${validation}.advanceInvalid`
        const groupsInvalid = `${validation}.groupsInvalid`
        const minTeamSizeInvalid = `${validation}.minTeamSize`

        it.each(['0', '1', '65'])(
          'should flag the match size %s and not the advancing teams',
          async (matchSize) => {
            await renderDialog()
            await fillName()
            await type('matchSize', matchSize)

            await submit()

            expect(
              await screen.findByText(`${validation}.range`),
            ).toBeInTheDocument()
            expect(screen.queryByText(advanceInvalid)).not.toBeInTheDocument()
            expect(apiCreate).not.toHaveBeenCalled()
          },
        )

        it('should flag a group count of 0 and not the advancing teams', async () => {
          await renderDialog()
          await fillName()
          await selectMode(TournamentMode.GROUPS_PLAYOFFS)
          await type('groupCount', '0')

          await submit()

          expect(
            await screen.findByText(`${validation}.range`),
          ).toBeInTheDocument()
          expect(screen.queryByText(groupsInvalid)).not.toBeInTheDocument()
          expect(apiCreate).not.toHaveBeenCalled()
        })

        it('should flag a team size out of range and not the minimum', async () => {
          await renderDialog()
          await fillName()
          await type('teamSize', '0')

          await submit()

          expect(
            await screen.findByText(`${validation}.range`),
          ).toBeInTheDocument()
          expect(screen.queryByText(minTeamSizeInvalid)).not.toBeInTheDocument()
          expect(apiCreate).not.toHaveBeenCalled()
        })

        it('should clear the message of the advancing teams once the match size fits', async () => {
          await renderDialog()
          await type('matchSize', '4')
          await type('advancePerMatch', '3')
          expect(await screen.findByText(advanceInvalid)).toBeInTheDocument()

          await setValue('matchSize', '6')

          await waitFor(() => {
            expect(screen.queryByText(advanceInvalid)).not.toBeInTheDocument()
          })
        })

        it('should flag the advancing teams once a new match size does not fit them', async () => {
          await renderDialog()
          await type('matchSize', '4')
          await type('advancePerMatch', '2')
          expect(screen.queryByText(advanceInvalid)).not.toBeInTheDocument()

          await setValue('matchSize', '3')

          expect(await screen.findByText(advanceInvalid)).toBeInTheDocument()
        })

        it('should clear the message of the advancing teams of a group once the group count fits', async () => {
          await renderDialog()
          await selectMode(TournamentMode.GROUPS_PLAYOFFS)
          await type('groupCount', '1')
          await type('advancePerGroup', '1')
          expect(await screen.findByText(groupsInvalid)).toBeInTheDocument()

          await setValue('groupCount', '2')

          await waitFor(() => {
            expect(screen.queryByText(groupsInvalid)).not.toBeInTheDocument()
          })
        })

        it('should clear the message of the minimum once the team size fits', async () => {
          await renderDialog()
          await type('teamSize', '3')
          await type('minTeamSize', '4')
          expect(
            await screen.findByText(minTeamSizeInvalid),
          ).toBeInTheDocument()

          await setValue('teamSize', '5')

          await waitFor(() => {
            expect(
              screen.queryByText(minTeamSizeInvalid),
            ).not.toBeInTheDocument()
          })
        })

        it('should flag the minimum once a new team size is below it', async () => {
          await renderDialog()
          await type('teamSize', '5')
          await type('minTeamSize', '4')
          expect(screen.queryByText(minTeamSizeInvalid)).not.toBeInTheDocument()

          await setValue('teamSize', '3')

          expect(
            await screen.findByText(minTeamSizeInvalid),
          ).toBeInTheDocument()
        })
      })

      describe('bypassed', () => {
        // Hands on the save of the form without the validation of its fields in between
        const DialogEditAddWithoutValidation = defineComponent({
          emits: ['save', 'edit'],
          setup:
            (_, { slots, emit }) =>
            () =>
              h('div', [
                slots.default?.(),
                h(
                  'button',
                  {
                    onClick: () => {
                      emit('save')
                    },
                  },
                  'save without validation',
                ),
                h(
                  'button',
                  {
                    onClick: () => {
                      emit('edit')
                    },
                  },
                  'edit without validation',
                ),
              ]),
        })

        const renderWithoutValidation = async (data?: Tournament) => {
          const view = renderComponent(DialogTournament, {
            props: { modelValue: true, data },
            global: {
              stubs: { DialogEditAdd: DialogEditAddWithoutValidation },
            },
          })
          await flushPromises()
          return view
        }

        it('should not create a tournament when a setting is no number', async () => {
          const view = await renderWithoutValidation()
          await fillName()
          await selectMode(TournamentMode.FFA_RANK_POINTS)
          await type('pointsPerRank', 'a, b')

          await userEvent.click(
            screen.getByRole('button', { name: 'save without validation' }),
          )

          expect(apiCreate).not.toHaveBeenCalled()
          expect(view.emitted('save')).toBeUndefined()
          expect(view.emitted('update:modelValue')).toBeUndefined()
        })

        it('should not update a tournament when a setting is no number', async () => {
          const view = await renderWithoutValidation({
            ...tournament,
            mode: TournamentMode.FFA_RANK_POINTS,
          })
          await type('pointsPerRank', 'a, b')

          await userEvent.click(
            screen.getByRole('button', { name: 'edit without validation' }),
          )

          expect(apiUpdate).not.toHaveBeenCalled()
          expect(view.emitted('edit')).toBeUndefined()
        })
      })
    })
  })

  describe('templates', () => {
    const getTemplate = () =>
      screen.getByRole('combobox', { name: `${dialog}.template` })
    const selectTemplate = async (name = template.name) => {
      await userEvent.click(getTemplate())
      await userEvent.click(await screen.findByRole('option', { name }))
    }

    it('should fill the form from a template', async () => {
      apiTemplateList.mockResolvedValue([template])
      await renderDialog()

      await selectTemplate()

      expect(getField('name')).toHaveValue('Finals')
      expect(getField('teamSize')).toHaveValue(2)
      expect(getField('minTeamSize')).toHaveValue(1)
      expect(getField('maxTeams')).toHaveValue(8)
      expect(getField('description')).toHaveValue('Last year')
      expect(getField('rules')).toHaveValue('# Rules')
      expect(getField('bestOf')).toHaveValue(5)
      expect(getField('pointsWin')).toHaveValue(5)
      expect(
        screen.getByText('pages.tournaments.modes.roundRobin'),
      ).toBeInTheDocument()
      expect(screen.getByText('Quake 3')).toBeInTheDocument()
    })

    it('should prefill the start from the offset', async () => {
      apiTemplateList.mockResolvedValue([template])
      await renderDialog()

      await selectTemplate()

      expect(getField('startsAt')).toHaveValue('2019-11-22T18:00')
    })

    it('should leave the start empty without a party start', async () => {
      useSettings().settings.value.config.lanPartyStart = new Date(NaN)
      apiTemplateList.mockResolvedValue([template])
      await renderDialog()

      await selectTemplate()

      expect(getField('startsAt')).toHaveValue('')
    })

    it('should leave the start empty for a template without an offset', async () => {
      apiTemplateList.mockResolvedValue([
        { ...template, startOffsetMinutes: null },
      ])
      await renderDialog()

      await selectTemplate()

      expect(getField('startsAt')).toHaveValue('')
    })

    it("should ask for a game when the template's game was removed", async () => {
      apiTemplateList.mockResolvedValue([{ ...template, gameName: null }])
      await renderDialog()
      await selectTemplate()

      expect(
        screen.getByText(`${dialog}.templateGameMissing`),
      ).toBeInTheDocument()

      await submit()

      expect(
        await screen.findByText('form.validation.gameRequired'),
      ).toBeInTheDocument()
      expect(apiCreate).not.toHaveBeenCalled()
    })

    it('should not offer templates without any', async () => {
      await renderDialog()

      expect(
        screen.queryByRole('combobox', { name: `${dialog}.template` }),
      ).not.toBeInTheDocument()
    })

    it('should not offer templates when editing', async () => {
      apiTemplateList.mockResolvedValue([template])
      await renderDialog(tournament)

      expect(apiTemplateList).not.toHaveBeenCalled()
      expect(
        screen.queryByRole('combobox', { name: `${dialog}.template` }),
      ).not.toBeInTheDocument()
    })
  })

  describe('editing', () => {
    it('should fill the form with the tournament', async () => {
      await renderDialog(tournament)

      expect(
        await screen.findByText(`${dialog}.editHeader`),
      ).toBeInTheDocument()
      expect(getField('name')).toHaveValue('CS2 Cup')
      expect(screen.getByText('Counter-Strike 2')).toBeInTheDocument()
      expect(getField('startsAt')).toHaveValue('2019-11-22T18:00')
      expect(
        screen.getByText('pages.tournaments.modes.singleElimination'),
      ).toBeInTheDocument()
      expect(getField('teamSize')).toHaveValue(5)
      expect(getField('minTeamSize')).toHaveValue(4)
      expect(getField('maxTeams')).toHaveValue(16)
      expect(getField('description')).toHaveValue('Best of three')
      expect(getField('rules')).toHaveValue('# Rules')
      expect(getField('matchSize')).toHaveValue(2)
      expect(getField('advancePerMatch')).toHaveValue(1)
      expect(getField('bestOf')).toHaveValue(3)
      expect(getField('thirdPlaceMatch')).toBeChecked()
      expect(screen.getByRole('button', { name: 'form.edit' })).toBeVisible()
    })

    it('should fill a tournament without a game, a limit and a match size', async () => {
      await renderDialog({
        ...tournament,
        gameName: null,
        gameEtiId: null,
        maxTeams: null,
        mode: TournamentMode.FFA_RANK_POINTS,
        settings: { ...tournament.settings, matchSize: null },
      })

      expect(getGame()).toHaveValue('')
      expect(getField('maxTeams')).toHaveValue(null)
      expect(getField('matchSize')).toHaveValue(null)
      expect(getField('pointsPerRank')).toHaveValue('10, 8, 6, 5, 4, 3, 2, 1')
    })

    it('should update the tournament, emit it and close', async () => {
      apiUpdate.mockResolvedValue('saved')
      const view = await renderDialog(tournament)
      await screen.findByText(`${dialog}.editHeader`)

      await type('name', 'CS2 Masters')
      await type('maxTeams', '')
      await type('bestOf', '5')
      await submit('form.edit')

      expect(apiUpdate).toHaveBeenCalledOnce()
      expect(apiUpdate).toHaveBeenCalledWith(7, {
        name: 'CS2 Masters',
        gameName: 'Counter-Strike 2',
        mode: TournamentMode.SINGLE_ELIMINATION,
        startsAt: tournament.startsAt,
        teamSize: 5,
        minTeamSize: 4,
        maxTeams: null,
        description: 'Best of three',
        rules: '# Rules',
        settings: {
          matchSize: 2,
          advancePerMatch: 1,
          bestOf: 5,
          thirdPlaceMatch: true,
        },
        loaded,
      })
      expect(apiCreate).not.toHaveBeenCalled()
      expect(view.emitted('edit')).toEqual([[{ id: 7 }]])
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should edit a Swiss tournament whose rounds follow its teams without sending rounds', async () => {
      apiUpdate.mockResolvedValue('saved')
      const swiss = {
        ...tournament,
        mode: TournamentMode.SWISS,
        settings: toServedTournamentSettings(TournamentMode.SWISS, {}),
      }
      await renderDialog(swiss)
      await screen.findByText(`${dialog}.editHeader`)

      expect(getField('rounds')).toHaveValue(null)
      await type('name', 'Swiss Cup')
      await submit('form.edit')

      expect(apiUpdate).toHaveBeenCalledOnce()
      const [, body] = apiUpdate.mock.calls[0]
      expect(body.name).toBe('Swiss Cup')
      expect(body.settings).not.toHaveProperty('rounds')
      expect(body.loaded).toEqual({
        ...loaded,
        mode: TournamentMode.SWISS,
        settings: swiss.settings,
      })
      expect(body.loaded.settings).not.toHaveProperty('rounds')
    })

    it('should remove the game of a tournament when it is cleared', async () => {
      apiUpdate.mockResolvedValue('saved')
      await renderDialog(tournament)
      await screen.findByText(`${dialog}.editHeader`)

      await userEvent.click(screen.getByRole('button', { name: /clear/i }))
      await submit('form.edit')

      expect(apiUpdate).toHaveBeenCalledWith(
        7,
        expect.objectContaining({ gameName: null }),
      )
    })

    it('should send the tournament the form was filled with, not the one of a refresh while it is open', async () => {
      apiUpdate.mockResolvedValue('saved')
      const view = await renderDialog(tournament)
      await screen.findByText(`${dialog}.editHeader`)

      await view.rerender({ data: { ...tournament, name: 'Renamed Cup' } })
      await submit('form.edit')

      expect(apiUpdate).toHaveBeenCalledWith(
        7,
        expect.objectContaining({ name: 'CS2 Cup', loaded }),
      )
    })

    it('should close when another edit changed the tournament meanwhile', async () => {
      apiUpdate.mockResolvedValue('tournamentChanged')
      const view = await renderDialog(tournament)
      await screen.findByText(`${dialog}.editHeader`)

      await submit('form.edit')

      expect(view.emitted('edit')).toEqual([[{ id: 7 }]])
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should keep the dialog open when updating fails', async () => {
      apiUpdate.mockResolvedValue('failed')
      const view = await renderDialog(tournament)
      await screen.findByText(`${dialog}.editHeader`)

      await submit('form.edit')

      expect(view.emitted('edit')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
    })

    it('should show the tournament again when the dialog is opened again', async () => {
      const view = await renderDialog(tournament)
      await type('name', 'Something else')
      await view.rerender({ modelValue: false })

      await view.rerender({ modelValue: true })

      expect(getField('name')).toHaveValue('CS2 Cup')
    })

    it('should show a tournament that changed while the dialog was closed', async () => {
      const view = await renderDialog(tournament, false)

      await view.rerender({ data: { ...tournament, name: 'CS2 Masters' } })
      await view.rerender({ modelValue: true })

      expect(getField('name')).toHaveValue('CS2 Masters')
    })

    it('should keep what was typed when the tournament refreshes while the dialog is open', async () => {
      const view = await renderDialog(tournament)
      await type('name', 'CS2 Masters')

      await view.rerender({
        data: { ...tournament, description: 'Moved to the main hall' },
      })

      expect(getField('name')).toHaveValue('CS2 Masters')
      expect(getField('description')).toHaveValue('Best of three')
    })

    describe.each([TournamentStatus.RUNNING, TournamentStatus.DONE])(
      'a %s tournament',
      (status) => {
        const started = { ...tournament, status }

        it('should lock the mode, the settings and the team sizes and say why', async () => {
          await renderDialog(started)

          expect(getMode()).toBeDisabled()
          expect(getField('teamSize')).toBeDisabled()
          expect(getField('minTeamSize')).toBeDisabled()
          expect(getField('matchSize')).toBeDisabled()
          expect(getField('advancePerMatch')).toBeDisabled()
          expect(getField('bestOf')).toBeDisabled()
          expect(getField('thirdPlaceMatch')).toBeDisabled()
          expect(
            screen.getByTestId('tournament-dialog-locked'),
          ).toHaveTextContent(`${dialog}.settingsLocked`)
        })

        it('should lock the settings of every mode', async () => {
          await renderDialog({
            ...started,
            mode: TournamentMode.FFA_RANK_POINTS,
          })

          expect(getField('rounds')).toBeDisabled()
          expect(getField('matchSize')).toBeDisabled()
          expect(getField('pointsPerRank')).toBeDisabled()
        })

        it('should keep the rest open', async () => {
          await renderDialog(started)

          expect(getField('name')).toBeEnabled()
          expect(getGame()).toBeEnabled()
          expect(getField('startsAt')).toBeEnabled()
          expect(getField('maxTeams')).toBeEnabled()
          expect(getField('description')).toBeEnabled()
          expect(getField('rules')).toBeEnabled()
        })

        it('should send the mode, settings and team sizes as they are', async () => {
          apiUpdate.mockResolvedValue('saved')
          await renderDialog(started)

          await type('description', 'Moved to the main hall')
          await submit('form.edit')

          expect(apiUpdate).toHaveBeenCalledWith(7, {
            name: 'CS2 Cup',
            gameName: 'Counter-Strike 2',
            mode: TournamentMode.SINGLE_ELIMINATION,
            startsAt: tournament.startsAt,
            teamSize: 5,
            minTeamSize: 4,
            maxTeams: 16,
            description: 'Moved to the main hall',
            rules: '# Rules',
            settings: {
              matchSize: 2,
              advancePerMatch: 1,
              bestOf: 3,
              thirdPlaceMatch: true,
            },
            loaded,
          })
        })
      },
    )

    it.each([
      TournamentStatus.DRAFT,
      TournamentStatus.REGISTRATION,
      TournamentStatus.CHECK_IN,
    ])('should leave a %s tournament open for changes', async (status) => {
      await renderDialog({ ...tournament, status })

      expect(getMode()).toBeEnabled()
      expect(getField('teamSize')).toBeEnabled()
      expect(getField('minTeamSize')).toBeEnabled()
      expect(getField('matchSize')).toBeEnabled()
      expect(getField('bestOf')).toBeEnabled()
      expect(
        screen.queryByTestId('tournament-dialog-locked'),
      ).not.toBeInTheDocument()
    })

    it('should still check the settings of a tournament that is not locked', async () => {
      await renderDialog(tournament)
      await screen.findByText(`${dialog}.editHeader`)

      await type('matchSize', '4')
      await type('advancePerMatch', '3')
      await submit('form.edit')

      await waitFor(() => {
        expect(
          screen.getByText(`${validation}.advanceInvalid`),
        ).toBeInTheDocument()
      })
      expect(apiUpdate).not.toHaveBeenCalled()
    })
  })
})
