// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { ListRulesEntry } from '@repo/shared/src/api/general/rules/listRules.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useRules from '~/composables/pages/general/useRules'
import pollInterval from '~/utils/pollInterval'
import PageRules from './PageRules.vue'
import { Language } from '~/types'

vi.mock('~/composables/pages/general/useRules', () => ({ default: vi.fn() }))

const rules: ListRulesEntry[] = [
  { id: 1, type: 'rule', text: 'Be nice', language: 'de' },
  { id: 2, type: 'rule', text: 'No cheating', language: 'de' },
  { id: 3, type: 'rule', text: 'Have fun', language: 'de' },
]

// Shows which rule the page handed to the dialog and lets a test emit its events
const DialogRule = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    data: { type: Object, default: undefined },
  },
  emits: ['save', 'edit'],
  setup: (props, { emit }) => {
    const save = () => {
      emit('save')
    }
    const edit = () => {
      emit('edit')
    }
    return () =>
      props.modelValue
        ? h('div', { 'data-testid': 'dialog-rule' }, [
            props.data ? `edit ${props.data.text}` : 'add',
            h('button', { onClick: save }, 'dialog save'),
            h('button', { onClick: edit }, 'dialog edit'),
          ])
        : null
  },
})

interface Permissions {
  isAllowedToAdd?: boolean
  isAllowedToUpdate?: boolean
  isAllowedToDelete?: boolean
}

const mockRules = (permissions: Permissions = {}) => {
  const $rules = {
    apiList: vi.fn().mockResolvedValue(rules),
    apiCreate: vi.fn(),
    apiUpdate: vi.fn(),
    apiDelete: vi.fn().mockResolvedValue({ id: 2 }),
    apiOrder: vi.fn().mockResolvedValue(true),
    language: computed(() => Language.DE),
    isAllowedToAdd: computed(() => permissions.isAllowedToAdd ?? false),
    isAllowedToUpdate: computed(() => permissions.isAllowedToUpdate ?? false),
    isAllowedToDelete: computed(() => permissions.isAllowedToDelete ?? false),
  }
  vi.mocked(useRules).mockReturnValue($rules)
  return $rules
}

const renderPage = (props: InstanceType<typeof PageRules>['$props'] = {}) => {
  return renderAsyncComponent(PageRules, {
    props,
    global: {
      stubs: { DialogRule },
    },
  })
}

const getRow = (text: string) => {
  return screen
    .getByText(text)
    .closest<HTMLElement>('[data-testid="layout-widget-list-entry"]')!
}

describe('PageRules', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should render the loaded rules', async () => {
    mockRules()

    await renderPage()

    expect(screen.getByText('pages.rules.header')).toBeInTheDocument()
    expect(screen.getAllByTestId('layout-widget-list-entry')).toHaveLength(3)
    rules.forEach((rule) => {
      expect(screen.getByText(rule.text)).toBeInTheDocument()
    })
  })

  it('should number the rules, so that they can be referred to', async () => {
    mockRules()

    await renderPage()

    expect(
      screen
        .getAllByTestId('layout-widget-list-entry')
        .map((entry) => entry.textContent.replace(/\s+/g, ' ').trim()),
    ).toEqual(rules.map((rule, index) => `${index + 1}. ${rule.text}`))
  })

  it('should say so when there are no rules', async () => {
    const $rules = mockRules()
    $rules.apiList.mockResolvedValue([])

    await renderPage()

    expect(screen.getByTestId('rules-empty')).toHaveTextContent(
      'pages.rules.noRules',
    )
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  it('should not say there are no rules when the load fails', async () => {
    const $rules = mockRules()
    $rules.apiList.mockResolvedValue(null)

    await renderPage()

    expect(screen.queryByTestId('rules-empty')).not.toBeInTheDocument()
  })

  it('should only render the first rules when maxEntries is set', async () => {
    mockRules()

    await renderPage({ maxEntries: 2 })

    expect(screen.getByText('Be nice')).toBeInTheDocument()
    expect(screen.getByText('No cheating')).toBeInTheDocument()
    expect(screen.queryByText('Have fun')).not.toBeInTheDocument()
  })

  it('should say so when the first load fails', async () => {
    const $rules = mockRules()
    $rules.apiList.mockResolvedValue(null)

    await renderPage()

    expect(screen.queryByTestId('layout-widget-list')).not.toBeInTheDocument()
    expect(screen.getByTestId('load-failed')).toHaveTextContent(
      'fetch.loadFailed',
    )
  })

  it('should load the rules again on a retry', async () => {
    const $rules = mockRules()
    $rules.apiList.mockResolvedValue(null)
    await renderPage()
    $rules.apiList.mockResolvedValue(rules)

    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect(screen.getByText('Be nice')).toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  it('should reload the rules every poll interval while the live updates are down', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $rules = mockRules()
    await renderPage()
    $rules.apiList.mockResolvedValue([
      { id: 4, type: 'rule', text: 'No spawn camping', language: 'de' },
    ])

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($rules.apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByText('No spawn camping')).toBeInTheDocument()
    expect(screen.queryByText('Be nice')).not.toBeInTheDocument()
  })

  it('should reload the rules on a live update', async () => {
    const $rules = mockRules()
    await renderPage()
    $rules.apiList.mockResolvedValue([
      { id: 4, type: 'rule', text: 'No spawn camping', language: 'de' },
    ])

    publishLiveUpdate(LiveUpdateTopic.RULES)
    await flushPromises()

    expect($rules.apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByText('No spawn camping')).toBeInTheDocument()
    expect(screen.queryByText('Be nice')).not.toBeInTheDocument()
  })

  it('should keep the last loaded rules when reloading fails', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $rules = mockRules()
    await renderPage()
    $rules.apiList.mockResolvedValue(null)

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($rules.apiList).toHaveBeenCalledTimes(2)
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    rules.forEach((rule) => {
      expect(screen.getByText(rule.text)).toBeInTheDocument()
    })
  })

  it('should stop reloading once unmounted', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $rules = mockRules()
    const view = await renderPage()

    view.unmount()
    await vi.advanceTimersByTimeAsync(pollInterval * 3)

    expect($rules.apiList).toHaveBeenCalledTimes(1)
  })

  it('should not show any actions without permissions', async () => {
    mockRules()

    await renderPage()

    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
  })

  it.each([
    ['isAllowedToAdd', 'dialog-open-add', 1],
    ['isAllowedToUpdate', 'button-edit', 3],
    ['isAllowedToDelete', 'button-delete', 3],
  ] as const)(
    'should show the actions allowed by %s',
    async (permission, testId, amount) => {
      mockRules({ [permission]: true })

      await renderPage()

      expect(screen.getAllByTestId(testId)).toHaveLength(amount)
    },
  )

  it('should show no add, edit or delete buttons in the preview', async () => {
    mockRules({
      isAllowedToAdd: true,
      isAllowedToUpdate: true,
      isAllowedToDelete: true,
    })

    await renderPage({ isPreview: true })

    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
  })

  it('should open an empty dialog to add a rule', async () => {
    mockRules({ isAllowedToAdd: true })
    await renderPage()

    await userEvent.click(screen.getByTestId('dialog-open-add'))

    expect(screen.getByTestId('dialog-rule')).toHaveTextContent('add')
  })

  it('should open the dialog with the rule to edit', async () => {
    mockRules({ isAllowedToUpdate: true })
    await renderPage()

    await userEvent.click(
      within(getRow('No cheating')).getByTestId('button-edit'),
    )

    expect(screen.getByTestId('dialog-rule')).toHaveTextContent(
      'edit No cheating',
    )
  })

  it('should not render the dialog without permission to add or edit', async () => {
    mockRules({ isAllowedToDelete: true })

    await renderPage()

    expect(screen.queryByTestId('dialog-rule')).not.toBeInTheDocument()
  })

  it.each(['dialog save', 'dialog edit'])(
    'should reload the rules after the %s',
    async (button) => {
      const $rules = mockRules({ isAllowedToAdd: true })
      await renderPage()
      await userEvent.click(screen.getByTestId('dialog-open-add'))

      await userEvent.click(screen.getByRole('button', { name: button }))

      expect($rules.apiList).toHaveBeenCalledTimes(2)
    },
  )

  it.each([
    ['rule-move-up', 'No cheating', [2, 1, 3]],
    ['rule-move-down', 'No cheating', [1, 3, 2]],
  ])(
    'should send the new order with %s and reload the rules',
    async (testId, text, ids) => {
      const $rules = mockRules({ isAllowedToUpdate: true })
      await renderPage()

      await userEvent.click(within(getRow(text)).getByTestId(testId))

      expect($rules.apiOrder).toHaveBeenCalledExactlyOnceWith(ids)
      expect($rules.apiList).toHaveBeenCalledTimes(2)
    },
  )

  it('should not move the first rule up or the last one down', async () => {
    mockRules({ isAllowedToUpdate: true })
    await renderPage()

    expect(within(getRow('Be nice')).getByTestId('rule-move-up')).toBeDisabled()
    expect(
      within(getRow('Have fun')).getByTestId('rule-move-down'),
    ).toBeDisabled()
    expect(
      within(getRow('No cheating')).getByTestId('rule-move-up'),
    ).toBeEnabled()
  })

  it('should not reload the rules when moving fails', async () => {
    const $rules = mockRules({ isAllowedToUpdate: true })
    $rules.apiOrder.mockResolvedValue(null)
    await renderPage()

    await userEvent.click(
      within(getRow('No cheating')).getByTestId('rule-move-up'),
    )

    expect($rules.apiList).toHaveBeenCalledTimes(1)
  })

  it('should offer no moves in the preview', async () => {
    mockRules({ isAllowedToUpdate: true })
    await renderPage({ isPreview: true })

    expect(screen.queryByTestId('rule-move-up')).not.toBeInTheDocument()
  })

  it('should show the edit button in front of the delete button', async () => {
    mockRules({ isAllowedToDelete: true, isAllowedToUpdate: true })
    await renderPage()

    const row = getRow('No cheating')
    expect(
      within(row)
        .getByTestId('button-edit')
        .compareDocumentPosition(within(row).getByTestId('button-delete')),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('should delete a rule after confirming and reload the rules', async () => {
    const $rules = mockRules({ isAllowedToDelete: true })
    await renderPage()

    await userEvent.click(
      within(getRow('No cheating')).getByTestId('button-delete'),
    )
    expect(
      await screen.findByText('dialog.confirm.textNamed'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith('dialog.confirm.textNamed', {
      name: 'No cheating',
    })
    await userEvent.click(screen.getByRole('button', { name: 'form.delete' }))

    expect($rules.apiDelete).toHaveBeenCalledExactlyOnceWith(2)
    expect($rules.apiList).toHaveBeenCalledTimes(2)
  })

  it('should not delete a rule when the confirmation is cancelled', async () => {
    const $rules = mockRules({ isAllowedToDelete: true })
    await renderPage()

    await userEvent.click(
      within(getRow('No cheating')).getByTestId('button-delete'),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.cancel' }),
    )

    expect($rules.apiDelete).not.toHaveBeenCalled()
  })

  it('should not reload the rules when deleting fails', async () => {
    const $rules = mockRules({ isAllowedToDelete: true })
    $rules.apiDelete.mockResolvedValue(null)
    await renderPage()

    await userEvent.click(
      within(getRow('No cheating')).getByTestId('button-delete'),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($rules.apiDelete).toHaveBeenCalledExactlyOnceWith(2)
    expect($rules.apiList).toHaveBeenCalledTimes(1)
  })
})

describe('PageRules highlight', () => {
  it('should mark the rule of the highlight query', async () => {
    mockRules()
    useRoute().query.highlight = '2'

    await renderPage()
    await flushPromises()

    const row = getRow('No cheating').querySelector('[data-highlight-id]')
    expect(row).toHaveAttribute('data-highlight-id', '2')
    expect(row).toHaveClass('is-highlighted')
    expect(getRow('Be nice')).not.toHaveClass('is-highlighted')
  })

  it('should not scroll on the home page preview', async () => {
    mockRules()
    useRoute().query.highlight = '2'
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')

    await renderPage({ isPreview: true })
    await flushPromises()

    expect(scrollIntoView).not.toHaveBeenCalled()
  })
})
