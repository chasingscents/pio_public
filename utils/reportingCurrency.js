export function reportingExchangeRate(settings) {
  if (!settings?.currency || settings.currency === 'AUD') return 1
  const value = settings.audExchangeRates?.[settings.currency]
  return value !== '' && Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null
}
export function convertAudAmount(value, rate, places) {
  if (value === '' || value == null || rate == null || !Number.isFinite(Number(value))) return null
  const converted = Number(value) * rate
  if (!Number.isFinite(converted)) return null
  if (Number.isInteger(places) && places >= 0 && places <= 12) {
    const rounded = Math.sign(converted) * Math.round((Math.abs(converted) + Number.EPSILON) * 10 ** places) / 10 ** places
    return Number.isFinite(rounded) ? rounded : null
  }
  return converted
}
