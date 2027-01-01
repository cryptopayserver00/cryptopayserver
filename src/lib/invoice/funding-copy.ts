import copy from './funding-copy.json'

type Message = keyof typeof copy.en
type CopyValues = Partial<Record<'network' | 'native' | 'source' | 'amount', string>>

// Keep the funding-specific copy isolated from the checkout's larger translation
// bundles; follow the current i18next language and fall back to English.
export function fundingText(language: string | undefined, message: Message, values: CopyValues = {}) {
  const locale = language?.toLowerCase().split('-')[0] as keyof typeof copy
  const bundle = Object.prototype.hasOwnProperty.call(copy, locale) ? copy[locale] : copy.en
  return bundle[message].replace(/\{\{(network|native|source|amount)\}\}/g,
    (_, key: keyof CopyValues) => values[key] ?? '')
}
