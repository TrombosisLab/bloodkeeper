import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  compareGlobalHistoryChronology,
  formatGlobalHistoryPeriod,
} from '../src/features/history/domain/global-history-dates.mjs'

const component = readFileSync(
  fileURLToPath(new URL('../src/features/history/components/GlobalHistoryPage.tsx', import.meta.url)),
  'utf8',
)

const item = (overrides = {}) => ({
  periodLabel: null,
  startYear: null,
  startMonth: null,
  startDay: null,
  endYear: null,
  endMonth: null,
  endDay: null,
  ...overrides,
})

test('muestra día, mes y año en español y mantiene años o periodos antiguos', () => {
  assert.equal(formatGlobalHistoryPeriod(item({ startYear: 1545, startMonth: 5, startDay: 4 })), '4 de mayo de 1545')
  assert.equal(formatGlobalHistoryPeriod(item({ startYear: 1545, startMonth: 5, startDay: 4, endYear: 1546, endMonth: 6, endDay: 7 })), '4 de mayo de 1545–7 de junio de 1546')
  assert.equal(formatGlobalHistoryPeriod(item({ startYear: -44 })), '44 a. C.')
  assert.equal(formatGlobalHistoryPeriod(item({ periodLabel: 'Finales del siglo XV', startYear: 1490 })), 'Finales del siglo XV')
})

test('ordena por año, mes y día sin perder el orden de entradas antiguas', () => {
  const earlier = item({ startYear: 1545, startMonth: 5, startDay: 3 })
  const later = item({ startYear: 1545, startMonth: 5, startDay: 4 })
  const legacyYearOnly = item({ startYear: 1545 })
  assert.ok(compareGlobalHistoryChronology(earlier, later) < 0)
  assert.ok(compareGlobalHistoryChronology(legacyYearOnly, earlier) < 0)
  assert.ok(compareGlobalHistoryChronology(item({ startYear: -44 }), item({ startYear: 1 })) < 0)
})

test('el editor recoge día, mes y año para inicio y fin y ordena con la comparación completa', () => {
  for (const field of ['startYear', 'startMonth', 'startDay', 'endYear', 'endMonth', 'endDay']) {
    assert.match(component, new RegExp(`draft\\.${field}`))
  }
  assert.match(component, /compareGlobalHistoryChronology\(left, right\)/)
  assert.match(component, /Fecha inicial/)
  assert.match(component, /Fecha final \(opcional\)/)
})
