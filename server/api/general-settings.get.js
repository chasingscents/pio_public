import { readGeneralSettings } from '~~/server/utils/generalSettingsStore.js'

export default defineEventHandler(() => readGeneralSettings())
