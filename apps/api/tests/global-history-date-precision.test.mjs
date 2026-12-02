import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { validateGlobalHistoryDateRange } from '../dist/history/presentation/global-history-date-validation.js'

const read = relative => readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
const schema = read('../prisma/schema.prisma')
const migration = read('../prisma/migrations/20261202180000_add_global_history_date_precision/migration.sql')
const controller = read('../src/history/presentation/global-history.controller.ts')

test('admite fechas completas y conserva las fechas históricas que solo tienen año', () => {
  assert.equal(validateGlobalHistoryDateRange(
    { year: 2000, month: 2, day: 29 },
    { year: 2000, month: 2, day: 29 },
  ), null)
  assert.equal(validateGlobalHistoryDateRange(
    { year: -44, month: null, day: null },
    { year: -44, month: null, day: null },
  ), null)
})

test('rechaza fechas imposibles, parciales y rangos invertidos', () => {
  assert.match(validateGlobalHistoryDateRange(
    { year: 1900, month: 2, day: 29 },
    { year: 1900, month: 3, day: 1 },
  ), /no existe/)
  assert.match(validateGlobalHistoryDateRange(
    { year: 1545, month: 5, day: null },
    { year: null, month: null, day: null },
  ), /juntos el mes y el día/)
  assert.match(validateGlobalHistoryDateRange(
    { year: null, month: 5, day: 4 },
    { year: null, month: null, day: null },
  ), /requieren un año/)
  assert.match(validateGlobalHistoryDateRange(
    { year: 1545, month: 6, day: 1 },
    { year: 1545, month: 5, day: 31 },
  ), /no puede ser anterior/)
})

test('la API y la migración guardan ambos extremos y devuelven sus componentes', () => {
  for (const field of ['startMonth', 'startDay', 'endMonth', 'endDay']) {
    assert.match(schema, new RegExp(`${field}\\s+Int\\?`))
    assert.match(migration, new RegExp(`ADD COLUMN "${field}" INTEGER`))
    assert.match(controller, new RegExp(`${field}`))
  }
  assert.match(controller, /validateGlobalHistoryDateRange\(/)
  assert.match(controller, /startMonth: \{ sort: 'desc', nulls: 'last' \}/)
})
