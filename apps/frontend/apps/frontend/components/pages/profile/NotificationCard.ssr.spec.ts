// The server's render: no window, no Notification, no navigator.serviceWorker
import { describe, expect, it, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createVuetify } from 'vuetify'
import useApiCall from '~/composables/utils/useApiCall'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import NotificationCard from './NotificationCard.vue'

vi.mock('~/composables/utils/useApiCall')

const renderOnServer = async () => {
  const app = createSSRApp(NotificationCard)
  app.use(createVuetify({ ssr: true }))
  app.component('LayoutWidget', LayoutWidget)
  app.config.globalProperties.$t = (key: string) => key
  return await renderToString(app)
}

describe('NotificationCard on the server', () => {
  it('should run without the browser globals', () => {
    expect(typeof window).toBe('undefined')
    expect(typeof Notification).toBe('undefined')
  })

  // The browser renders the same until it mounted, so the page hydrates without a mismatch
  it('should render the card without claiming that the browser is unsupported', async () => {
    const html = await renderOnServer()

    expect(html).toContain('pages.profile.notifications.title')
    expect(html).not.toContain('pages.profile.notifications.unsupported')
    expect(html).not.toContain('pages.profile.notifications.insecure')
    expect(html).not.toContain('type="checkbox"')
    expect(useApiCall).not.toHaveBeenCalled()
  })
})
