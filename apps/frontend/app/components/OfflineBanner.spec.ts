// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import useOnlineState from '~/composables/useOnlineState'
import OfflineBanner from './OfflineBanner.vue'

describe('OfflineBanner', () => {
  beforeEach(() => {
    document.head.innerHTML =
      '<meta name="lanloft-rendered-at" content="2026-12-23T21:14:00.000Z">'
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const goOffline = () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  }

  it('should show the render time while offline', () => {
    goOffline()

    renderComponent(OfflineBanner)

    expect(screen.getByTestId('offline-banner')).toHaveTextContent(
      'layout.offlineBanner',
    )
    expect(useNuxtApp().$i18n.t).toHaveBeenCalledWith('layout.offlineBanner', {
      time: 'time 2026-12-23T21:14:00.000Z',
    })
  })

  it('should hide while online', () => {
    renderComponent(OfflineBanner)

    expect(screen.queryByTestId('offline-banner')).not.toBeInTheDocument()
    expect(useOnlineState().isOffline.value).toBe(false)
  })
})
