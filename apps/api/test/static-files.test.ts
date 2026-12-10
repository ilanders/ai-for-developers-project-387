import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { buildApp } from '../src/app.js'

describe('serving the web app', () => {
  it('serves static assets and falls back to the SPA entry point', async () => {
    const staticRoot = await mkdtemp(join(tmpdir(), 'ai-calendar-web-'))
    await mkdir(join(staticRoot, 'assets'))
    await writeFile(join(staticRoot, 'index.html'), '<main>calendar app</main>')
    await writeFile(join(staticRoot, 'assets', 'app.css'), 'body { color: black; }')
    const app = buildApp({ staticRoot })

    try {
      const home = await app.inject({ method: 'GET', url: '/' })
      assert.equal(home.statusCode, 200)
      assert.match(home.headers['content-type'] ?? '', /text\/html/)
      assert.equal(home.body, '<main>calendar app</main>')

      const nestedRoute = await app.inject({
        method: 'GET',
        url: '/owner',
        headers: { accept: 'text/html' },
      })
      assert.equal(nestedRoute.statusCode, 200)
      assert.equal(nestedRoute.body, '<main>calendar app</main>')

      const asset = await app.inject({ method: 'GET', url: '/assets/app.css' })
      assert.equal(asset.statusCode, 200)
      assert.equal(asset.body, 'body { color: black; }')
    } finally {
      await app.close()
      await rm(staticRoot, { recursive: true, force: true })
    }
  })

  it('does not turn unknown API requests into SPA responses', async () => {
    const staticRoot = await mkdtemp(join(tmpdir(), 'ai-calendar-web-'))
    await writeFile(join(staticRoot, 'index.html'), '<main>calendar app</main>')
    const app = buildApp({ staticRoot })

    try {
      const response = await app.inject({
        method: 'GET',
        url: '/api/unknown',
        headers: { accept: 'application/json' },
      })

      assert.equal(response.statusCode, 404)
      assert.deepEqual(response.json(), {
        code: 'NOT_FOUND',
        message: 'Маршрут не найден',
      })
    } finally {
      await app.close()
      await rm(staticRoot, { recursive: true, force: true })
    }
  })
})
