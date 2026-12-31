// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import renderComponent from '~~/tests/utils/renderComponent'
import markdownFactory from '~/utils/markdownFactory'
import FaqAccordion from './FaqAccordion.vue'

const render = markdownFactory('http://api.test')
const faq = render(
  '# FAQ\n\nAsk us\n\n## Can I bring food?\nYes\n\n## Is there wifi?\nNo',
)

const renderAccordion = (
  props: InstanceType<typeof FaqAccordion>['$props'] = { html: faq },
) => {
  return renderComponent(FaqAccordion, { props })
}

const questionButton = (name: string) => {
  return screen.getByRole('button', { name })
}

describe('FaqAccordion', () => {
  it('should show the intro and the questions, the answers closed', () => {
    renderAccordion()

    expect(screen.getByTestId('markdown-view')).toHaveTextContent('FAQ Ask us')
    expect(
      screen.getByRole('heading', { level: 2, name: 'Can I bring food?' }),
    ).toHaveAttribute('id', 'can-i-bring-food-')
    expect(questionButton('Can I bring food?')).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.queryByText('Yes')).not.toBeInTheDocument()
  })

  it('should leave out a first heading that repeats the title', () => {
    renderAccordion({ html: faq, title: 'FAQ' })

    expect(screen.getByTestId('markdown-view')).toHaveTextContent(/^Ask us$/)
  })

  it('should open every answer when asked to', () => {
    renderAccordion({ html: faq, openAll: true })

    expect(questionButton('Can I bring food?')).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(questionButton('Is there wifi?')).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('should open a question that is added later when every answer is open', async () => {
    const view = renderAccordion({ html: faq, openAll: true })

    await view.rerender({
      html: render(`## Can I bring food?\nYes\n\n## Can I sleep here?\nSure`),
    })

    expect(questionButton('Can I sleep here?')).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('should keep a question closed that an admin closed', async () => {
    const view = renderAccordion({ html: faq, openAll: true })
    questionButton('Is there wifi?').click()
    await view.rerender({ html: `${faq}<p>More</p>` })

    expect(questionButton('Is there wifi?')).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('should open the question the link points to', async () => {
    useRoute().hash = '#is-there-wifi-'

    renderAccordion()
    await flushPromises()

    expect(questionButton('Is there wifi?')).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  // A suggestion of the help desk links to a question while the FAQ is already open.
  it('should open the question when the link changes on the open page', async () => {
    renderAccordion()

    useRoute().hash = '#is-there-wifi-'
    await flushPromises()

    expect(questionButton('Is there wifi?')).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(questionButton('Can I bring food?')).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })
})
