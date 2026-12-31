// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogRestaurantSave from './DialogRestaurantSave.vue'

const { saveFromRun } = vi.hoisted(() => ({ saveFromRun: vi.fn() }))
vi.mock('~/composables/pages/general/useRestaurants', () => ({
  default: () => ({ saveFromRun }),
}))

const labels = 'pages.restaurants'

const fill = async () => {
  await userEvent.type(screen.getByLabelText(`${labels}.name`), ' Luigi ')
}

describe('DialogRestaurantSave', () => {
  beforeEach(() => {
    saveFromRun.mockReset().mockResolvedValue(true)
  })

  it('saves the trimmed name and a phone of none as null, then closes', async () => {
    const view = renderComponent(DialogRestaurantSave, {
      props: { modelValue: true, runId: 5 },
    })

    await fill()
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    await waitFor(() => {
      expect(saveFromRun).toHaveBeenCalledTimes(1)
    })
    expect(saveFromRun).toHaveBeenCalledWith(
      5,
      { name: 'Luigi', phone: null },
      expect.any(Function),
    )
    expect(view.emitted('save')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('sends the typed phone', async () => {
    renderComponent(DialogRestaurantSave, {
      props: { modelValue: true, runId: 5 },
    })

    await fill()
    await userEvent.type(screen.getByLabelText(`${labels}.phone`), '0123 45')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    await waitFor(() => {
      expect(saveFromRun).toHaveBeenCalledTimes(1)
    })
    expect(saveFromRun.mock.calls[0][1]).toEqual({
      name: 'Luigi',
      phone: '0123 45',
    })
  })

  it('stays open with the error under the name when the name is taken', async () => {
    saveFromRun.mockImplementation(
      (_id: number, _body: object, onError: (code: string) => boolean) => {
        onError('restaurantNameTaken')
        return false
      },
    )
    const view = renderComponent(DialogRestaurantSave, {
      props: { modelValue: true, runId: 5 },
    })

    await fill()
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('fetch.errors.restaurantNameTaken'),
    ).toBeVisible()
    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('leaves the other errors to the toast', async () => {
    let isShown: boolean | undefined
    saveFromRun.mockImplementation(
      (_id: number, _body: object, onError: (code: string) => boolean) => {
        isShown = onError('restaurantMenuEmpty')
        return false
      },
    )
    renderComponent(DialogRestaurantSave, {
      props: { modelValue: true, runId: 5 },
    })

    await fill()
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    await waitFor(() => {
      expect(isShown).toBe(false)
    })
  })
})
