// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import type { BoardPostEntry } from '@repo/shared/src/api/general/board/listBoard.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogBoardPost from './DialogBoardPost.vue'

const { create, update } = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
}))
vi.mock('~/composables/pages/general/useBoard', () => ({
  default: () => ({ create, update }),
}))

const post: BoardPostEntry = {
  id: 4,
  kind: BoardPostKind.LEND,
  title: 'Screwdriver',
  body: 'Bring it back clean',
  resolvedAt: null,
  createdAt: '2019-11-22T10:00:00.000Z',
  author: { id: 1, displayName: 'Gordon' },
  borrower: null,
  lentAt: null,
  canManage: false,
}

const renderDialog = (data?: BoardPostEntry) =>
  renderComponent(DialogBoardPost, { props: { modelValue: true, data } })

describe('DialogBoardPost', () => {
  beforeEach(() => {
    create.mockReset().mockResolvedValue(true)
    update.mockReset().mockResolvedValue(true)
  })

  it('creates a post of the picked kind with a trimmed title', async () => {
    const view = renderDialog()

    await userEvent.click(screen.getByLabelText('pages.board.dialog.kind'))
    await userEvent.click(
      await screen.findByRole('option', { name: 'pages.board.kinds.found' }),
    )
    await userEvent.type(
      screen.getByLabelText('pages.board.dialog.title'),
      '  Headset ',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(create).toHaveBeenCalledWith({
      kind: BoardPostKind.FOUND,
      title: 'Headset',
      body: '',
    })
    expect(view.emitted('save')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('starts without a kind and asks for one', async () => {
    renderDialog()
    await userEvent.type(
      screen.getByLabelText('pages.board.dialog.title'),
      'Headset',
    )

    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('form.validation.required'),
    ).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })

  it('does not offer to resolve a post that is new', () => {
    renderDialog()

    expect(
      screen.queryByLabelText('pages.board.dialog.resolved'),
    ).not.toBeInTheDocument()
  })

  it('fills the form of a post and sends the change', async () => {
    const view = renderDialog(post)

    expect(screen.getByLabelText('pages.board.dialog.title')).toHaveValue(
      'Screwdriver',
    )
    expect(screen.getByLabelText('pages.board.dialog.body')).toHaveValue(
      'Bring it back clean',
    )
    await userEvent.click(screen.getByLabelText('pages.board.dialog.resolved'))
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(update).toHaveBeenCalledWith(4, {
      kind: BoardPostKind.LEND,
      title: 'Screwdriver',
      body: 'Bring it back clean',
      resolved: true,
    })
    expect(view.emitted('edit')).toHaveLength(1)
  })

  it('locks the resolved switch while the post is lent', () => {
    renderDialog({
      ...post,
      borrower: { id: 2, displayName: 'Alyx' },
      lentAt: '2019-11-22T11:00:00.000Z',
    })

    expect(screen.getByLabelText('pages.board.dialog.resolved')).toBeDisabled()
  })

  it('locks the kind while the post is lent and says why', () => {
    renderDialog({
      ...post,
      borrower: { id: 2, displayName: 'Alyx' },
      lentAt: '2019-11-22T11:00:00.000Z',
    })

    expect(screen.getByLabelText('pages.board.dialog.kind')).toBeDisabled()
    expect(
      screen.getByText('pages.board.dialog.kindLocked'),
    ).toBeInTheDocument()
  })

  it('lets the kind of a free post change', () => {
    renderDialog(post)

    expect(screen.getByLabelText('pages.board.dialog.kind')).toBeEnabled()
  })

  it('keeps the dialog open when the change fails', async () => {
    update.mockResolvedValue(false)
    const view = renderDialog(post)

    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(view.emitted('edit')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  // The page opens the same post again without changing data, which a watch on data alone would miss.
  it('should drop a cancelled edit when the same post opens again', async () => {
    const view = renderDialog(post)
    await userEvent.type(
      screen.getByLabelText('pages.board.dialog.title'),
      ' set',
    )

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })

    expect(
      await screen.findByLabelText('pages.board.dialog.title'),
    ).toHaveValue('Screwdriver')
  })
})
