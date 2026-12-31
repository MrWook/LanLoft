// Kept apart from me.schema.ts, so the frontend's entry can take the enum without TypeBox
export enum MeStatus {
  NOT_LOGGED_IN = 'notLoggedIn',
  LOGGED_IN = 'loggedIn',
  INVALID = 'invalid',
}
