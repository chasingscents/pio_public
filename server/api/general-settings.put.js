import { saveGeneralSettings } from '~~/server/utils/generalSettingsStore.js'

export default defineEventHandler(async event => ({ ok: true, settings: await saveGeneralSettings(await readBody(event)) }))
