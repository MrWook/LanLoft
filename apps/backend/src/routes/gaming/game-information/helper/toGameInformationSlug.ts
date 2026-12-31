import slugify from 'slugify'

// The length of the varchar(191) column gameInformation.slug
const SLUG_MAX_LENGTH = 191

// Lower case letters, digits and hyphens only, so the slug is a clean segment of the page url. It is cut to the column,
// since slugify spells some characters out ("&" becomes "and") and so can make the slug longer than the name. A name
// without a Latin letter or a digit gives an empty slug, which the routes refuse.
const toGameInformationSlug = (name: string) =>
  slugify(name, { lower: true, strict: true })
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/, '')

export default toGameInformationSlug
