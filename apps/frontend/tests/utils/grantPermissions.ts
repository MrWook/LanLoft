import useUser from '~/composables/useUser'

// Logs the user in with the routes of the given route config names
export default function grantPermissions(...routeNames: string[]) {
  const { user } = useUser()
  user.value.isLoggedIn = true
  user.value.permissions = routeNames.map((name) => ({
    name,
    method: 'GET',
    url: `/api/${name}`,
    isPermissionNeeded: true,
  }))
}
