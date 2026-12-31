// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import OfflineLock from './OfflineLock.vue'

describe('OfflineLock', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const renderLock = () => {
    return renderComponent(OfflineLock, {
      slots: {
        default: ({ isOffline }: { isOffline: boolean }) =>
          h('button', { disabled: isOffline }, 'save'),
      },
    })
  }

  it('should leave the action enabled online', () => {
    renderLock()

    expect(screen.getByRole('button')).toBeEnabled()
  })

  it('should disable the action offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

    renderLock()

    expect(screen.getByRole('button')).toBeDisabled()
  })
})
