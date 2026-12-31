// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { fireEvent } from '@testing-library/vue'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogDutyShift from './DialogDutyShift.vue'

const { create, update, apiUsers } = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  apiUsers: vi.fn(),
}))
vi.mock('~/composables/pages/general/useDuty', () => ({
  default: () => ({ create, update, apiUsers }),
}))

const shift: DutyShiftEntry = {
  id: 4,
  title: 'Door',
  user: { id: 2, displayName: 'Alyx' },
  start: '2019-11-22T10:00:00.000Z',
  end: '2019-11-22T12:00:00.000Z',
  note: null,
  offered: false,
}

const setDate = async (label: string, value: string) => {
  const field = screen.getByLabelText(label)
  await fireEvent.update(field, value)
}

describe('DialogDutyShift', () => {
  beforeEach(() => {
    create.mockReset().mockResolvedValue(true)
    update.mockReset().mockResolvedValue('saved')
    apiUsers.mockReset().mockResolvedValue([])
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
      expectedUserId: 2,
    })
    expect(view.emitted('edit')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('closes without an edit event when the shift changed hands', async () => {
    update.mockResolvedValue('holderChanged')
    const view = renderComponent(DialogDutyShift, {
      props: { modelValue: true, data: shift },
    })

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })
    expect(view.emitted('edit')).toBeUndefined()
  })

  it('stays open when the edit failed', async () => {
    update.mockResolvedValue('failed')
    const view = renderComponent(DialogDutyShift, {
      props: { modelValue: true, data: shift },
    })

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(update).toHaveBeenCalledTimes(1)
    })
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(view.emitted('edit')).toBeUndefined()
  })

  it('offers the users of the duty route', async () => {
    apiUsers.mockResolvedValue([
      { id: 2, displayName: 'Alyx' },
      { id: 3, displayName: 'Barney' },
    ])
    renderComponent(DialogDutyShift, { props: { modelValue: true } })

    await waitFor(() => {
      expect(apiUsers).toHaveBeenCalled()
    })
    await userEvent.click(screen.getByLabelText('pages.duty.dialog.user'))

    expect(await screen.findByText('Barney')).toBeTruthy()
    expect(screen.getByText('Alyx')).toBeTruthy()
  })

  it('keeps the assigned user that the route no longer lists', async () => {
    apiUsers.mockResolvedValue([{ id: 3, displayName: 'Barney' }])
    renderComponent(DialogDutyShift, {
      props: { modelValue: true, data: shift },
    })

    await waitFor(() => {
      expect(apiUsers).toHaveBeenCalled()
    })
    await userEvent.click(screen.getByLabelText('pages.duty.dialog.user'))

    expect(await screen.findByText('Barney')).toBeTruthy()
    expect(screen.getAllByText('Alyx').length).toBeGreaterThan(0)
  })
})
