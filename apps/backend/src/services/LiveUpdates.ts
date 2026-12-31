import type { WebSocket } from '@fastify/websocket'
import type {
  LiveUpdatesMessage,
  LiveUpdateTopic,
} from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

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

  private pendingTopics = new Set<LiveUpdateTopic>()

  private timeout: NodeJS.Timeout | null = null

  // The topics published within the delay go out as one message, so a burst of changes (e.g. a whole row of
  // machines starting the same game) makes every client refetch once instead of once per change
  constructor(
    private delay = 1000,
    private heartbeatInterval = 30_000,
  ) {}

  public addClient(client: WebSocket) {
    this.clients.add(client)
    this.alive.add(client)
    client.on('pong', () => {
      this.alive.add(client)
    })
    client.on('close', () => {
      this.clients.delete(client)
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

  public stop() {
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
  }
}

export default LiveUpdatesService
