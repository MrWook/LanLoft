// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import MarkdownView from './MarkdownView.vue'

describe('MarkdownView', () => {
  it('should render the markdown as html', () => {
    renderComponent(MarkdownView, {
      props: { modelValue: '# Rules\n\n**No** cheating' },
    })

    expect(
      screen.getByRole('heading', { level: 1, name: 'Rules' }),
    ).toBeInTheDocument()
    expect(screen.getByText('No').tagName).toBe('STRONG')
  })

  it('should leave out a first heading that repeats the given title', () => {
    renderComponent(MarkdownView, {
      props: { modelValue: '# Rules\n\n**No** cheating', title: 'Rules' },
    })

    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
    expect(screen.getByTestId('markdown-view')).toHaveTextContent('No cheating')
  })

  it('should escape raw html', () => {
    renderComponent(MarkdownView, {
      props: { modelValue: '<img src=x onerror=alert(1)>' },
    })

    const view = screen.getByTestId('markdown-view')
    expect(view.querySelector('img')).toBeNull()
    expect(view).toHaveTextContent('<img src=x onerror=alert(1)>')
  })

  it('should load /static images from the api', () => {
    renderComponent(MarkdownView, {
      props: { modelValue: '![map](/static/map.png)' },
    })

    expect(screen.getByRole('img', { name: 'map' })).toHaveAttribute(
      'src',
      'http://localhost:3000/static/map.png',
    )
  })

  it('should take the api url from the runtime config', () => {
    useRuntimeConfig().public.apiUrl = 'https://lan.example'

    renderComponent(MarkdownView, {
      props: { modelValue: '![map](/static/map.png)' },
    })

    expect(screen.getByRole('img', { name: 'map' })).toHaveAttribute(
      'src',
      'https://lan.example/static/map.png',
    )
  })

  it('should update when the markdown changes', async () => {
    const view = renderComponent(MarkdownView, {
      props: { modelValue: 'old text' },
    })

    await view.rerender({ modelValue: 'new text' })

    expect(screen.getByTestId('markdown-view')).toHaveTextContent('new text')
  })

  it.each([
    [true, true],
    [false, false],
    [undefined, false],
  ])(
    'should limit the height with maxHeight %s: %s',
    (maxHeight, isLimited) => {
      renderComponent(MarkdownView, {
        props: { modelValue: 'text', maxHeight },
      })

      expect(
        screen.getByTestId('markdown-view').classList.contains('max-height'),
      ).toBe(isLimited)
    },
  )
})
