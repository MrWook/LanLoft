import { describe, expect, it } from 'vitest'
import de from '~~/i18n/locales/de.json'
import en from '~~/i18n/locales/en.json'

// Every text of a locale, to look for words the review found used for a thing that has another name.
const texts = (node: unknown): string[] => {
  if (typeof node === 'string') {
    return [node]
  }
  if (typeof node === 'object' && node !== null) {
    return Object.values(node).flatMap(texts)
  }
  return []
}

describe('locale terms', () => {
  // A notification area is muted under the name the user knows from the menu, so the two have to match.
  it.each([
    ['en', en],
    ['de', de],
  ] as const)(
    'should name the notification areas like the menu in %s',
    (_name, locale) => {
      const { areas } = locale.pages.profile.notifications
      expect(areas.board).toBe(locale.menu.party.board)
      expect(areas.helpDesk).toBe(locale.menu.party.helpDesk)
      expect(areas.foodRuns).toBe(locale.menu.party.foodRuns)
      expect(areas.duty).toBe(locale.menu.party.duty)
      expect(areas.timetable).toBe(locale.menu.general.timetable)
      expect(areas.announcements).toBe(locale.menu.admin.announcementsAdmin)
    },
  )

  // The login takes the username, while the profile has a nickname of its own.
  it.each([
    ['en', en],
    ['de', de],
  ] as const)(
    'should ask the login for the username in %s',
    (_name, locale) => {
      expect(locale.login.username).toBe(locale.pages.users.dialog.username)
      expect(locale.login.username).not.toBe(
        locale.pages.profile.fields.nickname,
      )
    },
  )

  it.each([
    [
      'en',
      en,
      // a timetable entry, never an event
      [/activity log/i, /lending board/i, /group order/i, /\bevents?\b/i],
    ],
    [
      'de',
      de,
      [
        /Aktivitätsprotokoll/,
        /Verleihbrett/,
        /Hilfe-Schalter/,
        /Essensrunde/,
        /Essenstour/,
        /Ankündigung/,
        /Umfrage/,
        /\bSpielersuche/,
        // a timetable entry is a Termin, never an Event
        /Event/,
      ],
    ],
  ] as const)(
    'should use no second name for a thing in %s',
    (_name, locale, avoided) => {
      const all = texts(locale)
      for (const word of avoided) {
        expect(all.filter((text) => word.test(text))).toEqual([])
      }
    },
  )
})
