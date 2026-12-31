import { describe, expect, it } from 'vitest'
import createTestConfig from '../../../tests/setup/createTestConfig'
import getVapidConfig from './getVapidConfig'

const keys = {
  APP_VAPID_PUBLIC_KEY: 'public',
  APP_VAPID_PRIVATE_KEY: 'private',
  APP_VAPID_SUBJECT: 'mailto:orga@example.com',
}

describe('getVapidConfig', () => {
  it('should return the keys once all three are set', () => {
    expect(getVapidConfig({ ...createTestConfig(), ...keys })).toEqual({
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

    expect(getVapidConfig({ ...createTestConfig(), ...empty })).toBeNull()
  })

  it.each(Object.keys(keys))('should return null without %s', (missing) => {
    const config = { ...createTestConfig(), ...keys, [missing]: undefined }

    expect(getVapidConfig(config)).toBeNull()
  })
})
