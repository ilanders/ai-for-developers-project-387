import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { parseComment, renderResult, validateDraft } from './opencode.mjs'

const script = fileURLToPath(new URL('./opencode.mjs', import.meta.url))
const spec = { title: 'Calendar hours', body: 'Use the working hours.', blockedBy: [] }

test('recognizes skill commands and keeps the original explanation command', () => {
  assert.deepEqual(parseComment('/oc explain this issue'), {
    mode: 'explain',
    argument: 'this issue',
  })
  assert.deepEqual(parseComment('/opencode to-spec'), { mode: 'to-spec', argument: '' })
  assert.deepEqual(parseComment('/oc publish 1201'), { mode: 'publish', argument: '1201' })
})

test('accepts the Russian skill command without treating other requests as skill calls', () => {
  assert.deepEqual(parseComment('/oc запусти скилл to-spec по обсуждению этого issue'), {
    mode: 'to-spec',
    argument: 'по обсуждению этого issue',
  })
  assert.equal(parseComment('/opencode запусти скилл to-tickets').mode, 'to-tickets')
  assert.equal(parseComment('/oc запусти скилл publish 1201').mode, 'explain')
  assert.equal(parseComment('/oc объясни, как запустить скилл to-spec').mode, 'explain')
})

test('drafts use a single approval marker and can only depend on earlier tickets', () => {
  const second = { title: 'Availability', body: 'Filter available starts.', blockedBy: [1] }
  assert.throws(() => validateDraft('to-tickets', [second, spec]), /blocking dependency/)
  const marker = '<!-- opencode-draft:v1:'
  const response = renderResult({ mode: 'to-tickets', items: [{ ...spec, body: marker }, second] })
  assert.equal(response.split(marker).length, 2)
  assert.match(response, /Зависит от 1/)
  assert.doesNotMatch(renderResult({ body: marker }), /<!-- opencode-draft/)
})

test('a fork PR is skipped before preparation can select a model or read its discussion', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'opencode-fork-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const event = join(directory, 'event.json')
  const output = join(directory, 'output')
  writeFileSync(output, '')
  writeFileSync(
    event,
    JSON.stringify({
      pull_request: { number: 10, head: { repo: { full_name: 'fork/calendar' } } },
      comment: { body: '/oc explain this issue' },
    }),
  )
  execFileSync(process.execPath, [script, 'prepare'], {
    env: {
      ...process.env,
      GITHUB_REPOSITORY: 'owner/calendar',
      GITHUB_EVENT_PATH: event,
      GITHUB_OUTPUT: output,
    },
  })
  assert.equal(readFileSync(output, 'utf8'), '')
})

test('only application changes become a validation commit', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'opencode-patch-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd: directory, encoding: 'utf8' })
  git('init', '--quiet')
  mkdirSync(join(directory, 'apps/api/src'), { recursive: true })
  mkdirSync(join(directory, '.github/workflows'), { recursive: true })
  writeFileSync(join(directory, 'apps/api/src/demo.ts'), 'export const demo = 1\n')
  writeFileSync(join(directory, '.github/workflows/ci.yml'), 'name: Before\n')
  git('add', '.')
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@localhost',
    'commit',
    '--quiet',
    '-m',
    'Initial',
  )

  const apply = () => {
    const patch = Buffer.from(git('diff')).toString('base64')
    git('restore', '.')
    return spawnSync(process.execPath, [script, 'apply'], {
      cwd: directory,
      encoding: 'utf8',
      env: { ...process.env, OPENCODE_PATCH: patch, OPENCODE_NUMBER: '10' },
    })
  }
  writeFileSync(join(directory, 'apps/api/src/demo.ts'), 'export const demo = 2\n')
  const success = apply()
  assert.equal(success.status, 0, success.stderr)
  assert.equal(git('status', '--porcelain'), '')
  assert.match(git('log', '-1', '--format=%s'), /\(#10\)/)

  writeFileSync(join(directory, '.github/workflows/ci.yml'), 'name: Changed\n')
  const rejected = apply()
  assert.equal(rejected.status, 1)
  assert.match(rejected.stderr, /paths outside application source/)
  assert.equal(git('show', 'HEAD:.github/workflows/ci.yml'), 'name: Before\n')
})
