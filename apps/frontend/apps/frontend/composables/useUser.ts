import useApiCall from '~/composables/utils/useApiCall'

interface Permission {
  url: string
  name: string
  method: string
  needPermission: number
  routeId: number
}

export interface User {
  username: string | null
  userId: string | null
  // this is an iso date string
  exp: string | null
  isLoggedIn: boolean
  permissions: Permission[]
}

interface LoginPayload {
  username: string
  password: string
}

interface LoginResponse {
  username: string | null
  userId: string | null
  // this is an iso date string
  exp: string | null
  status: 'notLoggedIn' | 'loggedIn' | 'invalid'
  permissions: Permission[]
}

const state = reactive<User>({
  username: null,
  userId: null,
  exp: null,
  isLoggedIn: false,
  permissions: [],
})

export default () => {
  const resetState = () => {
    state.exp = null
    state.username = null
    state.userId = null
    state.isLoggedIn = false
    state.permissions = []
  }

  const checkExpiration = (date: string | null) => {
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

    const response = await useApiCall<LoginResponse>(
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

  // eslint-disable-next-line max-statements
  const checkUser = async () => {
    const apiConfig = {
      route: '/authenticate/me',
      method: 'post' as const,
    }

    // todo add possibilty to ignore successfull toast
    const response = await useApiCall<LoginResponse>(apiConfig.route, {
      method: apiConfig.method,
    })
    if (!response || response.status === 'notLoggedIn') {
      return false
    }
    if (response.status === 'invalid' || checkExpiration(response.exp)) {
      await logout()
      return false
    }
    state.exp = response.exp
    state.username = response.username
    state.userId = response.userId
    state.permissions = response.permissions
    state.isLoggedIn = true

    return true
  }

  const login = async (body: LoginPayload) => {
    const apiConfig = {
      route: '/authenticate/login',
      method: 'post' as const,
    }

    const response = await useApiCall<LoginResponse>(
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
    state.exp = response.exp
    state.username = response.username
    state.userId = response.userId
    state.permissions = response.permissions
    state.isLoggedIn = true
    return true
  }

  const isExpired = computed(() => {
    return checkExpiration(state.exp)
  })
  return {
    ...toRefs(state),
    login,
    logout,
    checkUser,
    isExpired,
  }
}
