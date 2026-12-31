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

export default () => {
  const user = useState<User>('user', () => {
    return {
      username: null,
      userId: null,
      exp: null,
      isLoggedIn: false,
      permissions: [],
    }
  })

  const resetState = () => {
    user.value.exp = null
    user.value.username = null
    user.value.userId = null
    user.value.isLoggedIn = false
    user.value.permissions = []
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

    const headers = useRequestHeaders(['cookie'])
    // todo add possibilty to ignore successfull toast
    const response = await useApiCall<LoginResponse>(apiConfig.route, {
      method: apiConfig.method,
      headers,
    })
    if (!response || response.status === 'notLoggedIn') {
      return false
    }
    if (response.status === 'invalid' || checkExpiration(response.exp)) {
      await logout()
      return false
    }
    user.value.exp = response.exp
    user.value.username = response.username
    user.value.userId = response.userId
    user.value.permissions = response.permissions
    user.value.isLoggedIn = true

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
    user.value.exp = response.exp
    user.value.username = response.username
    user.value.userId = response.userId
    user.value.permissions = response.permissions
    user.value.isLoggedIn = true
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
    isExpired,
  }
}
