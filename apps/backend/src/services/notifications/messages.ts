import { ANNOUNCEMENT_MAX_LENGTH } from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'

export enum NotificationKey {
  ORDER_READY = 'orderReady',
  ORDER_REJECTED = 'orderRejected',
  MATCH_READY = 'matchReady',
  RESULT_REPORTED = 'resultReported',
  RESULT_SETTLED = 'resultSettled',
  GAME_SEARCH_CLOSED = 'gameSearchClosed',
  SEAT_ASSIGNED = 'seatAssigned',
  BOARD_BORROW_REQUEST = 'boardBorrowRequest',
  SERVER_DOWN = 'serverDown',
  SIGN_UP_APPROVED = 'signUpApproved',
  TIMETABLE_REMINDER = 'timetableReminder',
  HELP_DESK_REQUEST = 'helpDeskRequest',
  HELP_DESK_REQUEST_NO_SEAT = 'helpDeskRequestNoSeat',
  HELP_DESK_CLAIMED = 'helpDeskClaimed',
  HELP_DESK_CLOSED = 'helpDeskClosed',
  HELP_DESK_WITHDRAWN = 'helpDeskWithdrawn',
  HELP_DESK_HANDED_BACK = 'helpDeskHandedBack',
  FOOD_RUN_ARRIVED = 'foodRunArrived',
  FOOD_RUN_CANCELED = 'foodRunCanceled',
  FOOD_RUN_PAY_CASH = 'foodRunPayCash',
  FOOD_RUN_REPRICED = 'foodRunRepriced',
}

type Language = 'de' | 'en'

// The placeholders are written as {name} and are filled from the params of the notification.
const texts: Record<Language, Record<NotificationKey, string>> = {
  de: {
    [NotificationKey.ORDER_READY]: 'Deine Bestellung #{order} ist abholbereit.',
    [NotificationKey.ORDER_REJECTED]:
      'Deine Bestellung #{order} wurde abgelehnt.',
    [NotificationKey.MATCH_READY]: 'Dein Match in {tournament} ist bereit.',
    [NotificationKey.RESULT_REPORTED]:
      'Für dein Match in {tournament} wurde ein Ergebnis gemeldet.',
    [NotificationKey.RESULT_SETTLED]:
      'Das Ergebnis deines Matches in {tournament} steht fest.',
    [NotificationKey.GAME_SEARCH_CLOSED]:
      'Die Spielersuche für {game} ist geschlossen.',
    [NotificationKey.SEAT_ASSIGNED]: 'Dir wurde der Platz {seat} zugewiesen.',
    [NotificationKey.BOARD_BORROW_REQUEST]:
      '{displayName} möchte "{title}" von dir ausleihen.',
    [NotificationKey.SERVER_DOWN]:
      'Der Gameserver {name} antwortet nicht mehr.',
    [NotificationKey.SIGN_UP_APPROVED]: 'Deine Anmeldung wurde freigegeben.',
    [NotificationKey.TIMETABLE_REMINDER]: '"{title}" beginnt um {time} Uhr.',
    [NotificationKey.HELP_DESK_REQUEST]:
      '{displayName} braucht Hilfe am Platz {seat}: {text}',
    [NotificationKey.HELP_DESK_REQUEST_NO_SEAT]:
      '{displayName} braucht Hilfe: {text}',
    [NotificationKey.HELP_DESK_CLAIMED]:
      '{displayName} kümmert sich um deine Anfrage.',
    [NotificationKey.HELP_DESK_CLOSED]:
      'Deine Anfrage an den Helpdesk wurde geschlossen.',
    [NotificationKey.HELP_DESK_WITHDRAWN]:
      '{displayName} hat die Anfrage zurückgezogen.',
    [NotificationKey.HELP_DESK_HANDED_BACK]:
      '{displayName} hat eine Anfrage, um die du dich gekümmert hast, zurück in die Warteschlange gegeben.',
    [NotificationKey.FOOD_RUN_ARRIVED]: 'Das Essen von "{title}" ist da!',
    [NotificationKey.FOOD_RUN_CANCELED]:
      '"{title}" wurde abgesagt. Bezahltes Guthaben ist zurückgebucht.',
    [NotificationKey.FOOD_RUN_PAY_CASH]:
      '"{title}" ist bestellt. Bitte bezahle deinen Anteil bar.',
    [NotificationKey.FOOD_RUN_REPRICED]:
      'In "{title}" hat sich der Preis von etwas geändert, das du bestellt hast. Prüfe deinen Anteil.',
  },
  en: {
    [NotificationKey.ORDER_READY]: 'Your order #{order} is ready for pickup.',
    [NotificationKey.ORDER_REJECTED]: 'Your order #{order} was rejected.',
    [NotificationKey.MATCH_READY]: 'Your match in {tournament} is ready.',
    [NotificationKey.RESULT_REPORTED]:
      'A result was reported for your match in {tournament}.',
    [NotificationKey.RESULT_SETTLED]:
      'The result of your match in {tournament} is settled.',
    [NotificationKey.GAME_SEARCH_CLOSED]:
      'The player search for {game} is closed.',
    [NotificationKey.SEAT_ASSIGNED]: 'You have been assigned seat {seat}.',
    [NotificationKey.BOARD_BORROW_REQUEST]:
      '{displayName} would like to borrow "{title}" from you.',
    [NotificationKey.SERVER_DOWN]: 'The game server {name} no longer answers.',
    [NotificationKey.SIGN_UP_APPROVED]: 'Your sign-up has been approved.',
    [NotificationKey.TIMETABLE_REMINDER]: '"{title}" starts at {time}.',
    [NotificationKey.HELP_DESK_REQUEST]:
      '{displayName} needs help at seat {seat}: {text}',
    [NotificationKey.HELP_DESK_REQUEST_NO_SEAT]:
      '{displayName} needs help: {text}',
    [NotificationKey.HELP_DESK_CLAIMED]:
      '{displayName} is taking care of your request.',
    [NotificationKey.HELP_DESK_CLOSED]: 'Your help desk request was closed.',
    [NotificationKey.HELP_DESK_WITHDRAWN]:
      '{displayName} withdrew their request.',
    [NotificationKey.HELP_DESK_HANDED_BACK]:
      '{displayName} put a request you were taking care of back in the queue.',
    [NotificationKey.FOOD_RUN_ARRIVED]: 'The food of "{title}" is here!',
    [NotificationKey.FOOD_RUN_CANCELED]:
      '"{title}" was canceled. Balance payments have been refunded.',
    [NotificationKey.FOOD_RUN_PAY_CASH]:
      '"{title}" is ordered. Please pay your share in cash.',
    [NotificationKey.FOOD_RUN_REPRICED]:
      'The price of something you ordered in "{title}" changed. Check your share.',
  },
}

// The page a click on the push notification opens, filled like the texts. A path whose placeholder is not among the
// params falls back to the home page, so a caller that forgot the id never sends the attendee to a broken route.
const paths: Record<NotificationKey, string> = {
  [NotificationKey.ORDER_READY]: '/general/orders',
  [NotificationKey.ORDER_REJECTED]: '/general/orders',
  [NotificationKey.MATCH_READY]: '/gaming/tournaments/{tournamentId}',
  [NotificationKey.RESULT_REPORTED]: '/gaming/tournaments/{tournamentId}',
  [NotificationKey.RESULT_SETTLED]: '/gaming/tournaments/{tournamentId}',
  [NotificationKey.GAME_SEARCH_CLOSED]: '/gaming/gameSearch',
  [NotificationKey.SEAT_ASSIGNED]: '/general/seating',
  [NotificationKey.BOARD_BORROW_REQUEST]: '/general/board',
  [NotificationKey.SERVER_DOWN]: '/gaming/server',
  [NotificationKey.SIGN_UP_APPROVED]: '/',
  [NotificationKey.TIMETABLE_REMINDER]: '/gaming/timetable',
  [NotificationKey.HELP_DESK_REQUEST]: '/general/help-desk',
  [NotificationKey.HELP_DESK_REQUEST_NO_SEAT]: '/general/help-desk',
  [NotificationKey.HELP_DESK_CLAIMED]: '/general/help-desk',
  [NotificationKey.HELP_DESK_CLOSED]: '/general/help-desk',
  [NotificationKey.HELP_DESK_WITHDRAWN]: '/general/help-desk',
  [NotificationKey.HELP_DESK_HANDED_BACK]: '/general/help-desk',
  [NotificationKey.FOOD_RUN_ARRIVED]: '/general/food-runs/{foodRunId}',
  [NotificationKey.FOOD_RUN_CANCELED]: '/general/food-runs/{foodRunId}',
  [NotificationKey.FOOD_RUN_PAY_CASH]: '/general/food-runs/{foodRunId}',
  [NotificationKey.FOOD_RUN_REPRICED]: '/general/food-runs/{foodRunId}',
}

export function notificationPath(
  key: NotificationKey,
  params: Record<string, string | number>,
): string {
  let isComplete = true
  const path = paths[key].replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    if (!(name in params)) {
      isComplete = false
      return placeholder
    }
    return encodeURIComponent(String(params[name]))
  })
  return isComplete ? path : '/'
}

export function notificationText(
  language: string,
  key: NotificationKey,
  params: Record<string, string | number>,
): string {
  // Every language without a text of its own gets the english one.
  const lang: Language = language === 'de' ? 'de' : 'en'
  const text = texts[lang][key].replace(
    /\{(\w+)\}/g,
    (placeholder, name: string) =>
      name in params ? String(params[name]) : placeholder,
  )

  if (text.length <= ANNOUNCEMENT_MAX_LENGTH) {
    return text
  }
  // The limit counts UTF-16 units like the schema does, so the cut must not split a surrogate pair.
  let cut = ANNOUNCEMENT_MAX_LENGTH - 1
  const lastCode = text.charCodeAt(cut - 1)
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
    cut -= 1
  }
  return `${text.slice(0, cut)}…`
}
