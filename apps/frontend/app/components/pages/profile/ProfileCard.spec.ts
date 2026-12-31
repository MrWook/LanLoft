// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import {
  PROFILE_FIELD_MAX_LENGTHS,
  type ProfileDetail,
} from '@repo/shared/src/api/profile/profile.schema'
import ProfileCard from './ProfileCard.vue'

const profile = ref<ProfileDetail | null>(null)
const nicknameTaken = ref(false)
const isLoadFailed = ref(false)
const isAllowedToEdit = ref(true)
const save = vi.fn()
const load = vi.fn()
vi.mock('~/composables/pages/general/useProfile', () => ({
  default: () => ({
    profile,
    nicknameTaken,
    isLoadFailed,
    isAllowedToEdit,
    load,
    save,
  }),
}))

describe('ProfileCard', () => {
  beforeEach(() => {
    profile.value = {
      username: 'gordon',
      nickname: 'Gordon',
      clanTag: 'HL',
      steam: 'gfreeman',
      discord: null,
      battleNet: null,
      epic: null,
    }
    nicknameTaken.value = false
    isLoadFailed.value = false
    isAllowedToEdit.value = true
    save.mockReset()
    load.mockReset()
    save.mockResolvedValue(true)
  })

  it('should prefill the fields', () => {
    renderComponent(ProfileCard)

    expect(screen.getByLabelText('pages.profile.fields.nickname')).toHaveValue(
      'Gordon',
    )
    expect(screen.getByLabelText('pages.profile.fields.clanTag')).toHaveValue(
      'HL',
    )
    expect(screen.getByLabelText('pages.profile.fields.steam')).toHaveValue(
      'gfreeman',
    )
    expect(screen.getByLabelText('pages.profile.fields.discord')).toHaveValue(
      '',
    )
  })

  it.each(Object.entries(PROFILE_FIELD_MAX_LENGTHS))(
    'should limit the %s to the length of the shared schema, %i',
    (field, maxLength) => {
      renderComponent(ProfileCard)

      expect(
        screen.getByLabelText(`pages.profile.fields.${field}`),
      ).toHaveAttribute('maxlength', String(maxLength))
    },
  )

  it('should render nothing before the profile arrived', () => {
    profile.value = null

    renderComponent(ProfileCard)

    expect(screen.queryByTestId('profile-card')).not.toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  it('should offer a retry instead of the card when the load failed', async () => {
    profile.value = null
    isLoadFailed.value = true
    load.mockResolvedValue(undefined)
    renderComponent(ProfileCard)
    load.mockClear()

    expect(screen.queryByTestId('profile-card')).not.toBeInTheDocument()
    await userEvent.click(screen.getByTestId('load-failed-retry'))

    expect(load).toHaveBeenCalledOnce()
  })

  it('should keep the nickname hint in view', () => {
    renderComponent(ProfileCard)

    expect(
      screen.getByText('pages.profile.fields.nicknameHint'),
    ).toBeInTheDocument()
  })

  it('should save the edited fields', async () => {
    renderComponent(ProfileCard)

    const nickname = screen.getByLabelText('pages.profile.fields.nickname')
    await userEvent.clear(nickname)
    await userEvent.type(nickname, 'Freeman')
    await userEvent.type(
      screen.getByLabelText('pages.profile.fields.discord'),
      'gordon#1',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({
        nickname: 'Freeman',
        clanTag: 'HL',
        steam: 'gfreeman',
        discord: 'gordon#1',
        battleNet: null,
        epic: null,
      })
    })
  })

  it('should show the nicknameTaken error under the nickname field', () => {
    nicknameTaken.value = true

    renderComponent(ProfileCard)

    expect(screen.getByText('fetch.errors.nicknameTaken')).toBeInTheDocument()
  })

  it('should show the fields read-only without the edit permission', () => {
    isAllowedToEdit.value = false

    renderComponent(ProfileCard)

    for (const field of [
      'nickname',
      'clanTag',
      'steam',
      'discord',
      'battleNet',
      'epic',
    ]) {
      expect(
        screen.getByLabelText(`pages.profile.fields.${field}`),
      ).toHaveAttribute('readonly')
    }
    expect(
      screen.queryByRole('button', { name: 'form.save' }),
    ).not.toBeInTheDocument()
  })
})
