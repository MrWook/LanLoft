// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import { createMember, createTeam } from '~~/tests/utils/tournamentDetails'
import DialogTournamentTeam from './DialogTournamentTeam.vue'

const { apiSignUp, apiAdminAddTeam, apiRenameTeam, apiAdminEditTeam } =
  vi.hoisted(() => ({
    apiSignUp: vi.fn(),
    apiAdminAddTeam: vi.fn(),
    apiRenameTeam: vi.fn(),
    apiAdminEditTeam: vi.fn(),
  }))
vi.mock('~/composables/pages/gaming/useTournaments', () => ({
  default: () => ({
    apiSignUp,
    apiAdminAddTeam,
    apiRenameTeam,
    apiAdminEditTeam,
  }),
}))

const texts = 'pages.tournaments.teams.dialog'
const required = 'pages.tournaments.dialog.validation.required'

interface RenderOptions {
  teamSize?: number
  asAdmin?: boolean
  team?: ReturnType<typeof createTeam>
  modelValue?: boolean
}

const renderDialog = ({
  teamSize = 5,
  asAdmin = false,
  team,
  modelValue = true,
}: RenderOptions = {}) => {
  return renderComponent(DialogTournamentTeam, {
    props: { modelValue, tournamentId: 7, teamSize, asAdmin, team },
  })
}

const getName = () => screen.getByLabelText(`${texts}.name`)
const getMemberFields = () => screen.getAllByTestId('team-member-field')
const getUsernames = () => screen.queryAllByLabelText(`${texts}.username`)
const getGuestNames = () => screen.queryAllByLabelText(`${texts}.guestName`)
const getGuestSwitches = () => screen.getAllByLabelText(`${texts}.isGuest`)
const getAddMember = () =>
  screen.getByRole('button', { name: 'pages.tournaments.admin.addMember' })
const getRemoveButtons = () =>
  screen.getAllByRole('button', {
    name: 'pages.tournaments.admin.removeMember',
  })
const submit = async (name: string) => {
  await userEvent.click(screen.getByRole('button', { name }))
}

describe('DialogTournamentTeam', () => {
  describe('signing up as an attendee', () => {
    it('should ask for the name of the team', async () => {
      renderDialog()

      expect(
        await screen.findByText(`${texts}.createHeader`),
      ).toBeInTheDocument()
      expect(getName()).toHaveValue('')
      expect(screen.queryByText(`${texts}.soloHint`)).not.toBeInTheDocument()
      expect(screen.queryByTestId('team-member-field')).not.toBeInTheDocument()
    })

    it('should sign up with the trimmed name, emit and close', async () => {
      apiSignUp.mockResolvedValue({ id: 3 })
      const view = renderDialog()
      await screen.findByText(`${texts}.createHeader`)

      await userEvent.type(getName(), ' Alpha ')
      await submit('pages.tournaments.teams.signUp')

      expect(apiSignUp).toHaveBeenCalledExactlyOnceWith(7, 'Alpha')
      expect(view.emitted('save')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
      expect(getName()).toHaveValue('')
    })

    it('should require a name, spaces alone do not count', async () => {
      renderDialog()
      await screen.findByText(`${texts}.createHeader`)
      await userEvent.type(getName(), '   ')

      await submit('pages.tournaments.teams.signUp')

      expect(await screen.findByText(required)).toBeInTheDocument()
      expect(apiSignUp).not.toHaveBeenCalled()
    })

    it('should limit the name to the length the backend takes', async () => {
      renderDialog()
      await screen.findByText(`${texts}.createHeader`)

      expect(getName()).toHaveAttribute('maxlength', '64')
    })

    it('should stay open when signing up fails', async () => {
      apiSignUp.mockResolvedValue(null)
      const view = renderDialog()
      await screen.findByText(`${texts}.createHeader`)
      await userEvent.type(getName(), 'Alpha')

      await submit('pages.tournaments.teams.signUp')

      expect(apiSignUp).toHaveBeenCalledOnce()
      expect(view.emitted('save')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
      expect(getName()).toHaveValue('Alpha')
    })

    it('should sign a single player up without a name', async () => {
      apiSignUp.mockResolvedValue({ id: 3 })
      const view = renderDialog({ teamSize: 1 })
      await screen.findByText(`${texts}.createHeader`)

      expect(screen.getByText(`${texts}.soloHint`)).toBeInTheDocument()
      expect(screen.queryByLabelText(`${texts}.name`)).not.toBeInTheDocument()
      await submit('pages.tournaments.teams.signUp')

      expect(apiSignUp).toHaveBeenCalledExactlyOnceWith(7)
      expect(view.emitted('save')).toHaveLength(1)
    })
  })

  describe('adding a team as an admin', () => {
    it('should ask for the name and the first member', async () => {
      renderDialog({ asAdmin: true })

      expect(await screen.findByText(`${texts}.addHeader`)).toBeInTheDocument()
      expect(getName()).toHaveValue('')
      expect(getMemberFields()).toHaveLength(1)
      expect(getUsernames()).toHaveLength(1)
      expect(getGuestNames()).toHaveLength(0)
      expect(getGuestSwitches()[0]).not.toBeChecked()
      expect(screen.queryByText(`${texts}.soloHint`)).not.toBeInTheDocument()
    })

    it('should ask for the name of the team of a single player as well', async () => {
      renderDialog({ asAdmin: true, teamSize: 1 })
      await screen.findByText(`${texts}.addHeader`)

      expect(getName()).toBeInTheDocument()
      expect(getMemberFields()).toHaveLength(1)
      expect(getAddMember()).toBeDisabled()
    })

    it('should ask for the name of a guest instead of the username of a user', async () => {
      renderDialog({ asAdmin: true })
      await screen.findByText(`${texts}.addHeader`)

      await userEvent.click(getGuestSwitches()[0])

      expect(getGuestSwitches()[0]).toBeChecked()
      expect(getUsernames()).toHaveLength(0)
      expect(getGuestNames()).toHaveLength(1)
    })

    it('should offer as many members as the team has places', async () => {
      renderDialog({ asAdmin: true, teamSize: 3 })
      await screen.findByText(`${texts}.addHeader`)

      await userEvent.click(getAddMember())
      expect(getMemberFields()).toHaveLength(2)
      expect(getAddMember()).toBeEnabled()
      await userEvent.click(getAddMember())

      expect(getMemberFields()).toHaveLength(3)
      expect(getAddMember()).toBeDisabled()
    })

    it('should keep at least one member and remove the row of the button', async () => {
      renderDialog({ asAdmin: true })
      await screen.findByText(`${texts}.addHeader`)
      expect(getRemoveButtons()[0]).toBeDisabled()

      await userEvent.click(getAddMember())
      await userEvent.click(getAddMember())
      await userEvent.type(getUsernames()[0], 'anna')
      await userEvent.type(getUsernames()[1], 'ben')
      await userEvent.type(getUsernames()[2], 'cleo')
      await userEvent.click(getRemoveButtons()[1])

      expect(
        getUsernames().map((field) => (field as HTMLInputElement).value),
      ).toEqual(['anna', 'cleo'])
    })

    it('should add the team of users and guests, emit and close', async () => {
      apiAdminAddTeam.mockResolvedValue({ id: 4 })
      const view = renderDialog({ asAdmin: true })
      await screen.findByText(`${texts}.addHeader`)

      await userEvent.type(getName(), ' Alpha ')
      await userEvent.type(getUsernames()[0], ' anna ')
      await userEvent.click(getAddMember())
      await userEvent.click(getGuestSwitches()[1])
      await userEvent.type(getGuestNames()[0], ' Guest Gerd ')
      await submit('add')

      expect(apiAdminAddTeam).toHaveBeenCalledExactlyOnceWith(7, {
        name: 'Alpha',
        members: [{ username: 'anna' }, { guestName: 'Guest Gerd' }],
      })
      expect(view.emitted('save')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should require the name and every member', async () => {
      renderDialog({ asAdmin: true })
      await screen.findByText(`${texts}.addHeader`)
      await userEvent.click(getAddMember())
      await userEvent.type(getUsernames()[0], 'anna')

      await submit('add')

      expect(await screen.findAllByText(required)).toHaveLength(2)
      expect(apiAdminAddTeam).not.toHaveBeenCalled()
    })

    it('should stay open when adding fails', async () => {
      apiAdminAddTeam.mockResolvedValue(null)
      const view = renderDialog({ asAdmin: true })
      await screen.findByText(`${texts}.addHeader`)
      await userEvent.type(getName(), 'Alpha')
      await userEvent.type(getUsernames()[0], 'anna')

      await submit('add')

      expect(apiAdminAddTeam).toHaveBeenCalledOnce()
      expect(view.emitted('save')).toBeUndefined()
      expect(getName()).toHaveValue('Alpha')
    })

    it('should start empty again when it is opened the next time', async () => {
      const view = renderDialog({ asAdmin: true })
      await screen.findByText(`${texts}.addHeader`)
      await userEvent.type(getName(), 'Alpha')
      await userEvent.click(getAddMember())
      await userEvent.type(getUsernames()[0], 'anna')
      await view.rerender({ modelValue: false })

      await view.rerender({ modelValue: true })

      expect(getName()).toHaveValue('')
      expect(getMemberFields()).toHaveLength(1)
      expect(getUsernames()[0]).toHaveValue('')
    })
  })

  describe('renaming a team', () => {
    const team = createTeam(3, {
      name: 'Crowd',
      members: [createMember(30, { isCaptain: true })],
    })

    it('should show the name of the team', async () => {
      renderDialog({ team })

      expect(
        await screen.findByText(`${texts}.renameHeader`),
      ).toBeInTheDocument()
      expect(getName()).toHaveValue('Crowd')
      expect(screen.queryByTestId('team-member-field')).not.toBeInTheDocument()
    })

    it('should let the captain rename it', async () => {
      apiRenameTeam.mockResolvedValue(true)
      const view = renderDialog({ team })
      await screen.findByText(`${texts}.renameHeader`)

      await userEvent.clear(getName())
      await userEvent.type(getName(), ' Crowd 2 ')
      await submit('form.edit')

      expect(apiRenameTeam).toHaveBeenCalledExactlyOnceWith(7, 3, 'Crowd 2')
      expect(apiAdminEditTeam).not.toHaveBeenCalled()
      expect(view.emitted('save')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should let an admin rename it', async () => {
      apiAdminEditTeam.mockResolvedValue(true)
      const view = renderDialog({ team, asAdmin: true })
      await screen.findByText(`${texts}.renameHeader`)

      await userEvent.clear(getName())
      await userEvent.type(getName(), 'Crowd 2')
      await submit('form.edit')

      expect(apiAdminEditTeam).toHaveBeenCalledExactlyOnceWith(7, 3, {
        name: 'Crowd 2',
      })
      expect(apiRenameTeam).not.toHaveBeenCalled()
      expect(view.emitted('save')).toHaveLength(1)
    })

    it('should close without a request when the name is the same', async () => {
      const view = renderDialog({ team })
      await screen.findByText(`${texts}.renameHeader`)

      await submit('form.edit')

      expect(apiRenameTeam).not.toHaveBeenCalled()
      expect(view.emitted('save')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should require a name', async () => {
      renderDialog({ team })
      await screen.findByText(`${texts}.renameHeader`)

      await userEvent.clear(getName())
      await submit('form.edit')

      expect(await screen.findByText(required)).toBeInTheDocument()
      expect(apiRenameTeam).not.toHaveBeenCalled()
    })

    it('should stay open when renaming fails', async () => {
      apiRenameTeam.mockResolvedValue(null)
      const view = renderDialog({ team })
      await screen.findByText(`${texts}.renameHeader`)

      await userEvent.type(getName(), '2')
      await submit('form.edit')

      expect(view.emitted('save')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
    })

    it('should show the current name again when it is opened the next time', async () => {
      const view = renderDialog({ team })
      await screen.findByText(`${texts}.renameHeader`)
      await userEvent.type(getName(), ' typo')
      await view.rerender({ modelValue: false })

      await view.rerender({ modelValue: true })

      expect(getName()).toHaveValue('Crowd')
    })

    it('should show the name of another team when it is opened for it', async () => {
      const view = renderDialog({ team, modelValue: false })

      await view.rerender({
        team: createTeam(4, { name: 'Other' }),
        modelValue: true,
      })

      expect(getName()).toHaveValue('Other')
    })
  })
})
