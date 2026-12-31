// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, type PropType } from 'vue'
import { VTextField } from 'vuetify/components'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { TimetableActivity } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import useSettings from '~/composables/useSettings'
import DialogTimetableEvent from './DialogTimetableEvent.vue'

vi.mock('~/composables/pages/gaming/useTimetable', () => ({
  default: vi.fn(),
}))

const lanPartyStart = new Date('2026-10-16T16:00:00.000Z')
const lanPartyEnd = new Date('2026-10-18T12:00:00.000Z')

const event: TimetableActivity = {
  kind: 'entry',
  id: 5,
  title: 'Tournament',
  details: 'Bring your own mouse',
  start: '2026-10-16T18:00:00.000Z',
  end: '2026-10-16T20:30:00.000Z',
}

type Rule = (value: string | undefined) => true | string

// A text field instead of the day select and the time autocomplete, which takes part in the form's validation with
// the rules the dialog hands the picker
const FormDayTimePicker = defineComponent({
  props: {
    modelValue: { type: String, default: '' },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    name: { type: String, required: true },
    rules: { type: Array as PropType<Rule[]>, default: () => [] },
  },
  emits: ['update:modelValue'],
  setup:
    (props, { emit }) =>
    () =>
      h(VTextField, {
        'label': props.name,
        'data-start': props.start.toISOString(),
        'data-end': props.end.toISOString(),
        'modelValue': props.modelValue,
        'rules': props.rules,
        'onUpdate:modelValue': (value: string) => {
          emit('update:modelValue', value)
        },
      }),
})

const mockTimetable = () => {
  const $timetable = {
    apiList: vi.fn(),
    apiListReminders: vi.fn(),
    apiCreate: vi.fn().mockResolvedValue({ id: 7 }),
    apiUpdate: vi.fn().mockResolvedValue({ id: 5 }),
    apiDelete: vi.fn(),
    isAllowedToUpdate: computed(() => true),
    isAllowedToDelete: computed(() => true),
    isAllowedToAdd: computed(() => true),
    isAllowedToRemind: computed(() => false),
    isAllowedToRemindTournament: computed(() => false),
    reminders: ref(new Set<number>()),
    tournamentReminders: ref(new Set<number>()),
    loadReminders: vi.fn(),
    toggleReminder: vi.fn(),
    toggleTournamentReminder: vi.fn(),
  }
  vi.mocked(useTimetable).mockReturnValue($timetable)
  return $timetable
}

const renderDialog = (data?: TimetableActivity) => {
  return renderComponent(DialogTimetableEvent, {
    props: { modelValue: true, data },
    global: {
      stubs: { FormDayTimePicker },
    },
  })
}

const getTitle = () => screen.getByLabelText('pages.timetable.dialog.title')
const getDetails = () => screen.getByLabelText('pages.timetable.dialog.details')

const fillForm = async () => {
  await userEvent.type(getTitle(), 'LAN opening')
  await userEvent.type(getDetails(), 'Welcome everyone')
  await userEvent.type(screen.getByLabelText('start'), event.start)
  // the start already filled in an end an hour after it
  await userEvent.clear(screen.getByLabelText('end'))
  await userEvent.type(screen.getByLabelText('end'), event.end)
}

describe('DialogTimetableEvent', () => {
  beforeEach(() => {
    const { settings } = useSettings()
    settings.value.config.lanPartyStart = lanPartyStart
    settings.value.config.lanPartyEnd = lanPartyEnd
  })

  it('should open an empty form to add an event', async () => {
    mockTimetable()

    renderDialog()

    expect(
      await screen.findByText('pages.timetable.dialog.header'),
    ).toBeInTheDocument()
    expect(getTitle()).toHaveValue('')
    expect(getDetails()).toHaveValue('')
    expect(screen.getByLabelText('start')).toHaveValue('')
    expect(screen.getByLabelText('end')).toHaveValue('')
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
  })

  it.each(['start', 'end'])(
    'should only offer days of the LAN party for the %s',
    (name) => {
      mockTimetable()

      renderDialog()

      // the attributes sit on the field around the input
      const picker = screen.getByLabelText(name).closest('[data-start]')
      expect(picker).toHaveAttribute('data-start', lanPartyStart.toISOString())
      expect(picker).toHaveAttribute('data-end', lanPartyEnd.toISOString())
    },
  )

  it('should create the event, emit it with its id and close', async () => {
    const $timetable = mockTimetable()
    const view = renderDialog()

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    const created = {
      title: 'LAN opening',
      details: 'Welcome everyone',
      start: event.start,
      end: event.end,
    }
    expect($timetable.apiCreate).toHaveBeenCalledExactlyOnceWith(created)
    expect(view.emitted('save')).toEqual([
      [{ ...created, kind: 'entry', id: 7 }],
    ])
    expect(view.emitted('update:modelValue')).toEqual([[false]])
    expect(getTitle()).toHaveValue('')
    expect(getDetails()).toHaveValue('')
  })

  it('should create an event without details', async () => {
    const $timetable = mockTimetable()
    renderDialog()
    await fillForm()

    await userEvent.clear(getDetails())
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    await waitFor(() => {
      expect($timetable.apiCreate).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ title: 'LAN opening', details: '' }),
      )
    })
  })

  it('should not create an event without title', async () => {
    const $timetable = mockTimetable()
    renderDialog()
    await fillForm()

    await userEvent.clear(getTitle())
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect($timetable.apiCreate).not.toHaveBeenCalled()
    expect(
      await screen.findByText('form.validation.required'),
    ).toBeInTheDocument()
  })

  it('should keep the dialog open when creating fails', async () => {
    const $timetable = mockTimetable()
    $timetable.apiCreate.mockResolvedValue(null)
    const view = renderDialog()

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect($timetable.apiCreate).toHaveBeenCalledOnce()
    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(getTitle()).toHaveValue('LAN opening')
  })

  it('should fill in an end an hour after the start', async () => {
    mockTimetable()
    renderDialog()

    await userEvent.click(screen.getByLabelText('start'))
    await userEvent.paste(event.start)

    expect(screen.getByLabelText('end')).toHaveValue('2026-10-16T19:00:00.000Z')
  })

  // the picker offers the party days only, so an hour after a late start on the last day would be no choice of it
  it('should stop the end it fills in at the last time of the last party day', async () => {
    mockTimetable()
    renderDialog()

    await userEvent.click(screen.getByLabelText('start'))
    // 23:30 in Berlin on the last party day, the end an hour later would be past midnight
    await userEvent.paste('2026-10-18T21:30:00.000Z')

    expect(screen.getByLabelText('end')).toHaveValue('2026-10-18T21:45:00.000Z')
  })

  it('should leave the end empty for a start at the last time of the party', async () => {
    mockTimetable()
    renderDialog()

    await userEvent.click(screen.getByLabelText('start'))
    await userEvent.paste('2026-10-18T21:45:00.000Z')

    expect(screen.getByLabelText('end')).toHaveValue('')
  })

  it('should keep an end that is set when the start changes', async () => {
    mockTimetable()
    renderDialog(event)

    await userEvent.clear(screen.getByLabelText('start'))
    await userEvent.paste('2026-10-16T19:00:00.000Z')

    expect(screen.getByLabelText('end')).toHaveValue(event.end)
  })

  it('should not create an event that ends before it starts', async () => {
    const $timetable = mockTimetable()
    renderDialog()
    await fillForm()

    await userEvent.clear(screen.getByLabelText('end'))
    await userEvent.type(
      screen.getByLabelText('end'),
      '2026-10-16T17:00:00.000Z',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('pages.timetable.dialog.endBeforeStart'),
    ).toBeInTheDocument()
    expect($timetable.apiCreate).not.toHaveBeenCalled()
  })

  it('should close without saving on cancel', async () => {
    const $timetable = mockTimetable()
    const view = renderDialog()

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'form.cancel' }))

    expect($timetable.apiCreate).not.toHaveBeenCalled()
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should be titled for editing in edit mode', async () => {
    renderDialog(event)

    expect(
      await screen.findByText('pages.timetable.dialog.editHeader'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('pages.timetable.dialog.header'),
    ).not.toBeInTheDocument()
  })

  it('should fill the form with the event to edit', () => {
    mockTimetable()

    renderDialog(event)

    expect(getTitle()).toHaveValue('Tournament')
    expect(getDetails()).toHaveValue('Bring your own mouse')
    expect(screen.getByLabelText('start')).toHaveValue(event.start)
    expect(screen.getByLabelText('end')).toHaveValue(event.end)
    expect(
      screen.getByRole('button', { name: 'form.edit' }),
    ).toBeInTheDocument()
  })

  it('should update the event, emit it and close', async () => {
    const $timetable = mockTimetable()
    const view = renderDialog({ ...event })

    await userEvent.clear(getTitle())
    await userEvent.type(getTitle(), 'Finals')
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    const updated = {
      title: 'Finals',
      details: 'Bring your own mouse',
      start: event.start,
      end: event.end,
    }
    expect($timetable.apiUpdate).toHaveBeenCalledExactlyOnceWith(
      5,
      {
        ...updated,
        loaded: {
          title: 'Tournament',
          details: 'Bring your own mouse',
          start: event.start,
          end: event.end,
        },
      },
      expect.any(Function),
    )
    expect($timetable.apiCreate).not.toHaveBeenCalled()
    expect(view.emitted('edit')).toEqual([
      [{ ...updated, kind: 'entry', id: 5 }],
    ])
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should keep the dialog open when updating fails', async () => {
    const $timetable = mockTimetable()
    $timetable.apiUpdate.mockResolvedValue(null)
    const view = renderDialog({ ...event })

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect($timetable.apiUpdate).toHaveBeenCalledOnce()
    expect(view.emitted('edit')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(getTitle()).toHaveValue('Tournament')
  })

  // another edit saved meanwhile, the form can't be saved over it
  it('should close and ask for a reload when the event changed meanwhile', async () => {
    const $timetable = mockTimetable()
    $timetable.apiUpdate.mockImplementation(
      async (
        _id: number,
        _body: unknown,
        onError: (code: unknown) => boolean,
      ) => {
        onError('timetableEntryChanged')
        return null
      },
    )
    const view = renderDialog({ ...event })

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(view.emitted('changed')).toHaveLength(1)
    expect(view.emitted('edit')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should clear the form when the event to edit is removed', async () => {
    mockTimetable()
    const view = renderDialog({ ...event })

    await view.rerender({ data: undefined })

    expect(getTitle()).toHaveValue('')
    expect(getDetails()).toHaveValue('')
    expect(screen.getByLabelText('start')).toHaveValue('')
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
  })
})
