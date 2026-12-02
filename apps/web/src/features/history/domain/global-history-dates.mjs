const monthNames = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

function yearLabel(year) {
  return year < 0 ? `${Math.abs(year)} a. C.` : String(year)
}

function formatDate(year, month, day) {
  if (year === null || year === undefined) return null
  const yearText = yearLabel(year)
  if (month == null) return yearText
  const monthText = monthNames[month - 1]
  return day == null ? `${monthText} de ${yearText}` : `${day} de ${monthText} de ${yearText}`
}

export function formatGlobalHistoryPeriod(entry) {
  if (entry.periodLabel?.trim()) return entry.periodLabel
  const start = formatDate(entry.startYear, entry.startMonth, entry.startDay)
  const end = formatDate(entry.endYear, entry.endMonth, entry.endDay)
  if (start && end) return start === end ? start : `${start}–${end}`
  return start ?? end ?? 'Fecha desconocida'
}

function chronologyTuple(entry) {
  const hasStart = entry.startYear !== null && entry.startYear !== undefined
  const year = hasStart ? entry.startYear : entry.endYear
  return [
    year ?? Number.NEGATIVE_INFINITY,
    (hasStart ? entry.startMonth : entry.endMonth) ?? 0,
    (hasStart ? entry.startDay : entry.endDay) ?? 0,
  ]
}

export function compareGlobalHistoryChronology(left, right) {
  const a = chronologyTuple(left)
  const b = chronologyTuple(right)
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] < b[index]) return -1
    if (a[index] > b[index]) return 1
  }
  return 0
}
