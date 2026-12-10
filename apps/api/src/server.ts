import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildApp } from './app.js'

const webRoot = fileURLToPath(new URL('../../web/dist', import.meta.url))
const app = buildApp(existsSync(webRoot) ? { staticRoot: webRoot } : {})
const port = Number(process.env.PORT ?? 3000)
const host = process.env.HOST ?? '127.0.0.1'

try {
  await app.listen({ port, host })
} catch (error) {
  app.log.error(error)
  process.exitCode = 1
}
