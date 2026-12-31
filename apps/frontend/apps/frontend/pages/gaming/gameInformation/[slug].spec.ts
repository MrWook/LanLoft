// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, type ComputedRef } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { type DetailsGameInformationPayloadSchema } from '@repo/shared/src/api/gaming/gameInformation/detailsGameInformation.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useGameInformation from '~/composables/pages/gaming/useGameInformation'
import useSettings from '~/composables/useSettings'
import { Language } from '~/types'
import GameInformationDetails from './[slug].vue'

vi.mock('~/composables/pages/gaming/useGameInformation', () => ({
  default: vi.fn(),
}))

const details: DetailsGameInformationPayloadSchema = {
  id: 7,
  name: 'Doom',
  slug: 'doom',
  content: 'Rip and tear',
  language: Language.EN,
  etiId: null,
}

const mockGameInformation = (
  isAllowedToUpdate = false,
  response: DetailsGameInformationPayloadSchema | null = details,
) => {
  const $gameInformation = {
    apiList: vi.fn(),
    apiDetail: vi.fn().mockResolvedValue(response),
    apiUpdateContent: vi.fn(),
    apiCreate: vi.fn(),
    apiUpdate: vi.fn(),
    apiDelete: vi.fn(),
    isAllowedToCreate: computed(() => false),
    isAllowedToUpdate: computed(() => isAllowedToUpdate),
    isAllowedToDelete: computed(() => false),
  }
  vi.mocked(useGameInformation).mockReturnValue($gameInformation)
  return $gameInformation
}

const pageTitle = () => {
  const head = vi.mocked(useHead).mock.lastCall![0] as {
    title: ComputedRef<string>
  }
  return head.title.value
}

describe('game information details page', () => {
  beforeEach(() => {
    useRoute().params.slug = 'doom'
    useSettings().settings.value.config.language = Language.EN
  })

  it('should load the game of the slug in the configured language', async () => {
    const $gameInformation = mockGameInformation()

    await renderAsyncComponent(GameInformationDetails)

    expect($gameInformation.apiDetail).toHaveBeenCalledExactlyOnceWith(
      'doom',
      Language.EN,
    )
  })

  it('should show the content of the game', async () => {
    mockGameInformation()

    await renderAsyncComponent(GameInformationDetails)

    expect(screen.getByTestId('markdown-view')).toHaveTextContent(
      'Rip and tear',
    )
  })

  it('should head the page with the name of the game and the way back to all games', async () => {
    mockGameInformation()

    await renderAsyncComponent(GameInformationDetails)

    const header = screen.getByTestId('page-header')
    expect(
      within(header).getByRole('heading', { level: 1, name: 'Doom' }),
    ).toBeInTheDocument()
    expect(within(header).getByTestId('button-back')).toBeInTheDocument()
  })

  it('should not repeat the name below the header when the content starts with it', async () => {
    mockGameInformation(false, {
      ...details,
      content: '# Doom\n\nRip and tear',
    })

    await renderAsyncComponent(GameInformationDetails)

    expect(screen.getAllByRole('heading', { name: 'Doom' })).toHaveLength(1)
    expect(screen.getByTestId('markdown-view')).toHaveTextContent(
      'Rip and tear',
    )
  })

  it('should name the game in the page title', async () => {
    mockGameInformation()

    await renderAsyncComponent(GameInformationDetails)

    expect(pageTitle()).toBe('Doom - menu.gaming.gameInformation')
  })

  it('should fall back to the section title for a game without name', async () => {
    mockGameInformation(false, { ...details, name: '' })

    await renderAsyncComponent(GameInformationDetails)

    expect(pageTitle()).toBe('menu.gaming.gameInformation')
  })

  it('should throw a fatal not found error for an unknown slug', async () => {
    mockGameInformation(false, null)
    const errorHandler = vi.fn()

    await renderAsyncComponent(GameInformationDetails, {
      global: { config: { errorHandler } },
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
    expect(screen.queryByTestId('markdown-view')).not.toBeInTheDocument()
  })

  it('should not offer to edit the content without permission', async () => {
    mockGameInformation()

    await renderAsyncComponent(GameInformationDetails)

    expect(
      screen.queryByTestId('template-markdown-update'),
    ).not.toBeInTheDocument()
  })

  it('should offer to edit the content with permission', async () => {
    mockGameInformation(true)

    await renderAsyncComponent(GameInformationDetails)

    expect(screen.getByTestId('template-markdown-update')).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toHaveValue('Rip and tear')
  })

  it('should grow the editor with the content instead of scrolling inside it', async () => {
    mockGameInformation(true)

    await renderAsyncComponent(GameInformationDetails)

    expect(screen.getByTestId('form-text-area')).toHaveClass(
      'v-textarea--auto-grow',
    )
  })

  it('should preview the edited content', async () => {
    mockGameInformation(true)
    await renderAsyncComponent(GameInformationDetails)

    await userEvent.type(screen.getByRole('textbox'), ' and rip')

    expect(screen.getByTestId('markdown-view')).toHaveTextContent(
      'Rip and tear and rip',
    )
  })

  it('should save the edited content of the game', async () => {
    const $gameInformation = mockGameInformation(true)
    await renderAsyncComponent(GameInformationDetails)

    await userEvent.clear(screen.getByRole('textbox'))
    await userEvent.type(screen.getByRole('textbox'), 'Knee deep in the dead')
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect($gameInformation.apiUpdateContent).toHaveBeenCalledExactlyOnceWith(
      7,
      'Knee deep in the dead',
    )
  })
})
