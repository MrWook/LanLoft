// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import useWakeLock from '~/composables/utils/useWakeLock'
import ScreenLayout from './screen.vue'

vi.mock('~/composables/utils/useWakeLock', () => ({
  default: vi.fn(() => ({ active: ref(false) })),
}))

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
})
