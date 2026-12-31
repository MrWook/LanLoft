// @vitest-environment jsdom
import { h } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { VLayout } from 'vuetify/components'
import renderComponent from '~~/tests/utils/renderComponent'
import { MeStatus } from '@repo/shared/src/api/authenticate/meTypes'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import ViewAsBar from './ViewAsBar.vue'

vi.mock('~/composables/utils/useApiCall')

// VSystemBar is a layout item, so it renders inside a Vuetify layout
const renderBar = () => {
  return renderComponent(VLayout, {
    slots: { default: () => h(ViewAsBar) },
  })
}

describe('ViewAsBar', () => {
  it('should show the name of the group the app is viewed as', () => {
    useUser().user.value.viewAs = { permissionGroupId: 3, name: 'Helpers' }

    renderBar()

    expect(screen.getByTestId('view-as-bar')).toHaveTextContent(
      'layout.viewAs.bar',
    )
    expect(screen.getByTestId('view-as-bar-group')).toHaveTextContent('Helpers')
  })

  it('should exit the view', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(true).mockResolvedValueOnce({
      status: MeStatus.LOGGED_IN,
      viewAs: null,
      permissions: [],
    })
    useUser().user.value.viewAs = { permissionGroupId: 3, name: 'Helpers' }
    renderBar()

    await userEvent.click(screen.getByTestId('view-as-bar-exit'))

    expect(useApiCall).toHaveBeenNthCalledWith(
      1,
      '/authenticate/view-as',
      { method: 'delete' },
      'viewAs',
    )
    expect(useUser().user.value.viewAs).toBeNull()
    expect(screen.queryByTestId('view-as-bar')).not.toBeInTheDocument()
  })

  it('should be hidden without a view', () => {
    renderBar()

    expect(screen.queryByTestId('view-as-bar')).not.toBeInTheDocument()
  })
})
