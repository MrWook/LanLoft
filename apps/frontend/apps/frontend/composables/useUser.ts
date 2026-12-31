import useApiCall from '~/composables/utils/useApiCall'
import {
  type LoginBodySchema,
  type LoginPayloadSchema,
  type PermissionsTypebox,
} from '@repo/shared/src/api/authenticate/login.schema'
import { type LogoutPayloadSchema } from '@repo/shared/src/api/authenticate/logout.schema'
import {
  type MePayloadSchema,
  MeStatus,
} from '@repo/shared/src/api/authenticate/me.schema'
import {
  type ChangePasswordBodySchema,
  type ChangePasswordPayloadSchema,
} from '@repo/shared/src/api/profile/changePassword.schema'

export interface User {
  username: string | null
  userId: number | null
  // this is an iso date string
  exp: string | null
  isLoggedIn: boolean
  // the password was set by someone else, the backend refuses everything but its change until then
  mustChangePassword: boolean
  permissions: PermissionsTypebox
}

export default () => {
  const user = useState<User>('user', () => {
    return {
      username: null,
      userId: null,
      exp: null,
      isLoggedIn: false,
      mustChangePassword: false,
      permissions: [],
    }
  })

  const resetState = () => {
    user.value.exp = null
    user.value.username = null
    user.value.userId = null
    user.value.isLoggedIn = false
    user.value.mustChangePassword = false
    user.value.permissions = []
  }

  const checkExpiration = (date?: string | null) => {
    if (!date) {
      return false
    }
    return new Date() >= new Date(date)
  }

  const logout = async () => {
    const apiConfig = {
      route: '/authenticate/logout',
      method: 'post' as const,
    }

    const response = await useApiCall<LogoutPayloadSchema>(
      apiConfig.route,
      {
        method: apiConfig.method,
      },
      'logout',
    )
    if (response) {
      resetState()
    }
  }

  const checkUser = async () => {
    const apiConfig = {
      route: '/authenticate/me',
      method: 'post' as const,
    }

    // grab the app before the first await, on the server the Nuxt context is gone after it
    const nuxtApp = useNuxtApp()
    const headers = useRequestHeaders(['cookie'])
    // todo add possibilty to ignore successfull toast
    const response = await useApiCall<MePayloadSchema>(apiConfig.route, {
      method: apiConfig.method,
      headers,
    })
    if (!response || response.status === MeStatus.NOT_LOGGED_IN) {
      return false
    }
    if (response.status === MeStatus.INVALID || checkExpiration(response.exp)) {
      // logout reaches useApiCall, which needs the Nuxt context of this request
      await nuxtApp.runWithContext(() => logout())
      return false
    }
    user.value.exp = response.exp!
    user.value.username = response.username!
    user.value.userId = response.userId!
    user.value.permissions = response.permissions
    user.value.mustChangePassword = response.mustChangePassword ?? false
    user.value.isLoggedIn = true

    return true
  }

  const login = async (body: LoginBodySchema) => {
    const apiConfig = {
      route: '/authenticate/login',
      method: 'post' as const,
    }

    const response = await useApiCall<LoginPayloadSchema>(
      apiConfig.route,
      {
        method: apiConfig.method,
        body,
      },
      'login',
    )
    if (!response) {
      return false
    }
    user.value.exp = response.exp
    user.value.username = response.username
    user.value.userId = response.userId
    user.value.permissions = response.permissions
    user.value.mustChangePassword = response.mustChangePassword
    user.value.isLoggedIn = true
    return true
  }

  const changePassword = async (body: ChangePasswordBodySchema) => {
    const apiConfig = {
      route: '/profile/password',
      method: 'put' as const,
    }

    const response = await useApiCall<ChangePasswordPayloadSchema>(
      apiConfig.route,
      {
        method: apiConfig.method,
        body,
      },
      'pages.profile.changePassword',
    )
    if (!response) {
      return false
    }
    user.value.mustChangePassword = false
    return true
  }

  const isExpired = computed(() => {
    return checkExpiration(user.value.exp)
  })
  return {
    user,
    login,
    logout,
    checkUser,
    changePassword,
    isExpired,
  }
}
