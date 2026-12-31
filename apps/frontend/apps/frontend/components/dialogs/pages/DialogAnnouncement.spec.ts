// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { ANNOUNCEMENT_MAX_LENGTH } from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogAnnouncement from './DialogAnnouncement.vue'

const { apiCreate } = vi.hoisted(() => ({ apiCreate: vi.fn() }))
vi.mock('~/composables/pages/general/useAnnouncements', () => ({
  default: () => ({ apiCreate }),
}))

// Holds the open state like a page does, so the dialog really closes
const Host = defineComponent({
  emits: ['save'],
  setup: (_, { emit }) => {
    const isOpen = ref(true)
    return () =>
      h(DialogAnnouncement, {
        'modelValue': isOpen.value,
        'onUpdate:modelValue': (value: boolean) => {
          isOpen.value = value
        },
        'onSave': () => {
          emit('save')
        },
      })
  },
})

const getMessageField = () => {
  return screen.getByLabelText('pages.announcements.dialog.message')
}

describe('DialogAnnouncement', () => {
  beforeEach(() => {
    apiCreate.mockReset()
  })

  it('should show an empty message field limited to the length the server accepts', async () => {
    renderComponent(DialogAnnouncement, { props: { modelValue: true } })

    expect(
      await screen.findByText('pages.announcements.dialog.header'),
    ).toBeInTheDocument()
    expect(getMessageField()).toHaveValue('')
    expect(getMessageField()).toHaveAttribute(
      'maxlength',
      String(ANNOUNCEMENT_MAX_LENGTH),
    )

    // the counter shows up once the field has the focus
    await userEvent.click(getMessageField())
    expect(screen.getByText(`0 / ${ANNOUNCEMENT_MAX_LENGTH}`)).toBeVisible()
  })

  it('should send the message and close', async () => {
    apiCreate.mockResolvedValue({ id: 9 })
    const view = renderComponent(Host)
    await screen.findByText('pages.announcements.dialog.header')

    await userEvent.type(getMessageField(), 'Pizza ist da')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
      message: 'Pizza ist da',
    })
    expect(view.emitted('save')).toHaveLength(1)
    await waitFor(() => {
      expect(getMessageField()).not.toBeVisible()
    })
    expect(getMessageField()).toHaveValue('')
  })

  it('should not send an empty message', async () => {
    const view = renderComponent(DialogAnnouncement, {
      props: { modelValue: true },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.submit' }),
    )

    expect(await screen.findByText('is required.')).toBeInTheDocument()
    expect(apiCreate).not.toHaveBeenCalled()
    expect(view.emitted('save')).toBeUndefined()
  })

  it('should stay open when sending failed', async () => {
    apiCreate.mockResolvedValue(null)
    const view = renderComponent(DialogAnnouncement, {
      props: { modelValue: true },
    })
    await screen.findByText('pages.announcements.dialog.header')

    await userEvent.type(getMessageField(), 'Pizza ist da')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledOnce()
    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(getMessageField()).toHaveValue('Pizza ist da')
  })
})
