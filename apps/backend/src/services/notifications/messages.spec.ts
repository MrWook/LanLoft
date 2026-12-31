import { describe, expect, it } from 'vitest'
import { ANNOUNCEMENT_MAX_LENGTH } from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import { NotificationKey, notificationPath, notificationText } from './messages'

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
        stock: 9,
        tournament: 'CS2',
        game: 'Quake',
        seat: 'A1',
        title: 'Cable',
        category: 'Network',
        time: '20:00',
        note: 'Bring the radio',
        start: '20:00',
        end: '22:00',
        previous: 'Bob',
        text: 'need a cable',
        displayName: 'Alice',
        name: 'Quake (10.0.0.1:27960)',
        author: 'Alice',
        conversation: 'Lobby',
        answer: 'Restart it',
        creator: 'Neo',
        free: '2.0 GiB',
        total: '100.0 GiB',
        host: 'Mia',
        amount: 1550,
        balance: -1550,
        topUp: 2000,
      }

      for (const key of Object.values(NotificationKey)) {
        const text = notificationText(language, key, params)

        expect(text).not.toMatch(/[{}]/)
        expect(text.length).toBeGreaterThan(0)
      }
    },
  )

  it.each([
    ['de', 'Der Speicherplatz wird knapp: noch 2.0 GiB von 100.0 GiB frei.'],
    ['en', 'Storage is running low: 2.0 GiB of 100.0 GiB left.'],
  ])('fills the storage text in %s', (language, expected) => {
    expect(
      notificationText(language, NotificationKey.STORAGE_LOW, {
        free: '2.0 GiB',
        total: '100.0 GiB',
      }),
    ).toBe(expected)
  })

  it.each([
    ['de', 'Der Shop ist wieder geöffnet.'],
    ['en', 'The shop is open again.'],
  ])('fills the shop reopened text in %s', (language, expected) => {
    expect(notificationText(language, NotificationKey.SHOP_REOPENED, {})).toBe(
      expected,
    )
    expect(notificationPath(NotificationKey.SHOP_REOPENED, {})).toBe(
      '/general/orders',
    )
  })

  it.each([
    [
      'de',
      'Deine Schicht "Einlass" beginnt um 20:00 Uhr. Funkgerät mitbringen',
    ],
    ['en', 'Your shift "Entrance" starts at 20:00. Bring the radio'],
  ])('formats the reminder with a note in %s', (language, expected) => {
    expect(
      notificationText(language, NotificationKey.DUTY_SHIFT_REMINDER, {
        title: language === 'de' ? 'Einlass' : 'Entrance',
        time: '20:00',
        note: language === 'de' ? 'Funkgerät mitbringen' : 'Bring the radio',
      }),
    ).toBe(expected)
  })

  it.each([
    ['de', 'Deine Schicht "Einlass" beginnt um 20:00 Uhr.'],
    ['en', 'Your shift "Entrance" starts at 20:00.'],
  ])('formats the reminder without a note in %s', (language, expected) => {
    expect(
      notificationText(language, NotificationKey.DUTY_SHIFT_REMINDER, {
        title: language === 'de' ? 'Einlass' : 'Entrance',
        time: '20:00',
        note: '',
      }),
    ).toBe(expected)
  })

  it.each([
    ['de', 'Die Schicht "Einlass" um 20:00 Uhr hat noch niemanden.'],
    ['en', 'The shift "Einlass" at 20:00 has nobody.'],
  ])('formats the unheld notice in %s', (language, expected) => {
    expect(
      notificationText(language, NotificationKey.DUTY_SHIFT_UNHELD, {
        title: 'Einlass',
        time: '20:00',
      }),
    ).toBe(expected)
    expect(notificationPath(NotificationKey.DUTY_SHIFT_UNHELD, {})).toBe(
      '/general/duty',
    )
  })

  it.each([
    ['de', 'Deine Anmeldung wurde freigegeben.'],
    ['en', 'Your sign-up has been approved.'],
  ])(
    'keeps the approval text and the home page without must-haves in %s',
    (language, expected) => {
      const params = { mustHaveCount: 0 }
      expect(
        notificationText(language, NotificationKey.SIGN_UP_APPROVED, params),
      ).toBe(expected)
      expect(notificationPath(NotificationKey.SIGN_UP_APPROVED, params)).toBe(
        '/',
      )
    },
  )

  it.each([
    [
      'de',
      'Deine Anmeldung wurde freigegeben. Lade vorab die Must-have-Downloads: 3.',
    ],
    [
      'en',
      'Your sign-up has been approved. Fetch the must-have downloads first: 3.',
    ],
  ])(
    'names the must-haves of the approval in %s and opens the downloads',
    (language, expected) => {
      const params = { mustHaveCount: 3 }
      expect(
        notificationText(language, NotificationKey.SIGN_UP_APPROVED, params),
      ).toBe(expected)
      expect(notificationPath(NotificationKey.SIGN_UP_APPROVED, params)).toBe(
        '/general/downloads',
      )
    },
  )

  it.each([
    [
      'de',
      'Anna hat das Passwort vergessen: Reihe 3',
      'Anna hat das Passwort vergessen.',
    ],
    [
      'en',
      'Anna forgot their password: Reihe 3',
      'Anna forgot their password.',
    ],
  ])(
    'words the forgotten-password request in %s with and without a place',
    (language, withText, withoutText) => {
      const params = { displayName: 'Anna', text: 'Reihe 3' }

      expect(
        notificationText(
          language,
          NotificationKey.HELP_DESK_PASSWORD_REQUEST,
          params,
        ),
      ).toBe(withText)
      expect(
        notificationText(
          language,
          NotificationKey.HELP_DESK_PASSWORD_REQUEST_NO_TEXT,
          params,
        ),
      ).toBe(withoutText)
      expect(
        notificationPath(NotificationKey.HELP_DESK_PASSWORD_REQUEST, params),
      ).toBe('/general/help-desk')
    },
  )

  it('links the storage warning to the maintenance tab', () => {
    expect(notificationPath(NotificationKey.STORAGE_LOW, {})).toBe(
      '/admin/settings?tab=maintenance',
    )
  })

  it('writes a different german and english text for every key', () => {
    // the text of a new chat message has no word to translate, only the pattern of its params
    const sameInBoth = new Set([NotificationKey.CHAT_MESSAGE])
    for (const key of Object.values(NotificationKey)) {
      if (sameInBoth.has(key)) {
        continue
      }
      expect(notificationText('de', key, {})).not.toBe(
        notificationText('en', key, {}),
      )
    }
  })

  it.each([
    [
      'de',
      'Anna braucht Hilfe am Platz A3: Kabel',
      'Anna braucht Hilfe: Kabel',
      'Anna kümmert sich um deine Anfrage.',
      'Deine Anfrage an den Helpdesk wurde geschlossen.',
      'Deine Anfrage an den Helpdesk wurde geschlossen: Neustart',
      'Anna hat die Anfrage zurückgezogen.',
      'Anna hat eine Anfrage, um die du dich gekümmert hast, zurück in die Warteschlange gegeben.',
    ],
    [
      'en',
      'Anna needs help at seat A3: Kabel',
      'Anna needs help: Kabel',
      'Anna is taking care of your request.',
      'Your help desk request was closed.',
      'Your help desk request was closed: Neustart',
      'Anna withdrew their request.',
      'Anna put a request you were taking care of back in the queue.',
    ],
  ])(
    'fills the help desk texts in %s',
    (
      language,
      request,
      noSeat,
      claimed,
      closed,
      closedAnswer,
      withdrawn,
      handedBack,
    ) => {
      const params = {
        displayName: 'Anna',
        seat: 'A3',
        text: 'Kabel',
        answer: 'Neustart',
      }

      expect(
        notificationText(language, NotificationKey.HELP_DESK_REQUEST, params),
      ).toBe(request)
      expect(
        notificationText(
          language,
          NotificationKey.HELP_DESK_REQUEST_NO_SEAT,
          params,
        ),
      ).toBe(noSeat)
      expect(
        notificationText(language, NotificationKey.HELP_DESK_CLAIMED, params),
      ).toBe(claimed)
      expect(
        notificationText(language, NotificationKey.HELP_DESK_CLOSED, params),
      ).toBe(closed)
      expect(
        notificationText(
          language,
          NotificationKey.HELP_DESK_CLOSED_ANSWER,
          params,
        ),
      ).toBe(closedAnswer)
      expect(
        notificationText(language, NotificationKey.HELP_DESK_WITHDRAWN, params),
      ).toBe(withdrawn)
      expect(
        notificationText(
          language,
          NotificationKey.HELP_DESK_HANDED_BACK,
          params,
        ),
      ).toBe(handedBack)
    },
  )

  it.each([
    [
      'de',
      'Das Essen von "Pizza" ist da!',
      '"Pizza" wurde abgesagt. Bezahltes Guthaben ist zurückgebucht.',
      '"Pizza" ist bestellt. Bitte bezahle deinen Anteil bar.',
    ],
    [
      'en',
      'The food of "Pizza" is here!',
      '"Pizza" was canceled. Balance payments have been refunded.',
      '"Pizza" is ordered. Please pay your share in cash.',
    ],
  ])('fills the food run texts in %s', (language, arrived, canceled, cash) => {
    const params = { title: 'Pizza' }

    expect(
      notificationText(language, NotificationKey.FOOD_RUN_ARRIVED, params),
    ).toBe(arrived)
    expect(
      notificationText(language, NotificationKey.FOOD_RUN_CANCELED, params),
    ).toBe(canceled)
    expect(
      notificationText(language, NotificationKey.FOOD_RUN_PAY_CASH, params),
    ).toBe(cash)
  })
  it.each([
    [
      'de',
      '"Pizza" wurde abgesagt. Mia schuldet dir die 15,50 €, die du bar bezahlt hast.',
      '"Pizza" wurde abgesagt. Den Account des Hosts gibt es nicht mehr, frag die Orga nach den 15,50 €, die du bar bezahlt hast.',
      '"Pizza" wurde abgesagt. Gib die 15,50 € zurück, die dir bar gezahlt wurden; die Seite der Sammelbestellung zeigt, wer wie viel bekommt.',
      '"Pizza" wurde abgesagt. Die Erstattungen haben dein Guthaben auf -1.230,05 € gebracht, lade 1.230,05 € auf.',
    ],
    [
      'en',
      '"Pizza" was canceled. Mia owes you the €15.50 you paid in cash.',
      '"Pizza" was canceled. Its host\'s account is gone, so ask the orga about the €15.50 you paid in cash.',
      '"Pizza" was canceled. Hand back the €15.50 paid to you in cash; the food run\'s page shows who gets how much.',
      '"Pizza" was canceled. The refunds left your balance at -€1,230.05, top up €1,230.05.',
    ],
  ])(
    'fills the money of the cancel texts in %s',
    (language, cashBack, cashBackNoHost, handBack, topUp) => {
      const params = { title: 'Pizza', host: 'Mia', amount: 1550 }

      expect(
        notificationText(
          language,
          NotificationKey.FOOD_RUN_CANCELED_CASH_BACK,
          params,
        ),
      ).toBe(cashBack)
      expect(
        notificationText(
          language,
          NotificationKey.FOOD_RUN_CANCELED_CASH_BACK_NO_HOST,
          params,
        ),
      ).toBe(cashBackNoHost)
      expect(
        notificationText(
          language,
          NotificationKey.FOOD_RUN_CANCELED_HAND_BACK,
          params,
        ),
      ).toBe(handBack)
      expect(
        notificationText(language, NotificationKey.FOOD_RUN_CANCELED_TOP_UP, {
          title: 'Pizza',
          amount: 123005,
          balance: -123005,
        }),
      ).toBe(topUp)
    },
  )

  it.each([
    [
      'de',
      '"Pizza" wurde abgesagt. Gib die 15,50 € zurück, die dir bar gezahlt wurden; die Seite der Sammelbestellung zeigt, wer wie viel bekommt. Die Erstattungen haben dein Guthaben auf -20,00 € gebracht, lade 20,00 € auf.',
    ],
    [
      'en',
      '"Pizza" was canceled. Hand back the €15.50 paid to you in cash; the food run\'s page shows who gets how much. The refunds left your balance at -€20.00, top up €20.00.',
    ],
  ])(
    'tells the host both what to hand back and what to top up in %s',
    (language, text) => {
      expect(
        notificationText(
          language,
          NotificationKey.FOOD_RUN_CANCELED_HAND_BACK_TOP_UP,
          { title: 'Pizza', amount: 1550, topUp: 2000, balance: -2000 },
        ),
      ).toBe(text)
    },
  )

  it('leaves a money placeholder without its param as it is', () => {
    expect(
      notificationText('en', NotificationKey.FOOD_RUN_CANCELED_TOP_UP, {
        title: 'Pizza',
      }),
    ).toBe(
      '"Pizza" was canceled. The refunds left your balance at {balance:money}, top up {amount:money}.',
    )
  })
})

describe('notificationPath', () => {
  it('fills the id into the path of the page', () => {
    expect(
      notificationPath(NotificationKey.MATCH_READY, {
        tournament: 'CS2',
        tournamentId: 3,
      }),
    ).toBe('/gaming/tournaments/3')
  })

  it('gives the page of a key without an id', () => {
    expect(notificationPath(NotificationKey.HELP_DESK_CLAIMED, {})).toBe(
      '/general/help-desk',
    )
  })

  it('falls back to the home page when the id is missing', () => {
    expect(
      notificationPath(NotificationKey.FOOD_RUN_REPRICED, { title: 'Pizza' }),
    ).toBe('/')
  })

  it('encodes a param that would leave the path', () => {
    expect(
      notificationPath(NotificationKey.FOOD_RUN_ARRIVED, {
        foodRunId: '../admin',
      }),
    ).toBe('/general/food-runs/..%2Fadmin')
  })
})

describe('help desk reminder', () => {
  it('formats the reminder', () => {
    const params = { seat: 'A3', text: 'Kein Netz' }

    expect(
      notificationText('de', NotificationKey.HELP_DESK_REMINDER, params),
    ).toBe('Eine Anfrage wartet noch auf Hilfe (Platz A3): Kein Netz')
    expect(
      notificationText('en', NotificationKey.HELP_DESK_REMINDER, params),
    ).toBe('A request is still waiting for help (seat A3): Kein Netz')
  })

  it('formats the reminder without a seat', () => {
    const params = { text: 'Kein Netz' }

    expect(
      notificationText(
        'de',
        NotificationKey.HELP_DESK_REMINDER_NO_SEAT,
        params,
      ),
    ).toBe('Eine Anfrage wartet noch auf Hilfe: Kein Netz')
    expect(
      notificationText(
        'en',
        NotificationKey.HELP_DESK_REMINDER_NO_SEAT,
        params,
      ),
    ).toBe('A request is still waiting for help: Kein Netz')
  })

  it('formats the reminder of a password request with and without a place', () => {
    const params = { displayName: 'Gast42', text: 'Tisch 4' }

    expect(
      notificationText(
        'de',
        NotificationKey.HELP_DESK_PASSWORD_REMINDER,
        params,
      ),
    ).toBe(
      'Eine Anfrage wartet noch auf Hilfe, Gast42 hat das Passwort vergessen: Tisch 4',
    )
    expect(
      notificationText(
        'en',
        NotificationKey.HELP_DESK_PASSWORD_REMINDER_NO_TEXT,
        params,
      ),
    ).toBe('A request is still waiting for help, Gast42 forgot their password.')
    expect(
      notificationPath(NotificationKey.HELP_DESK_PASSWORD_REMINDER, params),
    ).toBe('/general/help-desk')
  })

  it('formats the notices of a followed game', () => {
    const search = { creator: 'Neo', game: 'Quake' }
    const tournament = { tournament: 'LAN Cup', tournamentId: 3, game: 'Quake' }

    expect(
      notificationText('en', NotificationKey.FOLLOWED_GAME_SEARCH, search),
    ).toBe('Neo looks for players for Quake.')
    expect(
      notificationText('de', NotificationKey.FOLLOWED_GAME_SEARCH, search),
    ).toBe('Neo sucht Mitspieler für Quake.')
    expect(
      notificationText(
        'en',
        NotificationKey.FOLLOWED_GAME_TOURNAMENT,
        tournament,
      ),
    ).toBe('LAN Cup (Quake) takes sign-ups.')
    expect(notificationPath(NotificationKey.FOLLOWED_GAME_SEARCH, search)).toBe(
      '/gaming/gameSearch',
    )
    expect(
      notificationPath(NotificationKey.FOLLOWED_GAME_TOURNAMENT, tournament),
    ).toBe('/gaming/tournaments/3')
  })
})
