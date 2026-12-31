import useUser from '~/composables/useUser'

// Logs the user in with the permissions of the given route config names
export default function grantPermissions(...routeNames: string[]) {
  const { user } = useUser()
  user.value.isLoggedIn = true
  user.value.permissions = routeNames
}
