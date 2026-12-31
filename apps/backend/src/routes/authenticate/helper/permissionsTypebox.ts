export type FlatRouteConfig = {
  name: string
  method: string
  isPermissionNeeded: boolean
  // the permissions that let a group call the route as well, see the authentication plugin
  alsoGrantedBy: string[]
  url: string
}[]
