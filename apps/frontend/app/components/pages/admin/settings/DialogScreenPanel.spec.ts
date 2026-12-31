// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import { SCREEN_PANEL_MARKUP_MAX_LENGTH } from '@repo/shared/src/api/admin/screen/editScreenPanel.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogScreenPanel from './DialogScreenPanel.vue'

const { apiSave, apiSetImage, apiRemoveImage } = vi.hoisted(() => ({
  apiSave: vi.fn(),
  apiSetImage: vi.fn(),
  apiRemoveImage: vi.fn(),
}))
vi.mock('~/composables/pages/admin/useScreenPanelsAdmin', () => ({
  default: () => ({ apiSave, apiSetImage, apiRemoveImage }),
}))

const wifi: ScreenPanelItem = {
  id: 3,
  title: 'Wi-Fi',
  markup: 'Network LanLoft',
  imageUrl: null,
  showFrom: null,
  showUntil: null,
}

const setDate = async (label: string, value: string) => {
  await fireEvent.update(screen.getByLabelText(label), value)
}

const getMarkupField = () =>
  screen.getByLabelText('pages.settings.customPanels.dialog.markup')

describe('DialogScreenPanel', () => {
  beforeEach(() => {
    apiSave.mockReset().mockResolvedValue({ id: 3 })
  })

  it('fills the form from the panel when it opens', async () => {
    const view = renderComponent(DialogScreenPanel, {
      props: { modelValue: false, data: wifi },
    })

    await view.rerender({ modelValue: true, data: wifi })

    expect(
      await screen.findByLabelText('pages.settings.customPanels.dialog.title'),
    ).toHaveValue('Wi-Fi')
    expect(getMarkupField()).toHaveValue('Network LanLoft')
  })

  it('caps the text and counts its characters', async () => {
    renderComponent(DialogScreenPanel, {
      props: { modelValue: true, data: null },
    })

    await screen.findByText('pages.settings.customPanels.dialog.header')
    expect(getMarkupField()).toHaveAttribute(
      'maxlength',
      String(SCREEN_PANEL_MARKUP_MAX_LENGTH),
    )

    // the counter shows up once the field has the focus
    await userEvent.click(getMarkupField())
    expect(
      screen.getByText(`0 / ${SCREEN_PANEL_MARKUP_MAX_LENGTH}`),
    ).toBeVisible()
  })

  it('refuses a title of only spaces', async () => {
    renderComponent(DialogScreenPanel, {
      props: { modelValue: true, data: null },
    })

    await userEvent.type(
      await screen.findByLabelText('pages.settings.customPanels.dialog.title'),
      '   ',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('form.validation.required'),
    ).toBeInTheDocument()
    expect(apiSave).not.toHaveBeenCalled()
  })

  it('checks the window again when "Show from" moves past "Show until"', async () => {
    renderComponent(DialogScreenPanel, {
      props: { modelValue: true, data: wifi },
    })
    await screen.findByText('pages.settings.customPanels.dialog.editHeader')

    await setDate(
      'pages.settings.customPanels.dialog.showFrom',
      '2026-12-23T18:00',
    )
    await setDate(
      'pages.settings.customPanels.dialog.showUntil',
      '2026-12-23T20:00',
    )
    expect(
      screen.queryByText('pages.settings.customPanels.dialog.windowInvalid'),
    ).not.toBeInTheDocument()

    await setDate(
      'pages.settings.customPanels.dialog.showFrom',
      '2026-12-23T21:00',
    )
    expect(
      await screen.findByText(
        'pages.settings.customPanels.dialog.windowInvalid',
      ),
    ).toBeInTheDocument()

    await setDate(
      'pages.settings.customPanels.dialog.showFrom',
      '2026-12-23T19:00',
    )
    await waitFor(() => {
      expect(
        screen.queryByText('pages.settings.customPanels.dialog.windowInvalid'),
      ).not.toBeInTheDocument()
    })
  })

  // The fields take the wall clock of the party's zone, Europe/Berlin (UTC+1 in December), whatever zone the machine
  // running the spec is set to (try `TZ=America/New_York`).
  it('shows and sends the window in the party zone', async () => {
    renderComponent(DialogScreenPanel, {
      props: {
        modelValue: true,
        data: {
          ...wifi,
          showFrom: '2026-12-23T17:00:00.000Z',
          showUntil: null,
        },
      },
    })
    await screen.findByText('pages.settings.customPanels.dialog.editHeader')

    expect(
      screen.getByLabelText('pages.settings.customPanels.dialog.showFrom'),
    ).toHaveValue('2026-12-23T18:00')
    await setDate(
      'pages.settings.customPanels.dialog.showUntil',
      '2026-12-23T20:00',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(apiSave).toHaveBeenCalledWith(
        {
          title: 'Wi-Fi',
          markup: 'Network LanLoft',
          showFrom: '2026-12-23T17:00:00.000Z',
          showUntil: '2026-12-23T19:00:00.000Z',
        },
        3,
      )
    })
  })
})
