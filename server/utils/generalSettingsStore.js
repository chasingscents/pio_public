import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { DEFAULT_GENERAL_SETTINGS, parseGeneralSettings } from '~~/utils/generalSettings.js'

let pending = Promise.resolve()
const filename = () => join(process.cwd(), 'assets', 'data', 'generalSettings.json')
const fileError = error => createError({ statusCode: 500, statusMessage: 'General settings could not be saved', data: { code: error.code || 'INVALID_GENERAL_SETTINGS', message: 'General settings could not be read or saved. Existing data has been retained.' } })
async function retry(operation) {
  for (let attempt = 0; ; attempt++) {
    try { return await operation() }
    catch (error) {
      if (!['EBUSY', 'EPERM', 'EACCES', 'ETXTBSY'].includes(error.code) || attempt >= 4) throw error
      await new Promise(resolve => setTimeout(resolve, 40 * 2 ** attempt))
    }
  }
}
async function readSettingsFile() {
  try {
    const current = JSON.parse((await retry(() => readFile(filename(), 'utf8'))).replace(/^\uFEFF/, ''))
    return { ...current, ...parseGeneralSettings(current) }
  } catch (error) {
    if (error.code === 'ENOENT') return { ...DEFAULT_GENERAL_SETTINGS }
    throw fileError(error)
  }
}
export async function readGeneralSettings() {
  return parseGeneralSettings(await readSettingsFile())
}
export function saveGeneralSettings(value) {
  const operation = pending.then(async () => {
    let next
    try { next = parseGeneralSettings(value) }
    catch (error) { throw createError({ statusCode: 400, statusMessage: error.message, data: { code: 'VALIDATION', message: error.message } }) }
    const current = await readSettingsFile(), file = filename()
    const temporary = join(dirname(file), `.generalSettings-${randomUUID()}.tmp`)
    try {
      await mkdir(dirname(file), { recursive: true })
      const previous = await stat(file).catch(error => { if (error.code === 'ENOENT') return null; throw error })
      await retry(() => writeFile(temporary, JSON.stringify({ ...current, ...next }, null, 2) + '\n', { encoding: 'utf8', mode: previous ? previous.mode & 0o777 : 0o600 }))
      await retry(() => rename(temporary, file))
    } catch (error) { throw fileError(error) }
    finally { await unlink(temporary).catch(() => {}) }
    return next
  })
  pending = operation.then(() => undefined, () => undefined)
  return operation
}
