// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { HelpDeskReplyEntry } from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import HelpDeskRepliesEditor from './HelpDeskRepliesEditor.vue'

vi.mock('~/composables/utils/useApiCall')

const reply = (
  id: number,
  language: HelpDeskReplyEntry['language'],
  title: string,
): HelpDeskReplyEntry => ({
  id,
  language,
  title,
  text: `Text of ${title}`,
  position: id,
})

let stored: HelpDeskReplyEntry[] = []

const rows = () => screen.queryAllByTestId('help-desk-reply')
const titles = () =>
  rows().map((row) => row.querySelector('.font-weight-medium')?.textContent)

describe('HelpDeskRepliesEditor', () => {
  beforeEach(() => {
    stored = [
      reply(1, 'de', 'Kabel'),
      reply(2, 'de', 'Neustart'),
      reply(3, 'en', 'Cable'),
    ]
    vi.mocked(useApiCall).mockReset()
    vi.mocked(useApiCall).mockImplementation(async (url, options) => {
      if (url.startsWith('/admin/help-desk-replies?language=')) {
        const language = url.split('=')[1]
        return {
          language,
          replies: stored.filter((entry) => entry.language === language),
        }
      }
      if (options.method === 'post' && !url.includes('/order')) {
        return reply(9, 'de', 'Neu')
      }
      return true
    })
    grantPermissions('helpDeskClaim', 'helpDeskRepliesManage')
  })

  it('shows the list of the party language first', async () => {
    await renderAsyncComponent(HelpDeskRepliesEditor)

    await screen.findByText('Kabel')
    expect(titles()).toEqual(['Kabel', 'Neustart'])
  })

  it('shows an empty state', async () => {
    stored = []
    await renderAsyncComponent(HelpDeskRepliesEditor)

    expect(
      await screen.findByTestId('help-desk-replies-empty'),
    ).toBeInTheDocument()
  })

  it('offers no edit without helpDeskRepliesManage', async () => {
    grantPermissions('helpDeskClaim')
    await renderAsyncComponent(HelpDeskRepliesEditor)
    await screen.findByText('Kabel')

    expect(screen.queryByTestId('help-desk-reply-add')).not.toBeInTheDocument()
    expect(screen.queryAllByTestId('help-desk-reply-move-up')).toHaveLength(0)
  })

  it('adds, edits, removes and moves a reply per language', async () => {
    await renderAsyncComponent(HelpDeskRepliesEditor)
    await screen.findByText('Kabel')

    // moves the second reply of the German list up
    await userEvent.click(
      within(rows()[1]).getByTestId('help-desk-reply-move-up'),
    )
    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledWith(
        '/admin/help-desk-replies/order',
        {
          method: 'put',
          body: { language: 'de', ids: [2, 1] },
        },
      )
    })
    await waitFor(() => {
      expect(
        vi
          .mocked(useApiCall)
          .mock.calls.filter(([url]) => url.includes('language=de')),
      ).toHaveLength(2)
    })

    // adds one in the German list
    await userEvent.click(screen.getByTestId('help-desk-reply-add'))
    await userEvent.type(
      await screen.findByLabelText('pages.helpDeskReplies.dialog.title'),
      'Neu',
    )
    await userEvent.type(
      screen.getByLabelText('pages.helpDeskReplies.dialog.text'),
      'Neuer Text',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))
    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledWith('/admin/help-desk-replies', {
        method: 'post',
        body: { language: 'de', title: 'Neu', text: 'Neuer Text' },
      })
    })

    // edits the first row
    await userEvent.click(within(rows()[0]).getByTestId('button-edit'))
    const text = await screen.findByLabelText(
      'pages.helpDeskReplies.dialog.text',
    )
    await userEvent.type(text, '!')
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))
    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledWith('/admin/help-desk-replies/1', {
        method: 'put',
        body: { title: 'Kabel', text: 'Text of Kabel!' },
      })
    })

    // removes the first row after the confirmation
    await userEvent.click(within(rows()[0]).getByTestId('button-delete'))
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )
    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledWith('/admin/help-desk-replies/1', {
        method: 'delete',
      })
    })

    // the English list is a list of its own
    await userEvent.click(screen.getByTestId('help-desk-replies-language-en'))
    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledWith(
        '/admin/help-desk-replies?language=en',
        {},
      )
    })
    expect(await screen.findByText('Cable')).toBeInTheDocument()
  })
})
