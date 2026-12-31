import type { WebSocket } from '@fastify/websocket'
import type { RequestUser } from '../fastify/plugins/authenticate/findRequestUser'
import type { ViewAs } from '../fastify/plugins/authenticate/effectivePermissions'
import type { ChatEvent } from '@repo/shared/src/api/general/chat/chatEvents'
import {
  CHAT_PRESENCE_GRACE_MS,
  type Presence,
  type PresenceClientMessage,
  type PresenceState,
} from '@repo/shared/src/api/general/chat/chat.schema'
import {
  type LiveUpdatesMessage,
  LiveUpdateTopic,
} from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

// The socket of a logged-in user: the user is read again on the heartbeat and when users or permissions change
export interface LiveUpdatesSession {
  user: RequestUser
  verify: () => Promise<RequestUser | null>
}

type ChatReceiverCheck = (session: SocketSession) => boolean

type SocketActivity = PresenceClientMessage['state']

interface SocketSession extends LiveUpdatesSession {
  held: ReadonlySet<string>
  // The chat events sent before the first load of the permissions settled, which decides whether a room event reaches
  // the socket; null once it settled. They go out in their order then, or are dropped by the loaded permissions.
  heldChat: { data: string; isReceiver: ChatReceiverCheck }[] | null
  // Counts the lookups and the permission loads of the socket, so only the latest one of each applies
  verifyRequests: number
  heldRequests: number
  // A reload failed, so the next heartbeat loads the permissions again
  isStale: boolean
  // Whether the tab had input within PRESENCE_IDLE_MS, as the tab last told
  activity: SocketActivity
}

// setTimeout overflows past 24.8 days and fires at once, so a later end is armed in steps of this
const DO_NOT_DISTURB_TIMER_MAX_MS = 24 * 60 * 60 * 1000

// What the clients were told about a user, so a change of either part is news
interface AnnouncedPresence {
  state: PresenceState
  doNotDisturb: boolean
}

// The close code of a socket whose user is gone, blocked or has to log in again
const SESSION_ENDED_CODE = 4001

// Tells the connected clients which data changed, so they refetch it instead of polling
class LiveUpdatesService {
  private clients = new Set<WebSocket>()

  // A socket whose peer vanished without a close (a laptop shut, a cable pulled) stays open until TCP notices, which
  // can take hours, and keeps its place in the set. So every heartbeat pings each client, and one that didn't answer
  // the ping before is terminated; the browsers answer a ping on their own. There is no cap per IP, as the attendees
  // of a party often reach the app from the one IP of the venue.
  // The clients that answered the last ping
  private alive = new WeakSet<WebSocket>()

  private heartbeat: NodeJS.Timeout | null = null

  private sessions = new Map<WebSocket, SocketSession>()

  // How many sockets (tabs) a user has open, and the timers that announce a user offline once the grace is over
  private socketCounts = new Map<number, number>()

  private offlineTimers = new Map<number, NodeJS.Timeout>()

  // The activity a socket sent before its user was looked up, which the session takes over once it is added
  private pendingActivity = new WeakMap<WebSocket, SocketActivity>()

  // The users the ETI shows in a game, held in memory so the presence is known without a query; reloaded when what is
  // played or a user's status changes
  private playingUserIds: ReadonlySet<number> = new Set()

  // Only one load of the players runs at a time; a reload asked for meanwhile runs once after it, since the running
  // load may have read the data before the change
  private playingLoad: Promise<void> | null = null

  private isPlayingReloadQueued = false

  // The last state and do not disturb each user was announced with; a user missing from it was announced offline or
  // never seen
  private announced = new Map<number, AnnouncedPresence>()

  // The users who set do not disturb, until when; held in memory like the players, as the presence is read without a
  // query. An entry whose time passed is dropped by its timer, and treated as over meanwhile.
  private doNotDisturbUntil = new Map<number, Date>()

  // One timer per user, which announces the end of their do not disturb
  private doNotDisturbTimers = new Map<number, NodeJS.Timeout>()

  // The changes made while loadDoNotDisturb waits for its query: the server takes requests during that load, so a
  // user who ends or sets do not disturb meanwhile must not get the row read before their change written back.
  private doNotDisturbChangedDuringLoad: {
    userIds: Set<number>
    isCleared: boolean
  } | null = null

  private pendingTopics = new Set<LiveUpdateTopic>()

  private timeout: NodeJS.Timeout | null = null

  // The topics published within the delay go out as one message, so a burst of changes (e.g. a whole row of
  // machines starting the same game) makes every client refetch once instead of once per change
  constructor(
    private delay = 1000,
    private heartbeatInterval = 30_000,
    // While the session views the app as a group, the second argument names the view and the permissions are those
    // the group and the admin both hold.
    private loadHeldPermissions: (
      permissionGroupId: number,
      viewAs?: ViewAs,
    ) => Promise<readonly string[]> = async () => [],
    private presenceGrace = CHAT_PRESENCE_GRACE_MS,
    private loadPlayingUserIds: () => Promise<
      readonly number[]
    > = async () => [],
    private loadDoNotDisturbUntils: () => Promise<
      readonly { userId: number; until: Date }[]
    > = async () => [],
  ) {}

  // A guest has no session
  public addClient(client: WebSocket, session: LiveUpdatesSession | null) {
    this.clients.add(client)
    this.alive.add(client)
    client.on('pong', () => {
      this.alive.add(client)
    })
    if (session) {
      this.sessions.set(client, {
        ...session,
        held: new Set(),
        heldChat: [],
        verifyRequests: 0,
        heldRequests: 0,
        isStale: false,
        activity: this.pendingActivity.get(client) ?? 'active',
      })
      this.pendingActivity.delete(client)
      this.userConnected(session.user.userId)
      void this.reloadHeld(client)
    }
    client.on('close', () => {
      this.clients.delete(client)
      const closed = this.sessions.get(client)
      if (closed) {
        this.sessions.delete(client)
        this.userDisconnected(closed.user.userId)
      }
      if (this.clients.size === 0) {
        this.stopHeartbeat()
      }
    })
    this.heartbeat ??= setInterval(() => {
      this.beat()
    }, this.heartbeatInterval).unref()
  }

  public publish(topics: LiveUpdateTopic[]) {
    if (topics.length === 0) {
      return
    }
    topics.forEach((topic) => {
      this.pendingTopics.add(topic)
    })
    // A game started or ended, a link changed, or a user was blocked, all of which change who is playing
    if (
      topics.includes(LiveUpdateTopic.PLAYING) ||
      topics.includes(LiveUpdateTopic.USERS)
    ) {
      void this.reloadPlaying()
    }
    this.timeout ??= setTimeout(() => {
      this.send()
    }, this.delay)
  }

  public sendToUsers(userIds: readonly number[], event: ChatEvent) {
    this.sendChat(event, (session) => userIds.includes(session.user.userId))
  }

  // The holders of a permission, and the super users who hold every one
  public sendToHolders(permission: string, event: ChatEvent) {
    this.sendChat(
      event,
      (session) => session.user.isSuper || session.held.has(permission),
    )
  }

  public closeUser(userId: number) {
    this.sessions.forEach((session, client) => {
      if (session.user.userId === userId) {
        client.close(SESSION_ENDED_CODE)
      }
    })
  }

  // Every socket with a user session; the sockets of guests stay. What is pending goes out first, as the restore
  // publishes the topic that tells the pages to reload just before.
  public closeAllUsers() {
    if (this.timeout) {
      clearTimeout(this.timeout)
      this.send()
    }
    this.sessions.forEach((_session, client) => {
      client.close(SESSION_ENDED_CODE)
    })
  }

  public hasOpenSocket(userId: number) {
    return (this.socketCounts.get(userId) ?? 0) > 0
  }

  // A tab tells only a change of its activity. A message can arrive before the lookup of the user finished, so it waits
  // for the session; the socket of a guest never gets one and shows no presence.
  public setSocketActivity(client: WebSocket, state: SocketActivity): void {
    const session = this.sessions.get(client)
    if (!session) {
      this.pendingActivity.set(client, state)
      return
    }
    session.activity = state
    this.refreshPresence(session.user.userId)
  }

  public presenceOf(userId: number): PresenceState {
    const sessions = [...this.sessions.values()].filter(
      (session) => session.user.userId === userId,
    )
    if (sessions.some((session) => session.activity === 'active')) {
      return 'online'
    }
    if (this.playingUserIds.has(userId)) {
      return 'playing'
    }
    if (sessions.length > 0) {
      return 'away'
    }
    // A user whose last socket closed keeps their state until the grace is over, so a reload doesn't flicker
    if (this.offlineTimers.has(userId)) {
      return this.announced.get(userId)?.state ?? 'offline'
    }
    return 'offline'
  }

  // Whether do not disturb holds for the user now
  public isDoNotDisturb(userId: number): boolean {
    const until = this.doNotDisturbUntil.get(userId)
    return until !== undefined && until.getTime() > Date.now()
  }

  // Sets or, with null, ends the do not disturb of a user, and announces it. The notifications read the column; this is
  // the copy for the presence, so the route calls it after it stored the time.
  public setDoNotDisturb(userId: number, until: Date | null): void {
    this.doNotDisturbChangedDuringLoad?.userIds.add(userId)
    if (until === null) {
      this.doNotDisturbUntil.delete(userId)
    } else {
      this.doNotDisturbUntil.set(userId, until)
    }
    this.armDoNotDisturbEnd(userId)
    this.refreshPresence(userId)
  }

  // Ends the do not disturb of everyone, for the party wipe, which cleared the column of every user. The route calls it
  // once the transaction committed.
  public clearDoNotDisturb(): void {
    if (this.doNotDisturbChangedDuringLoad) {
      this.doNotDisturbChangedDuringLoad.isCleared = true
    }
    const userIds = [...this.doNotDisturbUntil.keys()]
    this.doNotDisturbUntil.clear()
    this.doNotDisturbTimers.forEach((timer) => {
      clearTimeout(timer)
    })
    this.doNotDisturbTimers.clear()
    userIds.forEach((userId) => {
      this.refreshPresence(userId)
    })
  }

  // Reads the do not disturb that is still on from before the start, once; every change after it comes through
  // setDoNotDisturb. A failed load leaves the users as they were, and a user changed while it ran keeps that change.
  public async loadDoNotDisturb(): Promise<void> {
    const changed = { userIds: new Set<number>(), isCleared: false }
    this.doNotDisturbChangedDuringLoad = changed
    let loaded: readonly { userId: number; until: Date }[]
    try {
      loaded = await this.loadDoNotDisturbUntils()
    } catch {
      return
    } finally {
      this.doNotDisturbChangedDuringLoad = null
    }
    if (changed.isCleared) {
      return
    }
    loaded.forEach(({ userId, until }) => {
      if (changed.userIds.has(userId)) {
        return
      }
      this.doNotDisturbUntil.set(userId, until)
      this.armDoNotDisturbEnd(userId)
      this.refreshPresence(userId)
    })
  }

  // Tells the holders of chatList when the state or the do not disturb of a user changed, and nothing when both stayed
  public refreshPresence(userId: number): void {
    const presence = this.toPresence(userId, this.presenceOf(userId))
    const known = this.announced.get(userId) ?? {
      state: 'offline',
      doNotDisturb: false,
    }
    if (
      presence.state === known.state &&
      presence.doNotDisturb === known.doNotDisturb
    ) {
      return
    }
    if (presence.state === 'offline') {
      this.announced.delete(userId)
    } else {
      this.announced.set(userId, {
        state: presence.state,
        doNotDisturb: presence.doNotDisturb,
      })
    }
    // Public like the seat, so a block doesn't hide it
    this.sendToHolders('chatList', { kind: 'presence.changed', ...presence })
  }

  // Every user who is not offline
  public presences(): Presence[] {
    const userIds = new Set([
      ...this.socketCounts.keys(),
      ...this.offlineTimers.keys(),
      ...this.playingUserIds,
    ])
    return [...userIds]
      .sort((a, b) => a - b)
      .map((userId) => this.toPresence(userId, this.presenceOf(userId)))
      .filter((presence) => presence.state !== 'offline')
  }

  // Reads who is playing and announces the users who started or stopped. A failed load keeps the players known before.
  public async reloadPlaying(): Promise<void> {
    if (this.playingLoad) {
      this.isPlayingReloadQueued = true
      await this.playingLoad
      return
    }
    this.playingLoad = this.loadPlaying()
    await this.playingLoad
  }

  public stop() {
    this.offlineTimers.forEach((timer) => {
      clearTimeout(timer)
    })
    this.offlineTimers.clear()
    this.doNotDisturbTimers.forEach((timer) => {
      clearTimeout(timer)
    })
    this.doNotDisturbTimers.clear()
    this.isPlayingReloadQueued = false
    if (this.timeout) {
      clearTimeout(this.timeout)
      this.timeout = null
    }
    this.pendingTopics.clear()
    this.stopHeartbeat()
  }

  // The one place that fills a presence. An offline user shows no do not disturb, as the list holds only users who are
  // not offline.
  private toPresence(userId: number, state: PresenceState): Presence {
    return {
      userId,
      state,
      doNotDisturb: state !== 'offline' && this.isDoNotDisturb(userId),
    }
  }

  // Replaces the timer of the user. A setTimeout can't reach past 24.8 days, so a later end is armed in steps of at most
  // a day and checked again when one runs out.
  private armDoNotDisturbEnd(userId: number) {
    const armed = this.doNotDisturbTimers.get(userId)
    if (armed) {
      clearTimeout(armed)
      this.doNotDisturbTimers.delete(userId)
    }
    const until = this.doNotDisturbUntil.get(userId)
    if (!until) {
      return
    }
    const remaining = until.getTime() - Date.now()
    this.doNotDisturbTimers.set(
      userId,
      setTimeout(
        () => {
          this.doNotDisturbTimers.delete(userId)
          if (this.isDoNotDisturb(userId)) {
            this.armDoNotDisturbEnd(userId)
            return
          }
          this.doNotDisturbUntil.delete(userId)
          this.refreshPresence(userId)
        },
        Math.min(Math.max(remaining, 0), DO_NOT_DISTURB_TIMER_MAX_MS),
      ).unref(),
    )
  }

  private beat() {
    this.clients.forEach((client) => {
      if (!this.alive.has(client)) {
        // terminate emits close, which removes the client
        client.terminate()
        return
      }
      this.alive.delete(client)
      client.ping()
      void this.verifySession(
        client,
        this.sessions.get(client)?.isStale ?? false,
      )
    })
  }

  private async loadPlaying() {
    try {
      do {
        this.isPlayingReloadQueued = false
        let loaded: readonly number[]
        try {
          loaded = await this.loadPlayingUserIds()
        } catch {
          // The next change of what is played loads them again
          continue
        }
        const previous = this.playingUserIds
        const next = new Set(loaded)
        this.playingUserIds = next
        const changed = [
          ...[...previous].filter((userId) => !next.has(userId)),
          ...[...next].filter((userId) => !previous.has(userId)),
        ]
        changed.forEach((userId) => {
          this.refreshPresence(userId)
        })
        // A reload asked for during the await above set the flag again
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      } while (this.isPlayingReloadQueued)
    } finally {
      // Cleared in the same synchronous step as the loop's last check, so a later reload starts a load of its own
      // instead of queueing behind one that no longer looks at the flag
      this.playingLoad = null
    }
  }

  private userConnected(userId: number) {
    const timer = this.offlineTimers.get(userId)
    const count = this.socketCounts.get(userId) ?? 0
    this.socketCounts.set(userId, count + 1)
    if (timer) {
      // back within the grace: nobody was told the user left
      clearTimeout(timer)
      this.offlineTimers.delete(userId)
    }
    this.refreshPresence(userId)
  }

  private userDisconnected(userId: number) {
    const count = (this.socketCounts.get(userId) ?? 1) - 1
    if (count > 0) {
      this.socketCounts.set(userId, count)
      // The closed tab may have been the only active one
      this.refreshPresence(userId)
      return
    }
    this.socketCounts.delete(userId)
    this.offlineTimers.set(
      userId,
      setTimeout(() => {
        this.offlineTimers.delete(userId)
        this.refreshPresence(userId)
      }, this.presenceGrace).unref(),
    )
  }

  private async reloadHeld(client: WebSocket) {
    const session = this.sessions.get(client)
    if (!session) {
      return
    }
    session.heldRequests += 1
    const request = session.heldRequests
    const groupId = session.user.permissionGroupId
    const viewAs = session.user.viewAs ?? null
    let held: ReadonlySet<string> | null = null
    try {
      const loaded = viewAs
        ? await this.loadHeldPermissions(groupId, viewAs)
        : await this.loadHeldPermissions(groupId)
      held = new Set(loaded)
    } catch {
      // Handled below, the same way for the sockets that closed meanwhile
    }
    // The socket may have closed, or a newer load may have started, while this one ran
    const current = this.sessions.get(client)
    if (current?.heldRequests !== request) {
      return
    }
    if (held) {
      current.held = held
      current.isStale = false
    } else {
      // Rights that can't be confirmed are none, until the heartbeat loads them again
      current.held = new Set()
      current.isStale = true
    }
    this.releaseHeldChat(client, current)
  }

  private releaseHeldChat(client: WebSocket, session: SocketSession) {
    const queued = session.heldChat
    session.heldChat = null
    queued?.forEach(({ data, isReceiver }) => {
      if (client.readyState === client.OPEN && isReceiver(session)) {
        client.send(data)
      }
    })
  }

  // Reads the user again: a user who is gone or blocked loses the socket, a changed group loads its permissions
  private async verifySession(client: WebSocket, isForcingReload: boolean) {
    const session = this.sessions.get(client)
    if (!session) {
      return
    }
    session.verifyRequests += 1
    const request = session.verifyRequests
    if (isForcingReload) {
      // A newer lookup may overtake this one and discard its result, so the need to reload stays on the session until a
      // load succeeds, and a load that is on its way now is outdated
      session.heldRequests += 1
      session.isStale = true
    }
    let user: RequestUser | null
    try {
      user = await session.verify()
    } catch {
      // A failed lookup says nothing about the user, so the socket stays, but a forced reload can't confirm the rights
      const failed = this.sessions.get(client)
      if (isForcingReload && failed?.verifyRequests === request) {
        failed.held = new Set()
        failed.isStale = true
        this.releaseHeldChat(client, failed)
      }
      return
    }
    // The socket may have closed, or a newer lookup may have started, while this one ran
    const current = this.sessions.get(client)
    if (current?.verifyRequests !== request) {
      return
    }
    if (!user) {
      client.close(SESSION_ENDED_CODE)
      return
    }
    // A view started or ended, or changed to another group, changes what the session holds like a move does.
    const hasMovedGroup =
      user.permissionGroupId !== current.user.permissionGroupId ||
      (user.viewAs?.permissionGroupId ?? null) !==
        (current.user.viewAs?.permissionGroupId ?? null)
    current.user = user
    if (hasMovedGroup) {
      current.held = new Set()
    }
    if (current.isStale || hasMovedGroup) {
      await this.reloadHeld(client)
    }
  }

  private sendChat(event: ChatEvent, isReceiver: ChatReceiverCheck) {
    const message: LiveUpdatesMessage = { type: 'chat', event }
    const data = JSON.stringify(message)
    this.sessions.forEach((session, client) => {
      // Until the permissions are known, an empty set would drop a room event the socket may see, so the events wait.
      // The events for users wait with them, so they all arrive in the order they were sent.
      if (session.heldChat) {
        session.heldChat.push({ data, isReceiver })
        return
      }
      if (client.readyState === client.OPEN && isReceiver(session)) {
        client.send(data)
      }
    })
  }

  private stopHeartbeat() {
    if (this.heartbeat) {
      clearInterval(this.heartbeat)
      this.heartbeat = null
    }
  }

  private send() {
    const message: LiveUpdatesMessage = {
      type: 'topics',
      topics: [...this.pendingTopics],
    }
    this.pendingTopics.clear()
    this.timeout = null

    const data = JSON.stringify(message)
    this.clients.forEach((client) => {
      if (client.readyState === client.OPEN) {
        client.send(data)
      }
    })

    if (
      message.topics.includes(LiveUpdateTopic.PERMISSIONS) ||
      message.topics.includes(LiveUpdateTopic.USERS)
    ) {
      this.sessions.forEach((_session, client) => {
        void this.verifySession(client, true)
      })
    }
  }
}

export default LiveUpdatesService
