import { describe, expect, it } from 'vitest'
import createTestConfig from '../../../tests/setup/createTestConfig'
import getVapidConfig from './getVapidConfig'

const keys = {
  APP_VAPID_PUBLIC_KEY: 'public',
  APP_VAPID_PRIVATE_KEY: 'private',
  APP_VAPID_SUBJECT: 'mailto:orga@example.com',
}
const stored = { publicKey: 'storedPublic', privateKey: 'storedPrivate' }
const storedConfig = {
  ...stored,
  subject: 'https://github.com/MrWook/LanLoft',
}

describe('getVapidConfig', () => {
  it('should return the env keys once all three are set', () => {
    expect(getVapidConfig({ ...createTestConfig(), ...keys }, stored)).toEqual({
      publicKey: 'public',
      privateKey: 'private',
      subject: 'mailto:orga@example.com',
    })
  })

  it('should treat the empty defaults of the compose setup as unset', () => {
    const empty = {
      APP_VAPID_PUBLIC_KEY: '',
      APP_VAPID_PRIVATE_KEY: '',
      APP_VAPID_SUBJECT: '',
    }

    expect(getVapidConfig({ ...createTestConfig(), ...empty }, stored)).toEqual(
      storedConfig,
    )
  })

  it.each(Object.keys(keys))(
    'should return the stored pair without %s',
    (missing) => {
      const config = { ...createTestConfig(), ...keys, [missing]: undefined }

      // an env subject that is set stays, only the missing keys fall back
      expect(getVapidConfig(config, stored)).toEqual({
        ...stored,
        subject:
          missing === 'APP_VAPID_SUBJECT'
            ? storedConfig.subject
            : keys.APP_VAPID_SUBJECT,
      })
    },
  )

  it('should let an env subject alone override the default subject', () => {
    const config = {
      ...createTestConfig(),
      APP_VAPID_SUBJECT: 'mailto:orga@example.com',
    }

    expect(getVapidConfig(config, stored)).toEqual({
      ...stored,
      subject: 'mailto:orga@example.com',
    })
  })
})
