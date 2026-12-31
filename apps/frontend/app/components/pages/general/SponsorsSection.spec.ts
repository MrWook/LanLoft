// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import type { SponsorEntry } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import SponsorsSection from './SponsorsSection.vue'

vi.mock('~/composables/utils/useApiCall')

const sponsor = (overrides: Partial<SponsorEntry>): SponsorEntry => ({
  id: 1,
  name: 'ACME',
  link: null,
  logoUrl: null,
  ...overrides,
})

const mockSponsors = (sponsors: SponsorEntry[]) => {
  vi.mocked(useApiCall).mockResolvedValue({ sponsors })
}

describe('sponsors section', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('should not render without sponsors', async () => {
    mockSponsors([])

    await renderAsyncComponent(SponsorsSection)

    expect(screen.queryByTestId('sponsors-section')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })

  it('should show the name as text for a sponsor without a logo', async () => {
    mockSponsors([sponsor({ name: 'ACME' })])

    await renderAsyncComponent(SponsorsSection)

    expect(screen.getByText('ACME')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('should show the logo with the public url in front', async () => {
    mockSponsors([sponsor({ logoUrl: '/files/acme.png' })])

    await renderAsyncComponent(SponsorsSection)

    expect(screen.getByRole('img', { name: 'ACME' })).toHaveAttribute(
      'src',
      'http://localhost:3000/public/files/acme.png',
    )
  })

  it('should link a sponsor through the counter', async () => {
    mockSponsors([
      sponsor({ id: 7, name: 'ACME', link: 'https://acme.example' }),
    ])

    await renderAsyncComponent(SponsorsSection)

    expect(screen.getByRole('link', { name: 'ACME' })).toHaveAttribute(
      'href',
      'http://localhost:3000/api/general/sponsors/7/go',
    )
  })

  it('should render a sponsor without a link unlinked', async () => {
    mockSponsors([sponsor({ id: 7, name: 'ACME', link: null })])

    await renderAsyncComponent(SponsorsSection)

    expect(screen.getByText('ACME')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('should make a sponsor with a link a link that opens in a new tab', async () => {
    mockSponsors([
      sponsor({ id: 1, name: 'ACME', link: 'https://acme.example' }),
      sponsor({ id: 2, name: 'Other', link: null }),
    ])

    await renderAsyncComponent(SponsorsSection)

    const link = screen.getByRole('link', { name: 'ACME' })
    expect(link).toHaveAttribute(
      'href',
      'http://localhost:3000/api/general/sponsors/1/go',
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener')
    expect(screen.getAllByTestId('sponsor-entry')).toHaveLength(2)
  })
})
