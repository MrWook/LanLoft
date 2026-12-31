// The driver's error of a write that names a row deleted after it was read, e.g. a user removed mid-request
export const missingReferenceError = (
  table: string,
  foreignKeyName: string,
): Error =>
  Object.assign(
    new Error(
      `Cannot add or update a child row: a foreign key constraint fails (\`${table}\`, CONSTRAINT \`${foreignKeyName}\`)`,
    ),
    { code: 'ER_NO_REFERENCED_ROW_2' },
  )
