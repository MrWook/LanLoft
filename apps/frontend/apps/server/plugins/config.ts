const buildEnv = (
  API_URL: string,
  BASE_URL: string,
  LIVE_STREAM_URL: string,
  type = '',
) => {
  const envConfig = {
    API_URL,
    BASE_URL,
    LIVE_STREAM_URL,
    PUBLIC_URL: `${API_URL}/public`,
    STATIC_URL: `${API_URL}/public/files`,
    IMAGE_URL: `${API_URL}/public/images`,
    IMAGE_NOT_FOUND: `${API_URL}/public/images/image-not-found.png`,
    FILES_URL: `${API_URL}/api/files`,
    I18N_BASE_URL: BASE_URL,
  }

  Object.entries(envConfig).forEach(([key, value]) => {
    process.env[`NUXT_${type}${key}`] = value
  })
}
const publicEnv = () => {
  const API_URL = process.env.LAN_LOFT_PUBLIC_API_URL ?? 'http://localhost:3000'
  const BASE_URL = process.env.LAN_LOFT_BASE_URL ?? 'http://localhost:2999'
  const LIVE_STREAM_URL =
    process.env.LAN_LOFT_LIVE_STREAM_URL ?? 'ws://localhost:8000'
  buildEnv(API_URL, BASE_URL, LIVE_STREAM_URL, 'PUBLIC_')
}

const serverEnv = () => {
  const API_URL = process.env.LAN_LOFT_API_URL ?? 'http://localhost:3000'
  const BASE_URL = process.env.LAN_LOFT_BASE_URL ?? 'http://localhost:2999'
  const LIVE_STREAM_URL =
    process.env.LAN_LOFT_LIVE_STREAM_URL ?? 'ws://localhost:8000'
  buildEnv(API_URL, BASE_URL, LIVE_STREAM_URL)
}

export default defineNitroPlugin(() => {
  publicEnv()
  serverEnv()
})
