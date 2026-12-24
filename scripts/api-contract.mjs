import ts from 'typescript'
import { readFileSync, writeFileSync } from 'node:fs'
const read = (name) => readFileSync('src/' + name + '.ts', 'utf8')
const parse = (name) => ts.createSourceFile(name, read(name), ts.ScriptTarget.Latest, true)
const contract = parse('services/contract'),
  http = parse('services/httpApi')
const methods = contract.statements.find((s) => s.name?.text === 'ApcycleApi').members
const routes = http.statements.find(
  (s) => s.declarationList?.declarations[0].name.text === 'httpApi',
).declarationList.declarations[0].initializer.properties
const guards = {
  auth: 'Public',
  guest: 'Guest browser',
  shared: 'Signed in',
  staff: 'Collector or technician, active or deactivated',
  campus: 'Active campus user',
  collector: 'Active collector',
  tech: 'Active technician',
  admin: 'Active admin',
}
const printer = ts.createPrinter()
const code = (t) => '`' + t.replace(/\s+/g, ' ').replaceAll('|', '\\|') + '`'
const lines = [
  '# APCycle v3 REST contract',
  '',
  'Generated with node scripts/api-contract.mjs from the TypeScript contract and fetch client.',
  '',
  'Use same-origin session cookies. Identity and role come from the session. Guest tickets use a browser cookie. Send JSON bodies. Success returns 200 JSON or 204 for void. The mock demo switch has no backend endpoint.',
  '',
  'Errors return JSON with a message string. 400 covers missing records or malformed requests, 403 covers permission and authentication failures, 409 covers concurrent writes or stale workflow state, and 422 covers invalid values.',
  '',
  '| Service method | HTTP | Route | Access | Request DTO | Response DTO | Errors |',
  '|---|---|---|---|---|---|---|',
]
for (const group of methods) {
  const g = group.name.text
  const routeGroup = routes.find((x) => x.name.text === g).initializer.properties
  for (const fn of group.type.members) {
    const name = fn.name.text
    const body = routeGroup.find((x) => x.name.text === name).initializer.body
    const demo = g === 'auth' && name === 'demo'
    const route = demo ? '—' : '/api/v3/' + body.arguments[0].text
    const verb = demo ? 'Local' : (body.arguments[2]?.text ?? 'POST')
    const guard = demo ? 'Mock only' : name === 'read' ? 'Active account' : guards[g]
    lines.push(
      '| ' +
        [
          code(g + '.' + name),
          verb,
          code(route),
          guard,
          fn.parameters.length
            ? code(printer.printNode(ts.EmitHint.Unspecified, fn.parameters[0].type, contract))
            : '—',
          code(fn.type.typeArguments[0].getText()),
          demo ? '403' : '400, 403, 409, 422',
        ].join(' | ') +
        ' |',
    )
  }
}
lines.push(
  '',
  '## Persistence and concurrency',
  '',
  'Store ISO timestamps as TIMESTAMPTZ. Use Asia/Kuala_Lumpur for display, week boundaries and six-month strike expiry. Roster rows are unique by start time. Each booking owns 1–5 declarations. Each ticket belongs to one slot and optionally one booking. A declaration resolves once to an item ID, rejection ID or MISSING.',
  '',
  'Lock affected rows before changing queue order, cancelling or receiving handovers, issuing payouts, redeeming stock or checking pickup codes. Roll back failed commands. Reject stale transitions with 409. Keep an append-only audit ledger. Never return password data or verification tokens in production. Challenge.demoToken only appears in mock mode.',
  '',
  'Preserve initial weight after the first measurement. Sum Math.round(kg × 100) units of 10 g for each salvage part and material. Validate exact net balance. At first close, settle both ledgers in the item transaction with unique keys per item and ledger. Require JPEG, PNG or WebP evidence under 500000 bytes, represented as data URLs.',
  '',
  'Lock unlocked AWAITING_BATCH items during batch creation. Only a different administrator may confirm a PENDING_ADMIN batch. Stamp its receipt and transition all included items to RECYCLED atomically. Omit private recycler information, receipts and batch evidence from campus responses. Deactivated operational staff have payout access only. Suspended campus accounts have read access.',
  '',
  '## DTO definitions',
  '',
  '```ts',
  contract.statements.find((s) => s.name?.text === 'Challenge').getText(),
  read('types/domain').trim(),
  '```',
  '',
)
writeFileSync('docs/api-contract.md', lines.join('\n'))
