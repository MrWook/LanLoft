import gitRelease from '../../apps/frontend/public/version.json'

export enum ENVS {
  LOCAL = 'local',
  STAGE = 'stage',
  PRODUCTION = 'production',
}

const configCommon = {
  version: gitRelease.version,
  storeKey: 'default',
  pathDefault: '/',
  pathLogin: '/login',
  jwt: {
    name: 'auth',
    options: {
      expires: 31,
      path: '/',
      secure: false,
    },
  },
}
export type CommonConfig = typeof configCommon

export interface BaseEnvironmentConfig {
  apiUrl: string
  baseUrl: string
  liveStreamUrl: string
}

export type EnvironmentConfig = Record<ENVS, BaseEnvironmentConfig>

export type EnvironmentConfigExtended = Record<
  ENVS,
  BaseEnvironmentConfig & CommonConfig
>

export const baseEnvConfig = {
  [ENVS.LOCAL]: {
    apiUrl: 'http://localhost:3000',
    baseUrl: 'http://localhost:2999',
    liveStreamUrl: 'ws://localhost:8000',
  },
}

export const mergeEnvConfig = (
  envConfig: EnvironmentConfig,
): EnvironmentConfigExtended => {
  Object.keys(envConfig).forEach((env) => {
    // @ts-expect-error
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment,no-param-reassign
    envConfig[env] = {
      ...configCommon,
      // @ts-expect-error
      ...envConfig[env],
    }
  })

  return envConfig as EnvironmentConfigExtended
}
