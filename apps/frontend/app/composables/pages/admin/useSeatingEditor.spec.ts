import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import type {
  SeatingOccupant,
  SeatingPlanEntry,
} from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import { toDraft } from '~/utils/seating/draft'
import {
  moveElements,
  removeElements,
  setSeatCount,
  toEditBody,
} from '~/utils/seating/editLayout'
import useSeatingEditor from './useSeatingEditor'

const { apiGet, apiEdit } = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiEdit: vi.fn(),
}))
vi.mock('~/composables/pages/admin/useSeatingPlans', () => ({
  default: () => ({ apiGet, apiEdit }),
}))

const anna = { id: 7, username: 'anna', nickname: null, clanTag: null }
const bob = { id: 9, username: 'bob', nickname: null, clanTag: null }

// two tables, anna sits on seat 4
const createPlan = (
  occupants: Record<number, SeatingOccupant> = { 14: anna },
): SeatingPlanEntry => {
  const seat = (
    id: number,
    side: SeatingSide,
    position: number,
    label: string,
  ) => ({ id, side, position, label, occupant: occupants[id] ?? null })
  return {
    id: 5,
    name: 'Halle',
    widthCm: 1200,
    depthCm: 1960,
    isActive: true,
    version: 3,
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
          seat(11, SeatingSide.TOP, 0, '1'),
          seat(12, SeatingSide.TOP, 1, '2'),
          seat(13, SeatingSide.BOTTOM, 0, '3'),
          seat(14, SeatingSide.BOTTOM, 1, '4'),
        ],
      },
      {
        id: 2,
        kind: SeatingElementKind.TABLE,
        label: '',
        x: 100,
        y: 400,
        widthCm: 180,
        depthCm: 80,
        seats: [seat(21, SeatingSide.TOP, 0, '5')],
      },
    ],
  }
}

const loadEditor = async (plan: SeatingPlanEntry | null = createPlan()) => {
  apiGet.mockResolvedValueOnce(plan)
  const editor = useSeatingEditor(5)
  await editor.load()
  return editor
}

describe('useSeatingEditor', () => {
  beforeEach(() => {
    apiGet.mockReset()
    apiEdit.mockReset()
  })

  it('should load the plan as the draft', async () => {
    const editor = await loadEditor()

    expect(apiGet).toHaveBeenCalledWith(5, expect.any(Function))
    expect(editor.loadState.value).toBe('loaded')
    expect(editor.saved.value).toEqual(createPlan())
    expect(editor.draft.value).toEqual(toDraft(createPlan()))
    expect(editor.isDirty.value).toBe(false)
  })

  it('should say the plan is gone without a toast when it does not exist', async () => {
    apiGet.mockImplementationOnce(
      async (_id: number, onError: (code: unknown) => boolean) => {
        expect(onError('notFound')).toBe(true)
        return null
      },
    )
    const editor = useSeatingEditor(5)
    await editor.load()

    expect(editor.loadState.value).toBe('notFound')
    expect(editor.saved.value).toBeNull()
    expect(editor.draft.value).toBeNull()
  })

  it('should report a failed load apart from a missing plan, with the toast', async () => {
    apiGet.mockImplementationOnce(
      async (_id: number, onError: (code: unknown) => boolean) => {
        expect(onError('internalServerError')).toBe(false)
        return null
      },
    )
    const editor = useSeatingEditor(5)
    await editor.load()

    expect(editor.loadState.value).toBe('failed')
    expect(editor.draft.value).toBeNull()
  })

  it('should be dirty after a change and not after discarding it', async () => {
    const editor = await loadEditor()

    editor.apply((plan) => moveElements(plan, ['e1'], 200, 0))
    expect(editor.isDirty.value).toBe(true)

    editor.discard()
    expect(editor.isDirty.value).toBe(false)
    expect(editor.draft.value).toEqual(toDraft(createPlan()))
  })

  it('should bring the discarded changes back with an undo', async () => {
    const editor = await loadEditor()
    editor.apply((plan) => moveElements(plan, ['e1'], 200, 0))
    const changed = editor.draft.value

    editor.discard()
    editor.undo()

    expect(editor.draft.value).toEqual(changed)
    expect(editor.isDirty.value).toBe(true)
  })

  it('should count a new name as a change', async () => {
    const editor = await loadEditor()

    editor.apply((plan) => ({ ...plan, name: 'Turnhalle' }))

    expect(editor.isDirty.value).toBe(true)
  })

  it('should select one element, or add and remove one with shift', async () => {
    const editor = await loadEditor()

    editor.select('e1', false)
    expect(editor.selectedKeys.value).toEqual(['e1'])
    editor.select('e2', true)
    expect(editor.selectedKeys.value).toEqual(['e1', 'e2'])
    editor.select('e1', true)
    expect(editor.selectedKeys.value).toEqual(['e2'])
    editor.select('e1', false)
    expect(editor.selectedKeys.value).toEqual(['e1'])
  })

  it('should drop a removed element from the selection', async () => {
    const editor = await loadEditor()
    editor.select('e1', false)
    editor.select('e2', true)

    editor.apply((plan) => removeElements(plan, ['e1']))

    expect(editor.selectedKeys.value).toEqual(['e2'])
  })

  describe('undo and redo', () => {
    const xOf = (editor: ReturnType<typeof useSeatingEditor>) =>
      editor.draft.value!.elements[0].x

    it('should take a change back and bring it again', async () => {
      const editor = await loadEditor()
      expect(editor.canUndo.value).toBe(false)
      editor.apply((plan) => moveElements(plan, ['e1'], 200, 0))

      editor.undo()
      expect(xOf(editor)).toBe(100)
      expect(editor.isDirty.value).toBe(false)
      expect(editor.canUndo.value).toBe(false)
      expect(editor.canRedo.value).toBe(true)

      editor.redo()
      expect(xOf(editor)).toBe(300)
      expect(editor.canRedo.value).toBe(false)
    })

    it('should drop what could be redone once a new change comes', async () => {
      const editor = await loadEditor()
      editor.apply((plan) => moveElements(plan, ['e1'], 200, 0))
      editor.undo()

      editor.apply((plan) => moveElements(plan, ['e1'], 0, 100))

      expect(editor.canRedo.value).toBe(false)
    })

    it('should take back changes with one merge key in one step', async () => {
      const editor = await loadEditor()
      editor.apply((plan) => moveElements(plan, ['e1'], 10, 0), 'drag:1')
      editor.apply((plan) => moveElements(plan, ['e1'], 10, 0), 'drag:1')
      editor.apply((plan) => moveElements(plan, ['e1'], 10, 0), 'drag:2')

      editor.undo()
      expect(xOf(editor)).toBe(120)
      editor.undo()
      expect(xOf(editor)).toBe(100)
      expect(editor.canUndo.value).toBe(false)
    })

    it('should start a new step for a merge key after an undo', async () => {
      const editor = await loadEditor()
      editor.apply((plan) => ({ ...plan, name: 'A' }), 'name')
      editor.undo()

      editor.apply((plan) => ({ ...plan, name: 'B' }), 'name')
      editor.undo()

      expect(editor.draft.value!.name).toBe('Halle')
    })

    it('should drop an element the undo takes away from the selection', async () => {
      const editor = await loadEditor()
      editor.apply((plan) => setSeatCount(plan, 'e1', SeatingSide.LEFT, 1))
      editor.apply((plan) => removeElements(plan, ['e2']))
      editor.select('e1', false)
      editor.undo()
      editor.select('e2', true)

      editor.redo()

      expect(editor.selectedKeys.value).toEqual(['e1'])
    })

    it('should keep the current occupants when it goes back', async () => {
      const editor = await loadEditor()
      editor.apply((plan) => moveElements(plan, ['e1'], 200, 0))
      apiGet.mockResolvedValueOnce(createPlan({ 11: bob }))
      await editor.refreshOccupants()

      editor.undo()

      const { seats } = editor.draft.value!.elements[0]
      expect(seats.map(({ occupant }) => occupant?.username)).toEqual([
        'bob',
        undefined,
        undefined,
        undefined,
      ])
    })

    it('should forget the history after a save', async () => {
      const editor = await loadEditor()
      editor.apply((plan) => moveElements(plan, ['e2'], 0, 100))
      apiEdit.mockResolvedValue(true)
      apiGet.mockResolvedValueOnce(createPlan())
      await editor.save()
      expect(editor.canUndo.value).toBe(false)
    })
  })

  it('should save a layout that unseats nobody and reload it', async () => {
    const editor = await loadEditor()
    editor.apply((plan) => moveElements(plan, ['e2'], 0, 100))
    const body = toEditBody(editor.draft.value!, [])
    apiEdit.mockResolvedValue(true)
    apiGet.mockResolvedValueOnce(createPlan())

    expect(await editor.save()).toBe('saved')
    expect(apiEdit).toHaveBeenCalledExactlyOnceWith(
      5,
      { ...body, version: 3 },
      expect.any(Function),
    )
    expect(apiGet).toHaveBeenCalledTimes(2)
  })

  it('should keep the draft and mark it stale when another save came in meanwhile', async () => {
    const editor = await loadEditor()
    editor.apply((plan) => moveElements(plan, ['e2'], 0, 100))
    const changed = editor.draft.value
    apiEdit.mockImplementation(
      async (
        _id: number,
        _body: unknown,
        onError: (code: unknown) => boolean,
      ) => {
        // the banner says so instead of a toast
        expect(onError('seatingPlanChanged')).toBe(true)
        return null
      },
    )
    apiGet.mockResolvedValueOnce({ ...createPlan(), version: 4 })

    expect(await editor.save()).toBe('failed')
    expect(editor.saved.value!.version).toBe(4)
    expect(editor.draft.value).toEqual(changed)
    expect(editor.isDirty.value).toBe(true)
    expect(editor.isStale.value).toBe(true)
    expect(editor.canUndo.value).toBe(true)

    // the next save carries the stored version and overwrites
    apiEdit.mockReset()
    apiEdit.mockResolvedValue(true)
    apiGet.mockResolvedValueOnce({ ...createPlan(), version: 5 })
    expect(await editor.save()).toBe('saved')
    expect(apiEdit.mock.calls[0][1]).toMatchObject({ version: 4 })
    expect(editor.isStale.value).toBe(false)
  })

  it('should load the stored plan as one undoable step when the stale draft is discarded', async () => {
    const editor = await loadEditor()
    editor.apply((plan) => moveElements(plan, ['e2'], 0, 100))
    apiEdit.mockImplementation(
      async (
        _id: number,
        _body: unknown,
        onError: (code: unknown) => boolean,
      ) => {
        onError('seatingPlanChanged')
        return null
      },
    )
    const stored = { ...createPlan(), name: 'Turnhalle', version: 4 }
    apiGet.mockResolvedValueOnce(stored)
    await editor.save()

    editor.discard()

    expect(editor.draft.value).toEqual(toDraft(stored))
    expect(editor.isStale.value).toBe(false)
    expect(editor.canUndo.value).toBe(true)
  })

  it('should not ask about removals again when another save came in meanwhile', async () => {
    const editor = await loadEditor()
    editor.apply((plan) => removeElements(plan, ['e1']))
    await editor.save()
    apiEdit.mockImplementation(
      async (
        _id: number,
        _body: unknown,
        onError: (code: unknown) => boolean,
      ) => {
        onError('seatingPlanChanged')
        return null
      },
    )
    apiGet.mockResolvedValueOnce(createPlan({ 12: bob, 14: anna }))

    expect(await editor.confirmAndSave()).toBe('failed')
    expect(apiGet).toHaveBeenCalledTimes(2)
    expect(editor.pendingRemovals.value).toEqual([])
    expect(editor.saved.value).toEqual(createPlan({ 12: bob, 14: anna }))
    // the next save asks again, about the seats of the stored plan
    expect(editor.draft.value!.elements.map(({ key }) => key)).toEqual(['e2'])
  })

  it('should ask before saving a layout that removes a taken seat', async () => {
    const editor = await loadEditor()
    editor.apply((plan) => setSeatCount(plan, 'e1', SeatingSide.BOTTOM, 1))

    expect(await editor.save()).toBe('confirm')
    expect(editor.pendingRemovals.value).toEqual([
      { seatId: 14, userId: 7, username: 'anna', label: '4' },
    ])
    expect(apiEdit).not.toHaveBeenCalled()
  })

  it('should send exactly the confirmed removals', async () => {
    const editor = await loadEditor()
    editor.apply((plan) => setSeatCount(plan, 'e1', SeatingSide.BOTTOM, 1))
    await editor.save()
    apiEdit.mockResolvedValue(true)
    apiGet.mockResolvedValueOnce(createPlan({}))

    expect(await editor.confirmAndSave()).toBe('saved')
    expect(apiEdit).toHaveBeenCalledExactlyOnceWith(
      5,
      expect.objectContaining({
        confirmedRemovals: [{ seatId: 14, userId: 7 }],
        version: 3,
      }),
      expect.any(Function),
    )
    expect(editor.pendingRemovals.value).toEqual([])
  })

  it('should ask again when someone else sat down on a removed seat meanwhile', async () => {
    const editor = await loadEditor()
    editor.apply((plan) => removeElements(plan, ['e1']))
    await editor.save()
    apiEdit.mockResolvedValue(null)
    apiGet.mockResolvedValueOnce(createPlan({ 12: bob, 14: anna }))

    expect(await editor.confirmAndSave()).toBe('confirm')
    expect(editor.pendingRemovals.value).toEqual([
      { seatId: 12, userId: 9, username: 'bob', label: '2' },
      { seatId: 14, userId: 7, username: 'anna', label: '4' },
    ])
    // the layout stays as the admin left it
    expect(editor.draft.value!.elements.map(({ key }) => key)).toEqual(['e2'])
  })

  it('should report a failed save that unseats the same people', async () => {
    const editor = await loadEditor()
    editor.apply((plan) => removeElements(plan, ['e1']))
    await editor.save()
    apiEdit.mockResolvedValue(null)
    apiGet.mockResolvedValueOnce(createPlan())

    expect(await editor.confirmAndSave()).toBe('failed')
    expect(editor.pendingRemovals.value).toEqual([
      { seatId: 14, userId: 7, username: 'anna', label: '4' },
    ])
  })

  it('should report a failed save when nobody sits on a removed seat anymore', async () => {
    const editor = await loadEditor()
    editor.apply((plan) => removeElements(plan, ['e1']))
    await editor.save()
    apiEdit.mockResolvedValue(null)
    apiGet.mockResolvedValueOnce(createPlan({}))

    expect(await editor.confirmAndSave()).toBe('failed')
    expect(editor.pendingRemovals.value).toEqual([])
  })

  it('should refresh the occupants and keep the unsaved layout', async () => {
    const editor = await loadEditor()
    editor.apply((plan) => moveElements(plan, ['e1'], 200, 0))
    apiGet.mockResolvedValueOnce(createPlan({ 11: bob }))

    await editor.refreshOccupants()

    const table = editor.draft.value!.elements.find(({ key }) => key === 'e1')!
    expect(table.x).toBe(300)
    expect(
      table.seats.map(({ label, occupant }) => [label, occupant?.username]),
    ).toEqual([
      ['1', 'bob'],
      ['2', undefined],
      ['3', undefined],
      ['4', undefined],
    ])
    expect(editor.saved.value!.elements[0].seats[0].occupant).toEqual(bob)
    expect(editor.saved.value!.elements[0].x).toBe(100)
    expect(editor.isDirty.value).toBe(true)
  })

  it('should keep the occupants when the reload fails', async () => {
    const editor = await loadEditor()
    apiGet.mockResolvedValueOnce(null)

    await editor.refreshOccupants()

    expect(editor.draft.value).toEqual(toDraft(createPlan()))
  })
})
