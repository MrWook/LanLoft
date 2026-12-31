// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { fireEvent } from '@testing-library/vue'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogDutyShift from './DialogDutyShift.vue'

const { create, update, apiList } = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  apiList: vi.fn(),
}))
vi.mock('~/composables/pages/general/useDuty', () => ({
  default: () => ({ create, update }),
}))
vi.mock('~/composables/pages/admin/useUsers', () => ({
  default: () => ({ apiList }),
}))

const shift: DutyShiftEntry = {
  id: 4,
  title: 'Door',
  user: { id: 2, displayName: 'Alyx' },
  start: '2019-11-22T10:00:00.000Z',
  end: '2019-11-22T12:00:00.000Z',
  note: null,
}

const setDate = async (label: string, value: string) => {
  const field = screen.getByLabelText(label)
  await fireEvent.update(field, value)
}

describe('DialogDutyShift', () => {
  beforeEach(() => {
    create.mockReset().mockResolvedValue(true)
    update.mockReset().mockResolvedValue(true)
    apiList.mockReset().mockResolvedValue([])
  })

  it('creates an unassigned shift with ISO dates and a trimmed title', async () => {
    const view = renderComponent(DialogDutyShift, {
      props: { modelValue: true },
    })

    await userEvent.type(
      screen.getByLabelText('pages.duty.dialog.title'),
      ' Door ',
    )
    await setDate('pages.duty.dialog.start', '2019-11-22T10:00')
    await setDate('pages.duty.dialog.end', '2019-11-22T12:00')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    await waitFor(() => {
      expect(create).toHaveBeenCalledTimes(1)
    })
    expect(create).toHaveBeenCalledWith({
      title: 'Door',
      userId: null,
      start: new Date('2019-11-22T10:00').toISOString(),
      end: new Date('2019-11-22T12:00').toISOString(),
      note: '',
    })
    expect(view.emitted('save')).toHaveLength(1)
  })

  it('does not send a shift that ends before it starts', async () => {
    renderComponent(DialogDutyShift, { props: { modelValue: true } })

    await userEvent.type(
      screen.getByLabelText('pages.duty.dialog.title'),
      'Door',
    )
    await setDate('pages.duty.dialog.start', '2019-11-22T12:00')
    await setDate('pages.duty.dialog.end', '2019-11-22T10:00')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(create).not.toHaveBeenCalled()
  })

  it('edits a shift and keeps its user', async () => {
    const view = renderComponent(DialogDutyShift, {
      props: { modelValue: true, data: shift },
    })

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(update).toHaveBeenCalledTimes(1)
    })
    expect(update).toHaveBeenCalledWith(4, {
      title: 'Door',
      userId: 2,
      start: '2019-11-22T10:00:00.000Z',
      end: '2019-11-22T12:00:00.000Z',
      note: '',
    })
    expect(view.emitted('edit')).toHaveLength(1)
  })
})
