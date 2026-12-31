import type { ChatEvent } from '../general/chat/chatEvents'

// What the backend tells the clients over the websocket /api/live-updates: the topics whose data changed. The
// message carries no data, the clients refetch it through the usual routes, with the usual permission checks.
export enum LiveUpdateTopic {
  PLAYING = 'playing',
  GAME_SERVERS = 'gameServers',
  TIMETABLE = 'timetable',
  GAME_INFORMATION = 'gameInformation',
  MARKUP = 'markup',
  RULES = 'rules',
  DOWNLOADS = 'downloads',
  FEEDBACK = 'feedback',
  ANNOUNCEMENTS = 'announcements',
  POLLS = 'polls',
  TOURNAMENTS = 'tournaments',
  SEATING = 'seating',
  GAME_SEARCH = 'gameSearch',
  ORDERS = 'orders',
  ATTENDEES = 'attendees',
  USERS = 'users',
  SETTINGS = 'settings',
  BOARD = 'board',
  DUTY = 'duty',
  HELP_DESK = 'helpDesk',
  FOOD_RUNS = 'foodRuns',
  SPONSORS = 'sponsors',
  SCREEN_PANELS = 'screenPanels',
  LAUNCHER_SETTINGS = 'launcherSettings',
  // the routes a user holds, which the frontend loads again for its menu and buttons
  PERMISSIONS = 'permissions',
  // the permission group list of the admin page, with its users and permissions
  PERMISSION_GROUPS = 'permissionGroups',
  // the server restarts after a restore, so the open pages reload once it is back
  SERVER_RESTART = 'serverRestart',
}

// A topics message names what changed, a chat message carries the event itself
export type LiveUpdatesMessage =
  | { type: 'topics'; topics: LiveUpdateTopic[] }
  | { type: 'chat'; event: ChatEvent }

// The clients send the ping now and then, a connection that gets no pong back has dropped
export const LIVE_UPDATES_PING = 'ping'
export const LIVE_UPDATES_PONG = 'pong'
