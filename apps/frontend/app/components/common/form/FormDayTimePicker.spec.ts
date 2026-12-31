// @vitest-environment jsdom
import { setTimeout } from 'node:timers/promises'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import FormDayTimePicker from './FormDayTimePicker.vue'

// Friday until Sunday, the party days stored as midnight UTC
const start = new Date('2026-10-16T00:00:00Z')
const end = new Date('2026-10-18T00:00:00Z')

// The fields are in the zone of the party, Europe/Berlin, which is 2 hours ahead of UTC in October
const SATURDAY_1430 = '2026-10-17T12:30:00.000Z'
const SUNDAY_0900 = '2026-10-18T07:00:00.000Z'
const SUNDAY_1045 = '2026-10-18T08:45:00.000Z'

const renderPicker = (
  props: {
    modelValue?: string
    name?: string
    rules?: ((value: string | undefined) => true | string)[]
  } = {},
) =>
  renderComponent(FormDayTimePicker, {
    props: { name: 'start', start, end, ...props },
  })

const getDayField = (name = 'start') =>
  screen.getByRole('combobox', { name: `pages.timetable.dialog.${name}Day` })

const getTimeField = (name = 'start') =>
  screen.getByRole('combobox', { name: `pages.timetable.dialog.${name}Time` })

const chooseDay = async (day: string) => {
  await userEvent.click(getDayField())
  await userEvent.click(await screen.findByRole('option', { name: day }))
}

const chooseTime = async (time: string) => {
  await userEvent.type(getTimeField(), time)
  await userEvent.click(await screen.findByRole('option', { name: time }))
}

describe('FormDayTimePicker', () => {
  let formatDate: ReturnType<typeof vi.fn>

  beforeEach(() => {
    // The shared i18n fake has no date formatting, this one honours the zone it is given
    formatDate = vi.fn((date: Date, options: { timeZone?: string }) =>
      new Intl.DateTimeFormat('en', {
        weekday: 'long',
        timeZone: options.timeZone,
      }).format(date),
    )
    const i18n = useI18n()
    vi.stubGlobal('useI18n', () => ({ ...i18n, d: formatDate }))
  })

  it.each(['start', 'end'])('should label the fields for %s', (name) => {
    renderPicker({ name })

    expect(getDayField(name)).toBeInTheDocument()
    expect(getTimeField(name)).toBeInTheDocument()
  })

  it('should offer every day from start to end as weekday', async () => {
    renderPicker()

    await userEvent.click(getDayField())

    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'Friday',
      'Saturday',
      'Sunday',
    ])
    expect(formatDate).toHaveBeenCalledWith(expect.any(Date), {
      key: 'weekDay',
      timeZone: 'UTC',
    })
  })

  // West of Greenwich, the device's zone would read midnight UTC as the day before.
  it('should offer the party days whatever the zone of the device', async () => {
    vi.stubEnv('TZ', 'America/Los_Angeles')
    try {
      const view = renderPicker()

      await chooseDay('Saturday')
      await chooseTime('14:30')

      expect(view.emitted('update:modelValue')).toEqual([[SATURDAY_1430]])
      await userEvent.click(getDayField())
      const options = await screen.findAllByRole('option')
      expect(options.map((option) => option.textContent)).toEqual([
        'Friday',
        'Saturday',
        'Sunday',
      ])
    } finally {
      vi.unstubAllEnvs()
    }
  })

  // A browser on a fake clock (the visual tests) named the days of a TZDate one day early, and a device outside the
  // party's zone showed its own time instead of the one of the timetable.
  it('should show an entry at noon UTC on the second day as that day in the zone of the party', async () => {
    vi.stubEnv('TZ', 'America/Los_Angeles')
    try {
      const view = renderPicker({ modelValue: '2026-10-17T12:00:00Z' })
      await flushPromises()

      expect(getDayField()).toHaveValue('Saturday')
      expect(getTimeField()).toHaveValue('14:00')
      expect(view.emitted('update:modelValue')).toBeUndefined()
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('should check the whole value with further rules at the time', async () => {
    const rule = vi.fn((value: string | undefined) =>
      value === SATURDAY_1430 ? 'too late' : true,
    )
    renderPicker({ rules: [rule] })

    await chooseDay('Saturday')
    await chooseTime('14:30')

    expect(await screen.findByText('too late')).toBeInTheDocument()
    expect(rule).toHaveBeenLastCalledWith(SATURDAY_1430)
  })

  it('should follow the zone of the party', async () => {
    useSettings().settings.value.config.timeZone = 'America/New_York'
    const view = renderPicker({ modelValue: '2026-10-17T12:00:00Z' })

    expect(getTimeField()).toHaveValue('08:00')

    await userEvent.clear(getTimeField())
    await chooseTime('09:15')

    expect(view.emitted('update:modelValue')).toEqual([
      ['2026-10-17T13:15:00.000Z'],
    ])
  })

  it('should offer the times in 15 minute steps', async () => {
    renderPicker()

    await userEvent.type(getTimeField(), '14')

    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      '14:00',
      '14:15',
      '14:30',
      '14:45',
    ])
  })

  it('should show the day and time of the value', () => {
    renderPicker({ modelValue: SATURDAY_1430 })

    expect(getDayField()).toHaveValue('Saturday')
    expect(getTimeField()).toHaveValue('14:30')
  })

  it('should emit the chosen day and time as ISO date', async () => {
    const view = renderPicker()

    await chooseDay('Saturday')
    await chooseTime('14:30')

    expect(view.emitted('update:modelValue')).toEqual([[SATURDAY_1430]])
  })

  it('should emit again when only the time changes', async () => {
    const view = renderPicker()
    await chooseDay('Sunday')
    await chooseTime('09:00')

    await userEvent.clear(getTimeField())
    await chooseTime('10:45')

    expect(view.emitted('update:modelValue').at(-1)).toEqual([SUNDAY_1045])
  })

  it('should not emit before day and time are chosen', async () => {
    const view = renderPicker()

    await chooseDay('Saturday')

    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should not emit the given value back', async () => {
    const view = renderPicker({ modelValue: SATURDAY_1430 })
    await flushPromises()

    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should show a value changed right after mounting', async () => {
    const view = renderPicker({ modelValue: SATURDAY_1430 })

    await view.rerender({ modelValue: SUNDAY_0900 })

    expect(getDayField()).toHaveValue('Sunday')
    expect(getTimeField()).toHaveValue('09:00')
  })

  it('should clear the fields when the value is reset right after choosing', async () => {
    const view = renderPicker()
    await chooseDay('Saturday')
    await chooseTime('14:30')
    await view.rerender({ modelValue: SATURDAY_1430 })

    // e.g. the timetable dialog resets its form after saving. Vuetify takes a blur within 10 ms of a mousedown in the
    // menu as one inside it and keeps the field focused, so the click waits as long as a person would at least.
    await setTimeout(15)
    await userEvent.click(document.body)
    await view.rerender({ modelValue: '' })

    expect(getDayField()).toHaveValue('')
    expect(getTimeField()).toHaveValue('')
  })

  it('should show a changed value', async () => {
    const view = renderPicker({
      modelValue: SATURDAY_1430,
    })

    await view.rerender({ modelValue: SUNDAY_0900 })

    expect(getDayField()).toHaveValue('Sunday')
    expect(getTimeField()).toHaveValue('09:00')
  })

  it('should clear the fields when the value is removed', async () => {
    const view = renderPicker({
      modelValue: SATURDAY_1430,
    })

    await view.rerender({ modelValue: '' })

    expect(getDayField()).toHaveValue('')
    expect(getTimeField()).toHaveValue('')
  })
})
