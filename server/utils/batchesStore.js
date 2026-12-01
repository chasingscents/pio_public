import { readFile, writeFile, mkdir, rename, unlink, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { readPurchaseData } from '~~/server/utils/purchasesStore.js'
import { buildBatchInventory, buildBatchPreview, buildBatchUsage, batchUsageSignature, batchStockBalanceSignature, normaliseBatchStockBalances, createBatchRecord, mergeBatches, accordIdentity, validBatchNumber, normaliseBatchStockSettings, updateBatchStockSettings } from '~~/utils/batches.js'
import { validDecimal, validPurchaseDate } from '~~/utils/purchases.js'

let pendingBatch = Promise.resolve()
const retryable = new Set(['EBUSY', 'EPERM', 'EACCES', 'ETXTBSY'])
export function batchApiError(statusCode, message, code = 'BATCH_ERROR') {
  return createError({ statusCode, statusMessage: 'Batch data could not be saved', data: { code, message } })
}
async function retry(operation) {
  for (let attempt = 0; ; attempt++) {
    try { return await operation() }
    catch (error) { if (!retryable.has(error.code) || attempt >= 4) throw error; await new Promise(resolve => setTimeout(resolve, 40 * 2 ** attempt)) }
  }
}
async function readArray(name, optional = false) {
  if (!['batches', 'accords', 'ingredients', 'dilutants'].includes(name)) throw batchApiError(400, 'Unsupported batch data file.')
  try {
    const value = JSON.parse((await retry(() => readFile(join(process.cwd(), 'assets', 'data', `${name}.json`), 'utf8'))).replace(/^\uFEFF/, ''))
    if (!Array.isArray(value) || value.some(row => !row || (name === 'dilutants' && typeof row === 'string' ? false : typeof row !== 'object' || Array.isArray(row)))) throw new Error('Expected an array')
    if (name === 'dilutants') return value.map(row => typeof row === 'string' ? { code: row } : row)
    return name === 'batches' ? mergeBatches(value) : value
  } catch (error) {
    if (optional && error.code === 'ENOENT') return []
    throw batchApiError(500, `Could not read assets/data/${name}.json. Check that it is a readable JSON array.`, error.code || 'INVALID_JSON')
  }
}
async function readBatchSettings() {
  try {
    const settings = JSON.parse((await retry(() => readFile(join(process.cwd(), 'assets', 'data', 'batchSettings.json'), 'utf8'))).replace(/^\uFEFF/, ''))
    return { ...settings, ...normaliseBatchStockSettings(settings) }
  } catch (error) {
    if (error.code === 'ENOENT') return normaliseBatchStockSettings({})
    throw batchApiError(500, 'Could not read assets/data/batchSettings.json. Existing settings have been retained.', error.code || 'INVALID_JSON')
  }
}
async function writeBatchFile(name, value) {
  const file = join(process.cwd(), 'assets', 'data', `${name}.json`)
  const temporary = join(dirname(file), `.${name}-${randomUUID()}.tmp`)
  try {
    await retry(() => mkdir(dirname(file), { recursive: true }))
    const old = await stat(file).catch(error => { if (error.code === 'ENOENT') return null; throw error })
    await retry(() => writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { encoding: 'utf8', mode: old ? old.mode & 0o777 : 0o600 }))
    await retry(() => rename(temporary, file))
  } catch (error) {
    throw batchApiError(500, `Could not save assets/data/${name}.json (${error.code || 'FILE_ERROR'}). Existing data has been retained.`, error.code || 'FILE_ERROR')
  } finally { await unlink(temporary).catch(() => {}) }
}
export async function readBatchContext() {
  const [batches, accords, ingredients, orders, dilutants, settings] = await Promise.all([
    readArray('batches', true), readArray('accords', true), readArray('ingredients'), readPurchaseData('purchases'), readArray('dilutants', true), readBatchSettings()
  ])
  // Batch previews need stock identity and specification, rather than the full safety catalogue.
  return { ok: true, batches, accords, orders, dilutants, ...normaliseBatchStockSettings(settings), ingredients: ingredients.map(row => ({
    id: row.id ?? null, key: row.key ?? null, name: String(row.name || row.names?.[0] || ''), cas: row.cas ?? '',
    supplier: row.supplier ?? '', concentration: row.concentration ?? 100, solvent: row.solvent ?? ''
  })) }
}
export function logBatch(body) {
  const operation = pendingBatch.then(async () => {
    if (!body || typeof body !== 'object' || !/^[a-zA-Z0-9-]{8,80}$/.test(body.id || '') ||
      typeof body.accordId !== 'string' || !body.accordId.trim() || !validDecimal(body.amount, true) ||
      !validPurchaseDate(body.batchDate) || typeof body.previewSignature !== 'string' || !validBatchNumber(body.batchNumber) ||
      body.trackingStartDate != null && (typeof body.trackingStartDate !== 'string' || body.trackingStartDate && !validPurchaseDate(body.trackingStartDate)) ||
      body.stockRevision != null && (!Number.isSafeInteger(body.stockRevision) || body.stockRevision < 0) ||
      !body.selections || typeof body.selections !== 'object' || Array.isArray(body.selections) ||
      body.dilutants != null && (!Array.isArray(body.dilutants) || body.dilutants.length > 1000 || body.dilutants.some(row => !row || typeof row !== 'object'))) {
      throw batchApiError(400, 'Supply a valid accord, batch amount, batch date and batch reference.', 'VALIDATION')
    }
    const context = await readBatchContext()
    const previous = context.batches.find(batch => batch.id === body.id)
    if (previous) {
      const priorUsage = buildBatchUsage({ rows: previous.ingredients.map(row => ({ ...row, grams: row.requiredGrams ?? row.grams })) }, body.actualUsage)
      if (priorUsage.errors.length) throw batchApiError(400, priorUsage.errors.join(' '), 'VALIDATION')
      let balances
      try { balances = normaliseBatchStockBalances({ rows: previous.ingredients }, body.stockBalances) }
      catch (error) { throw batchApiError(400, error.message, error.code || 'VALIDATION') }
      if (previous.accordId !== body.accordId || previous.amountGrams !== Number(body.amount) || previous.batchDate !== body.batchDate || previous.signature !== body.previewSignature ||
        String(previous.batchNumber ?? '').trim() !== String(body.batchNumber ?? '').trim() || batchUsageSignature(previous.ingredients) !== priorUsage.signature || batchStockBalanceSignature(previous.stockCorrections) !== batchStockBalanceSignature(balances)) {
        throw batchApiError(409, 'This batch reference was already logged with different details. Close this form and open Log Batch to start another batch.', 'BATCH_REFERENCE_USED')
      }
      return { ok: true, batch: previous, batches: context.batches }
    }
    if (body.trackingStartDate != null && body.trackingStartDate !== context.trackingStartDate) throw batchApiError(409, 'The stock tracking start date changed. Refresh the preview before logging.', 'STALE_TRACKING')
    if (body.stockRevision != null && body.stockRevision !== context.stockRevision) throw batchApiError(409, 'Stock tracking settings changed. Refresh the preview before logging.', 'STALE_STOCK_SETTINGS')
    const accords = context.accords.filter(accord => accordIdentity(accord) === body.accordId)
    if (accords.length !== 1) throw batchApiError(400, 'The selected accord is missing or has a duplicate reference in accords.json.', 'ACCORD_MISSING')
    const preview = buildBatchPreview({ accord: accords[0], amount: body.amount, ingredients: context.ingredients, accords: context.accords,
      dilutants: body.dilutants ?? context.dilutants, selections: body.selections })
    if (preview.errors.length) throw batchApiError(400, preview.errors.join(' '), 'VALIDATION')
    const usage = buildBatchUsage(preview, body.actualUsage)
    if (usage.errors.length) throw batchApiError(400, usage.errors.join(' '), 'VALIDATION')
    if (preview.signature !== body.previewSignature) throw batchApiError(409, 'The accord or ingredient references changed. Refresh the preview and review the ingredients before logging.', 'STALE_PREVIEW')
    const inventory = buildBatchInventory(context.orders, context.batches, context.ingredients, { ...context, dilutants: body.dilutants ?? context.dilutants })
    let batch
    try { batch = createBatchRecord({ id: body.id, batchDate: body.batchDate, batchNumber: body.batchNumber, accord: accords[0], preview, inventory, actualUsage: body.actualUsage, stockBalances: body.stockBalances, trackingStartDate: context.trackingStartDate, stockRevision: context.stockRevision }) }
    catch (error) { throw batchApiError(error.code === 'STALE_STOCK_BALANCE' ? 409 : 400, error.message, error.code || 'VALIDATION') }
    const batches = [...context.batches, batch]
    await writeBatchFile('batches', batches)
    return { ok: true, batch, batches }
  })
  pendingBatch = operation.then(() => undefined, () => undefined)
  return operation
}

export function saveBatchTracking(body) {
  const operation = pendingBatch.then(async () => {
    const date = body?.trackingStartDate
    if (typeof date !== 'string' || date && !validPurchaseDate(date)) throw batchApiError(400, 'Enter a valid tracking start date as DD/MM/YYYY, or leave it blank.', 'VALIDATION')
    const current = await readBatchSettings()
    const updated = date !== current.trackingStartDate ? { ...current, trackingStartDate: date, stockRevision: current.stockRevision + 1 } : current
    if (updated !== current) await writeBatchFile('batchSettings', updated)
    return { ok: true, ...normaliseBatchStockSettings(updated) }
  })
  pendingBatch = operation.then(() => undefined, () => undefined)
  return operation
}

export function saveBatchStock(body) {
  const operation = pendingBatch.then(async () => {
    const context = await readBatchContext()
    const settings = await readBatchSettings()
    const inventory = buildBatchInventory(context.orders, context.batches, context.ingredients, { ...settings, accords: context.accords, dilutants: context.dilutants })
    let updated
    try { updated = updateBatchStockSettings(settings, inventory, body) }
    catch (error) { throw batchApiError(['STALE_STOCK_SETTINGS', 'STALE_STOCK_BALANCE', 'STOCK_REFERENCE_USED'].includes(error.code) ? 409 : 400, error.message, error.code || 'VALIDATION') }
    if (updated.stockRevision !== settings.stockRevision) await writeBatchFile('batchSettings', updated)
    return { ok: true, ...normaliseBatchStockSettings(updated) }
  })
  pendingBatch = operation.then(() => undefined, () => undefined)
  return operation
}
