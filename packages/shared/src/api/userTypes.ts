// Kept apart from typeList.schema.ts, so the frontend's entry can take the enum without TypeBox
export enum UserStatus {
  REGISTERED = 'registered',
  ACTIVE = 'active',
  BLOCKED = 'blocked',
  DELETED = 'deleted',
}
