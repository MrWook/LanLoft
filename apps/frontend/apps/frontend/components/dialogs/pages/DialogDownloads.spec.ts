// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogDownloads from './DialogDownloads.vue'

const { apiCreate } = vi.hoisted(() => ({ apiCreate: vi.fn() }))
vi.mock('~/composables/pages/general/useDownloads', () => ({
  default: () => ({ apiCreate }),
}))

const file = new File(['setup'], 'setup.zip', { type: 'application/zip' })
const image = new File(['image'], 'cover.png', { type: 'image/png' })

const fillForm = async () => {
  await userEvent.type(
    screen.getByLabelText('pages.downloads.dialog.name'),
    'Game patch',
  )
  await userEvent.upload(
    screen.getByLabelText('pages.downloads.dialog.file'),
    file,
  )
  await userEvent.upload(
    screen.getByLabelText('pages.downloads.dialog.image'),
    image,
  )
}

const getImagePreview = () => document.querySelector('.v-img')

describe('DialogDownloads', () => {
  beforeEach(() => {
    apiCreate.mockReset()
  })

  it('should show an empty form', async () => {
    renderComponent(DialogDownloads, { props: { modelValue: true } })

    expect(
      await screen.findByText('pages.downloads.dialog.header'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('pages.downloads.dialog.name')).toHaveValue('')
    expect(
      screen.getByLabelText('pages.downloads.dialog.description'),
    ).toHaveValue('')
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
    expect(getImagePreview()).toBeNull()
  })

  it('should only accept images for the image', async () => {
    renderComponent(DialogDownloads, { props: { modelValue: true } })

    expect(
      await screen.findByLabelText('pages.downloads.dialog.image'),
    ).toHaveAttribute('accept', 'image/png,image/jpeg,image/bmp,image/webp')
  })

  it('should require name, file and image', async () => {
    renderComponent(DialogDownloads, { props: { modelValue: true } })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.submit' }),
    )

    expect(await screen.findAllByText('is required.')).toHaveLength(3)
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should preview the selected image', async () => {
    renderComponent(DialogDownloads, { props: { modelValue: true } })

    await userEvent.upload(
      await screen.findByLabelText('pages.downloads.dialog.image'),
      image,
    )

    await waitFor(() => {
      expect(getImagePreview()).not.toBeNull()
    })
  })

  it('should create the download, emit it and close', async () => {
    apiCreate.mockResolvedValue({ id: 6 })
    const view = renderComponent(DialogDownloads, {
      props: { modelValue: true },
    })
    await screen.findByText('pages.downloads.dialog.header')

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledWith({
      name: 'Game patch',
      description: '',
      file,
      image,
    })
    expect(view.emitted('save')).toEqual([
      [{ name: 'Game patch', description: '', file, image, id: 6 }],
    ])
    expect(view.emitted('update:modelValue')).toEqual([[false]])
    expect(screen.getByLabelText('pages.downloads.dialog.name')).toHaveValue('')
    expect(getImagePreview()).toBeNull()
  })

  it('should create the download with the optional description and reset it', async () => {
    apiCreate.mockResolvedValue({ id: 6 })
    renderComponent(DialogDownloads, { props: { modelValue: true } })
    await screen.findByText('pages.downloads.dialog.header')

    await fillForm()
    await userEvent.type(
      screen.getByLabelText('pages.downloads.dialog.description'),
      'Needed for the tournament',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Needed for the tournament' }),
    )
    expect(
      screen.getByLabelText('pages.downloads.dialog.description'),
    ).toHaveValue('')
  })

  it('should stay open when creating fails', async () => {
    apiCreate.mockResolvedValue(null)
    const view = renderComponent(DialogDownloads, {
      props: { modelValue: true },
    })
    await screen.findByText('pages.downloads.dialog.header')

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledOnce()
    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(screen.getByLabelText('pages.downloads.dialog.name')).toHaveValue(
      'Game patch',
    )
  })
})
