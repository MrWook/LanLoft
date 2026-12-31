// The folder inside the upload folder that holds a backup's snapshot of the uploads while it is written; it sits
// there so its hard links stay on the uploads' volume.
export const BACKUP_SNAPSHOT_PREFIX = '.backup-'

// What the upload folder holds only while a request, a restore or a backup is under way, never part of a backup.
export const isTransientUploadEntry = (name: string): boolean =>
  name === '.incoming' ||
  name.startsWith('.restore-') ||
  name.startsWith(BACKUP_SNAPSHOT_PREFIX)
