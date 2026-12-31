// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import HelpDeskRequestForm from './HelpDeskRequestForm.vue'

describe('HelpDeskRequestForm', () => {
  it('refuses a blank text', async () => {
    const view = renderComponent(HelpDeskRequestForm)

    await userEvent.type(screen.getByLabelText(/form\.text/), '   ')
    await userEvent.click(screen.getByTestId('help-desk-submit'))

    await screen.findByText('pages.helpDesk.form.textRequired')
    expect(view.emitted().submit).toBeUndefined()
  })

  it('emits category and text', async () => {
    const view = renderComponent(HelpDeskRequestForm)

    await userEvent.type(screen.getByLabelText(/form\.text/), ' No link ')
    await userEvent.click(screen.getByTestId('help-desk-submit'))

    await waitFor(() => {
      expect(view.emitted().submit).toEqual([
        [{ category: HelpDeskCategory.HARDWARE, text: 'No link' }],
      ])
    })
  })
})
