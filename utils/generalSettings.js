import { APP_CURRENCIES, PRODUCTION_COUNTRIES, defaultCurrencyForCountry } from './internationalOptions.js'

export const GENERAL_SETTINGS_COOKIE = 'ingredientOrganiser.generalSettings.v1'
export const DEFAULT_GENERAL_SETTINGS = Object.freeze({ productionCountry: 'AU', currency: 'AUD', hideAustralianRegulatoryData: false })
const countries = new Set(PRODUCTION_COUNTRIES.map(country => country.code))
const currencies = new Set(APP_CURRENCIES.map(currency => currency.code))

export function normaliseGeneralSettings(value = {}) {
  const productionCountry = countries.has(value?.productionCountry) ? value.productionCountry : 'AU'
  return {
    productionCountry,
    currency: currencies.has(value?.currency) ? value.currency : defaultCurrencyForCountry(productionCountry),
    ...(value?.audExchangeRates && typeof value.audExchangeRates === 'object' && !Array.isArray(value.audExchangeRates) ? { audExchangeRates: Object.fromEntries(Object.entries(value.audExchangeRates).filter(([code, rate]) => currencies.has(code) && rate !== '' && Number.isFinite(Number(rate)) && Number(rate) > 0).map(([code, rate]) => [code, Number(rate)])) } : {}),
    hideAustralianRegulatoryData: typeof value?.hideAustralianRegulatoryData === 'boolean' ? value.hideAustralianRegulatoryData : productionCountry !== 'AU'
  }
}
export function parseGeneralSettings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('General settings must be an object.')
  if (!countries.has(value.productionCountry)) throw new Error('Choose a production country from the list.')
  if (!currencies.has(value.currency)) throw new Error('Choose a currency from the list.')
  if (typeof value.hideAustralianRegulatoryData !== 'boolean') throw new Error('Choose whether to hide Australian regulatory data.')
  if (value.audExchangeRates !== undefined && (!value.audExchangeRates || typeof value.audExchangeRates !== 'object' || Array.isArray(value.audExchangeRates) || Object.entries(value.audExchangeRates).some(([code, rate]) => !currencies.has(code) || rate !== '' && (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(rate).trim()) || !Number.isFinite(Number(rate)) || Number(rate) <= 0)))) throw new Error('Enter a reporting exchange rate greater than 0, or leave it blank.')
  return normaliseGeneralSettings(value)
}

// Shortcut values are distinct so repeating the same country does not create duplicate list keys.
export const PRODUCTION_COUNTRY_OPTIONS = [
  ...['AU', 'CN', 'US'].map(code => ({ title: PRODUCTION_COUNTRIES.find(country => country.code === code).name, value: `preferred:${code}` })),
  { title: '', value: 'country-separator', divider: true, props: { disabled: true } },
  ...PRODUCTION_COUNTRIES.map(country => ({ title: country.name, value: country.code }))
]
const currencyOption = (code, preferred = false) => {
  const currency = APP_CURRENCIES.find(currency => currency.code === code)
  return { title: `${currency.code} - ${currency.name} (${currency.symbol})`, value: preferred ? `preferred:${code}` : code }
}
export const CURRENCY_OPTIONS = [
  ...['AUD', 'CNY', 'USD'].map(code => currencyOption(code, true)),
  { title: '', value: 'currency-separator', divider: true, props: { disabled: true } },
  ...APP_CURRENCIES.map(currency => currencyOption(currency.code))
]
