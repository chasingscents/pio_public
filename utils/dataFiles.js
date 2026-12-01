import { dataFileSchema, normaliseDataHeader } from './dataFileSchemas.js'

export const DATA_FILE_ACCEPT = '.json,.csv,.xlsx,application/json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export const DATA_FILE_FORMATS = [{ title: 'JSON (.json)', value: 'json' }, { title: 'CSV (.csv)', value: 'csv' }, { title: 'Excel (.xlsx)', value: 'xlsx' }]
const MAX_BYTES = 20 * 1024 * 1024
const MAX_ROWS = 100000
const unsafeKeys = new Set(['__proto__', 'constructor', 'prototype'])
const own = (object, key, value) => Object.defineProperty(object, key, { value, enumerable: true, writable: true, configurable: true })

/** CSV quoting is handled before cells are mapped, so commas/newlines inside cells survive. */
export function parseDataCsv(text) {
  text = String(text).replace(/^\uFEFF/, '')
  const first = text.split(/\r?\n/).find(line => line.trim()) || ''
  const count = delimiter => { let quoted = false, n = 0; for (let i = 0; i < first.length; i++) { if (first[i] === '"') { if (quoted && first[i + 1] === '"') i++; else quoted = !quoted } else if (!quoted && first[i] === delimiter) n++ } return n }
  const delimiter = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0]
  const rows = []; let row = [], cell = '', quoted = false, closed = false
  const pushCell = () => { row.push(cell); cell = ''; closed = false }
  const pushRow = () => { pushCell(); rows.push(row); row = []; if (rows.length > MAX_ROWS + 1) throw new Error('This file exceeds 100,000 data rows.') }
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else { quoted = false; closed = true } }
      else cell += char
    } else if (char === delimiter) pushCell()
    else if (char === '\n' || char === '\r') { if (char === '\r' && text[i + 1] === '\n') i++; pushRow() }
    else if (char === '"' && !cell && !closed) quoted = true
    else { if (closed && char.trim()) throw new Error(`Unexpected text after a quoted cell near row ${rows.length + 1}.`); if (!closed) cell += char }
  }
  if (quoted) throw new Error('A quoted CSV cell is not closed.')
  if (cell || row.length || closed) pushRow()
  return rows
}

function cellValue(value, type, row, key) {
  const fail = message => { throw new Error(`Row ${row}, ${key}: ${message}`) }
  if (value instanceof Date) fail('this cell is an Excel date. Format it as text and enter the intended value.')
  if (typeof value !== 'string') {
    if (type === 'text') return String(value)
    if (type === 'boolean' && typeof value !== 'boolean') { if (value === 1 || value === 0) return value === 1; fail('use true/false, Y/N or 1/0.') }
    if (type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) fail('enter a finite number.')
    if (type === 'list' || type === 'json') fail('use a JSON array or the documented list format.')
    return value
  }
  const trimmed = value.trim()
  // Quoted JSON strings protect empty/numeric-looking text and formula-like text on export.
  if (trimmed.startsWith('"')) {
    let parsed
    try { parsed = JSON.parse(trimmed) } catch { /* Ordinary text is allowed below. */ }
    if (typeof parsed === 'string') {
      if (type === 'number' || type === 'boolean' || type === 'json') return cellValue(parsed, type, row, key)
      if (type === 'list') return [parsed]
      return parsed
    }
  }
  if (trimmed === 'null') return null
  if (type === 'text') return value
  if (type === 'number') {
    if (trimmed.includes(',') && !/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(trimmed)) fail('use a decimal point, for example 12.34.')
    const number = Number(trimmed.replace(/,/g, '')); if (!trimmed || !Number.isFinite(number)) fail('enter a finite number.'); return number
  }
  if (type === 'boolean') {
    if (/^(true|yes|y|1)$/i.test(trimmed)) return true
    if (/^(false|no|n|0)$/i.test(trimmed)) return false
    fail('use true/false, Y/N or 1/0.')
  }
  if (type === 'list') {
    if (trimmed.startsWith('[')) { try { const list = JSON.parse(trimmed); if (Array.isArray(list) && list.every(item => typeof item === 'string')) return list } catch { /* Show a field-specific error. */ } fail('use an array of text values.') }
    return trimmed.split(/[;|\n]/).map(item => item.trim()).filter(Boolean)
  }
  if (type === 'json') { try { const result = JSON.parse(trimmed); if (Array.isArray(result)) return result } catch { /* Show a field-specific error. */ } fail('enter a JSON array in this cell.') }
  if (/^[\[{]/.test(trimmed) || /^(true|false|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?)$/i.test(trimmed)) {
    try { const result = JSON.parse(trimmed); if (typeof result === 'number' && !Number.isFinite(result)) fail('enter a finite number.'); return result } catch (error) { if (error.message.startsWith('Row ')) throw error }
  }
  return value
}

export function dataRowsToJson(rows, schemaKey) {
  const schema = dataFileSchema(schemaKey)
  if (!schema) throw new Error('This upload does not define a spreadsheet format.')
  if (!Array.isArray(rows)) throw new Error('The worksheet could not be read.')
  const headerIndex = rows.findIndex(row => Array.isArray(row) && row.some(cell => cell != null && String(cell).trim()))
  if (headerIndex < 0) throw new Error('This file is empty.')
  if (rows.length - headerIndex > MAX_ROWS + 1) throw new Error('This file exceeds 100,000 data rows.')
  const fields = new Map(schema.fields.map(field => [normaliseDataHeader(field.key), field])), aliases = new Map()
  for (const field of schema.fields) for (const alias of field.aliases) {
    const key = normaliseDataHeader(alias)
    if (!aliases.has(key)) aliases.set(key, new Set())
    aliases.get(key).add(field)
  }
  for (const [key, matches] of aliases) if (!fields.has(key) && matches.size === 1) fields.set(key, [...matches][0])
  const seen = new Set(), headers = rows[headerIndex].map((raw, column) => {
    const name = String(raw ?? '').trim(), normal = normaliseDataHeader(name)
    if (!fields.has(normal) && aliases.get(normal)?.size > 1) throw new Error(`Ambiguous header: ${name}. Use ${[...aliases.get(normal)].map(field => field.key).join(' or ')}.`)
    if (!normal) { if (rows.slice(headerIndex + 1).some(row => row?.[column] != null && String(row[column]).trim())) throw new Error(`Column ${column + 1} contains data but has no header.`); return null }
    const field = fields.get(normal) || { key: name, type: 'any' }
    const identity = normaliseDataHeader(field.key)
    if (unsafeKeys.has(field.key)) throw new Error(`Unsupported header: ${name}.`)
    if (seen.has(identity)) throw new Error(`Duplicate header: ${name}. Keep only one column for ${field.key}.`)
    seen.add(identity); return field
  })
  for (const alternatives of schema.required) if (!alternatives.some(key => headers.some(field => field?.key === key))) throw new Error(`Missing required header: ${alternatives.join(' or ')}.`)
  if (schema.single && !headers.some(field => schema.fields.some(known => known.key === field?.key))) throw new Error('No recognised SDS headers were found.')
  const records = []
  for (let index = headerIndex + 1; index < rows.length; index++) {
    const row = rows[index]
    if (!Array.isArray(row) || !row.some(value => value != null && String(value).trim())) continue
    if (row.slice(headers.length).some(value => value != null && String(value).trim())) throw new Error(`Row ${index + 1} contains values without column headers.`)
    const record = {}
    headers.forEach((field, column) => { const value = row[column]; if (field && value != null && (typeof value !== 'string' || value.trim())) own(record, field.key, cellValue(value, field.type, index + 1, field.key)) })
    for (const alternatives of schema.required) if (!alternatives.some(key => record[key] != null && (Array.isArray(record[key]) ? record[key].length > 0 || key === 'items' : String(record[key]).trim()))) throw new Error(`Row ${index + 1}: enter ${alternatives.join(' or ')}.`)
    for (const [key, value] of Object.entries(schema.defaults || {})) if (record[key] == null || record[key] === '') record[key] = value
    records.push(record)
  }
  if (!records.length) throw new Error('No data rows were found beneath the headers.')
  if (schema.single && records.length !== 1) throw new Error('SDS defaults require exactly one data row.')
  return schema.single ? records[0] : records
}

export async function readDataFile(file, schemaKey) {
  if (!file || !/\.(json|csv|xlsx)$/i.test(file.name || '')) throw new Error('Choose a JSON, CSV or Excel (.xlsx) file.')
  if (!file.size || file.size > MAX_BYTES) throw new Error('Choose a non-empty file up to 20 MB.')
  if (/\.json$/i.test(file.name)) return JSON.parse((await file.text()).replace(/^\uFEFF/, ''))
  if (/\.csv$/i.test(file.name)) return dataRowsToJson(parseDataCsv(await file.text()), schemaKey)
  const excel = await import('read-excel-file/browser')
  const rows = excel.readSheet ? await excel.readSheet(file, 1, { trim: false }) : await excel.default(file, { sheet: 1, trim: false })
  return dataRowsToJson(rows, schemaKey)
}

function exportCell(value) {
  if (value === undefined) return ''
  if (value === null || typeof value === 'object' || typeof value === 'boolean') return JSON.stringify(value)
  if (typeof value === 'number') { if (!Number.isFinite(value)) throw new Error('A value is not a finite number.'); return value }
  const text = String(value)
  return !text || text !== text.trim() || /^[\s'"=+@\-\[{]/.test(text) || /^(true|false|null|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)$/i.test(text) ? JSON.stringify(text) : text
}

export function dataJsonToRows(data, schemaKey) {
  const schema = dataFileSchema(schemaKey), records = Array.isArray(data) ? data : data && typeof data === 'object' ? [data] : []
  if (records.some(record => !record || typeof record !== 'object' || Array.isArray(record))) throw new Error('Expected records with named fields.')
  const keys = new Set(records.flatMap(record => Object.keys(record)))
  const preferred = schema?.fields.map(field => field.key) || []
  const headers = [...preferred.filter(key => keys.has(key)), ...[...keys].filter(key => !preferred.includes(key))]
  if (!headers.length) headers.push(...(schema?.fields.map(field => field.key) || ['name']))
  return [headers, ...records.map(record => headers.map(key => exportCell(Object.hasOwn(record, key) ? record[key] : undefined)))]
}

export function dataCsv(data, schemaKey) {
  return '\uFEFF' + dataJsonToRows(data, schemaKey).map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(',')).join('\r\n') + '\r\n'
}

export async function dataFileBlob(data, format, schemaKey) {
  if (format === 'json') return new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' })
  if (format === 'csv') return new Blob([dataCsv(data, schemaKey)], { type: 'text/csv;charset=utf-8' })
  if (format === 'xlsx') {
    const { xlsxDataFile } = await import('./xlsxDataFile.js')
    return new Blob([await xlsxDataFile(dataJsonToRows(data, schemaKey))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  }
  throw new Error('Choose JSON, CSV or Excel.')
}

export function dataDownloadFilename(name, format) {
  const base = String(name || 'data').trim().replace(/\.(json|csv|xlsx)$/i, '').replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_') || 'data'
  return base + '.' + format
}

export async function downloadDataFile(data, format, name, schemaKey) {
  const blob = await dataFileBlob(data, format, schemaKey), filename = dataDownloadFilename(name, format)
  const url = URL.createObjectURL(blob), link = document.createElement('a')
  try { link.href = url; link.download = filename; document.body.appendChild(link); link.click() }
  finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000) }
  return filename
}
