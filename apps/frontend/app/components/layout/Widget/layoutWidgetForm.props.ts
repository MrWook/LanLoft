/* istanbul ignore file */
export interface LayoutWidgetFormProps {
  title?: string
  btnPrimaryText?: string
  // e.g. error for a button that deletes
  btnPrimaryColor?: string
  // Without it the button takes the text variant VCardActions gives its buttons. Flat for the one action of a page's
  // form, which should stand out more than a dialog's text buttons.
  btnPrimaryVariant?:
    'flat' | 'elevated' | 'tonal' | 'outlined' | 'text' | 'plain'
  // e.g. while the form holds nothing to save
  isPrimaryDisabled?: boolean
  btnSecondaryText?: string
  btnPrimaryShow?: boolean
  btnSecondaryShow?: boolean
  isLoading?: boolean
  enableContentActions?: boolean
  // false when the page around the form already names it, e.g. by its tab
  enableHeader?: boolean
}
