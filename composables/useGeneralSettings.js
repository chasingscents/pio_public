import { computed } from 'vue'
import { useCookie, useNuxtApp, useRequestFetch, useState } from '#app'
import { GENERAL_SETTINGS_COOKIE, normaliseGeneralSettings, parseGeneralSettings } from '~/utils/generalSettings.js'
import { currencySymbol } from '~/utils/internationalOptions.js'
import { convertAudAmount, reportingExchangeRate } from '~/utils/reportingCurrency.js'

export function useGeneralSettings() {
  const app = useNuxtApp(), request = useRequestFetch()
  const cookie = useCookie(GENERAL_SETTINGS_COOKIE, { default: () => null, maxAge: 31536000, sameSite: 'lax', watch: 'shallow' })
  const generalSettings = useState('ingredientOrganiser.generalSettings', () => normaliseGeneralSettings(cookie.value?.settings))
  const loaded = useState('ingredientOrganiser.generalSettings.loaded', () => false)
  const loading = useState('ingredientOrganiser.generalSettings.loading', () => false)
  const loadError = useState('ingredientOrganiser.generalSettings.error', () => '')
  const browserOnly = useState('ingredientOrganiser.generalSettings.browserOnly', () => cookie.value?.browserOnly === true)
  const hideAustralianRegulatoryData = computed(() => generalSettings.value.hideAustralianRegulatoryData)
  const appCurrency = computed(() => generalSettings.value.currency)
  const appCurrencySymbol = computed(() => currencySymbol(appCurrency.value))
  const reportingRate = computed(() => reportingExchangeRate(generalSettings.value))
  const reportingRateReady = computed(() => reportingRate.value !== null)
  const reportAmount = (value, places) => convertAudAmount(value, reportingRate.value, places)
  const reportMoney = (value, options = {}) => {
    const converted = reportAmount(value)
    return converted === null ? '-' : new Intl.NumberFormat('en-AU', { style: 'currency', currency: appCurrency.value, currencyDisplay: 'narrowSymbol', ...options }).format(converted)
  }
  const reportNumber = (value, places = 2) => {
    const converted = reportAmount(value)
    return converted === null ? '-' : new Intl.NumberFormat('en-AU', { minimumFractionDigits: places, maximumFractionDigits: places }).format(converted)
  }
  const availableInBrowser = error => [404, 405, 501].includes(error?.statusCode || error?.status || error?.response?.status)
  const readonlyServer = error => ['EROFS', 'EACCES', 'EPERM'].includes(error?.data?.data?.code)

  async function loadGeneralSettings(force = false) {
    if (loaded.value && !force) return generalSettings.value
    if (app._generalSettingsRequest) return app._generalSettingsRequest
    loading.value = true
    app._generalSettingsRequest = (async () => {
      try {
        if (browserOnly.value && cookie.value?.settings && !force) generalSettings.value = parseGeneralSettings(cookie.value.settings)
        else {
          const value = await request('/api/general-settings')
          if (typeof value === 'string' && /^\s*(?:<!doctype|<html)/i.test(value)) browserOnly.value = true
          else { generalSettings.value = parseGeneralSettings(value); browserOnly.value = false }
        }
        loaded.value = true; loadError.value = ''
      } catch (error) {
        if (availableInBrowser(error)) { loaded.value = true; browserOnly.value = true; loadError.value = '' }
        else loadError.value = 'General settings could not be loaded. Retry before saving changes.'
      }
      return generalSettings.value
    })().finally(() => { loading.value = false; app._generalSettingsRequest = null })
    return app._generalSettingsRequest
  }
  async function saveGeneralSettings(value) {
    await loadGeneralSettings()
    if (loadError.value) throw new Error(loadError.value)
    const next = parseGeneralSettings(value)
    let local = browserOnly.value, saved = next
    if (!local) {
      try {
        const result = await request('/api/general-settings', { method: 'PUT', body: next })
        if (result?.ok !== true) throw new Error('The server did not confirm the General settings save.')
        saved = parseGeneralSettings(result.settings)
      } catch (error) { if (!availableInBrowser(error) && !readonlyServer(error)) throw error; local = true }
    }
    cookie.value = { settings: saved, browserOnly: local }
    generalSettings.value = saved; browserOnly.value = local; loaded.value = true; loadError.value = ''
    return saved
  }
  return { generalSettings, loaded, loading, loadError, browserOnly, appCurrency, appCurrencySymbol, reportingRate, reportingRateReady, reportAmount, reportMoney, reportNumber, hideAustralianRegulatoryData, loadGeneralSettings, saveGeneralSettings }
}
