const buildEnv = (API_URL: string, type = '') => {
  const envConfig = {
    API_URL,
    PUBLIC_URL: `${API_URL}/public`,
    IMAGE_URL: `${API_URL}/public/images`,
    IMAGE_NOT_FOUND: `${API_URL}/public/images/image-not-found.png`,
  }

  Object.entries(envConfig).forEach(([key, value]) => {
    process.env[`NUXT_${type}${key}`] = value
  })
}
const publicEnv = () => {
  const API_URL = process.env.LAN_LOFT_PUBLIC_API_URL ?? 'http://localhost:6101'
  buildEnv(API_URL, 'PUBLIC_')
  // the base url of the links i18n puts into the page, so the url the browser opens rather than an internal one
  process.env.NUXT_PUBLIC_I18N_BASE_URL =
    process.env.LAN_LOFT_PUBLIC_BASE_URL ??
    process.env.LAN_LOFT_BASE_URL ??
    'http://localhost:6100'
}

const serverEnv = () => {
  const API_URL = process.env.LAN_LOFT_API_URL ?? 'http://localhost:6101'
  buildEnv(API_URL)
}

export default defineNitroPlugin(() => {
  publicEnv()
  serverEnv()
})
