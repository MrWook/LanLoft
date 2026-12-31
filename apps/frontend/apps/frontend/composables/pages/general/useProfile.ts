import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type {
  ProfileDetail,
  ProfileFields,
} from '@repo/shared/src/api/profile/profile.schema'

export default function useProfile() {
  const apiBasePath = '/profile'
  const $permissions = usePermissions()

  const isAllowedToView = computed(() => {
    return $permissions.checkPermissionByRouteName('profileDetail')
  })
  const isAllowedToEdit = computed(() => {
    return $permissions.checkPermissionByRouteName('profileEdit')
  })

  const profile = ref<ProfileDetail | null>(null)
  // the field shows it, as the toast alone does not say which input is meant
  const nicknameTaken = ref(false)

  const load = async () => {
    if (!isAllowedToView.value) {
      return
    }
    profile.value = await useApiCall<ProfileDetail>(apiBasePath, {})
  }

  const save = async (fields: ProfileFields) => {
    nicknameTaken.value = false
    const stored = await useApiCall<ProfileDetail>(
      apiBasePath,
      { method: 'put', body: fields },
      'pages.profile.fields',
      (code) => {
        nicknameTaken.value = code === 'nicknameTaken'
      },
    )
    if (!stored) {
      return false
    }
    profile.value = stored
    return true
  }

  return { profile, nicknameTaken, isAllowedToEdit, load, save }
}
