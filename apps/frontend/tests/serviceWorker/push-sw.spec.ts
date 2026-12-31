import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { beforeEach, describe, expect, it, vi } from 'vitest'

interface PushPayload {
  title?: string
  body?: string
  url?: string
}

interface TestEvent {
  data?: { json: () => PushPayload }
  notification?: { close: () => void; data: { url: string } }
  waitUntil: (promise: Promise<unknown>) => void
}

interface TestClient {
  url: string
  focus: () => Promise<TestClient>
  navigate: (url: string) => Promise<TestClient | null>
}

type Listener = (event: TestEvent) => void

const SCRIPT = fs.readFileSync(
  path.join(import.meta.dirname, '../../apps/public/push-sw.js'),
  'utf8',
)

const showNotification =
  vi.fn<(title: string, options: object) => Promise<void>>()
const matchAll = vi.fn<() => Promise<TestClient[]>>()
const openWindow = vi.fn<(url: string) => Promise<null>>()
let listeners: Record<string, Listener>

// The script runs as a classic script of the service worker, so it gets a stubbed `self` instead of being imported.
function loadScript(): void {
  listeners = {}
  const self = {
    location: { origin: 'https://lan.example' },
    registration: { showNotification },
    clients: { matchAll, openWindow },
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener
    },
  }
  vm.runInNewContext(SCRIPT, { self, URL })
}

// Runs a listener and returns what it handed to `waitUntil`.
async function dispatch(
  type: string,
  event: Partial<TestEvent>,
): Promise<void> {
  // eslint-disable-next-line compat/compat
  let pending: Promise<unknown> = Promise.resolve()
  listeners[type]({
    ...event,
    waitUntil: (promise: Promise<unknown>) => {
      pending = promise
    },
  })
  await pending
}

describe('push-sw', () => {
  beforeEach(() => {
    showNotification.mockResolvedValue(undefined)
    matchAll.mockResolvedValue([])
    openWindow.mockResolvedValue(null)
    loadScript()
  })

  it('shows the notification of a push inside waitUntil', async () => {
    await dispatch('push', {
      data: {
        json: () => ({ title: 'LAN', body: 'Your match is ready.', url: '/' }),
      },
    })

    expect(showNotification).toHaveBeenCalledWith(
      'LAN',
      expect.objectContaining({
        body: 'Your match is ready.',
        icon: '/android-chrome-192x192.png?v=3',
        data: { url: '/' },
      }),
    )
  })

  it('falls back to defaults when the push has no data', async () => {
    await dispatch('push', {})

    expect(showNotification).toHaveBeenCalledWith(
      'LanLoft',
      expect.objectContaining({ data: { url: '/' } }),
    )
  })

  it('closes the notification and focuses an open client of the app', async () => {
    const client: TestClient = {
      url: 'https://lan.example/timetable',
      focus: vi.fn(),
      navigate: vi.fn(),
    }
    vi.mocked(client.focus).mockResolvedValue(client)
    vi.mocked(client.navigate).mockResolvedValue(client)
    matchAll.mockResolvedValue([client])
    const close = vi.fn()

    await dispatch('notificationclick', {
      notification: { close, data: { url: '/orders' } },
    })

    expect(close).toHaveBeenCalled()
    expect(client.navigate).toHaveBeenCalledWith('https://lan.example/orders')
    expect(client.focus).toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('opens a window when no client of the app is open', async () => {
    await dispatch('notificationclick', {
      notification: { close: vi.fn(), data: { url: '/orders' } },
    })

    expect(openWindow).toHaveBeenCalledWith('https://lan.example/orders')
  })
})
