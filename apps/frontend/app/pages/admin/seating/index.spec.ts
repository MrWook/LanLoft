// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useSeatingPlans from '~/composables/pages/admin/useSeatingPlans'
import SeatingAdmin from './index.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/pages/admin/useSeatingPlans', () => ({
  default: vi.fn(),
}))

const plans = [
  {
    id: 1,
    name: 'Halle',
    widthCm: 1200,
    depthCm: 1960,
    isActive: true,
    seatCount: 54,
    occupiedCount: 12,
  },
  {
    id: 2,
    name: 'Turnhalle',
    widthCm: 2000,
    depthCm: 3000,
    isActive: false,
    seatCount: 0,
    occupiedCount: 0,
  },
]

// Opens like the real dialog and lets a test save
const DialogSeatingPlan = defineComponent({
  props: { modelValue: { type: Boolean, default: false } },
  emits: ['save'],
  setup:
    (props, { emit }) =>
    () =>
      props.modelValue
        ? h('div', { 'data-testid': 'dialog-seating-plan' }, [
            h(
              'button',
              {
                onClick: () => {
                  emit('save', { id: 9 })
                },
              },
              'dialog save',
            ),
          ])
        : null,
})

const mockPlans = (granted: string[] = []) => {
  const allowed = (name: string) => computed(() => granted.includes(name))
  const $plans = {
    apiList: vi.fn().mockResolvedValue(plans),
    apiGet: vi.fn(),
    apiCreate: vi.fn(),
    apiEdit: vi.fn(),
    apiDelete: vi.fn().mockResolvedValue(true),
    apiActivate: vi.fn().mockResolvedValue(true),
    apiClear: vi.fn().mockResolvedValue(true),
    isAllowedToList: allowed('list'),
    isAllowedToGet: allowed('get'),
    isAllowedToAdd: allowed('add'),
    isAllowedToEdit: allowed('edit'),
    isAllowedToDelete: allowed('delete'),
    isAllowedToActivate: allowed('activate'),
    isAllowedToClear: allowed('clear'),
  }
  vi.mocked(useSeatingPlans).mockReturnValue($plans)
  return $plans
}

const renderPage = () =>
  renderAsyncComponent(SeatingAdmin, {
    global: {
      plugins: [
        createRouter({
          history: createMemoryHistory(),
          routes: [{ path: '/:path(.*)*', component: { render: () => null } }],
        }),
      ],
      mocks: {
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
      stubs: { DialogSeatingPlan },
    },
  })

const rowOf = (name: string) => {
  const row = table().getByText(name).closest('tr')
  if (!row) {
    throw new Error(`no row for ${name}`)
  }
  return within(row)
}

// The cards for a phone repeat every row, so a query of a row looks into the table.
const table = () => within(screen.getByTestId('data-table'))

describe('seating plans admin page', () => {
  it('should set the page title', async () => {
    mockPlans()

    await renderPage()

    expect(pageTitle()).toBe('menu.admin.seatingAdmin')
  })

  it('should list the plans with their hall, seats and which one is active', async () => {
    mockPlans()

    await renderPage()

    expect(rowOf('Halle').getByText('12,0 × 19,6 m')).toBeInTheDocument()
    expect(rowOf('Halle').getByText('54')).toBeInTheDocument()
    expect(
      rowOf('Halle').getByText('pages.seatingAdmin.active'),
    ).toBeInTheDocument()
    expect(rowOf('Turnhalle').getByText('20,0 × 30,0 m')).toBeInTheDocument()
    expect(
      rowOf('Turnhalle').queryByText('pages.seatingAdmin.active'),
    ).not.toBeInTheDocument()
    expect(
      rowOf('Turnhalle').getByText('pages.seatingAdmin.inactive'),
    ).toBeInTheDocument()
  })

  it('should offer a retry instead of an empty list when the plans failed to load', async () => {
    const $plans = mockPlans()
    $plans.apiList.mockResolvedValueOnce(null)
    await renderPage()

    expect(screen.queryByTestId('data-table')).not.toBeInTheDocument()
    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect(rowOf('Halle').getByText('54')).toBeInTheDocument()
  })

  it('should show no action without a permission', async () => {
    mockPlans()

    await renderPage()

    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('seating-clear-all')).not.toBeInTheDocument()
    expect(rowOf('Turnhalle').queryAllByRole('button')).toEqual([])
    expect(rowOf('Turnhalle').queryAllByRole('link')).toEqual([])
  })

  it('should link every plan to its editor', async () => {
    mockPlans(['get'])

    await renderPage()

    expect(
      rowOf('Turnhalle').getByRole('link', { name: 'edit' }),
    ).toHaveAttribute('href', '/admin/seating/2')
  })

  it('should offer to activate every plan but the active one', async () => {
    mockPlans(['activate'])

    await renderPage()

    expect(
      rowOf('Turnhalle').getByRole('button', {
        name: 'pages.seatingAdmin.activate',
      }),
    ).toBeInTheDocument()
    expect(
      rowOf('Halle').queryByRole('button', {
        name: 'pages.seatingAdmin.activate',
      }),
    ).not.toBeInTheDocument()
  })

  it('should activate a plan only once confirmed, saying that every seat is cleared', async () => {
    const $plans = mockPlans(['activate'])
    await renderPage()

    await userEvent.click(
      rowOf('Turnhalle').getByRole('button', {
        name: 'pages.seatingAdmin.activate',
      }),
    )
    expect($plans.apiActivate).not.toHaveBeenCalled()
    expect(
      await screen.findByText(
        'pages.seatingAdmin.activateDialog.text {"name":"Turnhalle"}',
      ),
    ).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.seatingAdmin.activateDialog.confirm',
      }),
    )
    await flushPromises()

    expect($plans.apiActivate).toHaveBeenCalledExactlyOnceWith(2)
    expect($plans.apiList).toHaveBeenCalledTimes(2)
  })

  it('should clear every seat only once confirmed, naming the taken seats of the active plan', async () => {
    const $plans = mockPlans(['clear'])
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.seatingAdmin.clearAll {"count":12}',
      }),
    )
    expect($plans.apiClear).not.toHaveBeenCalled()
    expect(
      await screen.findByText(
        'pages.seatingAdmin.clearDialog.text {"count":12}',
      ),
    ).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.seatingAdmin.clearDialog.confirm',
      }),
    )
    await flushPromises()

    expect($plans.apiClear).toHaveBeenCalledOnce()
    expect($plans.apiList).toHaveBeenCalledTimes(2)
  })

  it('should disable clearing every seat while no seat is taken', async () => {
    const $plans = mockPlans(['clear'])
    $plans.apiList.mockResolvedValue(
      plans.map((plan) => ({ ...plan, occupiedCount: 0 })),
    )

    await renderPage()

    expect(screen.getByTestId('seating-clear-all')).toBeDisabled()
  })

  it('should offer to delete every plan but the active one', async () => {
    mockPlans(['delete'])

    await renderPage()

    expect(
      rowOf('Turnhalle').getByRole('button', {
        name: 'removeNamed {"name":"Turnhalle"}',
      }),
    ).toBeInTheDocument()
    expect(
      rowOf('Halle').queryByRole('button', {
        name: 'removeNamed {"name":"Halle"}',
      }),
    ).not.toBeInTheDocument()
  })

  it('should delete a plan once confirmed', async () => {
    const $plans = mockPlans(['delete'])
    await renderPage()

    await userEvent.click(
      rowOf('Turnhalle').getByRole('button', {
        name: 'removeNamed {"name":"Turnhalle"}',
      }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )
    await flushPromises()

    expect($plans.apiDelete).toHaveBeenCalledExactlyOnceWith(2)
  })

  it('should add a plan and reload the list', async () => {
    const $plans = mockPlans(['add'])
    await renderPage()

    await userEvent.click(screen.getByTestId('dialog-open-add'))
    await userEvent.click(screen.getByRole('button', { name: 'dialog save' }))
    await flushPromises()

    expect($plans.apiList).toHaveBeenCalledTimes(2)
  })

  it('should reload the plans when they changed', async () => {
    const $plans = mockPlans()
    await renderPage()

    publishLiveUpdate(LiveUpdateTopic.SEATING)
    await flushPromises()

    expect($plans.apiList).toHaveBeenCalledTimes(2)
  })
})
