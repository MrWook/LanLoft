import { MariaDbContainer } from '@testcontainers/mariadb'

const MARIADB_PORT = 3306

// The nono sandbox profile Claude Code runs in opens only the ports 6100–6999 on localhost, so it blocks the random port
// Docker maps. The profile sets a fixed port in the given variable (and the reaper's in TESTCONTAINERS_RYUK_PORT);
// outside of it the variable is unset and Docker picks a free port as before.
export default function createMariaDbContainer(
  hostPortVariable:
    'TESTCONTAINERS_MARIADB_PORT' | 'TESTCONTAINERS_VISUAL_MARIADB_PORT',
): MariaDbContainer {
  const container = new MariaDbContainer('mariadb:11.4.2')
  const hostPort = process.env[hostPortVariable]
  if (hostPort) {
    container.withExposedPorts({
      container: MARIADB_PORT,
      host: Number(hostPort),
    })
  }
  return container
}
