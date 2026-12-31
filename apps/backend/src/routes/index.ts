import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import routeFeedback from './feedback'
import routeAuthenticate from './authenticate'
import routeTypeList from './typeList'
import routeSettingsList from './settingsList'
import routeGaming from './gaming'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeFeedback)
  await fastify.register(routeAuthenticate)
  await fastify.register(routeTypeList)
  await fastify.register(routeSettingsList)
  await fastify.register(routeGaming)

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  fastify.get('/.well-known/server-health', async () => {})
}

export default fastifyPlugin(routesRegister)
