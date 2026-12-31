// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { type TournamentDetailsTeam } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import { createTeam } from '~~/tests/utils/tournamentDetails'
import DialogTournamentSeeds from './DialogTournamentSeeds.vue'

const { apiSetSeeds } = vi.hoisted(() => ({
  apiSetSeeds: vi.fn(),
}))
vi.mock('~/composables/pages/gaming/useTournaments', () => ({
  default: () => ({ apiSetSeeds }),
}))

const texts = 'pages.tournaments.admin'

// The ids are not in the order of the seeds, Delta has none yet
const teams = [
  createTeam(1, { name: 'Zeta', seed: 2 }),
  createTeam(2, { name: 'Beta' }),
  createTeam(3, { name: 'Alpha', seed: 1 }),
  createTeam(4, { name: 'Delta' }),
]

const renderDialog = (
  shownTeams: TournamentDetailsTeam[] = teams,
  modelValue = true,
) => {
  return renderComponent(DialogTournamentSeeds, {
    props: { modelValue, tournamentId: 7, teams: shownTeams },
  })
}

const rows = () => screen.getAllByTestId('seed-row')
const names = () =>
  rows().map((row) => within(row).getByTestId('seed-name').textContent?.trim())
const save = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
}

describe('DialogTournamentSeeds', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should list the seeded teams in the order of their seeds, then the others by name', async () => {
    renderDialog()

    expect(await screen.findByText(`${texts}.seeds`)).toBeInTheDocument()
    expect(screen.getByText(`${texts}.seedsHint`)).toBeInTheDocument()
    expect(names()).toEqual(['Alpha', 'Zeta', 'Beta', 'Delta'])
    expect(
      rows().map((row) => within(row).getByTestId('seed-position').textContent),
    ).toEqual(['1', '2', '3', '4'])
  })

  it('should move a team up and save the new order', async () => {
    apiSetSeeds.mockResolvedValue(true)
    const view = renderDialog()
    await screen.findByText(`${texts}.seeds`)

    await userEvent.click(
      within(rows()[2]).getByRole('button', { name: `${texts}.moveUp` }),
    )
    expect(names()).toEqual(['Alpha', 'Beta', 'Zeta', 'Delta'])
    await save()

    expect(apiSetSeeds).toHaveBeenCalledExactlyOnceWith(7, [3, 2, 1, 4])
    expect(view.emitted('save')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should move a team down', async () => {
    apiSetSeeds.mockResolvedValue(true)
    renderDialog()
    await screen.findByText(`${texts}.seeds`)

    await userEvent.click(
      within(rows()[0]).getByRole('button', { name: `${texts}.moveDown` }),
    )
    await save()

    expect(names()).toEqual(['Zeta', 'Alpha', 'Beta', 'Delta'])
    expect(apiSetSeeds).toHaveBeenCalledExactlyOnceWith(7, [1, 3, 2, 4])
  })

  it('should not move the first team up or the last one down', async () => {
    renderDialog()
    await screen.findByText(`${texts}.seeds`)

    expect(
      within(rows()[0]).getByRole('button', { name: `${texts}.moveUp` }),
    ).toBeDisabled()
    expect(
      within(rows()[0]).getByRole('button', { name: `${texts}.moveDown` }),
    ).toBeEnabled()
    expect(
      within(rows()[3]).getByRole('button', { name: `${texts}.moveDown` }),
    ).toBeDisabled()
    expect(
      within(rows()[3]).getByRole('button', { name: `${texts}.moveUp` }),
    ).toBeEnabled()
  })

  it('should shuffle the teams and save the order of the dialog', async () => {
    apiSetSeeds.mockResolvedValue(true)
    // Fisher-Yates from the end with a random of 0 takes the first team every time: [A, Z, B, D] becomes [Z, B, D, A]
    vi.spyOn(Math, 'random').mockReturnValue(0)
    renderDialog()
    await screen.findByText(`${texts}.seeds`)

    await userEvent.click(
      screen.getByRole('button', { name: `${texts}.shuffle` }),
    )
    await save()

    const shuffled = names()
    expect([...shuffled].sort()).toEqual(['Alpha', 'Beta', 'Delta', 'Zeta'])
    expect(shuffled).not.toEqual(['Alpha', 'Zeta', 'Beta', 'Delta'])
    const idsOfNames: Record<string, number> = {
      Zeta: 1,
      Beta: 2,
      Alpha: 3,
      Delta: 4,
    }
    expect(apiSetSeeds).toHaveBeenCalledExactlyOnceWith(
      7,
      shuffled.map((name) => idsOfNames[name]),
    )
  })

  it('should stay open when saving fails', async () => {
    apiSetSeeds.mockResolvedValue(null)
    const view = renderDialog()
    await screen.findByText(`${texts}.seeds`)

    await save()

    expect(apiSetSeeds).toHaveBeenCalledOnce()
    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should start from the seeds again when it is opened the next time', async () => {
    const view = renderDialog()
    await screen.findByText(`${texts}.seeds`)
    await userEvent.click(
      within(rows()[3]).getByRole('button', { name: `${texts}.moveUp` }),
    )
    await view.rerender({ modelValue: false })

    await view.rerender({ modelValue: true })

    expect(names()).toEqual(['Alpha', 'Zeta', 'Beta', 'Delta'])
  })

  it('should show the teams that joined while it was closed', async () => {
    const view = renderDialog(teams, false)

    await view.rerender({
      teams: [...teams, createTeam(5, { name: 'Gamma' })],
      modelValue: true,
    })

    expect(names()).toEqual(['Alpha', 'Zeta', 'Beta', 'Delta', 'Gamma'])
  })

  it('should keep the order while teams change under an open dialog', async () => {
    const view = renderDialog()
    await screen.findByText(`${texts}.seeds`)
    await userEvent.click(
      within(rows()[3]).getByRole('button', { name: `${texts}.moveUp` }),
    )

    await view.rerender({ teams: teams.map((team) => ({ ...team })) })

    expect(names()).toEqual(['Alpha', 'Zeta', 'Delta', 'Beta'])
  })
})
