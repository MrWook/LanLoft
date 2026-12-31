import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import useSettings from '~/composables/useSettings'
import timeZone from './timeZone'

// the setup mocks vue-i18n, the formatting needs the real one
const createGlobalI18n = async () => {
  const { createI18n } =
    await vi.importActual<typeof import('vue-i18n')>('vue-i18n')
  const formats = {
    time: { hour: '2-digit', minute: '2-digit' },
    weekDayShort: { weekday: 'short' },
  } as const
  return createI18n({
    legacy: false,
    locale: 'de',
    messages: { de: {}, en: {} },
    datetimeFormats: { de: formats, en: formats },
  }).global
}

const runPlugin = async () => {
  const i18n = await createGlobalI18n()
  await timeZone(Object.assign(useNuxtApp(), { $i18n: i18n }))
  return i18n
}

// 14:00 on a Friday in Berlin, 08:00 in New York. The weekdays are matched by their start, the short forms differ
// between ICU versions (Sa or Sa.)
const friday = new Date('2019-11-22T13:00:00Z')
// 00:30 on the Saturday in Berlin, still Friday evening in New York
const fridayNight = new Date('2019-11-22T23:30:00Z')

describe('time zone plugin', () => {
  it('should format the dates of $d in the time zone of the LAN party', async () => {
    const i18n = await runPlugin()

    expect(i18n.d(friday, 'time')).toBe('14:00')
    expect(i18n.d(fridayNight, 'weekDayShort')).toMatch(/^Sa/)
  })

  it('should give every locale the time zone', async () => {
    const i18n = await runPlugin()

    expect(i18n.d(friday, 'time', 'en')).toMatch(/^02:00\sPM$/)
    expect(i18n.d(fridayNight, 'weekDayShort', 'en')).toMatch(/^Sat/)
  })

  it('should follow a change of the setting', async () => {
    const i18n = await runPlugin()

    useSettings().settings.value.config.timeZone = 'America/New_York'
    await nextTick()

    expect(i18n.d(friday, 'time')).toBe('08:00')
    expect(i18n.d(fridayNight, 'weekDayShort')).toMatch(/^Fr/)
  })
})
