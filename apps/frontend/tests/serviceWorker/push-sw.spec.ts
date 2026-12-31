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
  data?: {
    json: () => PushPayload | string | number | null
    text: () => string
  }
  notification?: { close: () => void; data: { url: string } }
  waitUntil: (promise: Promise<unknown>) => void
}

interface TestClient {
  url: string
  focused?: boolean
  visibilityState?: 'visible' | 'hidden'
  focus: () => Promise<TestClient>
  navigate: (url: string) => Promise<TestClient | null>
  postMessage?: (message: unknown) => void
}

type Listener = (event: TestEvent) => void

const SCRIPT = fs.readFileSync(
  path.join(import.meta.dirname, '../../apps/public/push-sw.js'),
  'utf8',
)

const showNotification =
  vi.fn<(title: string, options: object) => Promise<void>>()
const matchAll = vi.fn<() => Promise<TestClient[]>>()
const closeShown = vi.fn()
const getNotifications =
  vi.fn<(filter: { tag: string }) => Promise<{ close: () => void }[]>>()
const openWindow = vi.fn<(url: string) => Promise<null>>()
let listeners: Record<string, Listener>

// The script runs as a classic script of the service worker, so it gets a stubbed `self` instead of being imported.
function loadScript(): void {
  listeners = {}
  const self = {
    location: { origin: 'https://lan.example' },
    registration: { showNotification, getNotifications },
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
    getNotifications.mockResolvedValue([{ close: closeShown }])
    openWindow.mockResolvedValue(null)
    loadScript()
  })

  it('shows the notification of a push inside waitUntil', async () => {
    await dispatch('push', {
      data: {
        json: () => ({ title: 'LAN', body: 'Your match is ready.', url: '/' }),
        text: () => '',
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

  it('shows plain text data as the body', async () => {
    await dispatch('push', {
      data: {
        json: () => {
          throw new SyntaxError('Unexpected token')
        },
        text: () => 'Hello there',
      },
    })

    expect(showNotification).toHaveBeenCalledWith(
      'LanLoft',
      expect.objectContaining({ body: 'Hello there', data: { url: '/' } }),
    )
  })

  it('shows the defaults for JSON null', async () => {
    await dispatch('push', { data: { json: () => null, text: () => 'null' } })

    expect(showNotification).toHaveBeenCalledWith(
      'LanLoft',
      expect.objectContaining({ data: { url: '/' } }),
    )
  })

  it('shows a JSON string as the body', async () => {
    await dispatch('push', {
      data: { json: () => 'Hello there', text: () => '"Hello there"' },
    })

    expect(showNotification).toHaveBeenCalledWith(
      'LanLoft',
      expect.objectContaining({ body: 'Hello there', data: { url: '/' } }),
    )
  })

  it('shows the defaults for a JSON number', async () => {
    await dispatch('push', { data: { json: () => 42, text: () => '42' } })

    expect(showNotification).toHaveBeenCalledWith(
      'LanLoft',
      expect.objectContaining({ body: undefined, data: { url: '/' } }),
    )
  })

  it('shows the notification of a push and closes it at once while a tab of the app is focused and visible', async () => {
    matchAll.mockResolvedValue([
      {
        url: 'https://lan.example/timetable',
        focused: true,
        visibilityState: 'visible',
        focus: vi.fn(),
        navigate: vi.fn(),
      },
    ])

    await dispatch('push', {
      data: { json: () => ({ title: 'LAN' }), text: () => '' },
    })

    // Safari and Firefox expect a shown notification for every push, so it is shown before it is closed
    expect(showNotification).toHaveBeenCalledWith(
      'LAN',
      expect.objectContaining({ tag: expect.any(String) }),
    )
    const [[, options]] = showNotification.mock.calls
    expect(matchAll).toHaveBeenCalledWith({
      type: 'window',
      includeUncontrolled: true,
    })
    expect(getNotifications).toHaveBeenCalledExactlyOnceWith({
      tag: (options as { tag: string }).tag,
    })
    expect(closeShown).toHaveBeenCalledOnce()
    expect(showNotification.mock.invocationCallOrder[0]).toBeLessThan(
      closeShown.mock.invocationCallOrder[0],
    )
  })

  it('keeps the notification of a push while no tab of the app is open', async () => {
    await dispatch('push', {
      data: { json: () => ({ title: 'LAN' }), text: () => '' },
    })

    expect(showNotification).toHaveBeenCalledWith('LAN', expect.any(Object))
    expect(closeShown).not.toHaveBeenCalled()
  })

  it('gives every push a tag of its own', async () => {
    await dispatch('push', {})
    await dispatch('push', {})

    const [[, first], [, second]] = showNotification.mock.calls as [
      string,
      { tag: string },
    ][]
    expect(first.tag).not.toBe(second.tag)
  })

  it.each([
    ['hidden', { focused: false, visibilityState: 'hidden' as const }],
    ['not focused', { focused: false, visibilityState: 'visible' as const }],
  ])(
    'shows the system notification while the tab of the app is %s',
    async (_, state) => {
      matchAll.mockResolvedValue([
        {
          url: 'https://lan.example/timetable',
          ...state,
          focus: vi.fn(),
          navigate: vi.fn(),
        },
      ])

      await dispatch('push', {
        data: { json: () => ({ title: 'LAN' }), text: () => '' },
      })

      expect(showNotification).toHaveBeenCalledWith('LAN', expect.any(Object))
      expect(closeShown).not.toHaveBeenCalled()
    },
  )

  it('shows the system notification while only a tab of a lookalike origin is focused', async () => {
    matchAll.mockResolvedValue([
      {
        url: 'https://lan.example.evil/timetable',
        focused: true,
        visibilityState: 'visible',
        focus: vi.fn(),
        navigate: vi.fn(),
      },
    ])

    await dispatch('push', {
      data: { json: () => ({ title: 'LAN' }), text: () => '' },
    })

    expect(showNotification).toHaveBeenCalledWith('LAN', expect.any(Object))
    expect(closeShown).not.toHaveBeenCalled()
  })

  it('opens a window when focusing the client rejects', async () => {
    const client: TestClient = {
      url: 'https://lan.example/timetable',
      focus: vi.fn(),
      navigate: vi.fn(),
    }
    vi.mocked(client.focus).mockRejectedValue(new TypeError('Not allowed'))
    matchAll.mockResolvedValue([client])

    await dispatch('notificationclick', {
      notification: { close: vi.fn(), data: { url: '/orders' } },
    })

    expect(openWindow).toHaveBeenCalledWith('https://lan.example/orders')
  })

  it('does not reuse a client of a lookalike origin', async () => {
    const client: TestClient = {
      url: 'https://lan.example.evil/timetable',
      focus: vi.fn(),
      navigate: vi.fn(),
    }
    matchAll.mockResolvedValue([client])

    await dispatch('notificationclick', {
      notification: { close: vi.fn(), data: { url: '/orders' } },
    })

    expect(client.focus).not.toHaveBeenCalled()
    expect(openWindow).toHaveBeenCalledWith('https://lan.example/orders')
  })

  it('closes the notification, focuses an open client of the app and asks it to route to the page', async () => {
    const client: TestClient = {
      url: 'https://lan.example/timetable',
      focus: vi.fn(),
      navigate: vi.fn(),
      postMessage: vi.fn(),
    }
    vi.mocked(client.focus).mockResolvedValue(client)
    matchAll.mockResolvedValue([client])
    const close = vi.fn()

    await dispatch('notificationclick', {
      notification: { close, data: { url: '/orders' } },
    })

    expect(close).toHaveBeenCalled()
    // navigating would reload the open tab and lose what the attendee is doing in it
    expect(client.navigate).not.toHaveBeenCalled()
    expect(client.focus).toHaveBeenCalled()
    expect(client.postMessage).toHaveBeenCalledWith({
      type: 'push-navigate',
      url: 'https://lan.example/orders',
    })
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('opens a window when no client of the app is open', async () => {
    await dispatch('notificationclick', {
      notification: { close: vi.fn(), data: { url: '/orders' } },
    })

    expect(openWindow).toHaveBeenCalledWith('https://lan.example/orders')
  })
})
