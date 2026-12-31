// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogRule from './DialogRule.vue'

const { apiCreate, apiUpdate } = vi.hoisted(() => ({
  apiCreate: vi.fn(),
  apiUpdate: vi.fn(),
}))
vi.mock('~/composables/pages/general/useRules', () => ({
  default: () => ({ apiCreate, apiUpdate }),
}))

const rule = { id: 4, type: 'rule', text: 'No camping', language: 'de' }

const selectLanguage = async (language: string) => {
  await userEvent.click(screen.getByLabelText('pages.rules.dialog.language'))
  await userEvent.click(await screen.findByRole('option', { name: language }))
}

describe('DialogRule', () => {
  beforeEach(() => {
    apiCreate.mockReset()
    apiUpdate.mockReset()
  })

  it('should show an empty form in add mode', async () => {
    renderComponent(DialogRule, { props: { modelValue: true } })

    expect(
      await screen.findByText('pages.rules.dialog.header'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('pages.rules.dialog.text')).toHaveValue('')
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
  })

  it('should offer the languages', async () => {
    renderComponent(DialogRule, { props: { modelValue: true } })
    await screen.findByText('pages.rules.dialog.header')

    await userEvent.click(screen.getByLabelText('pages.rules.dialog.language'))

    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['de', 'en'])
  })

  it('should require text and language', async () => {
    renderComponent(DialogRule, { props: { modelValue: true } })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.submit' }),
    )

    expect(await screen.findAllByText('form.validation.required')).toHaveLength(
      2,
    )
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should create the rule, emit it and close', async () => {
    apiCreate.mockResolvedValue({ id: 9 })
    const view = renderComponent(DialogRule, {
      props: { modelValue: true },
    })
    await screen.findByText('pages.rules.dialog.header')

    await userEvent.type(
      screen.getByLabelText('pages.rules.dialog.text'),
      'Be nice',
    )
    await selectLanguage('en')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledWith({ text: 'Be nice', language: 'en' })
    expect(view.emitted('save')).toEqual([
      [{ text: 'Be nice', language: 'en', id: 9 }],
    ])
    expect(view.emitted('update:modelValue')).toEqual([[false]])
    expect(screen.getByLabelText('pages.rules.dialog.text')).toHaveValue('')
  })

  it('should stay open when creating fails', async () => {
    apiCreate.mockResolvedValue(null)
    const view = renderComponent(DialogRule, {
      props: { modelValue: true },
    })
    await screen.findByText('pages.rules.dialog.header')

    await userEvent.type(
      screen.getByLabelText('pages.rules.dialog.text'),
      'Be nice',
    )
    await selectLanguage('de')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledOnce()
    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(screen.getByLabelText('pages.rules.dialog.text')).toHaveValue(
      'Be nice',
    )
  })

  it('should be titled for editing in edit mode', async () => {
    renderComponent(DialogRule, { props: { modelValue: true, data: rule } })

    expect(
      await screen.findByText('pages.rules.dialog.editHeader'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('pages.rules.dialog.header'),
    ).not.toBeInTheDocument()
  })

  it('should prefill the form in edit mode', async () => {
    renderComponent(DialogRule, { props: { modelValue: true, data: rule } })

    expect(await screen.findByLabelText('pages.rules.dialog.text')).toHaveValue(
      'No camping',
    )
    expect(screen.getByText('de')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'form.edit' }),
    ).toBeInTheDocument()
  })

  it('should update the rule, emit it and close', async () => {
    apiUpdate.mockResolvedValue({ id: 4 })
    const view = renderComponent(DialogRule, {
      props: { modelValue: true, data: rule },
    })
    const textField = await screen.findByLabelText('pages.rules.dialog.text')

    await userEvent.clear(textField)
    await userEvent.type(textField, 'No spawn camping')
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(apiUpdate).toHaveBeenCalledWith(4, {
      text: 'No spawn camping',
      language: 'de',
    })
    expect(apiCreate).not.toHaveBeenCalled()
    expect(view.emitted('edit')).toEqual([
      [{ text: 'No spawn camping', language: 'de', id: 4 }],
    ])
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should stay open when updating fails', async () => {
    apiUpdate.mockResolvedValue(null)
    const view = renderComponent(DialogRule, {
      props: { modelValue: true, data: rule },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.edit' }),
    )

    expect(apiUpdate).toHaveBeenCalledOnce()
    expect(view.emitted('edit')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should reset the form when the data is removed', async () => {
    const view = renderComponent(DialogRule, {
      props: { modelValue: true, data: rule },
    })
    const textField = await screen.findByLabelText('pages.rules.dialog.text')
    expect(textField).toHaveValue('No camping')

    await view.rerender({ modelValue: true, data: undefined })

    expect(textField).toHaveValue('')
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
  })

  // The page opens the same rule again without changing data, which a watch on data alone would miss.
  it('should drop a cancelled edit when the same rule opens again', async () => {
    const view = renderComponent(DialogRule, {
      props: { modelValue: true, data: rule },
    })
    const text = await screen.findByLabelText('pages.rules.dialog.text')
    await userEvent.type(text, ' at all')

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })

    expect(await screen.findByLabelText('pages.rules.dialog.text')).toHaveValue(
      'No camping',
    )
  })

  it('should empty the form when add opens again after a cancel', async () => {
    const view = renderComponent(DialogRule, { props: { modelValue: true } })
    await userEvent.type(
      await screen.findByLabelText('pages.rules.dialog.text'),
      'Be nice',
    )

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })

    expect(await screen.findByLabelText('pages.rules.dialog.text')).toHaveValue(
      '',
    )
  })
})
