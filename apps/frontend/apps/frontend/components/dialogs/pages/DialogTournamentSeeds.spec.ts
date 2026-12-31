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

// The ids are not in the order of the seeds, Beta and Delta have none yet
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

const seededList = () => screen.getByTestId('seeds-seeded')
const unseededList = () => screen.getByTestId('seeds-unseeded')
const rowsOf = (list: HTMLElement) => within(list).queryAllByTestId('seed-row')
const namesOf = (list: HTMLElement) =>
  rowsOf(list).map((row) =>
    within(row).getByTestId('seed-name').textContent?.trim(),
  )
const seeded = () => namesOf(seededList())
const unseeded = () => namesOf(unseededList())
const seededRows = () => rowsOf(seededList())
const unseededRow = (name: string) =>
  rowsOf(unseededList()).find(
    (row) => within(row).getByTestId('seed-name').textContent?.trim() === name,
  )!

const save = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
}
const addSeed = async (name: string) => {
  await userEvent.click(
    within(unseededRow(name)).getByRole('button', {
      name: `${texts}.addSeed`,
    }),
  )
}

describe('DialogTournamentSeeds', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should list the seeded teams by their seeds and the others by name, below the hint', async () => {
    renderDialog()

    expect(await screen.findByText(`${texts}.seeds`)).toBeInTheDocument()
    expect(screen.getByText(`${texts}.seedsHint`)).toBeInTheDocument()
    expect(
      within(seededList()).getByRole('heading', { name: `${texts}.seeded` }),
    ).toBeInTheDocument()
    expect(
      within(unseededList()).getByRole('heading', {
        name: `${texts}.unseeded`,
      }),
    ).toBeInTheDocument()
    expect(seeded()).toEqual(['Alpha', 'Zeta'])
    expect(
      seededRows().map(
        (row) => within(row).getByTestId('seed-position').textContent,
      ),
    ).toEqual(['1', '2'])
    expect(unseeded()).toEqual(['Beta', 'Delta'])
  })

  it('should save only the seeded teams when nothing changed', async () => {
    apiSetSeeds.mockResolvedValue(true)
    const view = renderDialog()
    await screen.findByText(`${texts}.seeds`)

    await save()

    expect(apiSetSeeds).toHaveBeenCalledExactlyOnceWith(7, [3, 1])
    expect(view.emitted('save')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should append a team that is not seeded to the seeded ones', async () => {
    apiSetSeeds.mockResolvedValue(true)
    renderDialog()
    await screen.findByText(`${texts}.seeds`)

    await addSeed('Delta')

    expect(seeded()).toEqual(['Alpha', 'Zeta', 'Delta'])
    expect(unseeded()).toEqual(['Beta'])
    await save()
    expect(apiSetSeeds).toHaveBeenCalledExactlyOnceWith(7, [3, 1, 4])
  })

  it('should take a team out of the seeded ones and leave it out of the request', async () => {
    apiSetSeeds.mockResolvedValue(true)
    renderDialog()
    await screen.findByText(`${texts}.seeds`)

    await userEvent.click(
      within(seededRows()[0]).getByRole('button', {
        name: `${texts}.removeSeed`,
      }),
    )

    expect(seeded()).toEqual(['Zeta'])
    expect(unseeded()).toEqual(['Alpha', 'Beta', 'Delta'])
    await save()
    expect(apiSetSeeds).toHaveBeenCalledExactlyOnceWith(7, [1])
  })

  it('should say so while no team is seeded and save an empty list', async () => {
    apiSetSeeds.mockResolvedValue(true)
    renderDialog(teams.map((team) => ({ ...team, seed: null })))
    await screen.findByText(`${texts}.seeds`)

    expect(seededRows()).toEqual([])
    expect(
      within(seededList()).getByText(`${texts}.noSeeded`),
    ).toBeInTheDocument()
    expect(unseeded()).toEqual(['Alpha', 'Beta', 'Delta', 'Zeta'])
    await save()
    expect(apiSetSeeds).toHaveBeenCalledExactlyOnceWith(7, [])
  })

  it('should say so once every team is seeded', async () => {
    renderDialog()
    await screen.findByText(`${texts}.seeds`)

    await addSeed('Beta')
    await addSeed('Delta')

    expect(rowsOf(unseededList())).toEqual([])
    expect(
      within(unseededList()).getByText(`${texts}.noUnseeded`),
    ).toBeInTheDocument()
  })

  it('should move a seeded team up and save the new order', async () => {
    apiSetSeeds.mockResolvedValue(true)
    renderDialog()
    await screen.findByText(`${texts}.seeds`)

    await userEvent.click(
      within(seededRows()[1]).getByRole('button', { name: `${texts}.moveUp` }),
    )
    expect(seeded()).toEqual(['Zeta', 'Alpha'])
    await save()

    expect(apiSetSeeds).toHaveBeenCalledExactlyOnceWith(7, [1, 3])
  })

  it('should move a seeded team down', async () => {
    apiSetSeeds.mockResolvedValue(true)
    renderDialog()
    await screen.findByText(`${texts}.seeds`)
    await addSeed('Beta')

    await userEvent.click(
      within(seededRows()[0]).getByRole('button', {
        name: `${texts}.moveDown`,
      }),
    )
    await save()

    expect(seeded()).toEqual(['Zeta', 'Alpha', 'Beta'])
    expect(apiSetSeeds).toHaveBeenCalledExactlyOnceWith(7, [1, 3, 2])
  })

  it('should not move the first seeded team up or the last one down', async () => {
    renderDialog()
    await screen.findByText(`${texts}.seeds`)
    await addSeed('Beta')

    const [first, , last] = seededRows()
    expect(
      within(first).getByRole('button', { name: `${texts}.moveUp` }),
    ).toBeDisabled()
    expect(
      within(first).getByRole('button', { name: `${texts}.moveDown` }),
    ).toBeEnabled()
    expect(
      within(last).getByRole('button', { name: `${texts}.moveDown` }),
    ).toBeDisabled()
    expect(
      within(last).getByRole('button', { name: `${texts}.moveUp` }),
    ).toBeEnabled()
  })

  it('should shuffle every team into the seeded ones and save that order', async () => {
    apiSetSeeds.mockResolvedValue(true)
    // Fisher-Yates from the end with a random of 0 takes the first team every time: [A, Z, B, D] becomes [Z, B, D, A]
    vi.spyOn(Math, 'random').mockReturnValue(0)
    renderDialog()
    await screen.findByText(`${texts}.seeds`)

    await userEvent.click(
      screen.getByRole('button', { name: `${texts}.shuffle` }),
    )
    await save()

    expect(seeded()).toEqual(['Zeta', 'Beta', 'Delta', 'Alpha'])
    expect(unseeded()).toEqual([])
    expect(apiSetSeeds).toHaveBeenCalledExactlyOnceWith(7, [1, 2, 4, 3])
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
    await addSeed('Delta')
    await userEvent.click(
      within(seededRows()[1]).getByRole('button', { name: `${texts}.moveUp` }),
    )
    await view.rerender({ modelValue: false })

    await view.rerender({ modelValue: true })

    expect(seeded()).toEqual(['Alpha', 'Zeta'])
    expect(unseeded()).toEqual(['Beta', 'Delta'])
  })

  it('should show the teams that joined while it was closed among the unseeded ones', async () => {
    const view = renderDialog(teams, false)

    await view.rerender({
      teams: [...teams, createTeam(5, { name: 'Gamma' })],
      modelValue: true,
    })

    expect(seeded()).toEqual(['Alpha', 'Zeta'])
    expect(unseeded()).toEqual(['Beta', 'Delta', 'Gamma'])
  })

  it('should keep the changes while the teams change under an open dialog', async () => {
    const view = renderDialog()
    await screen.findByText(`${texts}.seeds`)
    await addSeed('Delta')
    await userEvent.click(
      within(seededRows()[2]).getByRole('button', { name: `${texts}.moveUp` }),
    )

    await view.rerender({ teams: teams.map((team) => ({ ...team })) })

    expect(seeded()).toEqual(['Alpha', 'Delta', 'Zeta'])
    expect(unseeded()).toEqual(['Beta'])
  })

  it('should put a team that joins under an open dialog among the unseeded ones and drop a team that left', async () => {
    apiSetSeeds.mockResolvedValue(true)
    const view = renderDialog()
    await screen.findByText(`${texts}.seeds`)
    await addSeed('Delta')

    await view.rerender({
      teams: [
        ...teams.filter((team) => team.name !== 'Zeta'),
        createTeam(5, { name: 'Gamma' }),
      ],
    })

    expect(seeded()).toEqual(['Alpha', 'Delta'])
    expect(unseeded()).toEqual(['Beta', 'Gamma'])
    await save()
    expect(apiSetSeeds).toHaveBeenCalledExactlyOnceWith(7, [3, 4])
  })
})
