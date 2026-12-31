import { describe, expect, it } from 'vitest'
import { backupFileName, BackupRefusedError, checkManifest } from './manifest'

const manifest = (version: string) => ({
  format: 1,
  version,
  createdAt: '2026-12-08T14:30:00.000Z',
})

const refusal = (raw: unknown, running: string) => {
  try {
    checkManifest(raw, running)
  } catch (error) {
    expect(error).toBeInstanceOf(BackupRefusedError)
    return (error as BackupRefusedError).code
  }
  return null
}

describe('checkManifest', () => {
  it('should return a valid manifest', () => {
    expect(checkManifest(manifest('1.4.0'), '1.4.0')).toEqual(manifest('1.4.0'))
  })

  it('should refuse what is no manifest', () => {
    expect(refusal(null, '1.4.0')).toBe('backupInvalid')
    expect(refusal('text', '1.4.0')).toBe('backupInvalid')
    expect(refusal({ ...manifest('1.4.0'), format: 2 }, '1.4.0')).toBe(
      'backupInvalid',
    )
    expect(refusal({ format: 1, createdAt: 'x' }, '1.4.0')).toBe(
      'backupInvalid',
    )
  })

  it('should refuse a backup of a newer release', () => {
    expect(refusal(manifest('1.5.0'), '1.4.0')).toBe('backupTooNew')
  })

  it('should accept a backup of an older release', () => {
    expect(refusal(manifest('1.3.0'), '1.4.0')).toBeNull()
  })

  it('should accept dev on either side', () => {
    expect(refusal(manifest('dev'), '1.4.0')).toBeNull()
    expect(refusal(manifest('1.5.0'), 'dev')).toBeNull()
  })
})

describe('backupFileName', () => {
  it('should name the file after the UTC date and time', () => {
    expect(backupFileName(new Date('2026-12-08T14:30:00Z'))).toBe(
      'lanloft-backup-2026-12-08-1430.tar.gz',
    )
  })
})
