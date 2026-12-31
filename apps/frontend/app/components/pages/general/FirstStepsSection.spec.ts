// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import setMenu from '~~/tests/utils/setMenu'
import useUser from '~/composables/useUser'
import FirstStepsSection from './FirstStepsSection.vue'

vi.mock('~/utils/getMenu')

describe('FirstStepsSection', () => {
  beforeEach(() => {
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

  it('should head the section like the other sections of the home page, not as a card', () => {
    renderComponent(FirstStepsSection)

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'pages.firstSteps.title',
    )
    expect(screen.getByTestId('page-header-title')).toBeInTheDocument()
    expect(screen.queryByTestId('widget-header')).not.toBeInTheDocument()
  })

  it('should list only the steps whose page is open', () => {
    renderComponent(FirstStepsSection)

    expect(screen.getByTestId('first-steps-rules')).toBeInTheDocument()
    expect(
      screen.queryByTestId('first-steps-downloads'),
    ).not.toBeInTheDocument()
  })

  it('should render nothing for a guest', () => {
    useUser().user.value.userId = null

    renderComponent(FirstStepsSection)

    expect(screen.queryByTestId('first-steps-section')).not.toBeInTheDocument()
  })

  it('should hide the section once dismissed', async () => {
    renderComponent(FirstStepsSection)

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.firstSteps.dismiss' }),
    )

    expect(screen.queryByTestId('first-steps-section')).not.toBeInTheDocument()
  })
})
