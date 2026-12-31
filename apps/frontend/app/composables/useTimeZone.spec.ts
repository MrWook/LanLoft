import { describe, expect, it } from 'vitest'
import { format } from 'date-fns'
import useSettings from '~/composables/useSettings'
import useTimeZone from './useTimeZone'

// 14:00 in Berlin, 08:00 in New York
const instant = new Date('2019-11-22T13:00:00Z')

describe('useTimeZone', () => {
  it('should be in Europe/Berlin until the settings are loaded', () => {
    const { timeZone } = useTimeZone()

    expect(timeZone.value).toBe('Europe/Berlin')
  })

  it('should format with date-fns in the time zone of the LAN party', () => {
    const { inTimeZone } = useTimeZone()

    expect(format(instant, 'HH:mm', { in: inTimeZone.value })).toBe('14:00')
  })

  it('should follow the setting', () => {
    const { timeZone, inTimeZone } = useTimeZone()

    useSettings().settings.value.config.timeZone = 'America/New_York'

    expect(timeZone.value).toBe('America/New_York')
    expect(format(instant, 'HH:mm', { in: inTimeZone.value })).toBe('08:00')
  })
})
