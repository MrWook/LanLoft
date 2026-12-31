// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogTournamentMember from './DialogTournamentMember.vue'

const { apiAdminAddMember } = vi.hoisted(() => ({
  apiAdminAddMember: vi.fn(),
}))
vi.mock('~/composables/pages/gaming/useTournaments', () => ({
  default: () => ({ apiAdminAddMember }),
}))

const texts = 'pages.tournaments.teams.dialog'
const required = 'form.validation.required'

const renderDialog = (modelValue = true) => {
  return renderComponent(DialogTournamentMember, {
    props: { modelValue, tournamentId: 7, teamId: 3 },
  })
}

const getUsername = () => screen.getByLabelText(`${texts}.username`)
const getGuestName = () => screen.getByLabelText(`${texts}.guestName`)
const getGuestSwitch = () => screen.getByLabelText(`${texts}.isGuest`)
const submit = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'add' }))
}

describe('DialogTournamentMember', () => {
  it('should ask for the username of a user', async () => {
    renderDialog()

    expect(
      await screen.findByText(`${texts}.addMemberHeader`),
    ).toBeInTheDocument()
    expect(getUsername()).toHaveValue('')
    expect(getGuestSwitch()).not.toBeChecked()
    expect(
      screen.queryByLabelText(`${texts}.guestName`),
    ).not.toBeInTheDocument()
  })

  it('should ask for the name of a guest instead', async () => {
    renderDialog()
    await screen.findByText(`${texts}.addMemberHeader`)

    await userEvent.click(getGuestSwitch())

    expect(getGuestName()).toHaveValue('')
    expect(getGuestName()).toHaveAttribute('maxlength', '64')
    expect(screen.queryByLabelText(`${texts}.username`)).not.toBeInTheDocument()
  })

  it('should add the user with the trimmed username, emit and close', async () => {
    apiAdminAddMember.mockResolvedValue(true)
    const view = renderDialog()
    await screen.findByText(`${texts}.addMemberHeader`)

    await userEvent.type(getUsername(), ' anna ')
    await submit()

    expect(apiAdminAddMember).toHaveBeenCalledExactlyOnceWith(7, 3, {
      username: 'anna',
    })
    expect(view.emitted('save')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should send one call for a double click while it runs', async () => {
    let finishCall: (success: boolean) => void = () => undefined
    apiAdminAddMember.mockReturnValue(
      // eslint-disable-next-line compat/compat
      new Promise<boolean>((resolve) => {
        finishCall = resolve
      }),
    )
    renderDialog()
    await screen.findByText(`${texts}.addMemberHeader`)

    await userEvent.type(getUsername(), 'anna')
    await submit()
    await submit()
    finishCall(true)

    expect(apiAdminAddMember).toHaveBeenCalledTimes(1)
  })

  it('should add the guest with the trimmed name', async () => {
    apiAdminAddMember.mockResolvedValue(true)
    renderDialog()
    await screen.findByText(`${texts}.addMemberHeader`)

    await userEvent.click(getGuestSwitch())
    await userEvent.type(getGuestName(), ' Guest Gerd ')
    await submit()

    expect(apiAdminAddMember).toHaveBeenCalledExactlyOnceWith(7, 3, {
      guestName: 'Guest Gerd',
    })
  })

  it('should require the name, spaces alone do not count', async () => {
    renderDialog()
    await screen.findByText(`${texts}.addMemberHeader`)
    await userEvent.type(getUsername(), '   ')

    await submit()

    expect(await screen.findByText(required)).toBeInTheDocument()
    expect(apiAdminAddMember).not.toHaveBeenCalled()
  })

  it('should stay open when adding fails', async () => {
    apiAdminAddMember.mockResolvedValue(null)
    const view = renderDialog()
    await screen.findByText(`${texts}.addMemberHeader`)
    await userEvent.type(getUsername(), 'anna')

    await submit()

    expect(apiAdminAddMember).toHaveBeenCalledOnce()
    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(getUsername()).toHaveValue('anna')
  })

  it('should start empty again when it is opened the next time', async () => {
    const view = renderDialog()
    await screen.findByText(`${texts}.addMemberHeader`)
    await userEvent.click(getGuestSwitch())
    await userEvent.type(getGuestName(), 'Gerd')
    await view.rerender({ modelValue: false })

    await view.rerender({ modelValue: true })

    expect(getGuestSwitch()).not.toBeChecked()
    expect(getUsername()).toHaveValue('')
  })
})
