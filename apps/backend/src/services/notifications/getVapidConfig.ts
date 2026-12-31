import { type Config, EnvironmentKey } from '../../fastify/plugins/env'

export interface VapidConfig {
  publicKey: string
  privateKey: string
  subject: string
}

export const DEFAULT_VAPID_SUBJECT = 'https://github.com/MrWook/LanLoft'

// All three env keys win. Without a full set the pair the server generated on its first start is used, so push works
// without any setup; an env subject alone still replaces the default subject.
const getVapidConfig = (
  config: Config,
  stored: { publicKey: string; privateKey: string },
): VapidConfig => {
  const publicKey = config[EnvironmentKey.APP_VAPID_PUBLIC_KEY]
  const privateKey = config[EnvironmentKey.APP_VAPID_PRIVATE_KEY]
  const subject = config[EnvironmentKey.APP_VAPID_SUBJECT]
  if (publicKey && privateKey && subject) {
    return { publicKey, privateKey, subject }
  }
  if (subject) {
    return { ...stored, subject }
  }
  return { ...stored, subject: DEFAULT_VAPID_SUBJECT }
}

export default getVapidConfig
