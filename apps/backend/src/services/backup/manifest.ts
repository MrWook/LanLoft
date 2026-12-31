import compareVersions from '../../helper/compareVersions'

export const BACKUP_FORMAT = 1

export interface BackupManifest {
  format: number
  version: string
  createdAt: string
}

export class BackupRefusedError extends Error {
  code: 'backupInvalid' | 'backupTooNew'

  constructor(code: 'backupInvalid' | 'backupTooNew') {
    super(code)
    this.code = code
  }
}

// A backup of a newer release may hold tables and columns this one doesn't know, so it is refused; an older one is
// migrated on the next start. Versions that aren't x.y.z (a local 'dev' build) can't be compared and pass.
export const checkManifest = (
  raw: unknown,
  runningVersion: string,
): BackupManifest => {
  if (typeof raw !== 'object' || raw === null) {
    throw new BackupRefusedError('backupInvalid')
  }
  const { format, version, createdAt } = raw as Record<string, unknown>
  if (
    format !== BACKUP_FORMAT ||
    typeof version !== 'string' ||
    typeof createdAt !== 'string'
  ) {
    throw new BackupRefusedError('backupInvalid')
  }
  const comparison = compareVersions(version, runningVersion)
  if (comparison !== null && comparison > 0) {
    throw new BackupRefusedError('backupTooNew')
  }
  return { format, version, createdAt }
}

export const backupFileName = (date: Date) => {
  const iso = date.toISOString()
  const day = iso.slice(0, 10)
  const time = iso.slice(11, 16).replace(':', '')
  return `lanloft-backup-${day}-${time}.tar.gz`
}
