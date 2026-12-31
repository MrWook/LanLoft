// The addresses whose X-Forwarded-For Fastify believes, from a comma separated APP_TRUST_PROXY. Unset, it believes
// none, so a client can't claim another address for the login attempts or the ETI reports
const trustProxy = (value: string | undefined): string[] | false => {
  const addresses = (value ?? '')
    .split(',')
    .map((address) => address.trim())
    .filter(Boolean)
  return addresses.length ? addresses : false
}

export default trustProxy
