// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ScreenCustomPanel from './ScreenCustomPanel.vue'

const panel = (fields: Partial<ScreenPanelItem> = {}): ScreenPanelItem => ({
  id: 3,
  title: 'Wi-Fi',
  markup: 'Network **LanLoft**',
  imageUrl: null,
  showFrom: null,
  showUntil: null,
  ...fields,
})

const renderPanel = (fields: Partial<ScreenPanelItem> = {}) =>
  renderComponent(ScreenCustomPanel, { props: { panel: panel(fields) } })

describe('screen custom panel', () => {
  it('should show the title and the text as Markdown', () => {
    renderPanel()

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Wi-Fi')
    expect(
      screen.getByText('LanLoft', { selector: 'strong' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByTestId('screen-custom-panel-image'),
    ).not.toBeInTheDocument()
  })

  it('should show the image left and the text right', () => {
    renderPanel({ imageUrl: '/images/screen/hall.webp' })

    const image = screen.getByTestId('screen-custom-panel-image')
    const text = screen.getByTestId('screen-custom-panel-text')
    expect(image).toHaveAttribute(
      'src',
      'http://localhost:3000/public/images/screen/hall.webp',
    )
    expect(image.compareDocumentPosition(text)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(screen.getByTestId('screen-custom-panel')).toHaveClass(
      'screen-custom-panel--split',
    )
  })

  it('should fit an image without a text to the panel', () => {
    renderPanel({ markup: null, imageUrl: '/images/screen/hall.webp' })

    expect(screen.getByTestId('screen-custom-panel-image')).toBeInTheDocument()
    expect(
      screen.queryByTestId('screen-custom-panel-text'),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('screen-custom-panel')).not.toHaveClass(
      'screen-custom-panel--split',
    )
  })

  it.each([
    ['x'.repeat(200), 'large'],
    ['x'.repeat(201), 'medium'],
    ['x'.repeat(600), 'medium'],
    ['x'.repeat(601), 'small'],
  ])('should step the font down for a long text (%#)', (markup, size) => {
    renderPanel({ markup })

    expect(screen.getByTestId('screen-custom-panel-text')).toHaveClass(
      `screen-custom-panel__text--${size}`,
    )
  })
})
