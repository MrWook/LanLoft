import { expect, vi } from 'vitest'
import { waitFor } from '@testing-library/vue'
import Sortable, { type SortableEvent } from 'sortablejs'

// jsdom can't drag, so a spec mocks Sortable (`vi.mock('sortablejs')`) and plays what it does on a drop: it moves the row
// in the DOM, then calls onUpdate. The indexes count the rows Sortable may drag, as its draggable indexes do.
export default async function dragSortableRow(from: number, to: number) {
  // The spy on the mocked method is the mock itself, and it keeps the calls of the mount.
  const create = vi.spyOn(Sortable, 'create')
  await waitFor(() => {
    expect(create).toHaveBeenCalled()
  })
  const [list, options] = create.mock.lastCall ?? []
  if (!list || !options?.onUpdate || !options.draggable) {
    throw new Error('Sortable was not created with an onUpdate')
  }
  const rows = [...list.querySelectorAll<HTMLElement>(options.draggable)]
  const item = rows.at(from)
  const target = rows.at(to)
  if (!item || !target) {
    throw new Error(`There is no row ${from} or ${to}`)
  }
  const oldIndex = [...list.children].indexOf(item)
  list.insertBefore(item, to > from ? target.nextSibling : target)
  // The handler reads only these fields of the event.
  options.onUpdate({
    item,
    from: list,
    oldIndex,
    newIndex: [...list.children].indexOf(item),
    oldDraggableIndex: from,
    newDraggableIndex: to,
  } as SortableEvent)
}
