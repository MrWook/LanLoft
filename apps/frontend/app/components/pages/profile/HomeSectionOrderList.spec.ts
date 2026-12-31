// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import Sortable from 'sortablejs'
import userEvent from '@testing-library/user-event'
import dragSortableRow from '~~/tests/utils/dragSortableRow'
import renderComponent from '~~/tests/utils/renderComponent'
import HomeSectionOrderList from './HomeSectionOrderList.vue'

vi.mock('sortablejs')

describe('HomeSectionOrderList', () => {
  const sections = ['nowNext', 'faq', 'rules'] as const

  it('should emit the move with its direction', async () => {
    const view = renderComponent(HomeSectionOrderList, {
      props: { sections, isTogglable: true },
    })

    await userEvent.click(screen.getByTestId('home-section-faq-up'))
    await userEvent.click(screen.getByTestId('home-section-faq-down'))

    expect(view.emitted('move')).toEqual([
      ['faq', -1],
      ['faq', 1],
    ])
  })

  it('should disable the up button of the first and the down button of the last row', () => {
    renderComponent(HomeSectionOrderList, {
      props: { sections, isTogglable: true },
    })

    expect(screen.getByTestId('home-section-nowNext-up')).toBeDisabled()
    expect(screen.getByTestId('home-section-nowNext-down')).toBeEnabled()
    expect(screen.getByTestId('home-section-rules-up')).toBeEnabled()
    expect(screen.getByTestId('home-section-rules-down')).toBeDisabled()
  })

  it('should emit the toggle with the new state and show a hidden section as off', async () => {
    const view = renderComponent(HomeSectionOrderList, {
      props: { sections, hidden: ['faq'], isTogglable: true },
    })

    const faq = screen.getByRole('checkbox', {
      name: 'pages.home.sections.faq',
    })
    expect(faq).not.toBeChecked()
    expect(
      screen.getByRole('checkbox', { name: 'pages.home.sections.rules' }),
    ).toBeChecked()

    await userEvent.click(faq)

    expect(view.emitted('toggle')).toEqual([['faq', true]])
  })

  it('should show the locked rows and the switches when the sections can be toggled', () => {
    renderComponent(HomeSectionOrderList, {
      props: { sections, isTogglable: true },
    })

    expect(screen.getByTestId('home-section-announcements')).toBeInTheDocument()
    expect(screen.getByTestId('home-section-sponsors')).toBeInTheDocument()
    expect(screen.getByTestId('home-section-faq-toggle')).toBeInTheDocument()
  })

  it('should show neither the locked rows nor the switches otherwise', () => {
    renderComponent(HomeSectionOrderList, {
      props: { sections, isTogglable: false },
    })

    expect(
      screen.queryByTestId('home-section-announcements'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('home-section-sponsors'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('home-section-faq-toggle'),
    ).not.toBeInTheDocument()
  })

  it('should emit the new order after a row was dragged and keep the rows where Vue put them', async () => {
    const view = renderComponent(HomeSectionOrderList, {
      props: { sections, isTogglable: true },
    })

    await dragSortableRow(0, 2)

    expect(view.emitted('reorder')).toEqual([[['faq', 'rules', 'nowNext']]])
    // The props have not changed, so the rows stay in their order, the locked ones around them.
    expect(
      screen
        .getAllByRole('listitem')
        .map((row) => row.getAttribute('data-testid')),
    ).toEqual([
      'home-section-announcements',
      'home-section-nowNext',
      'home-section-faq',
      'home-section-rules',
      'home-section-sponsors',
    ])
  })

  it('should let only the movable rows be dragged by their handle and nothing while disabled', async () => {
    renderComponent(HomeSectionOrderList, {
      props: { sections, isTogglable: true, isDisabled: true },
    })

    const create = vi.spyOn(Sortable, 'create')
    await waitFor(() => {
      expect(create).toHaveBeenCalledWith(
        expect.any(HTMLElement) as HTMLElement,
        expect.objectContaining({
          draggable: '.home-section-list__row--movable',
          handle: '.home-section-list__handle',
          disabled: true,
        }) as unknown,
      )
    })
    expect(screen.getByTestId('home-section-faq-handle')).toBeInTheDocument()
    expect(
      screen.queryByTestId('home-section-announcements-handle'),
    ).not.toBeInTheDocument()
  })
})
