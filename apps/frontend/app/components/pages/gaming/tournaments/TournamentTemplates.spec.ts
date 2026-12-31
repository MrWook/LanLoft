// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import type { TournamentTemplate } from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import type useTournaments from '~/composables/pages/gaming/useTournaments'
import TournamentTemplates from './TournamentTemplates.vue'

const { apiTemplateEdit, apiTemplateRemove } = vi.hoisted(() => ({
  apiTemplateEdit:
    vi.fn<ReturnType<typeof useTournaments>['apiTemplateEdit']>(),
  apiTemplateRemove:
    vi.fn<ReturnType<typeof useTournaments>['apiTemplateRemove']>(),
}))
vi.mock('~/composables/pages/gaming/useTournaments', () => ({
  default: () => ({
    apiTemplateEdit,
    apiTemplateRemove,
    isAllowedToEditTemplate: ref(true),
    isAllowedToRemoveTemplate: ref(true),
  }),
}))

const finals: TournamentTemplate = {
  id: 3,
  name: 'Finals',
  gameName: 'Quake 3',
  mode: TournamentMode.ROUND_ROBIN,
  teamSize: 2,
  minTeamSize: 1,
  maxTeams: 8,
  description: 'Last year',
  rules: '# Rules',
  settings: { bestOf: 5 },
  startOffsetMinutes: 120,
}
const cup: TournamentTemplate = {
  ...finals,
  id: 4,
  name: 'Cup',
  gameName: null,
  startOffsetMinutes: null,
}

const renderTemplates = async () => {
  const view = renderComponent(TournamentTemplates, {
    props: { templates: [finals, cup] },
  })
  await flushPromises()
  return view
}

describe('TournamentTemplates', () => {
  beforeEach(() => {
    apiTemplateEdit.mockReset().mockResolvedValue('saved')
    apiTemplateRemove.mockReset().mockResolvedValue(true)
  })

  it('should list the templates with game and mode', async () => {
    await renderTemplates()

    const items = screen.getAllByTestId('tournament-template')
    expect(items).toHaveLength(2)
    expect(
      within(items[0]).getByText(
        'Quake 3 · pages.tournaments.modes.roundRobin',
      ),
    ).toBeInTheDocument()
    expect(
      within(items[1]).getByText('pages.tournaments.modes.roundRobin'),
    ).toBeInTheDocument()
  })

  it('should rename a template', async () => {
    const view = await renderTemplates()

    await userEvent.click(
      screen.getAllByTestId('tournament-template-rename')[0],
    )
    const field = await screen.findByLabelText(
      'pages.tournaments.templates.name',
    )
    expect(field).toHaveValue('Finals')
    await userEvent.clear(field)
    await userEvent.type(field, 'Grand finals')
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
    await flushPromises()

    expect(apiTemplateEdit).toHaveBeenCalledOnce()
    const [id, body] = apiTemplateEdit.mock.calls[0]
    expect(id).toBe(3)
    expect(body).toEqual({
      name: 'Grand finals',
      gameName: 'Quake 3',
      mode: TournamentMode.ROUND_ROBIN,
      teamSize: 2,
      minTeamSize: 1,
      maxTeams: 8,
      description: 'Last year',
      rules: '# Rules',
      settings: { bestOf: 5 },
      startOffsetMinutes: 120,
    })
    expect(view.emitted('changed')).toHaveLength(1)
  })

  it('should keep the dialog open when the name is taken', async () => {
    apiTemplateEdit.mockResolvedValue('nameTaken')
    const view = await renderTemplates()

    await userEvent.click(
      screen.getAllByTestId('tournament-template-rename')[0],
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.save' }),
    )
    await flushPromises()

    expect(
      await screen.findByText('pages.tournaments.templates.nameTaken'),
    ).toBeInTheDocument()
    expect(view.emitted('changed')).toBeUndefined()
  })

  it('should delete a template after asking', async () => {
    const view = await renderTemplates()

    await userEvent.click(
      screen.getAllByTestId('tournament-template-delete')[1],
    )
    expect(apiTemplateRemove).not.toHaveBeenCalled()
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'pages.tournaments.templates.deleteDialog.confirm',
      }),
    )
    await flushPromises()

    expect(apiTemplateRemove).toHaveBeenCalledWith(4)
    expect(view.emitted('changed')).toHaveLength(1)
  })
})
