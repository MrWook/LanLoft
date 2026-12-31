// @vitest-environment jsdom
import { setTimeout } from 'node:timers/promises'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import renderComponent from '~~/tests/utils/renderComponent'
import FormDayTimePicker from './FormDayTimePicker.vue'

// Friday until Sunday, the party days stored as midnight UTC
const start = new Date('2026-10-16T00:00:00Z')
const end = new Date('2026-10-18T00:00:00Z')

// Local times, so the expectations work in every timezone
const isoDate = (localDateTime: string) => new Date(localDateTime).toISOString()

const renderPicker = (props: { modelValue?: string; name?: string } = {}) =>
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

      expect(view.emitted('update:modelValue')).toEqual([
        [isoDate('2026-10-17T14:30:00')],
      ])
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
    renderPicker({ modelValue: isoDate('2026-10-17T14:30:00') })

    expect(getDayField()).toHaveValue('Saturday')
    expect(getTimeField()).toHaveValue('14:30')
  })

  it('should emit the chosen day and time as ISO date', async () => {
    const view = renderPicker()

    await chooseDay('Saturday')
    await chooseTime('14:30')

    expect(view.emitted('update:modelValue')).toEqual([
      [isoDate('2026-10-17T14:30:00')],
    ])
  })

  it('should emit again when only the time changes', async () => {
    const view = renderPicker()
    await chooseDay('Sunday')
    await chooseTime('09:00')

    await userEvent.clear(getTimeField())
    await chooseTime('10:45')

    expect(view.emitted('update:modelValue').at(-1)).toEqual([
      isoDate('2026-10-18T10:45:00'),
    ])
  })

  it('should not emit before day and time are chosen', async () => {
    const view = renderPicker()

    await chooseDay('Saturday')

    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should not emit the given value back', async () => {
    const view = renderPicker({ modelValue: isoDate('2026-10-17T14:30:00') })
    await flushPromises()

    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should show a value changed right after mounting', async () => {
    const view = renderPicker({ modelValue: isoDate('2026-10-17T14:30:00') })

    await view.rerender({ modelValue: isoDate('2026-10-18T09:00:00') })

    expect(getDayField()).toHaveValue('Sunday')
    expect(getTimeField()).toHaveValue('09:00')
  })

  it('should clear the fields when the value is reset right after choosing', async () => {
    const view = renderPicker()
    await chooseDay('Saturday')
    await chooseTime('14:30')
    await view.rerender({ modelValue: isoDate('2026-10-17T14:30:00') })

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
      modelValue: isoDate('2026-10-17T14:30:00'),
    })

    await view.rerender({ modelValue: isoDate('2026-10-18T09:00:00') })

    expect(getDayField()).toHaveValue('Sunday')
    expect(getTimeField()).toHaveValue('09:00')
  })

  it('should clear the fields when the value is removed', async () => {
    const view = renderPicker({
      modelValue: isoDate('2026-10-17T14:30:00'),
    })

    await view.rerender({ modelValue: '' })

    expect(getDayField()).toHaveValue('')
    expect(getTimeField()).toHaveValue('')
  })
})
