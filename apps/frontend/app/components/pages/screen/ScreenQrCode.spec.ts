// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import QRCode from 'qrcode'
import { screen, waitFor } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import ScreenQrCode from './ScreenQrCode.vue'

describe('screen QR code', () => {
  it('should render an svg of the target', async () => {
    renderComponent(ScreenQrCode, { props: { size: 'panel' } })

    const code = await screen.findByTestId('screen-qr-code')
    expect(code.querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('screen-qr-address')).toHaveTextContent(
      window.location.origin,
    )
  })

  it('should say Open LanLoft on your phone while signing up is closed', async () => {
    renderComponent(ScreenQrCode, { props: { size: 'panel' } })

    expect(await screen.findByTestId('screen-qr-line')).toHaveTextContent(
      'pages.screen.qrOpenLanLoft',
    )
  })

  it('should say Sign up for the party while sign-up is open', async () => {
    useSettings().settings.value.config.selfRegistration = true

    renderComponent(ScreenQrCode, { props: { size: 'panel' } })

    expect(await screen.findByTestId('screen-qr-line')).toHaveTextContent(
      'pages.screen.qrSignUp',
    )
    // the address under the code is the plain one, the query is for the code only
    expect(screen.getByTestId('screen-qr-address')).not.toHaveTextContent(
      'signUp',
    )
  })

  it('should follow the sign-up setting live', async () => {
    const { settings } = useSettings()
    settings.value.config.selfRegistration = true
    renderComponent(ScreenQrCode, { props: { size: 'panel' } })
    await screen.findByText('pages.screen.qrSignUp')
    const signUpCode = screen.getByTestId('screen-qr-code').innerHTML

    settings.value.config.selfRegistration = false

    expect(await screen.findByText('pages.screen.qrOpenLanLoft')).toBeVisible()
    await waitFor(() => {
      expect(screen.getByTestId('screen-qr-code').innerHTML).not.toBe(
        signUpCode,
      )
    })
  })

  it('should encode the sign-up address while sign-up is open and the origin after', async () => {
    const toString = vi.spyOn(QRCode, 'toString')
    const { settings } = useSettings()
    settings.value.config.selfRegistration = true
    renderComponent(ScreenQrCode, { props: { size: 'panel' } })
    await waitFor(() => {
      expect(toString).toHaveBeenLastCalledWith(
        `${window.location.origin}/?signUp=1`,
        expect.objectContaining({ type: 'svg' }) as unknown,
      )
    })

    settings.value.config.selfRegistration = false

    await waitFor(() => {
      expect(toString).toHaveBeenLastCalledWith(
        window.location.origin,
        expect.objectContaining({ type: 'svg' }) as unknown,
      )
    })
    toString.mockRestore()
  })

  it('should show the code alone in the corner', async () => {
    renderComponent(ScreenQrCode, { props: { size: 'corner' } })

    const code = await screen.findByTestId('screen-qr-code')
    expect(code.querySelector('svg')).not.toBeNull()
    expect(screen.queryByTestId('screen-qr-line')).not.toBeInTheDocument()
    expect(screen.queryByTestId('screen-qr-address')).not.toBeInTheDocument()
  })
})
