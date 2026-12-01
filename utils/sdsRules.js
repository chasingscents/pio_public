import { assessGhsMixture } from "@/utils/ghsMixtureRules.js"

// GHS 7 Annex 1 and section 1.4.10.5: label elements and precedence.
// AU disclosure: SWA SDS Code 3.3 / WHS Schedule 8; GHS 7 Table 1.5.1.
// https://www.safeworkaustralia.gov.au/sites/default/files/2023-06/model_code_of_practice_preparation_safety_data_sheets_for_hazardous_chemicals.pdf
const atomCodes = code => String(code || "").split("+").map(value => value.trim()).filter(Boolean).map(value => /^\d/.test(value) ? "H" + value : value)
const text = value => String(value ?? "").trim()
const finite = value => value == null || text(value) === "" || !Number.isFinite(Number(value)) ? null : Number(value)
const eps = 1e-8
const entry = (signal, icon, role = "other") => ({ signal, icons: icon ? Array.isArray(icon) ? icon : [icon] : [], role })

function labelForCode(code, categories) {
  const category = categories.length === 1 ? categories[0] : ""
  const differentiated = (danger, warning, icon) => danger.includes(category) ? entry("Danger", icon)
    : warning.includes(category) ? entry("Warning", icon) : { ...entry(null, icon), uncertain: true }
  if (/^H360/.test(code)) return entry("Danger", "GHS08")
  if (/^H361/.test(code)) return entry("Warning", "GHS08")
  if (/^H350/.test(code)) return entry("Danger", "GHS08")
  if (["H200", "H201", "H202", "H203"].includes(code)) return entry("Danger", "GHS01")
  if (code === "H204") return entry("Warning", "GHS01")
  if (code === "H205") return entry("Danger", null)
  if (["H220", "H222", "H224", "H225", "H232", "H250", "H251", "H260"].includes(code)) return entry("Danger", "GHS02")
  if (["H223", "H226", "H252"].includes(code)) return entry("Warning", "GHS02")
  if (["H227", "H229"].includes(code)) return entry("Warning", null)
  if (code === "H221") return category === "1B" ? entry("Danger", "GHS02") : category === "2" ? entry("Warning", null) : { ...entry(null, null), uncertain: true }
  if (code === "H228") return differentiated(["1"], ["2"], "GHS02")
  if (code === "H240") return entry("Danger", "GHS01")
  if (code === "H241") return entry("Danger", ["GHS01", "GHS02"])
  if (code === "H242") return differentiated(["C", "D", "TYPE C", "TYPE D"], ["E", "F", "TYPE E", "TYPE F"], "GHS02")
  if (code === "H261") return differentiated(["2"], ["3"], "GHS02")
  if (["H270", "H271"].includes(code)) return entry("Danger", "GHS03")
  if (code === "H272") return differentiated(["2"], ["3"], "GHS03")
  if (["H280", "H281"].includes(code)) return entry("Warning", "GHS04")
  if (code === "H290") return entry("Warning", "GHS05")
  if (["H300", "H301", "H310", "H311", "H330", "H331"].includes(code)) return entry("Danger", "GHS06")
  if (["H302", "H312", "H332"].includes(code)) return entry("Warning", "GHS07", "acute")
  if (["H303", "H305", "H313", "H316", "H320", "H333"].includes(code)) return entry("Warning", null)
  if (code === "H304") return entry("Danger", "GHS08")
  if (["H314", "H318"].includes(code)) return entry("Danger", "GHS05")
  if (["H315", "H319"].includes(code)) return entry("Warning", "GHS07", "irritation")
  if (code === "H317") return entry("Warning", "GHS07", "skin-sensitisation")
  if (code === "H334") return entry("Danger", "GHS08", "respiratory-sensitisation")
  if (["H335", "H336"].includes(code)) return entry("Warning", "GHS07", "stot")
  if (["H340", "H370", "H372"].includes(code)) return entry("Danger", "GHS08")
  if (["H341", "H351", "H371", "H373"].includes(code)) return entry("Warning", "GHS08")
  if (["H400", "H410"].includes(code)) return entry("Warning", "GHS09")
  if (code === "H411") return entry(null, "GHS09")
  if (["H362", "H401", "H402", "H412", "H413"].includes(code)) return entry(null, null)
  if (code === "H420") return entry("Warning", "GHS07")
  return { ...entry(null, null), uncertain: true }
}

export function deriveSdsLabelElements(rows = [], { incomplete = false } = {}) {
  const parts = rows.flatMap(row => atomCodes(row.code).map(code => ({ code,
    ...labelForCode(code, (row.categories || []).map(value => text(value).toUpperCase().replace(/^CATEGORY\s*/, ""))) })))
  const uncertain = parts.filter(part => part.uncertain)
  const danger = parts.some(part => part.signal === "Danger")
  const warning = parts.some(part => part.signal === "Warning")
  const skull = parts.some(part => part.icons.includes("GHS06"))
  const corrosion = parts.some(part => part.icons.includes("GHS05"))
  const respiratory = parts.some(part => part.role === "respiratory-sensitisation")
  const icons = parts.flatMap(part => part.icons.filter(icon => icon !== "GHS07" ||
    !skull && !(corrosion && part.role === "irritation") && !(respiratory && ["irritation", "skin-sensitisation"].includes(part.role))))
  return {
    signalWord: danger ? "Danger" : uncertain.length || incomplete ? "To be confirmed" : warning ? "Warning" : "None",
    pictogramIds: [...new Set(icons)].sort(),
    reviewNotes: [...uncertain.map(part => `${part.code}: confirm its hazard category and label elements.`),
      ...(incomplete ? ["Missing ingredient hazard data may change the signal word or pictograms."] : [])]
  }
}

function screeningMaterials(snapshot) {
  return (snapshot.materials || []).map(material => ({ ...material,
    minPercent: material.record?.ghsClassificationStatus === "review" || material.record?.ghsDataIssues?.length ? 0 : material.minPercent
  }))
}

export function detectMarinePollutant(snapshot) {
  const rows = assessGhsMixture(screeningMaterials(snapshot), { incomplete: !!snapshot.missing?.length })
  const qualifying = rows.filter(row => ["H400", "H410", "H411"].includes(row.code))
  const certain = qualifying.filter(row => row.status === "include")
  const unresolved = qualifying.some(row => row.status === "review") || !!snapshot.missing?.length
  const value = certain.length ? "Yes" : unresolved ? "Not determined" : "No"
  return { value, reason: certain.length ? `The formula meets ${certain.map(row => row.code).join(", ")} aquatic criteria.`
    : unresolved ? "Missing or uncertain aquatic hazard information prevents a definite marine pollutant decision."
      : "The formula does not meet the evaluated Aquatic Acute 1 or Chronic 1/2 criteria.",
    usesFallbackMFactor: !!snapshot.assumptions?.length }
}

function healthDisclosureLimit(code) {
  if (["H317", "H334", "H340"].includes(code) || /^H35[01]/.test(code) || /^H36/.test(code)) return 0.1
  if (/^H30[0124]$/.test(code) || /^H31[01245789]$/.test(code) || /^H33[01256]$/.test(code) || code === "H320" || code === "H341" || /^H37[0123]$/.test(code)) return 1
  return null
}

function specificDisclosureLimit(material, code) {
  const source = material.record?.ghsSpecificLimits ?? material.record?.specificConcentrationLimits
  const value = Array.isArray(source) ? source.find(item => item?.code === code)?.minPercent : source?.[code]
  return finite(value && typeof value === "object" ? value.minPercent : value)
}

function matchingMaterials(snapshot, row) {
  const validCas = /^\d{2,7}-\d{2}-\d$/.test(text(row.cas))
  return (snapshot.materials || []).filter(material => validCas ? text(material.cas) === text(row.cas) : text(material.name) === text(row.name) && text(material.cas) === text(row.cas))
}

function matchingMissingSources(snapshot, row) {
  const validCas = /^\d{2,7}-\d{2}-\d$/.test(text(row.cas))
  return (snapshot.missing || []).filter(source => validCas ? text(source.cas) === text(row.cas)
    : text(source.name) === text(row.name) && text(source.cas) === text(row.cas))
}

export function selectSdsComposition(snapshot, ranges) {
  const decisions = ranges.map(row => {
    const materials = matchingMaterials(snapshot, row)
    const missingSource = matchingMissingSources(snapshot, row).length > 0
    const keys = materials.map(material => material.key)
    const recordFlag = key => materials.some(material => material.record?.[key] === true)
    if (!materials.length || missingSource || materials.some(material => material.record?.ghsClassificationStatus === "review" || material.record?.ghsDataIssues?.length)) {
      return { ...row, include: true, review: true, missingGhs: !materials.length || missingSource,
        reason: "Ingredient hazard/disclosure information is incomplete.", materialKeys: keys }
    }
    if (recordFlag("sdsMustDisclose")) return { ...row, include: true, reason: "Supplier disclosure requirement.", materialKeys: keys }
    const hasExposureLimit = materials.some(material => material.record?.hasExposureStandard === true ||
      ["workplaceExposureStandard", "occupationalExposureLimit", "exposureLimit"].some(key => {
        const value = text(material.record?.[key]);return value && !/^(none|not (available|established|set)|n\/?a)$/i.test(value)
      }))
    if (hasExposureLimit && row.actual > 1) return { ...row, include: true, reason: "Workplace exposure-standard ingredient above 1%.", materialKeys: keys }
    let threshold = Infinity, unknownHealth = false
    for (const material of materials) {
      const explicit = finite(material.record?.sdsDisclosureLimit)
      if (explicit != null && explicit > 0) threshold = Math.min(threshold, explicit)
      for (const hazard of material.hazards || []) for (const code of atomCodes(hazard.code)) {
        const generic = healthDisclosureLimit(code)
        if (generic != null) {
          const specific = specificDisclosureLimit(material, code)
          threshold = Math.min(threshold, generic, specific != null && specific > 0 ? specific : Infinity)
        } else if (!/^H[24]/.test(code) && !["H303", "H305", "H313", "H316", "H333"].includes(code)) unknownHealth = true
      }
    }
    if (unknownHealth) return { ...row, include: true, review: true, reason: "Unrecognised health hazard; disclosure needs review.", materialKeys: keys }
    if (threshold < Infinity && materials.some(material => {
      const basis = text(material.record?.ghsClassificationBasis ?? material.record?.ghsBasis).toLowerCase()
      const concentration = finite(material.record?.concentration)
      return concentration != null && concentration < 100 && !["neat", "raw"].includes(basis)
    })) return { ...row, include: true, review: true, reason: "The supplied-stock SDS does not establish a neat-ingredient disclosure threshold.", materialKeys: keys }
    const include = row.actual + eps >= threshold
    return { ...row, include, reason: threshold === Infinity ? "No recorded Australian health-hazard disclosure requirement."
      : `${include ? "At or above" : "Below"} the ${threshold}% disclosure screening limit.`, materialKeys: keys }
  })
  // Retain sub-limit constituents when their combined contribution is needed
  // for an actual health classification; never let filtering alter the model.
  const omittedKeys = new Set(decisions.filter(row => !row.include).flatMap(row => row.materialKeys))
  const relevant = row => healthDisclosureLimit(row.code) != null
  if (omittedKeys.size) {
    const before = assessGhsMixture(screeningMaterials(snapshot), { incomplete: !!snapshot.missing?.length })
    const after = assessGhsMixture(screeningMaterials(snapshot).map(material => omittedKeys.has(material.key)
      ? { ...material, minPercent: 0, maxPercent: 0 } : material), { incomplete: !!snapshot.missing?.length })
    const afterStatus = new Map(after.map(row => [row.code, row.status]))
    // A general data-review flag (for example H304 needing viscosity data)
    // does not establish a disclosure obligation at every trace concentration.
    // Restore sub-limit ingredients only when removing them crosses a definite
    // criterion, or removes a possible criterion evaluated by the mixture rules.
    const affected = before.filter(row => relevant(row) && (
      row.status === "include" && afterStatus.get(row.code) !== "include" ||
      row.status === "review" && (afterStatus.get(row.code) || "below") === "below"
    ))
    const needed = new Set(affected.flatMap(row => row.sourceKeys))
    const uncertain = new Set(affected.filter(row => row.status === "review").flatMap(row => row.sourceKeys))
    for (const row of decisions) if (!row.include && row.materialKeys.some(key => needed.has(key))) {
      row.include = true;row.reason = "Combined contributions meet or may cross a health classification criterion."
      if (row.materialKeys.some(key => uncertain.has(key))) row.review = true
    }
  }
  for (const row of decisions) {
    const notes = []
    const addNote = value => {
      const note = text(value)
      if (note && !notes.some(existing => existing.includes(note))) notes.push(note)
    }
    addNote(row.sourceNotes)
    for (const material of matchingMaterials(snapshot, row)) addNote(material.basisNote)
    if (row.missingGhs) {
      const sources = matchingMissingSources(snapshot, row).filter(source => text(source.reason))
      if (sources.length) for (const source of sources) addNote(source.reason)
      else addNote("GHS information is missing for this ingredient.")
    } else if (row.review) addNote(row.reason)
    row.notes = notes
  }
  return { included: decisions.filter(row => row.include), omitted: decisions.filter(row => !row.include),
    reviewNotes: decisions.filter(row => row.include).flatMap(row => row.notes.map(note => `${row.name}: ${note}`)) }
}
