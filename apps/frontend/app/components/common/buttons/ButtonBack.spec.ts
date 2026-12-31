// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { mdiArrowLeft } from '@mdi/js'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import renderComponent from '~~/tests/utils/renderComponent'
import ButtonBack from './ButtonBack.vue'

const Page = { render: () => null }

describe('ButtonBack', () => {
  let router: Router

  beforeEach(async () => {
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/admin/games/:id', component: Page },
        { path: '/admin/games', component: Page },
      ],
    })
    await router.push('/admin/games/1')
  })

  it('should link to the given route', () => {
    renderComponent(ButtonBack, {
      props: { to: '/admin/games' },
      global: { plugins: [router] },
    })

    const button = screen.getByTestId('button-back')
    expect(button).toHaveAttribute('href', '/admin/games')
    expect(button.querySelector(`path[d="${mdiArrowLeft}"]`)).not.toBeNull()
  })

  it('should be named for screen readers', () => {
    renderComponent(ButtonBack, {
      props: { to: '/admin/games' },
      global: { plugins: [router] },
    })

    expect(screen.getByRole('link', { name: 'back' })).toBeInTheDocument()
  })

  it('should navigate to the given route on click', async () => {
    renderComponent(ButtonBack, {
      props: { to: '/admin/games' },
      global: { plugins: [router] },
    })

    await userEvent.click(screen.getByTestId('button-back'))

    await waitFor(() => {
      expect(router.currentRoute.value.path).toBe('/admin/games')
    })
  })
})
