// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import type { UpdateGamesDataResponseSchema } from '@repo/shared/src/api/admin/games/updateGamesData.schema'
import DialogUpdateData from './DialogUpdateData.vue'

const { apiUpdateData } = vi.hoisted(() => ({ apiUpdateData: vi.fn() }))
vi.mock('~/composables/admin/useGames', () => ({
  default: () => ({ apiUpdateData }),
}))

const result: UpdateGamesDataResponseSchema = {
  imported: 120,
  skipped: 4,
  errors: [],
  summary: { gamedigEntries: 300, etiEntries: 80, mergedEntries: 42 },
}

const startUpdate = async () => {
  await userEvent.click(
    await screen.findByRole('button', {
      name: 'pages.gamesAdmin.updateData.start',
    }),
  )
}

describe('DialogUpdateData', () => {
  beforeEach(() => {
    apiUpdateData.mockReset()
  })

  it('should explain the update before starting', async () => {
    renderComponent(DialogUpdateData, { props: { modelValue: true } })

    expect(
      await screen.findByText('pages.gamesAdmin.updateData.title'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('pages.gamesAdmin.updateData.description'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'form.cancel' })).toBeEnabled()
    expect(
      screen.queryByRole('button', { name: 'form.close' }),
    ).not.toBeInTheDocument()
  })

  it('should close on cancel', async () => {
    const view = renderComponent(DialogUpdateData, {
      props: { modelValue: true },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.cancel' }),
    )

    expect(view.emitted('update:modelValue')).toEqual([[false]])
    expect(apiUpdateData).not.toHaveBeenCalled()
  })

  it('should show the loading state while updating', async () => {
    let finishUpdate: (response: UpdateGamesDataResponseSchema) => void =
      vi.fn()
    apiUpdateData.mockReturnValue(
      new Promise((resolve) => {
        finishUpdate = resolve
      }),
    )
    renderComponent(DialogUpdateData, { props: { modelValue: true } })

    await startUpdate()

    expect(
      await screen.findByText('pages.gamesAdmin.updateData.loading'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('pages.gamesAdmin.updateData.description'),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'form.cancel' })).toBeDisabled()

    finishUpdate(result)

    expect(
      await screen.findByText('pages.gamesAdmin.updateData.completed'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('pages.gamesAdmin.updateData.loading'),
    ).not.toBeInTheDocument()
  })

  it('should show the result and emit success', async () => {
    apiUpdateData.mockResolvedValue(result)
    const view = renderComponent(DialogUpdateData, {
      props: { modelValue: true },
    })

    await startUpdate()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('pages.gamesAdmin.updateData.completed')
    expect(alert).toHaveClass('bg-success')
    expect(view.emitted('success')).toHaveLength(1)
    expect(
      screen.queryByText('pages.gamesAdmin.updateData.errors'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('pages.gamesAdmin.updateData.loading'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: 'pages.gamesAdmin.updateData.start',
      }),
    ).not.toBeInTheDocument()
  })

  it.each([
    ['imported', 120],
    ['skipped', 4],
    ['gamedigEntries', 300],
    ['etiEntries', 80],
    ['mergedEntries', 42],
  ])('should show %s in the result', async (label, value) => {
    apiUpdateData.mockResolvedValue(result)
    renderComponent(DialogUpdateData, { props: { modelValue: true } })

    await startUpdate()

    const labelElement = await screen.findByText(
      `pages.gamesAdmin.updateData.${label}:`,
    )
    expect(labelElement.parentElement).toHaveTextContent(
      `pages.gamesAdmin.updateData.${label}: ${value}`,
    )
  })

  it('should warn about errors and list them', async () => {
    apiUpdateData.mockResolvedValue({
      ...result,
      errors: ['eti list unreachable', 'gamedig list malformed'],
    })
    renderComponent(DialogUpdateData, { props: { modelValue: true } })

    await startUpdate()

    const alerts = await screen.findAllByRole('alert')
    expect(alerts[0]).toHaveClass('bg-warning')
    expect(alerts[1]).toHaveClass('bg-error')
    expect(alerts[1]).toHaveTextContent('pages.gamesAdmin.updateData.errors')
    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual(['eti list unreachable', 'gamedig list malformed'])
  })

  it('should allow another try when the update fails', async () => {
    apiUpdateData.mockResolvedValue(null)
    const view = renderComponent(DialogUpdateData, {
      props: { modelValue: true },
    })

    await startUpdate()

    expect(apiUpdateData).toHaveBeenCalledOnce()
    expect(view.emitted('success')).toBeUndefined()
    expect(
      screen.getByText('pages.gamesAdmin.updateData.description'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'pages.gamesAdmin.updateData.start' }),
    ).toBeEnabled()
  })

  it('should close and clear the result', async () => {
    apiUpdateData.mockResolvedValue(result)
    const view = renderComponent(DialogUpdateData, {
      props: { modelValue: true },
    })
    await startUpdate()

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.close' }),
    )

    expect(view.emitted('update:modelValue')).toEqual([[false]])
    expect(
      screen.getByText('pages.gamesAdmin.updateData.title'),
    ).not.toBeVisible()
    // the result stays during the closing animation
    expect(
      screen.getByText('pages.gamesAdmin.updateData.completed'),
    ).toBeInTheDocument()

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })

    await waitFor(() => {
      expect(
        screen.getByText('pages.gamesAdmin.updateData.description'),
      ).toBeInTheDocument()
    })
    expect(
      screen.queryByText('pages.gamesAdmin.updateData.completed'),
    ).not.toBeInTheDocument()
  })

  it('should start without the old result when it was closed beside the dialog', async () => {
    apiUpdateData.mockResolvedValue(result)
    const view = renderComponent(DialogUpdateData, {
      props: { modelValue: true },
    })
    await startUpdate()
    await screen.findByText('pages.gamesAdmin.updateData.completed')

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })

    expect(
      await screen.findByText('pages.gamesAdmin.updateData.description'),
    ).toBeInTheDocument()
  })

  it('should not close on escape or beside the dialog while the import runs', async () => {
    // an import that never ends, so the dialog stays in its loading state
    apiUpdateData.mockReturnValue(new Promise(vi.fn()))
    const view = renderComponent(DialogUpdateData, {
      props: { modelValue: true },
    })
    await startUpdate()

    await userEvent.keyboard('{Escape}')

    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should close on escape before the import starts', async () => {
    const view = renderComponent(DialogUpdateData, {
      props: { modelValue: true },
    })
    await screen.findByText('pages.gamesAdmin.updateData.description')

    await userEvent.keyboard('{Escape}')

    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })
})
