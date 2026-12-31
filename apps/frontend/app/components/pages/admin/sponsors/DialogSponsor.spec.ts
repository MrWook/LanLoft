// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type { SponsorEntry } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogSponsor from './DialogSponsor.vue'

const { apiSave, apiSetLogo, apiRemoveLogo } = vi.hoisted(() => ({
  apiSave: vi.fn(),
  apiSetLogo: vi.fn(),
  apiRemoveLogo: vi.fn(),
}))
vi.mock('~/composables/pages/admin/useSponsorsAdmin', () => ({
  default: () => ({ apiSave, apiSetLogo, apiRemoveLogo }),
}))

const sponsor: SponsorEntry = {
  id: 3,
  name: 'ACME',
  link: 'https://acme.example',
  logoUrl: '/files/acme.png',
}
const logo = new File(['logo'], 'acme.png', { type: 'image/png' })

const labels = 'pages.sponsorsAdmin.dialog'
const getField = (name: string) => screen.getByLabelText(`${labels}.${name}`)
const submit = async (name = 'form.submit') => {
  await userEvent.click(screen.getByRole('button', { name }))
  await flushPromises()
}
const type = async (name: string, value: string) => {
  const field = getField(name)
  await userEvent.clear(field)
  await userEvent.type(field, value)
}

const renderDialog = (data: SponsorEntry | null = null) =>
  renderComponent(DialogSponsor, { props: { modelValue: true, data } })

describe('DialogSponsor', () => {
  beforeEach(() => {
    apiSave
      .mockReset()
      .mockImplementation(async (_body: unknown, id?: number) => ({
        id: id ?? 7,
      }))
    apiSetLogo.mockReset().mockResolvedValue({ logoUrl: '/files/new.png' })
    apiRemoveLogo.mockReset().mockResolvedValue({ logoUrl: null })
  })

  it('should open an empty form without a remove checkbox when adding', async () => {
    renderDialog()

    expect(await screen.findByText(`${labels}.header`)).toBeInTheDocument()
    expect(getField('name')).toHaveValue('')
    expect(getField('link')).toHaveValue('')
    expect(screen.queryByLabelText(`${labels}.removeLogo`)).toBeNull()
  })

  it('should not save without a name', async () => {
    renderDialog()
    await screen.findByText(`${labels}.header`)

    await submit()

    expect(apiSave).not.toHaveBeenCalled()
  })

  it('should not save a link that is no http or https address', async () => {
    renderDialog()
    await type('name', 'ACME')
    await type('link', 'ftp://acme.example')

    await submit()

    expect(apiSave).not.toHaveBeenCalled()
  })

  it('should add a sponsor without a link and without a logo', async () => {
    const view = renderDialog()
    await type('name', ' ACME ')

    await submit()

    expect(apiSave).toHaveBeenCalledExactlyOnceWith(
      { name: 'ACME', link: null },
      undefined,
    )
    expect(apiSetLogo).not.toHaveBeenCalled()
    expect(apiRemoveLogo).not.toHaveBeenCalled()
    expect(view.emitted().saved).toHaveLength(1)
    expect(view.emitted()['update:modelValue']).toEqual([[false]])
  })

  it('should upload the logo for the id of the new sponsor', async () => {
    renderDialog()
    await type('name', 'ACME')
    await type('link', 'https://acme.example')
    await userEvent.upload(getField('logo'), logo)

    await submit()

    expect(apiSave).toHaveBeenCalledExactlyOnceWith(
      { name: 'ACME', link: 'https://acme.example' },
      undefined,
    )
    expect(apiSetLogo).toHaveBeenCalledExactlyOnceWith(7, logo)
  })

  it('should fill in the sponsor and save a change under its id', async () => {
    const view = renderDialog(sponsor)

    expect(await screen.findByText(`${labels}.editHeader`)).toBeInTheDocument()
    expect(getField('name')).toHaveValue('ACME')
    expect(getField('link')).toHaveValue('https://acme.example')

    await type('name', 'Other')
    await submit('form.edit')

    expect(apiSave).toHaveBeenCalledExactlyOnceWith(
      { name: 'Other', link: 'https://acme.example' },
      3,
    )
    expect(apiSetLogo).not.toHaveBeenCalled()
    expect(view.emitted().saved).toHaveLength(1)
  })

  it('should remove the logo when asked to', async () => {
    renderDialog(sponsor)
    await userEvent.click(await screen.findByLabelText(`${labels}.removeLogo`))

    await submit('form.edit')

    expect(apiRemoveLogo).toHaveBeenCalledExactlyOnceWith(3)
  })

  it('should keep the dialog open and the logo alone when saving failed', async () => {
    apiSave.mockResolvedValue(null)
    const view = renderDialog()
    await type('name', 'ACME')
    await userEvent.upload(getField('logo'), logo)

    await submit()

    expect(apiSetLogo).not.toHaveBeenCalled()
    expect(view.emitted().saved).toBeUndefined()
    expect(view.emitted()['update:modelValue']).toBeUndefined()
  })
})
