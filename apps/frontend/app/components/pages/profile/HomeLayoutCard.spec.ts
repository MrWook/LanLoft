// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import dragSortableRow from '~~/tests/utils/dragSortableRow'
import grantPermissions from '~~/tests/utils/grantPermissions'
import setMenu from '~~/tests/utils/setMenu'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import useHomeLayout from '~/composables/pages/general/useHomeLayout'
import { defaultHomeLayout } from '~/utils/homeLayoutState'
import HomeLayoutCard from './HomeLayoutCard.vue'

vi.mock('~/utils/getMenu')
vi.mock('~/composables/pages/general/useHomeLayout')
vi.mock('sortablejs')

const save = vi.fn()
const reset = vi.fn()
const layout = ref(defaultHomeLayout())
const isLoadFailed = ref(false)
const retry = vi.fn()

const entry = (id: number, to: string, isActive = true) => ({
  id,
  key: to,
  isActive,
  props: { to },
})

describe('HomeLayoutCard', () => {
  beforeEach(() => {
    save.mockReset()
    reset.mockReset()
    layout.value = defaultHomeLayout()
    isLoadFailed.value = false
    retry.mockReset()
    vi.mocked(useHomeLayout).mockResolvedValue({
      layout,
      sections: computed(() => []),
      isLoadFailed: computed(() => isLoadFailed.value),
      retry,
      save,
      hide: vi.fn(),
      reset,
    })
    grantPermissions('profileHomeLayoutEdit')
    useUser().user.value.userId = 1
    useSettings().settings.value.config.homeSections = [
      'nowNext',
      'weekend',
      'firstSteps',
      'gameSearch',
      'tournaments',
      'playing',
      'faq',
      'server',
      'gameInformation',
      'rules',
    ]
    setMenu([
      entry(1, '/gaming/timetable'),
      entry(2, '/general/faq'),
      entry(3, '/general/rules'),
      entry(4, '/gaming/server', false),
    ])
  })

  it('should show the hint with a retry in place of the list while the layout could not be loaded', async () => {
    isLoadFailed.value = true
    await renderAsyncComponent(HomeLayoutCard)

    expect(screen.getByTestId('own-layout-load-failed')).toHaveTextContent(
      'pages.home.layout.loadFailed',
    )
    expect(screen.queryByTestId('home-section-nowNext')).not.toBeInTheDocument()
    expect(screen.queryByTestId('home-layout-reset')).not.toBeInTheDocument()

    await userEvent.click(screen.getByTestId('own-layout-load-failed-retry'))

    expect(retry).toHaveBeenCalledTimes(1)
    expect(save).not.toHaveBeenCalled()
  })

  it('should list the sections without a page and those whose page is open, not the others', async () => {
    await renderAsyncComponent(HomeLayoutCard)

    for (const name of ['nowNext', 'weekend', 'firstSteps', 'faq', 'rules']) {
      expect(screen.getByTestId(`home-section-${name}`)).toBeInTheDocument()
    }
    // switched off
    expect(screen.queryByTestId('home-section-server')).not.toBeInTheDocument()
    // not in the menu of this user
    expect(
      screen.queryByTestId('home-section-gameSearch'),
    ).not.toBeInTheDocument()
  })

  it('should save the full order when a row moves, the neighbour being the next listed section', async () => {
    await renderAsyncComponent(HomeLayoutCard)

    await userEvent.click(screen.getByTestId('home-section-faq-up'))

    expect(save).toHaveBeenCalledWith({
      order: [
        'nowNext',
        'weekend',
        'faq',
        'gameSearch',
        'tournaments',
        'playing',
        'firstSteps',
        'server',
        'gameInformation',
        'rules',
      ],
      hiddenSections: [],
    })
  })

  it('should swap with the neighbour that is shown and keep the places of the others', async () => {
    layout.value = { order: null, hiddenSections: ['firstSteps'] }
    await renderAsyncComponent(HomeLayoutCard)

    // the faq is the shown neighbour above the rules, so the two swap places across the server, which is switched off
    await userEvent.click(screen.getByTestId('home-section-rules-up'))

    expect(save).toHaveBeenCalledWith({
      order: [
        'nowNext',
        'weekend',
        'firstSteps',
        'gameSearch',
        'tournaments',
        'playing',
        'rules',
        'server',
        'gameInformation',
        'faq',
      ],
      hiddenSections: ['firstSteps'],
    })
  })

  it('should save a dragged order into the places of the listed sections and keep the others where they are', async () => {
    await renderAsyncComponent(HomeLayoutCard)

    // The listed rows are nowNext, weekend, firstSteps, faq and rules, and the rules go to the top.
    await dragSortableRow(4, 0)

    expect(save).toHaveBeenCalledWith({
      order: [
        'rules',
        'nowNext',
        'weekend',
        'gameSearch',
        'tournaments',
        'playing',
        'firstSteps',
        'server',
        'gameInformation',
        'faq',
      ],
      hiddenSections: [],
    })
  })

  it('should save the hidden sections and keep the order as it is when a switch is toggled', async () => {
    await renderAsyncComponent(HomeLayoutCard)

    await userEvent.click(
      screen.getByRole('checkbox', { name: 'pages.home.sections.faq' }),
    )

    expect(save).toHaveBeenCalledWith({ order: null, hiddenSections: ['faq'] })
  })

  it('should show a section back by removing it from the hidden ones', async () => {
    layout.value = { order: ['faq'], hiddenSections: ['faq', 'rules'] }
    await renderAsyncComponent(HomeLayoutCard)

    await userEvent.click(
      screen.getByRole('checkbox', { name: 'pages.home.sections.faq' }),
    )

    expect(save).toHaveBeenCalledWith({
      order: ['faq'],
      hiddenSections: ['rules'],
    })
  })

  it('should reset the layout', async () => {
    await renderAsyncComponent(HomeLayoutCard)

    await userEvent.click(screen.getByTestId('home-layout-reset'))

    expect(reset).toHaveBeenCalledOnce()
  })

  it('should disable every control without the permission to edit', async () => {
    grantPermissions()
    await renderAsyncComponent(HomeLayoutCard)

    expect(screen.getByTestId('home-layout-reset')).toBeDisabled()
    expect(screen.getByTestId('home-section-faq-up')).toBeDisabled()
    expect(screen.getByTestId('home-section-faq-down')).toBeDisabled()
    expect(
      screen.getByRole('checkbox', { name: 'pages.home.sections.faq' }),
    ).toBeDisabled()
  })

  it('should disable the list until a save has answered', async () => {
    let answer: () => void = () => undefined
    save.mockReturnValue(
      new Promise<void>((resolve) => {
        answer = resolve
      }),
    )
    await renderAsyncComponent(HomeLayoutCard)

    await userEvent.click(screen.getByTestId('home-section-faq-up'))

    expect(screen.getByTestId('home-section-rules-up')).toBeDisabled()
    expect(screen.getByTestId('home-layout-reset')).toBeDisabled()

    answer()
    await vi.waitFor(() =>
      expect(screen.getByTestId('home-layout-reset')).toBeEnabled(),
    )
  })
})
