// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { fireEvent } from '@testing-library/vue'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import DialogDutyShift from './DialogDutyShift.vue'

const { create, update, apiUsers, createSeries } = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  apiUsers: vi.fn(),
  createSeries: vi.fn(),
}))
vi.mock('~/composables/pages/general/useDuty', () => ({
  default: () => ({
    create,
    update,
    apiUsers,
    createSeries,
    isAllowedToCreateSeries: { value: true },
  }),
}))

const shift: DutyShiftEntry = {
  id: 4,
  title: 'Door',
  user: { id: 2, displayName: 'Alyx' },
  start: '2019-11-22T10:00:00.000Z',
  end: '2019-11-22T12:00:00.000Z',
  note: null,
  offered: false,
  seriesId: null,
}

// The fields take the wall clock of the party's zone, Europe/Berlin (UTC+1 in November), so 10:00 is sent as 09:00Z,
// whatever zone the machine running the spec is set to (try `TZ=America/New_York`).
const setDate = async (label: string, value: string) => {
  const field = screen.getByLabelText(label)
  await fireEvent.update(field, value)
}

describe('DialogDutyShift', () => {
  beforeEach(() => {
    create.mockReset().mockResolvedValue(true)
    update.mockReset().mockResolvedValue('saved')
    apiUsers.mockReset().mockResolvedValue([])
    createSeries.mockReset().mockResolvedValue(true)
  })

  // The series of a 4 hour shift from 08:00 on the 22nd, back to back, as the spec sets it up
  const openSeries = async () => {
    // The fields take the device's time, while the preview and the party's end are in the party's zone: giving the
    // party the device's zone keeps the specs passing on a machine in any zone
    useSettings().settings.value.config.timeZone =
      Intl.DateTimeFormat().resolvedOptions().timeZone
    const view = renderComponent(DialogDutyShift, {
      props: { modelValue: true },
    })
    await userEvent.type(
      screen.getByLabelText('pages.duty.dialog.title'),
      'Door',
    )
    await setDate('pages.duty.dialog.start', '2019-11-22T08:00')
    await setDate('pages.duty.dialog.end', '2019-11-22T12:00')
    await userEvent.click(screen.getByLabelText('pages.duty.dialog.repeat'))
    return view
  }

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
      start: '2019-11-22T09:00:00.000Z',
      end: '2019-11-22T11:00:00.000Z',
      note: '',
    })
    expect(view.emitted('save')).toHaveLength(1)
  })

  it('shows the times of a shift in the party zone, whatever zone the device is set to', () => {
    renderComponent(DialogDutyShift, {
      props: { modelValue: true, data: shift },
    })

    expect(
      screen.getByLabelText<HTMLInputElement>('pages.duty.dialog.start').value,
    ).toBe('2019-11-22T11:00')
    expect(
      screen.getByLabelText<HTMLInputElement>('pages.duty.dialog.end').value,
    ).toBe('2019-11-22T13:00')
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

  it('closes with an edit event when the shift changed hands, so the page reloads its list', async () => {
    update.mockResolvedValue('holderChanged')
    const view = renderComponent(DialogDutyShift, {
      props: { modelValue: true, data: shift },
    })

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })
    expect(view.emitted('edit')).toHaveLength(1)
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

  it('drops an edit a cancel discarded when the same shift opens again', async () => {
    const view = renderComponent(DialogDutyShift, {
      props: { modelValue: true, data: shift },
    })
    const title = screen.getByLabelText('pages.duty.dialog.title')
    await userEvent.clear(title)
    await userEvent.type(title, 'Bar')

    await view.rerender({ modelValue: false, data: shift })
    await view.rerender({ modelValue: true, data: shift })

    expect(screen.getByLabelText('pages.duty.dialog.title')).toHaveValue('Door')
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
  it('finds a user by typing and saves the pick', async () => {
    apiUsers.mockResolvedValue([
      { id: 2, displayName: 'Alyx' },
      { id: 3, displayName: 'Barney' },
    ])
    renderComponent(DialogDutyShift, { props: { modelValue: true } })
    await waitFor(() => {
      expect(apiUsers).toHaveBeenCalled()
    })

    await userEvent.type(
      screen.getByLabelText('pages.duty.dialog.title'),
      'Door',
    )
    await userEvent.type(
      screen.getByLabelText('pages.duty.dialog.user'),
      'Barn',
    )
    expect(screen.queryByRole('option', { name: 'Alyx' })).toBeNull()
    await userEvent.click(await screen.findByRole('option', { name: 'Barney' }))
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    await waitFor(() => {
      expect(create).toHaveBeenCalledTimes(1)
    })
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 3 }) as unknown,
    )
  })

  it('frees a shift when the holder is cleared', async () => {
    renderComponent(DialogDutyShift, {
      props: { modelValue: true, data: shift },
    })
    await waitFor(() => {
      expect(apiUsers).toHaveBeenCalled()
    })

    const field = screen
      .getByTestId('duty-dialog-user')
      .querySelector<HTMLElement>('.v-field__clearable .v-icon')
    expect(field).not.toBeNull()
    await userEvent.click(field!)
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(update).toHaveBeenCalledTimes(1)
    })
    expect(update).toHaveBeenCalledWith(
      4,
      expect.objectContaining({ userId: null, expectedUserId: 2 }) as unknown,
    )
  })

  it('checks the end again when the start moves past it', async () => {
    renderComponent(DialogDutyShift, { props: { modelValue: true } })

    await setDate('pages.duty.dialog.start', '2019-11-22T10:00')
    await setDate('pages.duty.dialog.end', '2019-11-22T12:00')
    expect(
      screen.queryByText('pages.duty.dialog.endAfterStart'),
    ).not.toBeInTheDocument()

    await setDate('pages.duty.dialog.start', '2019-11-22T13:00')
    expect(
      await screen.findByText('pages.duty.dialog.endAfterStart'),
    ).toBeInTheDocument()

    await setDate('pages.duty.dialog.start', '2019-11-22T11:00')
    await waitFor(() => {
      expect(
        screen.queryByText('pages.duty.dialog.endAfterStart'),
      ).not.toBeInTheDocument()
    })
  })

  describe('picker by availability', () => {
    // the shift runs 10:00 to 12:00 UTC
    const range = (start: string, end: string) => ({
      start: `2019-11-22T${start}:00.000Z`,
      end: `2019-11-22T${end}:00.000Z`,
      note: null,
    })
    const availability = [
      {
        userId: 4,
        displayName: 'Cara',
        ranges: [range('11:00', '14:00')],
        preferences: 'rather mornings',
      },
      {
        userId: 3,
        displayName: 'Barney',
        ranges: [range('09:00', '13:00')],
        preferences: '',
      },
    ]
    const otherShift: DutyShiftEntry = {
      ...shift,
      id: 9,
      user: { id: 3, displayName: 'Barney' },
      start: '2019-11-22T11:00:00.000Z',
      end: '2019-11-22T13:00:00.000Z',
    }

    const openPicker = async () => {
      apiUsers.mockResolvedValue([
        { id: 2, displayName: 'Alyx' },
        { id: 3, displayName: 'Barney' },
        { id: 4, displayName: 'Cara' },
      ])
      renderComponent(DialogDutyShift, {
        props: {
          modelValue: true,
          data: shift,
          availability,
          shifts: [shift, otherShift],
        },
      })
      await waitFor(() => {
        expect(apiUsers).toHaveBeenCalled()
      })
      await userEvent.click(screen.getByLabelText('pages.duty.dialog.user'))
      await screen.findAllByRole('option')
    }

    it('sorts the holder picker by availability', async () => {
      await openPicker()

      expect(
        Array.from(document.querySelectorAll('.v-list-subheader')).map(
          (header) => header.textContent,
        ),
      ).toEqual([
        'pages.duty.picker.available',
        'pages.duty.picker.partial',
        'pages.duty.picker.others',
      ])
      const options = screen.getAllByRole('option')
      expect(options.map((option) => option.textContent)).toEqual([
        expect.stringContaining('Barney') as unknown,
        expect.stringContaining('Cara') as unknown,
        expect.stringContaining('Alyx') as unknown,
      ])
      expect(options[1]).toHaveTextContent('rather mornings')
    })

    it('warns about a helper holding an overlapping shift', async () => {
      await openPicker()

      const [barney, cara, alyx] = screen.getAllByRole('option')
      expect(within(barney).getByTestId('duty-picker-overlap')).toBeTruthy()
      expect(within(cara).queryByTestId('duty-picker-overlap')).toBeNull()
      // the shift being edited is no overlap with itself
      expect(within(alyx).queryByTestId('duty-picker-overlap')).toBeNull()
    })

    it('shows no subheaders while nobody entered a time', async () => {
      apiUsers.mockResolvedValue([{ id: 3, displayName: 'Barney' }])
      renderComponent(DialogDutyShift, {
        props: { modelValue: true, data: shift },
      })
      await waitFor(() => {
        expect(apiUsers).toHaveBeenCalled()
      })
      await userEvent.click(screen.getByLabelText('pages.duty.dialog.user'))
      await screen.findAllByRole('option')

      expect(document.querySelectorAll('.v-list-subheader')).toHaveLength(0)
    })
  })

  describe('series', () => {
    it('previews the shifts of a series', async () => {
      await openSeries()
      await setDate('pages.duty.dialog.lastStart', '2019-11-23T00:00')

      const shifts = await screen.findAllByTestId('duty-series-shift')
      // 08:00, 12:00, 16:00, 20:00 and 00:00 of the next day, back to back
      expect(shifts).toHaveLength(5)
      expect(shifts[0].textContent).toContain('2019-11-22 08:00 – 12:00')
      expect(shifts[4].textContent).toContain('2019-11-23 00:00 – 04:00')
    })

    it('turns a count into the last start', async () => {
      await openSeries()
      await userEvent.click(screen.getByLabelText('pages.duty.dialog.byCount'))
      await fireEvent.update(
        screen.getByLabelText('pages.duty.dialog.count'),
        '3',
      )
      await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

      await waitFor(() => {
        expect(createSeries).toHaveBeenCalledTimes(1)
      })
      expect(createSeries).toHaveBeenCalledWith(
        expect.objectContaining({
          firstStart: '2019-11-22T07:00:00.000Z',
          lastStart: '2019-11-22T15:00:00.000Z',
        }) as unknown,
      )
    })

    it('moves the untouched last start along with the start', async () => {
      await openSeries()
      await setDate('pages.duty.dialog.start', '2019-11-22T09:00')
      await setDate('pages.duty.dialog.end', '2019-11-22T13:00')

      expect(
        screen.getByLabelText<HTMLInputElement>('pages.duty.dialog.lastStart')
          .value,
      ).toBe('2019-11-22T09:00')
    })

    it('creates the series', async () => {
      const view = await openSeries()
      await setDate('pages.duty.dialog.lastStart', '2019-11-22T16:00')
      await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

      await waitFor(() => {
        expect(createSeries).toHaveBeenCalledTimes(1)
      })
      expect(createSeries).toHaveBeenCalledWith({
        title: 'Door',
        note: '',
        firstStart: '2019-11-22T07:00:00.000Z',
        lastStart: '2019-11-22T15:00:00.000Z',
        durationMinutes: 240,
        intervalMinutes: 240,
      })
      expect(create).not.toHaveBeenCalled()
      expect(view.emitted('save')).toHaveLength(1)
    })

    it('blocks the save for more than 100 shifts', async () => {
      await openSeries()
      await userEvent.click(screen.getByLabelText('pages.duty.dialog.byCount'))
      await fireEvent.update(
        screen.getByLabelText('pages.duty.dialog.count'),
        '101',
      )

      expect(await screen.findByTestId('duty-series-too-many')).toBeTruthy()
      const submit = screen.getByRole('button', { name: 'form.submit' })
      expect(submit.hasAttribute('disabled')).toBe(true)
    })

    it('blocks the save for a last shift that ends after the party', async () => {
      // a date, which the settings read as its UTC midnight: the party ends at 00:00 of the 23rd
      useSettings().settings.value.config.lanPartyEnd = new Date('2019-11-22')
      await openSeries()
      await setDate('pages.duty.dialog.lastStart', '2019-11-23T04:00')

      expect(await screen.findByTestId('duty-series-after-end')).toBeTruthy()
      const submit = screen.getByRole('button', { name: 'form.submit' })
      expect(submit.hasAttribute('disabled')).toBe(true)

      await setDate('pages.duty.dialog.lastStart', '2019-11-22T16:00')

      await waitFor(() => {
        expect(screen.queryByTestId('duty-series-after-end')).toBeNull()
      })
      expect(submit.hasAttribute('disabled')).toBe(false)
    })

    it('offers no repeat when editing a shift', async () => {
      renderComponent(DialogDutyShift, {
        props: { modelValue: true, data: shift },
      })

      expect(screen.queryByTestId('duty-dialog-repeat')).toBeNull()
    })
  })
})
