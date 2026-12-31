import type { WebSocket } from '@fastify/websocket'
import type { RequestUser } from '../fastify/plugins/authenticate/findRequestUser'
import type { ViewAs } from '../fastify/plugins/authenticate/effectivePermissions'
import type { ChatEvent } from '@repo/shared/src/api/general/chat/chatEvents'
import { CHAT_PRESENCE_GRACE_MS } from '@repo/shared/src/api/general/chat/chat.schema'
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
      })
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

  // A user whose last socket closed stays online until the grace is over, so a reload doesn't flicker
  public onlineUserIds() {
    return [
      ...new Set([...this.socketCounts.keys(), ...this.offlineTimers.keys()]),
    ]
  }

  public stop() {
    this.offlineTimers.forEach((timer) => {
      clearTimeout(timer)
    })
    this.offlineTimers.clear()
    if (this.timeout) {
      clearTimeout(this.timeout)
      this.timeout = null
    }
    this.pendingTopics.clear()
    this.stopHeartbeat()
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

  private userConnected(userId: number) {
    const timer = this.offlineTimers.get(userId)
    const count = this.socketCounts.get(userId) ?? 0
    this.socketCounts.set(userId, count + 1)
    if (timer) {
      // back within the grace: nobody was told the user left
      clearTimeout(timer)
      this.offlineTimers.delete(userId)
      return
    }
    if (count === 0) {
      this.announcePresence(userId, true)
    }
  }

  private userDisconnected(userId: number) {
    const count = (this.socketCounts.get(userId) ?? 1) - 1
    if (count > 0) {
      this.socketCounts.set(userId, count)
      return
    }
    this.socketCounts.delete(userId)
    this.offlineTimers.set(
      userId,
      setTimeout(() => {
        this.offlineTimers.delete(userId)
        this.announcePresence(userId, false)
      }, this.presenceGrace).unref(),
    )
  }

  private announcePresence(userId: number, isOnline: boolean) {
    this.sendToHolders('chatList', {
      kind: 'presence.changed',
      userId,
      isOnline,
    })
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
