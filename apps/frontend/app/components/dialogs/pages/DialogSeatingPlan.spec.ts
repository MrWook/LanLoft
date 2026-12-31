// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogSeatingPlan from './DialogSeatingPlan.vue'

const { apiCreate } = vi.hoisted(() => ({ apiCreate: vi.fn() }))
vi.mock('~/composables/pages/admin/useSeatingPlans', () => ({
  default: () => ({ apiCreate }),
}))

const renderDialog = () =>
  renderComponent(DialogSeatingPlan, { props: { modelValue: true } })

const fill = async (name: string, width: string, depth: string) => {
  await userEvent.type(
    await screen.findByLabelText('pages.seatingAdmin.dialog.name'),
    name,
  )
  await userEvent.type(
    screen.getByLabelText('pages.seatingAdmin.dialog.width'),
    width,
  )
  await userEvent.type(
    screen.getByLabelText('pages.seatingAdmin.dialog.depth'),
    depth,
  )
}

describe('DialogSeatingPlan', () => {
  beforeEach(() => {
    apiCreate.mockReset()
  })

  it('should create the plan with its hall in centimeters', async () => {
    apiCreate.mockResolvedValue({ id: 4 })
    const view = renderDialog()

    await fill('Halle', '12.0', '19.6')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
      name: 'Halle',
      widthCm: 1200,
      depthCm: 1960,
    })
    expect(view.emitted('save')).toEqual([[{ id: 4 }]])
  })

  it('should refuse a hall smaller than a meter', async () => {
    renderDialog()

    await fill('Halle', '0.5', '19.6')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('pages.seatingAdmin.dialog.sizeRange'),
    ).toBeInTheDocument()
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should refuse a size with more than one decimal', async () => {
    renderDialog()

    await fill('Halle', '12.05', '19.6')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should stay open when the plan was not created', async () => {
    apiCreate.mockResolvedValue(null)
    const view = renderDialog()

    await fill('Halle', '12', '19.6')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })
})
