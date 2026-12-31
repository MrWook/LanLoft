// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import renderComponent from '~~/tests/utils/renderComponent'
import ButtonShowMore from './ButtonShowMore.vue'

describe('ButtonShowMore', () => {
  it('should link to the given page, named after it for screen readers', () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
    })

    renderComponent(ButtonShowMore, {
      props: { to: '/general/rules', title: 'Rules' },
      global: { plugins: [router] },
    })

    const link = screen.getByRole('link', { name: 'showMore: Rules' })
    expect(link).toHaveAttribute('href', '/general/rules')
    expect(link).toHaveTextContent('showMore')
  })
})
