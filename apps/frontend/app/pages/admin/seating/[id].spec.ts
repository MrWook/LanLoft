// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import type { SeatingPlanEntry } from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useSeatingEditor from '~/composables/pages/admin/useSeatingEditor'
import { type DraftPlan, toDraft } from '~/utils/seating/draft'
import { rotateElement } from '~/utils/seating/editLayout'
import SeatingEditor from './[id].vue'

vi.mock('~/composables/pages/admin/useSeatingEditor', () => ({
  default: vi.fn(),
}))

const plan: SeatingPlanEntry = {
  id: 5,
  name: 'Halle',
  widthCm: 1200,
  depthCm: 1960,
  isActive: true,
  version: 0,
  elements: [
    {
      id: 1,
      kind: SeatingElementKind.TABLE,
      label: '',
      x: 100,
      y: 100,
      widthCm: 180,
      depthCm: 80,
      seats: [
        {
          id: 1,
          side: SeatingSide.TOP,
          position: 0,
          label: '1',
          occupant: null,
        },
        {
          id: 4,
          side: SeatingSide.BOTTOM,
          position: 0,
          label: '4',
          occupant: { id: 7, username: 'anna', nickname: null, clanTag: null },
        },
      ],
    },
  ],
}

// the editor's state with apply and select doing what the real ones do
const mockEditor = (saved: SeatingPlanEntry | null = plan) => {
  const draft = ref<DraftPlan | null>(null)
  const selectedKeys = ref<string[]>([])
  // whether the draft has changes, set by the specs
  const dirty = ref(true)
  // whether a redo is possible, set by the specs
  const redoable = ref(false)
  const $editor = {
    saved: ref(saved),
    draft,
    selectedKeys,
    isDirty: computed(() => dirty.value),
    pendingRemovals: ref<
      { seatId: number; userId: number; username: string; label: string }[]
    >([]),
    load: vi.fn(async () => {
      draft.value = saved ? toDraft(saved) : null
      await nextTick()
    }),
    refreshOccupants: vi.fn().mockResolvedValue(undefined),
    apply: vi.fn((change: (plan: DraftPlan) => DraftPlan) => {
      draft.value = change(draft.value!)
    }),
    select: vi.fn((key: string) => {
      selectedKeys.value = [key]
    }),
    save: vi.fn().mockResolvedValue('saved'),
    confirmAndSave: vi.fn().mockResolvedValue('saved'),
    cancel: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    canUndo: computed(() => true),
    canRedo: computed(() => redoable.value),
  }
  vi.mocked(useSeatingEditor).mockReturnValue($editor)
  return { ...$editor, dirty, redoable }
}

const renderPage = async () => {
  const view = renderComponent(SeatingEditor, {
    global: {
      plugins: [
        createRouter({
          history: createMemoryHistory(),
          routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
        }),
      ],
    },
  })
  await flushPromises()
  return view
}

const saveButton = () => screen.getByRole('button', { name: 'form.save' })

describe('seating plan editor page', () => {
  beforeEach(() => {
    useRoute().params = { id: '5' }
  })

  it('should load the plan of the route', async () => {
    const $editor = mockEditor()

    await renderPage()

    expect(useSeatingEditor).toHaveBeenCalledWith(5)
    expect($editor.load).toHaveBeenCalledOnce()
    expect(screen.getByDisplayValue('Halle')).toBeInTheDocument()
  })

  it('should say when the plan does not exist', async () => {
    mockEditor(null)

    await renderPage()

    expect(screen.getByText('pages.seatingEditor.notFound')).toBeInTheDocument()
  })

  it('should rename the plan', async () => {
    const $editor = mockEditor()
    await renderPage()

    await userEvent.type(screen.getByDisplayValue('Halle'), ' 2')

    expect($editor.draft.value?.name).toBe('Halle 2')
  })

  it('should list who loses their seat before saving it away', async () => {
    const $editor = mockEditor()
    $editor.pendingRemovals.value = [
      { seatId: 4, userId: 7, username: 'anna', label: '4' },
    ]
    $editor.save.mockResolvedValue('confirm')
    await renderPage()

    await userEvent.click(saveButton())

    const dialog = within(await screen.findByTestId('seating-removals'))
    expect(dialog.getByText('anna · 4')).toBeInTheDocument()
    expect($editor.confirmAndSave).not.toHaveBeenCalled()

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.seatingEditor.removalsDialog.confirm',
      }),
    )
    await flushPromises()

    expect($editor.confirmAndSave).toHaveBeenCalledOnce()
  })

  it('should ask again when the save asks again', async () => {
    const $editor = mockEditor()
    $editor.save.mockResolvedValue('confirm')
    $editor.confirmAndSave.mockResolvedValue('confirm')
    await renderPage()

    await userEvent.click(saveButton())
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'pages.seatingEditor.removalsDialog.confirm',
      }),
    )
    await flushPromises()

    expect(
      screen.getByRole('button', {
        name: 'pages.seatingEditor.removalsDialog.confirm',
      }),
    ).toBeVisible()
  })

  it('should turn the selected table from the properties', async () => {
    const $editor = mockEditor()
    await renderPage()
    $editor.selectedKeys.value = ['e1']
    await flushPromises()

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.seatingEditor.properties.rotate',
      }),
    )

    expect($editor.draft.value).toEqual(rotateElement(toDraft(plan), 'e1'))
  })

  it('should not save while two chairs have the same label', async () => {
    const $editor = mockEditor()
    await renderPage()
    $editor.selectedKeys.value = ['e1']
    await flushPromises()
    expect(saveButton()).toBeEnabled()

    const labels = within(screen.getByTestId('seat-labels'))
    await userEvent.clear(labels.getByDisplayValue('4'))
    await userEvent.type(labels.getByDisplayValue(''), '1')

    expect(
      await screen.findAllByText('pages.seatingEditor.properties.labelTaken'),
    ).toHaveLength(2)
    expect(saveButton()).toBeDisabled()
  })

  it('should not save without changes', async () => {
    const $editor = mockEditor()
    $editor.dirty.value = false

    await renderPage()

    expect(saveButton()).toBeDisabled()
  })

  it('should cancel the changes', async () => {
    const $editor = mockEditor()
    await renderPage()

    await userEvent.click(screen.getByRole('button', { name: 'form.cancel' }))

    expect($editor.cancel).toHaveBeenCalledOnce()
  })

  it('should undo and redo from the buttons, which follow the history', async () => {
    const $editor = mockEditor()
    await renderPage()
    const redo = screen.getByTestId('seating-editor-redo')
    expect(redo).toBeDisabled()

    await userEvent.click(screen.getByTestId('seating-editor-undo'))
    expect($editor.undo).toHaveBeenCalledOnce()

    $editor.redoable.value = true
    await nextTick()
    await userEvent.click(redo)
    expect($editor.redo).toHaveBeenCalledOnce()
  })

  it('should undo and redo with the keyboard, but not in a text field', async () => {
    const $editor = mockEditor()
    await renderPage()

    await userEvent.keyboard('{Control>}z{/Control}')
    expect($editor.undo).toHaveBeenCalledOnce()
    await userEvent.keyboard('{Meta>}{Shift>}z{/Shift}{/Meta}')
    await userEvent.keyboard('{Control>}y{/Control}')
    expect($editor.redo).toHaveBeenCalledTimes(2)

    await userEvent.click(screen.getByDisplayValue('Halle'))
    await userEvent.keyboard('{Control>}z{/Control}')
    expect($editor.undo).toHaveBeenCalledOnce()
  })

  it('should ask before leaving with unsaved changes', async () => {
    const $editor = mockEditor()
    await renderPage()
    const [[guard]] = vi.mocked(onBeforeRouteLeave).mock.calls as [
      [() => boolean],
    ]
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)

    expect(guard()).toBe(false)
    expect(confirm).toHaveBeenCalledWith('pages.seatingEditor.leaveConfirm')

    $editor.dirty.value = false
    expect(guard()).toBe(true)
    expect(confirm).toHaveBeenCalledOnce()
  })

  it('should ask the browser before closing with unsaved changes', async () => {
    const $editor = mockEditor()
    await renderPage()

    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)

    $editor.dirty.value = false
    const unchanged = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unchanged)
    expect(unchanged.defaultPrevented).toBe(false)
  })

  it('should refresh the occupants when the seats changed', async () => {
    const $editor = mockEditor()
    await renderPage()

    publishLiveUpdate(LiveUpdateTopic.SEATING)
    await flushPromises()

    expect($editor.refreshOccupants).toHaveBeenCalledOnce()
    expect($editor.load).toHaveBeenCalledOnce()
  })
})
