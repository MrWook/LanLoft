// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import reloadWhenServerIsBack from '~/utils/reloadWhenServerIsBack'
import useUser from '~/composables/useUser'
import OverlayLayout from './overlay.vue'

vi.mock('~/utils/reloadWhenServerIsBack')

const renderLayout = () =>
  renderComponent(OverlayLayout, {
    slots: { default: () => h('p', 'page content') },
  })

describe('overlay layout', () => {
  it('has no app bar and a transparent background', () => {
    useUser().user.value.viewAs = { permissionGroupId: 3, name: 'Helpers' }

    renderLayout()

    expect(screen.getByText('page content')).toBeInTheDocument()
    expect(screen.queryByTestId('layout-sidebar')).not.toBeInTheDocument()
    expect(screen.queryByTestId('layout-header')).not.toBeInTheDocument()
    expect(screen.queryByTestId('view-as-bar')).not.toBeInTheDocument()
    expect(screen.getByTestId('overlay-layout')).toHaveClass('overlay-layout')
    // the page and the body lose their background through the class of the html element
    expect(useHead).toHaveBeenCalledWith({
      htmlAttrs: { class: 'overlay-html' },
    })
  })

  it('renders in the dark theme at the normal size by default', () => {
    renderLayout()

    const app = screen.getByTestId('overlay-layout')
    expect(app).toHaveClass('v-theme--dark')
    expect(app.style.getPropertyValue('--overlay-scale')).toBe('1')
    expect(app.style.getPropertyValue('--v-theme-primary')).toBe('')
  })

  it('follows the scale, the theme and the accent of the address', () => {
    Object.assign(useRoute().query, {
      scale: '1.5',
      theme: 'light',
      accent: 'ff8800',
    })

    renderLayout()

    const app = screen.getByTestId('overlay-layout')
    expect(app).toHaveClass('v-theme--light')
    expect(app.style.getPropertyValue('--overlay-scale')).toBe('1.5')
    expect(app.style.getPropertyValue('--v-theme-primary')).toBe('255,136,0')
  })

  it('waits for the server and reloads when a restore restarts it', () => {
    renderLayout()

    publishLiveUpdate(LiveUpdateTopic.SERVER_RESTART)

    expect(reloadWhenServerIsBack).toHaveBeenCalledOnce()
  })
})
