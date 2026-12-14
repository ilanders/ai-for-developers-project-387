import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const command = fileURLToPath(new URL('../scripts/opencode-issue.mjs', import.meta.url))
const repository = 'owner/project'
const api = 'https://api.github.com/repos/' + repository
const web = 'https://github.com/' + repository
const approvedAt = '2026-12-14T12:00:00Z'

function run(t, action, body, { author = 1, pullRequest = false, responses = {} } = {}) {
  const temp = mkdtempSync(join(tmpdir(), 'opencode-issue-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const event = join(temp, 'event.json')
  const stub = join(temp, 'gh')
  writeFileSync(
    event,
    JSON.stringify({
      repository: { owner: { id: 1 }, url: api },
      issue: { number: 18, html_url: web + '/issues/18', ...(pullRequest && { pull_request: {} }) },
      comment: {
        id: 42,
        user: { type: 'User', id: author },
        body,
        created_at: approvedAt,
        html_url: web + '/issues/18#issuecomment-42',
      },
    }),
  )
  writeFileSync(
    stub,
    `#!${process.execPath}
const [verb, endpoint] = process.argv.slice(2)
const responses = JSON.parse(process.env.FAKE_GITHUB)
if (verb !== 'api' || !Object.hasOwn(responses, endpoint)) {
  throw new Error('Unexpected GitHub request: ' + endpoint)
}
console.log(JSON.stringify(responses[endpoint]))
`,
  )
  chmodSync(stub, 0o755)
  return spawnSync(process.execPath, [command, action], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GITHUB_EVENT_NAME: 'issue_comment',
      GITHUB_EVENT_PATH: event,
      GITHUB_REPOSITORY: repository,
      PATH: temp + ':' + process.env.PATH,
      FAKE_GITHUB: JSON.stringify(responses),
    },
  })
}

test('explicit issue commands select publication or implementation and plain replies are ignored', (t) => {
  for (const [body, expected] of [
    ['ок', ''],
    ['/oc to-spec', 'number=18\nmode=publish\nskill=to-spec\n'],
    ['/opencode to-tickets', 'number=18\nmode=publish\nskill=to-tickets\n'],
    ['/oc implement-spec #19', 'number=18\nmode=implement\nskill=implement-spec\n'],
    ['/oc explain this issue', 'number=18\nmode=read\nskill=\n'],
  ]) {
    const result = run(t, 'route', body)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stdout, expected)
  }
  for (const options of [{ author: 2 }, { pullRequest: true }]) {
    const result = run(t, 'route', '/oc implement-spec #19', options)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stdout, '')
  }
  assert.notEqual(run(t, 'route', '/oc implement-spec').status, 0)
})

const spec = {
  number: 19,
  html_url: web + '/issues/19',
  parent_issue_url: api + '/issues/18',
  updated_at: '2026-12-14T11:00:00Z',
  title: 'Booking filter',
  body: 'Filter existing bookings',
}
const ticket = {
  number: 20,
  html_url: web + '/issues/20',
  repository_url: api,
  updated_at: spec.updated_at,
  node_id: 'ticket-node',
  title: 'Select a meeting type',
  body: 'Show bookings for the selected type',
}
const path = 'repos/' + repository + '/issues/'
const children = path + '19/sub_issues?per_page=100'
const ticketTimeline = path + '20/timeline?per_page=100'
const approved = {
  [path + 'comments/42']: { body: '/oc implement-spec #19', user: { id: 1 } },
  [path + '19']: spec,
  [children]: [[ticket]],
  [path + '19/timeline?per_page=100']: [[]],
  [ticketTimeline]: [[]],
  [path + '20/dependencies/blocked_by?per_page=100']: [[]],
  graphql: { data: { node: { lastEditedAt: '2026-12-14T12:01:00Z' } } },
}

test('the owner command resolves a native spec and all pages of its tickets into PR evidence', (t) => {
  const otherTicket = { ...ticket, number: 21, html_url: web + '/issues/21' }
  const result = run(t, 'approval', '/oc implement-spec #19', {
    responses: {
      ...approved,
      [children]: [[ticket], [otherTicket]],
      [path + '21/timeline?per_page=100']: [[]],
      [path + '21/dependencies/blocked_by?per_page=100']: [[ticket]],
    },
  })
  assert.equal(result.status, 0, result.stderr)
  const scope = JSON.parse(result.stdout)
  assert.equal(scope.source, web + '/issues/18')
  assert.equal(scope.spec.url, web + '/issues/19')
  assert.deepEqual(
    scope.tickets.map(({ url }) => url),
    [web + '/issues/20', web + '/issues/21'],
  )
  assert.deepEqual(scope.tickets[1].blockedBy, [web + '/issues/20'])
  assert.equal(scope.command, web + '/issues/18#issuecomment-42')
})

test('comments or labels added after approval leave the approved content valid', (t) => {
  const result = run(t, 'approval', '/oc implement-spec #19', {
    responses: {
      ...approved,
      [children]: [[{ ...ticket, updated_at: '2026-12-14T12:01:00Z' }]],
      graphql: { data: { node: { lastEditedAt: null } } },
    },
  })
  assert.equal(result.status, 0, result.stderr)
})

test('implementation requires the owner, a linked spec, and an unchanged ticket plan', (t) => {
  for (const [options, expected] of [
    [{ author: 2 }, /owner command/],
    [
      {
        responses: { ...approved, [path + 'comments/42']: { body: 'cancelled', user: { id: 1 } } },
      },
      /new command/,
    ],
    [
      {
        responses: {
          ...approved,
          [path + '19']: { ...spec, parent_issue_url: api + '/issues/17' },
        },
      },
      /child of/,
    ],
    [{ responses: { ...approved, [children]: [[]] } }, /no linked tickets/],
    [
      {
        responses: {
          ...approved,
          [children]: [[{ ...ticket, updated_at: '2026-12-14T12:01:00Z' }]],
        },
      },
      /new command/,
    ],
    [
      {
        responses: {
          ...approved,
          [ticketTimeline]: [[{ event: 'blocked_by_added', created_at: '2026-12-14T12:01:00Z' }]],
        },
      },
      /new command/,
    ],
  ]) {
    const result = run(t, 'approval', '/oc implement-spec #19', options)
    assert.notEqual(result.status, 0)
    assert.equal(result.stdout, '')
    assert.match(result.stderr, expected)
  }
})
