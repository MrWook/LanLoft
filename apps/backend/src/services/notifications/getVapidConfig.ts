import { type Config, EnvironmentKey } from '../../fastify/plugins/env'

export interface VapidConfig {
  publicKey: string
  privateKey: string
  subject: string
}

// Web Push is on only when all three keys are set, so a half-filled setup doesn't offer a push that never comes.
const getVapidConfig = (config: Config): VapidConfig | null => {
  const publicKey = config[EnvironmentKey.APP_VAPID_PUBLIC_KEY]
  const privateKey = config[EnvironmentKey.APP_VAPID_PRIVATE_KEY]
  const subject = config[EnvironmentKey.APP_VAPID_SUBJECT]
  return publicKey && privateKey && subject
    ? { publicKey, privateKey, subject }
    : null
}

export default getVapidConfig
