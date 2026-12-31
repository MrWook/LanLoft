import { NotificationKey } from './notificationPaths'

export enum NotificationArea {
  ORDERS = 'orders',
  TOURNAMENTS = 'tournaments',
  GAME_SEARCH = 'gameSearch',
  SEATING = 'seating',
  BOARD = 'board',
  GAME_SERVERS = 'gameServers',
  TIMETABLE = 'timetable',
  HELP_DESK = 'helpDesk',
  FOOD_RUNS = 'foodRuns',
  DUTY = 'duty',
  ACCOUNT = 'account',
  ANNOUNCEMENTS = 'announcements',
  CHAT = 'chat',
  GAME_FOLLOWS = 'gameFollows',
  STORAGE = 'storage',
}

// The Record makes a new notification key without an area a type error, so a user can always mute it by its area.
export const NOTIFICATION_AREAS: Record<NotificationKey, NotificationArea> = {
  [NotificationKey.ORDER_READY]: NotificationArea.ORDERS,
  [NotificationKey.ORDER_REJECTED]: NotificationArea.ORDERS,
  [NotificationKey.MATCH_READY]: NotificationArea.TOURNAMENTS,
  [NotificationKey.RESULT_REPORTED]: NotificationArea.TOURNAMENTS,
  [NotificationKey.RESULT_SETTLED]: NotificationArea.TOURNAMENTS,
  [NotificationKey.GAME_SEARCH_CLOSED]: NotificationArea.GAME_SEARCH,
  [NotificationKey.SEAT_ASSIGNED]: NotificationArea.SEATING,
  [NotificationKey.BOARD_BORROW_REQUEST]: NotificationArea.BOARD,
  [NotificationKey.SERVER_DOWN]: NotificationArea.GAME_SERVERS,
  [NotificationKey.GAME_SERVER_AGENT_OFFLINE]: NotificationArea.GAME_SERVERS,
  [NotificationKey.SIGN_UP_APPROVED]: NotificationArea.ACCOUNT,
  [NotificationKey.TIMETABLE_REMINDER]: NotificationArea.TIMETABLE,
  [NotificationKey.TOURNAMENT_REMINDER]: NotificationArea.TIMETABLE,
  [NotificationKey.HELP_DESK_REQUEST]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_REQUEST_NO_SEAT]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_PASSWORD_REQUEST]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_PASSWORD_REQUEST_NO_TEXT]:
    NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_CLAIMED]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_CLOSED]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_CLOSED_ANSWER]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_PASSWORD_CLAIMED]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_PASSWORD_CLOSED]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_WITHDRAWN]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_HANDED_BACK]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_REMINDER]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_REMINDER_NO_SEAT]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_PASSWORD_REMINDER]: NotificationArea.HELP_DESK,
  [NotificationKey.HELP_DESK_PASSWORD_REMINDER_NO_TEXT]:
    NotificationArea.HELP_DESK,
  [NotificationKey.FOOD_RUN_ARRIVED]: NotificationArea.FOOD_RUNS,
  [NotificationKey.FOOD_RUN_CANCELED]: NotificationArea.FOOD_RUNS,
  [NotificationKey.FOOD_RUN_CANCELED_CASH_BACK]: NotificationArea.FOOD_RUNS,
  [NotificationKey.FOOD_RUN_CANCELED_CASH_BACK_NO_HOST]:
    NotificationArea.FOOD_RUNS,
  [NotificationKey.FOOD_RUN_CANCELED_HAND_BACK]: NotificationArea.FOOD_RUNS,
  [NotificationKey.FOOD_RUN_CANCELED_TOP_UP]: NotificationArea.FOOD_RUNS,
  [NotificationKey.FOOD_RUN_CANCELED_HAND_BACK_TOP_UP]:
    NotificationArea.FOOD_RUNS,
  [NotificationKey.FOOD_RUN_PAY_CASH]: NotificationArea.FOOD_RUNS,
  [NotificationKey.FOOD_RUN_REPRICED]: NotificationArea.FOOD_RUNS,
  [NotificationKey.DUTY_SHIFT_OFFERED]: NotificationArea.DUTY,
  [NotificationKey.DUTY_SHIFT_TAKEN]: NotificationArea.DUTY,
  [NotificationKey.DUTY_SHIFT_TAKEN_ORGA]: NotificationArea.DUTY,
  [NotificationKey.DUTY_SHIFT_CLAIMED]: NotificationArea.DUTY,
  [NotificationKey.DUTY_SHIFT_REMINDER]: NotificationArea.DUTY,
  [NotificationKey.DUTY_SHIFT_UNHELD]: NotificationArea.DUTY,
  [NotificationKey.DUTY_SHIFT_REMOVED]: NotificationArea.DUTY,
  [NotificationKey.DUTY_SHIFT_ASSIGNED]: NotificationArea.DUTY,
  [NotificationKey.DUTY_SHIFT_UNASSIGNED]: NotificationArea.DUTY,
  [NotificationKey.DUTY_SHIFT_MOVED]: NotificationArea.DUTY,
  [NotificationKey.STOCK_LOW]: NotificationArea.ORDERS,
  [NotificationKey.CHAT_MESSAGE]: NotificationArea.CHAT,
  [NotificationKey.CHAT_MENTION]: NotificationArea.CHAT,
  [NotificationKey.FOLLOWED_GAME_SEARCH]: NotificationArea.GAME_FOLLOWS,
  [NotificationKey.FOLLOWED_GAME_TOURNAMENT]: NotificationArea.GAME_FOLLOWS,
  [NotificationKey.STORAGE_LOW]: NotificationArea.STORAGE,
  [NotificationKey.SHOP_REOPENED]: NotificationArea.ORDERS,
}

// The permission whose holders get the area's notifications. An area without an entry reaches every user whose page
// opens, so only an area whose recipients are picked by a permission (the admins' storage warning) lists one, and the
// profile hides its switch from everyone else.
export const NOTIFICATION_AREA_PERMISSIONS: Partial<
  Record<NotificationArea, string>
> = {
  [NotificationArea.STORAGE]: 'settingsStorage',
}

// A time of day as HH:mm on a 24 hour clock.
export const QUIET_TIME_PATTERN = '^([01]\\d|2[0-3]):[0-5]\\d$'

export enum QuietHoursMode {
  DEFAULT = 'default',
  CUSTOM = 'custom',
  OFF = 'off',
}
