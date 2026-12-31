import { expect, test } from '@playwright/test'
import { apiUrl } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { required } from '../../support/required'

interface RuleEntry {
  text: string
}

interface GameInformationEntry {
  name: string
}

// The home page shows the first entries of several pages, see pages/index.vue
const previewedRules = 3
const previewedGames = 4

test('the home page previews the first rules and links to all of them', async ({
  page,
  request,
}) => {
  const response = await request.get(apiUrl('/general/rules'), {
    params: { language: 'de' },
  })
  const rules = (await response.json()) as RuleEntry[]
  test.skip(
    rules.length <= previewedRules,
    'the environment has too few rules for a preview',
  )
  const content = page.getByTestId('layout-content')
  const firstHiddenRule = rules[previewedRules].text

  await page.goto('/')
  await waitForHydration(page)

  for (const rule of rules.slice(0, previewedRules)) {
    await expect(content.getByText(rule.text, { exact: true })).toBeVisible()
  }
  await expect(content.getByText(firstHiddenRule, { exact: true })).toBeHidden()

  await page
    .getByTestId('home-rules')
    .getByRole('link', { name: de.showMore })
    .click()

  await expect(page).toHaveURL('/general/rules')
  await expect(
    content.getByText(firstHiddenRule, { exact: true }),
  ).toBeVisible()
})

test('the home page previews the first game information entries and links to all of them', async ({
  page,
  request,
}) => {
  const response = await request.get(apiUrl('/gaming/game-information'), {
    params: { language: 'de' },
  })
  const games = (await response.json()) as GameInformationEntry[]
  test.skip(
    games.length <= previewedGames,
    'the environment has too few game information entries for a preview',
  )
  const preview = page.getByTestId('home-gameInformation')
  const firstHiddenGame = games[previewedGames].name

  await page.goto('/')
  await waitForHydration(page)

  for (const game of games.slice(0, previewedGames)) {
    await expect(preview.getByText(game.name, { exact: true })).toBeVisible()
  }
  await expect(preview.getByText(firstHiddenGame, { exact: true })).toBeHidden()

  await preview.getByRole('link', { name: de.showMore }).click()

  await expect(page).toHaveURL('/gaming/gameInformation')
  await expect(
    page
      .getByTestId('layout-content')
      .getByText(firstHiddenGame, { exact: true }),
  ).toBeVisible()
})

test('the home page lists the FAQ questions and links to their answers', async ({
  page,
}) => {
  await page.goto('/')
  await waitForHydration(page)
  const preview = page.getByTestId('home-faq')
  const question = preview.getByTestId('faq-question').first()
  const questionText = required(
    await question.textContent(),
    'the question text',
  ).trim()
  // only the questions, the answers are on the FAQ page
  await expect(preview.getByTestId('markdown-view')).toBeHidden()

  await question.click()

  await expect(page).toHaveURL(/\/general\/faq#.+/)
  await expect(
    page.getByRole('heading', { name: questionText, exact: true }),
  ).toBeInViewport()
})

test('the page declares its language for screen readers and translators', async ({
  page,
}) => {
  await page.goto('/')

  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
})
