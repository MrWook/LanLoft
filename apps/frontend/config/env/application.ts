import { baseEnvConfig, ENVS, mergeEnvConfig } from './common'
import type { EnvironmentConfig } from './common'

const config: EnvironmentConfig = {
  ...baseEnvConfig,
  [ENVS.STAGE]: {
    apiUrl: '',
    baseUrl: '',
    liveStreamUrl: '',
  },
  [ENVS.PRODUCTION]: {
    apiUrl: '',
    baseUrl: '',
    liveStreamUrl: '',
  },
}

export default mergeEnvConfig(config)
