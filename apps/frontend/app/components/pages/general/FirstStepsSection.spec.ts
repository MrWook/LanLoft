// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import setMenu from '~~/tests/utils/setMenu'
import useUser from '~/composables/useUser'
import { computed, ref } from 'vue'
import { defaultHomeLayout } from '~/utils/homeLayoutState'
import useHomeLayout from '~/composables/pages/general/useHomeLayout'
import FirstStepsSection from './FirstStepsSection.vue'

vi.mock('~/utils/getMenu')
vi.mock('~/composables/pages/general/useHomeLayout')

const hide = vi.fn()

describe('FirstStepsSection', () => {
  beforeEach(() => {
    hide.mockReset()
    vi.mocked(useHomeLayout).mockResolvedValue({
      layout: ref(defaultHomeLayout()),
      sections: computed(() => []),
      isLoadFailed: computed(() => false),
      retry: vi.fn(),
      save: vi.fn(),
      hide,
      reset: vi.fn(),
    })
    grantPermissions('profileHomeLayoutEdit')
    useUser().user.value.userId = 1
    setMenu([
      {
        id: 1,
        key: 'rules',
        isActive: true,
        props: { to: '/general/rules' },
      },
      {
        id: 2,
        key: 'downloads',
        isActive: false,
        props: { to: '/general/downloads' },
      },
    ])
  })

  it('should head the section like the other sections of the home page, not as a card', async () => {
    await renderAsyncComponent(FirstStepsSection)

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'pages.firstSteps.title',
    )
    expect(screen.getByTestId('page-header-title')).toBeInTheDocument()
    expect(screen.queryByTestId('widget-header')).not.toBeInTheDocument()
  })

  it('should list only the steps whose page is open', async () => {
    await renderAsyncComponent(FirstStepsSection)

    expect(screen.getByTestId('first-steps-rules')).toBeInTheDocument()
    expect(
      screen.queryByTestId('first-steps-downloads'),
    ).not.toBeInTheDocument()
  })

  it('should render nothing for a guest', async () => {
    useUser().user.value.userId = null

    await renderAsyncComponent(FirstStepsSection)

    expect(screen.queryByTestId('first-steps-section')).not.toBeInTheDocument()
  })

  it('should hide the card in the layout with its own hint and set no cookie', async () => {
    await renderAsyncComponent(FirstStepsSection)

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.firstSteps.dismiss' }),
    )

    expect(hide).toHaveBeenCalledWith('firstSteps', 'pages.firstSteps.hide')
    expect(document.cookie).toBe('')
  })

  it('should offer no button to hide the card without the permission to edit the layout', async () => {
    grantPermissions()
    useUser().user.value.userId = 1

    await renderAsyncComponent(FirstStepsSection)

    expect(screen.getByTestId('first-steps-section')).toBeInTheDocument()
    expect(screen.queryByTestId('first-steps-dismiss')).not.toBeInTheDocument()
  })
})
