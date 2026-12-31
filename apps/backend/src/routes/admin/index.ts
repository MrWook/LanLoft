import type { FastifyPluginAsync } from 'fastify'
import routeSettingsEdit from './settings/edit'
import routeSettingsExportDatabase from './settings/exportDatabase'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeSettingsEdit)
  await fastify.register(routeSettingsExportDatabase)
}

export default routesRegister
