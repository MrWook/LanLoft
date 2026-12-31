import { describe, expect, it, vi } from 'vitest'
import type { LookupAddress, LookupOptions } from 'node:dns'
import assertPublicAddress, {
  createPublicLookup,
  NotPublicAddressError,
  type LookupAll,
} from './assertPublicAddress'

const resolvingTo =
  (...addresses: readonly string[]): LookupAll =>
  async () =>
    addresses.map((address) => ({
      address,
      family: address.includes(':') ? 6 : 4,
    }))

describe('assertPublicAddress', () => {
  it('refuses a host that resolves to a private address', async () => {
    for (const address of [
      '10.1.2.3',
      '172.16.0.9',
      '192.168.1.20',
      'fd12::1',
    ]) {
      await expect(
        assertPublicAddress('hooks.example.com', resolvingTo(address)),
      ).rejects.toThrow(NotPublicAddressError)
    }
    // one private address among public ones is enough, the request could reach any of them
    await expect(
      assertPublicAddress(
        'hooks.example.com',
        resolvingTo('162.159.128.233', '10.0.0.5'),
      ),
    ).rejects.toThrow(NotPublicAddressError)
  })

  it('refuses loopback and link-local', async () => {
    for (const address of [
      '127.0.0.1',
      '::1',
      '169.254.169.254',
      'fe80::1',
      '100.64.0.1',
      '0.0.0.0',
      '::',
      '224.0.0.1',
      'ff02::1',
    ]) {
      await expect(
        assertPublicAddress('hooks.example.com', resolvingTo(address)),
      ).rejects.toThrow(NotPublicAddressError)
    }
  })

  it('refuses an IPv4-mapped private IPv6', async () => {
    for (const address of [
      '::ffff:10.0.0.1',
      '::ffff:127.0.0.1',
      '::ffff:a9fe:a9fe',
    ]) {
      await expect(
        assertPublicAddress('hooks.example.com', resolvingTo(address)),
      ).rejects.toThrow(NotPublicAddressError)
    }
  })

  it('refuses the IPv6 ranges that carry an IPv4 address, and site-local', async () => {
    for (const address of [
      // IPv4-compatible
      '::127.0.0.1',
      '::a00:1',
      // 6to4 of 127.0.0.1
      '2002:7f00:1::1',
      // NAT64 of 10.0.0.1, the well-known and the local-use prefix
      '64:ff9b::a00:1',
      '64:ff9b:1::a00:1',
      '64:ff9b:1:ffff::1',
      // the 6to4 relay anycast
      '192.88.99.1',
      // Teredo
      '2001:0:4136:e378:8000:63bf:3fff:fdd2',
      // site-local
      'fec0::1',
      'feff::1',
    ]) {
      await expect(
        assertPublicAddress('hooks.example.com', resolvingTo(address)),
      ).rejects.toThrow(NotPublicAddressError)
    }
    // the neighbours of these ranges stay public
    await expect(
      assertPublicAddress(
        'hooks.example.com',
        resolvingTo(
          '2001:4860:4860::8888',
          '2003::1',
          '64:ff9b:2::1',
          '192.88.100.1',
        ),
      ),
    ).resolves.toBeUndefined()
  })

  it('accepts a public address', async () => {
    const lookup = vi.fn(resolvingTo('162.159.128.233', '2606:4700::6810:1'))

    await expect(
      assertPublicAddress('discord.com', lookup),
    ).resolves.toBeUndefined()
    expect(lookup).toHaveBeenCalledExactlyOnceWith('discord.com', {
      all: true,
    })
  })

  it('resolves the host of an IPv6 URL without its brackets', async () => {
    const lookup = vi.fn(resolvingTo('::1'))

    await expect(assertPublicAddress('[::1]', lookup)).rejects.toThrow(
      NotPublicAddressError,
    )
    expect(lookup).toHaveBeenCalledWith('::1', { all: true })
  })
})

// The lookup as a socket calls it, with what its callback got
const lookUp = async (
  lookup: LookupAll,
  options: LookupOptions,
): Promise<{
  error: Error | null
  address: string | LookupAddress[]
  family?: number
}> =>
  await new Promise((resolve) => {
    createPublicLookup(lookup)(
      'hooks.example.com',
      options,
      (error, address, family) => {
        resolve({ error, address, family })
      },
    )
  })

describe('createPublicLookup', () => {
  it('hands the socket a public address', async () => {
    expect(
      await lookUp(resolvingTo('162.159.128.233', '2606:4700::1'), {}),
    ).toEqual({ error: null, address: '162.159.128.233', family: 4 })
    expect(
      await lookUp(resolvingTo('162.159.128.233', '2606:4700::1'), {
        family: 6,
      }),
    ).toEqual({ error: null, address: '2606:4700::1', family: 6 })
    expect(
      await lookUp(resolvingTo('162.159.128.233', '2606:4700::1'), {
        all: true,
      }),
    ).toEqual(
      expect.objectContaining({
        error: null,
        address: [
          { address: '162.159.128.233', family: 4 },
          { address: '2606:4700::1', family: 6 },
        ],
      }) as unknown,
    )
  })

  it('refuses a private address the name resolves to when the socket connects', async () => {
    const { error } = await lookUp(
      resolvingTo('162.159.128.233', '127.0.0.1'),
      {},
    )

    expect(error).toBeInstanceOf(NotPublicAddressError)
  })

  it('answers an error when the name has no address of the family asked for', async () => {
    const { error } = await lookUp(resolvingTo('162.159.128.233'), {
      family: 'IPv6',
    })

    expect(error?.message).toBe('hooks.example.com has no IPv6 address')
  })

  it('passes on the error of a name that does not resolve', async () => {
    const notFound = new Error('getaddrinfo ENOTFOUND hooks.example.com')
    const { error } = await lookUp(async () => {
      throw notFound
    }, {})

    expect(error).toBe(notFound)
  })
})
