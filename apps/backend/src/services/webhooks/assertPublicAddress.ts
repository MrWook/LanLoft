import { BlockList, isIP, type LookupFunction } from 'node:net'
import { promises as dns } from 'node:dns'
import ensureError from '../../helper/ensureError'

// dns.promises.lookup with `all: true`, which the specs replace
export type LookupAll = (
  host: string,
  options: { all: true },
) => Promise<readonly { address: string; family: number }[]>

// The host of a webhook URL resolves to an address the backend must not post to
export class NotPublicAddressError extends Error {
  constructor(host: string) {
    super(`${host} resolves to an address that is not public`)
    this.name = 'NotPublicAddressError'
  }
}

// Every range that is not the public internet: an admin account that was taken over must not make the backend post
// into the LAN or to itself. BlockList also checks an IPv4-mapped IPv6 address (::ffff:10.0.0.1) against the IPv4
// ranges.
const blocked = new BlockList()
const IPV4_RANGES: readonly [string, number][] = [
  ['0.0.0.0', 8], // "this" network, unspecified
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, cloud metadata
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // 6to4 relay anycast, deprecated, which relays to an IPv4 address
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, broadcast
]
const IPV6_RANGES: readonly [string, number][] = [
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['::', 96], // IPv4-compatible (::127.0.0.1), deprecated, which carries an IPv4 address
  ['64:ff9b::', 96], // NAT64, which reaches IPv4 addresses
  ['64:ff9b:1::', 48], // local-use NAT64 (RFC 8215), which reaches the IPv4 addresses of the LAN
  ['100::', 64], // discard
  ['2001::', 32], // Teredo, which tunnels to an IPv4 address
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4, which carries an IPv4 address
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['fec0::', 10], // site-local, deprecated, still private where used
  ['ff00::', 8], // multicast
]
for (const [network, prefix] of IPV4_RANGES) {
  blocked.addSubnet(network, prefix, 'ipv4')
}
for (const [network, prefix] of IPV6_RANGES) {
  blocked.addSubnet(network, prefix, 'ipv6')
}

const isBlocked = (address: string): boolean => {
  const family = isIP(address)
  if (family === 4) return blocked.check(address, 'ipv4')
  if (family === 6) return blocked.check(address, 'ipv6')
  // not an address at all: nothing to post to
  return true
}

// The addresses of the host when every one of them is public, as a request could reach any of them; rejects with
// NotPublicAddressError otherwise, or with the lookup's error when the host doesn't resolve.
const resolvePublic = async (
  host: string,
  lookup: LookupAll,
): Promise<readonly { address: string; family: number }[]> => {
  // URL keeps the brackets of an IPv6 host
  const bare = host.replace(/^\[(.*)\]$/, '$1')
  const addresses = await lookup(bare, { all: true })
  if (
    !addresses.length ||
    addresses.some(({ address }) => isBlocked(address))
  ) {
    throw new NotPublicAddressError(host)
  }
  return addresses
}

// Resolves when every address the host resolves to is public; rejects with NotPublicAddressError otherwise, or with
// the lookup's error when the host doesn't resolve.
export default async function assertPublicAddress(
  host: string,
  lookup: LookupAll = dns.lookup,
): Promise<void> {
  await resolvePublic(host, lookup)
}

// The family a socket asks for, 0 for either
const familyNumber = (family: number | 'IPv4' | 'IPv6' | undefined): number => {
  if (family === 'IPv4') return 4
  if (family === 'IPv6') return 6
  return family ?? 0
}

// The lookup of the sockets that post a webhook. A check before the request alone would let the name resolve anew
// when the request connects, and a host with a short TTL could answer a private address then (DNS rebinding), so
// the socket connects only to an address this lookup has checked. Node skips the lookup for an IP literal, which
// the check before the request covers.
export const createPublicLookup =
  (lookup: LookupAll = dns.lookup): LookupFunction =>
  (hostname, options, callback) => {
    resolvePublic(hostname, lookup).then(
      (addresses) => {
        const wanted = familyNumber(options.family)
        const ofFamily = addresses.filter(
          ({ family }) => wanted === 0 || family === wanted,
        )
        const first = ofFamily.at(0)
        if (first === undefined) {
          callback(new Error(`${hostname} has no IPv${wanted} address`), '')
          return
        }
        if (options.all) {
          callback(null, [...ofFamily])
          return
        }
        callback(null, first.address, first.family)
      },
      (error: unknown) => {
        callback(ensureError(error), '')
      },
    )
  }
