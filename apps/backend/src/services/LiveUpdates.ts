import type { WebSocket } from '@fastify/websocket'
import type {
  LiveUpdatesMessage,
  LiveUpdateTopic,
} from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

// Tells the connected clients which data changed, so they refetch it instead of polling
class LiveUpdatesService {
  private clients = new Set<WebSocket>()

  private pendingTopics = new Set<LiveUpdateTopic>()

  private timeout: NodeJS.Timeout | null = null

  // The topics published within the delay go out as one message, so a burst of changes (e.g. a whole row of
  // machines starting the same game) makes every client refetch once instead of once per change
  constructor(private delay = 1000) {}

  public addClient(client: WebSocket) {
    this.clients.add(client)
    client.on('close', () => {
      this.clients.delete(client)
    })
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
  }

  private send() {
    const message: LiveUpdatesMessage = { topics: [...this.pendingTopics] }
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
