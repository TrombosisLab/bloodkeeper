export interface GlobalHistoryDateParts {
  readonly year: number | null
  readonly month: number | null
  readonly day: number | null
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

function dateError(date: GlobalHistoryDateParts, label: string): string | null {
  if (date.year !== null && !Number.isInteger(date.year)) {
    return `${label}: el año no es válido`
  }
  if (date.year === null) {
    return date.month === null && date.day === null
      ? null
      : `${label}: el mes y el día requieren un año`
  }
  if ((date.month === null) !== (date.day === null)) {
    return `${label}: indica juntos el mes y el día, o deja ambos vacíos`
  }
  if (
    date.month !== null &&
    (!Number.isInteger(date.month) || date.month < 1 || date.month > 12)
  ) {
    return `${label}: el mes debe estar entre 1 y 12`
  }
  if (
    date.day !== null &&
    (!Number.isInteger(date.day) || date.day < 1 || date.day > 31)
  ) {
    return `${label}: el día no es válido`
  }
  if (date.month !== null && date.day !== null && date.day > daysInMonth(date.year, date.month)) {
    return `${label}: la fecha no existe en el calendario`
  }
  return null
}

function compare(left: readonly number[], right: readonly number[]): number {
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] < right[index]) return -1
    if (left[index] > right[index]) return 1
  }
  return 0
}

export function validateGlobalHistoryDateRange(
  start: GlobalHistoryDateParts,
  end: GlobalHistoryDateParts,
): string | null {
  const startError = dateError(start, 'Fecha inicial')
  if (startError) return startError
  const endError = dateError(end, 'Fecha final')
  if (endError) return endError
  if (start.year === null || end.year === null) return null

  const startDate = [start.year, start.month ?? 1, start.day ?? 1]
  const endDate = [end.year, end.month ?? 12, end.day ?? 31]
  return compare(startDate, endDate) > 0
    ? 'La fecha final no puede ser anterior a la fecha inicial'
    : null
}
