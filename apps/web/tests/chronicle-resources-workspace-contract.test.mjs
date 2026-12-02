import assert from 'node:assert/strict'
import {
  readFile,
} from 'node:fs/promises'
import test from 'node:test'

const workspace =
  await readFile(
    new URL(
      '../src/features/chronicles/components/ChronicleResourcesWorkspace.tsx',
      import.meta.url,
    ),
    'utf8',
  )

const styles =
  await readFile(
    new URL(
      '../src/features/chronicles/components/chronicle-resources-workspace.css',
      import.meta.url,
    ),
    'utf8',
  )

const detail =
  await readFile(
    new URL(
      '../src/features/chronicles/components/ChronicleDetail.tsx',
      import.meta.url,
    ),
    'utf8',
  )

test(
  'UX Recursos monta un único workspace desde ChronicleDetail',
  () => {
    assert.match(
      detail,
      /<ChronicleResourcesWorkspace/,
    )
    assert.doesNotMatch(
      detail,
      /<ChronicleNpcPanel/,
    )
    assert.doesNotMatch(
      detail,
      /<ChronicleLocationPanel/,
    )
  },
)

test(
  'UX Recursos ofrece los cinco catálogos narrativos y restringe PNJ/localizaciones por rol',
  () => {
    assert.match(workspace, /role="tablist"/)
    for (const [kind, label] of [
      ['npc', 'PNJ'],
      ['location', 'Localizaciones'],
      ['document', 'Documentos'],
      ['artifact', 'Artefactos'],
      ['organization', 'Organizaciones'],
    ]) {
      assert.match(workspace, new RegExp(`id: '${kind}', label: '${label}'`))
    }
    assert.match(workspace, /section\.id !== 'npc' \|\| canManageNpcs/)
    assert.match(workspace, /section\.id !== 'location' \|\| canManageLocations/)
    assert.match(workspace, /catalogCounts: setCatalogCounts|setCatalogCounts/)
    assert.match(workspace, /onCountChange=\{\(kind, count\) => setCatalogCounts/)
  },
)

test(
  'UX Recursos mantiene un panel por catálogo y oculta los que no están activos',
  () => {
    assert.match(workspace, /available\.map\(\(section\) => <div key=\{section\.id\} role="tabpanel"/)
    assert.match(workspace, /hidden=\{activeSection !== section\.id\}/)
    assert.match(workspace, /<ChronicleResourceCatalog[\s\S]*kind=\{section\.id\}/)
    assert.match(workspace, /aria-labelledby=\{'chronicle-resource-' \+ section\.id \+ '-tab'\}/)
  },
)

test(
  'UX Recursos usa tokens y pestañas responsive',
  () => {
    for (const token of [
      'var(--color-border-default)',
      'var(--color-surface-translucent)',
      'var(--radius-xl)',
      '@media (max-width: 760px)',
    ]) {
      assert.match(
        styles,
        new RegExp(
          token.replace(
            /[.*+?^${}()|[\]\\]/g,
            '\\$&',
          ),
        ),
      )
    }

    assert.match(styles, /BLOODKEEPER_RESOURCE_LAYOUT_V1/)
    assert.match(styles, /RESOURCES_VISUAL_HIERARCHY_V1/)
  },
)

test(
  'UX Recursos subordina visualmente la pestaña inactiva',
  () => {
    assert.match(
      styles,
      /__tab:not\([\s\S]*__tab--active[\s\S]*opacity:\s*0\.62/,
    )
    assert.match(
      styles,
      /__tab--active[\s\S]*opacity:\s*1/,
    )
  },
)
