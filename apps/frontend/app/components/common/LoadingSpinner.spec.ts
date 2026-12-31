// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import renderComponent from '~~/tests/utils/renderComponent'
import LoadingSpinner from './LoadingSpinner.vue'

// The size prop only ends up in v-bind() in the styles, which Vue's node build
// (used by Vitest) doesn't apply, so it isn't covered here
describe('LoadingSpinner', () => {
  it('should show the loading text by default', () => {
    const { container } = renderComponent(LoadingSpinner)

    expect(container).toHaveTextContent('LOADING...')
  })

  it('should hide the loading text without hasText', () => {
    const { container } = renderComponent(LoadingSpinner, {
      props: { hasText: false },
    })

    expect(container).not.toHaveTextContent('LOADING...')
  })

  it('should show the loading text again when hasText is turned on', async () => {
    const view = renderComponent(LoadingSpinner, {
      props: { hasText: false },
    })

    await view.rerender({ hasText: true })

    expect(view.container).toHaveTextContent('LOADING...')
  })
})
