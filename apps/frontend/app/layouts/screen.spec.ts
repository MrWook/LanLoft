// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import reloadWhenServerIsBack from '~/utils/reloadWhenServerIsBack'
import useUser from '~/composables/useUser'
import useWakeLock from '~/composables/utils/useWakeLock'
import ScreenLayout from './screen.vue'

vi.mock('~/composables/utils/useWakeLock', () => ({
  default: vi.fn(() => ({ active: ref(false) })),
}))

vi.mock('~/utils/reloadWhenServerIsBack')

const renderLayout = () => {
  return renderComponent(ScreenLayout, {
    slots: { default: () => h('p', 'page content') },
  })
}

describe('screen layout', () => {
  it('should show the page without the sidebar and the header', () => {
    renderLayout()

    expect(screen.getByText('page content')).toBeInTheDocument()
    expect(screen.queryByTestId('layout-sidebar')).not.toBeInTheDocument()
    expect(screen.queryByTestId('layout-header')).not.toBeInTheDocument()
  })

  it('should fill the viewport with a dark background', () => {
    renderLayout()

    const app = screen.getByTestId('screen-layout')
    expect(app).toHaveClass('screen-layout', 'v-theme--dark')
  })

  it('should keep the screen awake', () => {
    renderLayout()

    expect(useWakeLock).toHaveBeenCalledOnce()
  })

  it('should wait for the server and reload when a restore restarts it', () => {
    renderLayout()

    publishLiveUpdate(LiveUpdateTopic.SERVER_RESTART)

    expect(reloadWhenServerIsBack).toHaveBeenCalledOnce()
  })

  it('should show no view as bar', () => {
    useUser().user.value.viewAs = { permissionGroupId: 3, name: 'Helpers' }

    renderLayout()

    expect(screen.queryByTestId('view-as-bar')).not.toBeInTheDocument()
  })
})
