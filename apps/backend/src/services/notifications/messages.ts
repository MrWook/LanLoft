import { ANNOUNCEMENT_MAX_LENGTH } from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import {
  NOTIFICATION_PATHS,
  NotificationKey,
} from '@repo/shared/src/api/notificationPaths'

// The routes and services name the notifications from here, the key itself lives in the shared paths of the pages
export { NotificationKey }

type Language = 'de' | 'en'

// The placeholders are written as {name} and are filled from the params of the notification; {name:money} takes a param
// in cents and shows it as euros (formatMoney).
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
    [NotificationKey.GAME_SERVER_AGENT_OFFLINE]:
      'Der Poll-Agent der Gameserver meldet sich nicht mehr.',
    [NotificationKey.SIGN_UP_APPROVED]: 'Deine Anmeldung wurde freigegeben.',
    [NotificationKey.TIMETABLE_REMINDER]: '"{title}" beginnt um {time} Uhr.',
    [NotificationKey.TOURNAMENT_REMINDER]:
      'Das Turnier "{title}" beginnt um {time} Uhr.',
    [NotificationKey.HELP_DESK_REQUEST]:
      '{displayName} braucht Hilfe am Platz {seat}: {text}',
    [NotificationKey.HELP_DESK_REQUEST_NO_SEAT]:
      '{displayName} braucht Hilfe: {text}',
    [NotificationKey.HELP_DESK_PASSWORD_REQUEST]:
      '{displayName} hat das Passwort vergessen: {text}',
    [NotificationKey.HELP_DESK_PASSWORD_REQUEST_NO_TEXT]:
      '{displayName} hat das Passwort vergessen.',
    [NotificationKey.HELP_DESK_CLAIMED]:
      '{displayName} kümmert sich um deine Anfrage.',
    [NotificationKey.HELP_DESK_CLOSED]:
      'Deine Anfrage an den Helpdesk wurde geschlossen.',
    [NotificationKey.HELP_DESK_CLOSED_ANSWER]:
      'Deine Anfrage an den Helpdesk wurde geschlossen: {answer}',
    [NotificationKey.HELP_DESK_PASSWORD_CLAIMED]:
      'Jemand hat beim Helpdesk ein neues Passwort für dein Konto angefragt. {displayName} kümmert sich darum.',
    [NotificationKey.HELP_DESK_PASSWORD_CLOSED]:
      'Die Anfrage nach einem neuen Passwort für dein Konto wurde geschlossen, dein Passwort bleibt, wie es war.',
    [NotificationKey.HELP_DESK_WITHDRAWN]:
      '{displayName} hat die Anfrage zurückgezogen.',
    [NotificationKey.HELP_DESK_HANDED_BACK]:
      '{displayName} hat eine Anfrage, um die du dich gekümmert hast, zurück in die Warteschlange gegeben.',
    [NotificationKey.HELP_DESK_REMINDER]:
      'Eine Anfrage wartet noch auf Hilfe (Platz {seat}): {text}',
    [NotificationKey.HELP_DESK_REMINDER_NO_SEAT]:
      'Eine Anfrage wartet noch auf Hilfe: {text}',
    [NotificationKey.HELP_DESK_PASSWORD_REMINDER]:
      'Eine Anfrage wartet noch auf Hilfe, {displayName} hat das Passwort vergessen: {text}',
    [NotificationKey.HELP_DESK_PASSWORD_REMINDER_NO_TEXT]:
      'Eine Anfrage wartet noch auf Hilfe, {displayName} hat das Passwort vergessen.',
    [NotificationKey.FOOD_RUN_ARRIVED]: 'Das Essen von "{title}" ist da!',
    [NotificationKey.FOOD_RUN_CANCELED]:
      '"{title}" wurde abgesagt. Bezahltes Guthaben ist zurückgebucht.',
    [NotificationKey.FOOD_RUN_CANCELED_CASH_BACK]:
      '"{title}" wurde abgesagt. {host} schuldet dir die {amount:money}, die du bar bezahlt hast.',
    [NotificationKey.FOOD_RUN_CANCELED_CASH_BACK_NO_HOST]:
      '"{title}" wurde abgesagt. Den Account des Hosts gibt es nicht mehr, frag die Orga nach den {amount:money}, die du bar bezahlt hast.',
    [NotificationKey.FOOD_RUN_CANCELED_HAND_BACK]:
      '"{title}" wurde abgesagt. Gib die {amount:money} zurück, die dir bar gezahlt wurden; die Seite der Sammelbestellung zeigt, wer wie viel bekommt.',
    [NotificationKey.FOOD_RUN_CANCELED_TOP_UP]:
      '"{title}" wurde abgesagt. Die Erstattungen haben dein Guthaben auf {balance:money} gebracht, lade {amount:money} auf.',
    [NotificationKey.FOOD_RUN_CANCELED_HAND_BACK_TOP_UP]:
      '"{title}" wurde abgesagt. Gib die {amount:money} zurück, die dir bar gezahlt wurden; die Seite der Sammelbestellung zeigt, wer wie viel bekommt. Die Erstattungen haben dein Guthaben auf {balance:money} gebracht, lade {topUp:money} auf.',
    [NotificationKey.FOOD_RUN_PAY_CASH]:
      '"{title}" ist bestellt. Bitte bezahle deinen Anteil bar.',
    [NotificationKey.FOOD_RUN_REPRICED]:
      'In "{title}" hat sich der Preis von etwas geändert, das du bestellt hast. Prüfe deinen Anteil.',
    [NotificationKey.DUTY_SHIFT_OFFERED]:
      '"{title}" {start}–{end} ist abzugeben.',
    [NotificationKey.DUTY_SHIFT_TAKEN]:
      '{name} hat deine Schicht "{title}" übernommen.',
    [NotificationKey.DUTY_SHIFT_TAKEN_ORGA]:
      '{name} hat "{title}" von {previous} übernommen.',
    [NotificationKey.DUTY_SHIFT_CLAIMED]:
      '{name} hat die offene Schicht "{title}" übernommen.',
    [NotificationKey.DUTY_SHIFT_REMINDER]:
      'Deine Schicht "{title}" beginnt um {time} Uhr. {note}',
    [NotificationKey.DUTY_SHIFT_UNHELD]:
      'Die Schicht "{title}" um {time} Uhr hat noch niemanden.',
    [NotificationKey.DUTY_SHIFT_REMOVED]:
      'Deine Schicht "{title}" um {time} Uhr wurde gestrichen.',
    [NotificationKey.DUTY_SHIFT_ASSIGNED]:
      '"{title}" {start}–{end} ist jetzt deine Schicht.',
    [NotificationKey.DUTY_SHIFT_UNASSIGNED]:
      'Die Schicht "{title}" {start}–{end} ist nicht mehr deine.',
    [NotificationKey.DUTY_SHIFT_MOVED]:
      'Deine Schicht "{title}" wurde auf {start}–{end} verlegt.',
    [NotificationKey.STOCK_LOW]: '{name} geht zur Neige: noch {stock}.',
    [NotificationKey.CHAT_MESSAGE]: '{author} in {conversation}: {text}',
    [NotificationKey.CHAT_MENTION]:
      '{author} hat dich in {conversation} erwähnt: {text}',
    [NotificationKey.FOLLOWED_GAME_SEARCH]:
      '{creator} sucht Mitspieler für {game}.',
    [NotificationKey.FOLLOWED_GAME_TOURNAMENT]:
      '{tournament} ({game}) nimmt Anmeldungen an.',
    [NotificationKey.STORAGE_LOW]:
      'Der Speicherplatz wird knapp: noch {free} von {total} frei.',
    [NotificationKey.SHOP_REOPENED]: 'Der Shop ist wieder geöffnet.',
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
    [NotificationKey.GAME_SERVER_AGENT_OFFLINE]:
      'The poll agent of the game servers no longer reports.',
    [NotificationKey.SIGN_UP_APPROVED]: 'Your sign-up has been approved.',
    [NotificationKey.TIMETABLE_REMINDER]: '"{title}" starts at {time}.',
    [NotificationKey.TOURNAMENT_REMINDER]:
      'The tournament "{title}" starts at {time}.',
    [NotificationKey.HELP_DESK_REQUEST]:
      '{displayName} needs help at seat {seat}: {text}',
    [NotificationKey.HELP_DESK_REQUEST_NO_SEAT]:
      '{displayName} needs help: {text}',
    [NotificationKey.HELP_DESK_PASSWORD_REQUEST]:
      '{displayName} forgot their password: {text}',
    [NotificationKey.HELP_DESK_PASSWORD_REQUEST_NO_TEXT]:
      '{displayName} forgot their password.',
    [NotificationKey.HELP_DESK_CLAIMED]:
      '{displayName} is taking care of your request.',
    [NotificationKey.HELP_DESK_CLOSED]: 'Your help desk request was closed.',
    [NotificationKey.HELP_DESK_CLOSED_ANSWER]:
      'Your help desk request was closed: {answer}',
    [NotificationKey.HELP_DESK_PASSWORD_CLAIMED]:
      'Someone asked the help desk for a new password for your account. {displayName} is taking care of it.',
    [NotificationKey.HELP_DESK_PASSWORD_CLOSED]:
      'The request for a new password for your account was closed, your password stays as it was.',
    [NotificationKey.HELP_DESK_WITHDRAWN]:
      '{displayName} withdrew their request.',
    [NotificationKey.HELP_DESK_HANDED_BACK]:
      '{displayName} put a request you were taking care of back in the queue.',
    [NotificationKey.HELP_DESK_REMINDER]:
      'A request is still waiting for help (seat {seat}): {text}',
    [NotificationKey.HELP_DESK_REMINDER_NO_SEAT]:
      'A request is still waiting for help: {text}',
    [NotificationKey.HELP_DESK_PASSWORD_REMINDER]:
      'A request is still waiting for help, {displayName} forgot their password: {text}',
    [NotificationKey.HELP_DESK_PASSWORD_REMINDER_NO_TEXT]:
      'A request is still waiting for help, {displayName} forgot their password.',
    [NotificationKey.FOOD_RUN_ARRIVED]: 'The food of "{title}" is here!',
    [NotificationKey.FOOD_RUN_CANCELED]:
      '"{title}" was canceled. Balance payments have been refunded.',
    [NotificationKey.FOOD_RUN_CANCELED_CASH_BACK]:
      '"{title}" was canceled. {host} owes you the {amount:money} you paid in cash.',
    [NotificationKey.FOOD_RUN_CANCELED_CASH_BACK_NO_HOST]:
      '"{title}" was canceled. Its host\'s account is gone, so ask the orga about the {amount:money} you paid in cash.',
    [NotificationKey.FOOD_RUN_CANCELED_HAND_BACK]:
      '"{title}" was canceled. Hand back the {amount:money} paid to you in cash; the food run\'s page shows who gets how much.',
    [NotificationKey.FOOD_RUN_CANCELED_TOP_UP]:
      '"{title}" was canceled. The refunds left your balance at {balance:money}, top up {amount:money}.',
    [NotificationKey.FOOD_RUN_CANCELED_HAND_BACK_TOP_UP]:
      '"{title}" was canceled. Hand back the {amount:money} paid to you in cash; the food run\'s page shows who gets how much. The refunds left your balance at {balance:money}, top up {topUp:money}.',
    [NotificationKey.FOOD_RUN_PAY_CASH]:
      '"{title}" is ordered. Please pay your share in cash.',
    [NotificationKey.FOOD_RUN_REPRICED]:
      'The price of something you ordered in "{title}" changed. Check your share.',
    [NotificationKey.DUTY_SHIFT_OFFERED]:
      '"{title}" {start}–{end} is up for grabs.',
    [NotificationKey.DUTY_SHIFT_TAKEN]: '{name} took your shift "{title}".',
    [NotificationKey.DUTY_SHIFT_TAKEN_ORGA]:
      '{name} took "{title}" from {previous}.',
    [NotificationKey.DUTY_SHIFT_CLAIMED]:
      '{name} took the open shift "{title}".',
    [NotificationKey.DUTY_SHIFT_REMINDER]:
      'Your shift "{title}" starts at {time}. {note}',
    [NotificationKey.DUTY_SHIFT_UNHELD]:
      'The shift "{title}" at {time} has nobody.',
    [NotificationKey.DUTY_SHIFT_REMOVED]:
      'Your shift "{title}" at {time} was removed.',
    [NotificationKey.DUTY_SHIFT_ASSIGNED]:
      '"{title}" {start}–{end} is your shift now.',
    [NotificationKey.DUTY_SHIFT_UNASSIGNED]:
      'The shift "{title}" {start}–{end} is no longer yours.',
    [NotificationKey.DUTY_SHIFT_MOVED]:
      'Your shift "{title}" was moved to {start}–{end}.',
    [NotificationKey.STOCK_LOW]: '{name} is running low: {stock} left.',
    [NotificationKey.CHAT_MESSAGE]: '{author} in {conversation}: {text}',
    [NotificationKey.CHAT_MENTION]:
      '{author} mentioned you in {conversation}: {text}',
    [NotificationKey.FOLLOWED_GAME_SEARCH]:
      '{creator} looks for players for {game}.',
    [NotificationKey.FOLLOWED_GAME_TOURNAMENT]:
      '{tournament} ({game}) takes sign-ups.',
    [NotificationKey.STORAGE_LOW]:
      'Storage is running low: {free} of {total} left.',
    [NotificationKey.SHOP_REOPENED]: 'The shop is open again.',
  },
}

const MUST_HAVES_PATH = '/general/downloads'

// The approval has a second text and path for a party with must-have downloads. Placeholders alone cannot choose
// between two texts, so the count in the params does.
function hasMustHaves(
  key: NotificationKey,
  params: Record<string, string | number>,
): boolean {
  return (
    key === NotificationKey.SIGN_UP_APPROVED &&
    'mustHaveCount' in params &&
    Number(params.mustHaveCount) > 0
  )
}

const mustHaveTexts: Record<Language, string> = {
  de: 'Deine Anmeldung wurde freigegeben. Lade vorab die Must-have-Downloads: {mustHaveCount}.',
  en: 'Your sign-up has been approved. Fetch the must-have downloads first: {mustHaveCount}.',
}

// A path whose placeholder is not among the params falls back to the home page, so a caller that forgot the id never
// sends the attendee to a broken route.
export function notificationPath(
  key: NotificationKey,
  params: Record<string, string | number>,
): string {
  // TypeScript doesn't see the callback clear a let and would keep it narrowed to true, so the flag sits in an object
  const placeholders = { isComplete: true }
  if (hasMustHaves(key, params)) {
    return MUST_HAVES_PATH
  }
  const path = NOTIFICATION_PATHS[key].replace(
    /\{(\w+)\}/g,
    (placeholder, name: string) => {
      if (!(name in params)) {
        placeholders.isComplete = false
        return placeholder
      }
      return encodeURIComponent(String(params[name]))
    },
  )
  return placeholders.isComplete ? path : '/'
}

// A {name:money} placeholder takes cents and shows them as euros in the format of the language, as the frontend does.
function formatMoney(language: Language, cents: number): string {
  return new Intl.NumberFormat(language === 'de' ? 'de-DE' : 'en-US', {
    style: 'currency',
    currency: 'EUR',
  }).format(cents / 100)
}

export function notificationText(
  language: string,
  key: NotificationKey,
  params: Record<string, string | number>,
): string {
  // Every language without a text of its own gets the english one.
  const lang: Language = language === 'de' ? 'de' : 'en'
  // A text may end in an optional param (the note of a shift), which leaves a space behind when it is empty.
  const text = (
    hasMustHaves(key, params) ? mustHaveTexts[lang] : texts[lang][key]
  )
    .replace(
      /\{(\w+)(:money)?\}/g,
      (placeholder, name: string, money: string | undefined) => {
        if (!(name in params)) {
          return placeholder
        }
        return money
          ? formatMoney(lang, Number(params[name]))
          : String(params[name])
      },
    )
    .trimEnd()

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
