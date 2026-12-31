import { describe, expect, it } from 'vitest'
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
})
