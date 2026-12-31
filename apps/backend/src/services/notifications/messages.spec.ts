import { describe, expect, it } from 'vitest'
import { ANNOUNCEMENT_MAX_LENGTH } from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import { NotificationKey, notificationText } from './messages'

describe('notificationText', () => {
  it('fills the params into the german text', () => {
    expect(
      notificationText('de', NotificationKey.ORDER_READY, { order: 12 }),
    ).toBe('Deine Bestellung #12 ist abholbereit.')
  })

  it('falls back to english for an unknown language', () => {
    expect(
      notificationText('fr', NotificationKey.MATCH_READY, {
        tournament: 'CS2',
      }),
    ).toBe('Your match in CS2 is ready.')
  })

  it('cuts the text to the announcement limit', () => {
    expect(
      notificationText('en', NotificationKey.MATCH_READY, {
        tournament: 'x'.repeat(400),
      }),
    ).toHaveLength(280)
  })

  it('does not split a surrogate pair when cutting', () => {
    // The emoji are two UTF-16 units each, and the prefix makes the cut land right after a high surrogate.
    for (const prefix of ['', 'x']) {
      const text = notificationText('en', NotificationKey.MATCH_READY, {
        tournament: prefix + '🎮'.repeat(200),
      })

      expect(text.length).toBeLessThanOrEqual(ANNOUNCEMENT_MAX_LENGTH)
      expect(text.endsWith('…')).toBe(true)
      expect(text).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/)
    }
  })

  it('keeps a placeholder whose param is missing', () => {
    expect(notificationText('en', NotificationKey.ORDER_READY, {})).toBe(
      'Your order #{order} is ready for pickup.',
    )
  })

  it.each(['de', 'en'])(
    'fills every placeholder of the %s texts',
    (language) => {
      const params = {
        order: 7,
        tournament: 'CS2',
        game: 'Quake',
        seat: 'A1',
        title: 'Cable',
        time: '20:00',
        displayName: 'Alice',
        name: 'Quake (10.0.0.1:27960)',
      }

      for (const key of Object.values(NotificationKey)) {
        const text = notificationText(language, key, params)

        expect(text).not.toMatch(/[{}]/)
        expect(text.length).toBeGreaterThan(0)
      }
    },
  )

  it('writes a different german and english text for every key', () => {
    for (const key of Object.values(NotificationKey)) {
      expect(notificationText('de', key, {})).not.toBe(
        notificationText('en', key, {}),
      )
    }
  })
})
