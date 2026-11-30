import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'bun:test'

const cliRoot = fileURLToPath(new URL('..', import.meta.url))

type Recorded = { method: string; path: string; body: unknown }

async function withServer(run: (origin: string, requests: Recorded[]) => Promise<void>): Promise<void> {
  const requests: Recorded[] = []
  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(request) {
      const text = await request.text()
      const path = decodeURIComponent(new URL(request.url).pathname)
      if (request.method === 'GET' && path === '/v1/accounts') {
        return Response.json([{ accountID: 'net-main', network: 'Example', user: { id: 'me' } }, { accountID: 'matrix', network: 'Beeper', user: { id: '@me:beeper.com' } }])
      }
      requests.push({ method: request.method, path, body: text ? JSON.parse(text) : undefined })
      return Response.json({ id: '!new:beeper.com', chatID: '!new:beeper.com', accountID: 'net-main', title: 'New', type: 'single', unreadCount: 0 })
    },
  })
  try {
    await run(server.url.origin, requests)
  } finally {
    server.stop(true)
  }
}

async function create(origin: string, ...args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  const child = Bun.spawn([process.execPath, './bin/dev.js', 'chats', 'create', ...args, '--base-url', origin, '--json'], {
    cwd: cliRoot,
    env: { ...process.env, BEEPER_ACCESS_TOKEN: 'test-token', BEEPER_CLI_CONFIG_DIR: '/tmp/beeper-cli-bun-test', BEEPER_NO_LOGO: '1' },
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const [code, stdout, stderr] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()])
  return { code, stdout, stderr }
}

describe('chats create', () => {
  it('creates a direct chat from one participant ID and sends no message', async () => {
    await withServer(async (origin, requests) => {
      const result = await create(origin, '--account', 'net-main', '--participant', 'user-1')
      expect(result.code).toBe(0)
      expect(JSON.parse(result.stdout).data.id).toBe('!new:beeper.com')
      expect(requests).toEqual([{ method: 'POST', path: '/v1/chats', body: { accountID: 'net-main', participantIDs: ['user-1'], type: 'single' } }])
    })
  }, 20_000)

  it('creates a group chat from several participants, resolving the account selector', async () => {
    await withServer(async (origin, requests) => {
      const result = await create(origin, '--account', 'example', '--participant', 'user-1', '--participant', 'user-2', '--participant', 'user-1', '--title', 'Trip')
      expect(result.code).toBe(0)
      expect(requests).toEqual([{ method: 'POST', path: '/v1/chats', body: { accountID: 'net-main', participantIDs: ['user-1', 'user-2'], type: 'group', title: 'Trip' } }])
    })
  }, 20_000)

  it('sends messageText only when --message is passed, and --type group works with one participant', async () => {
    await withServer(async (origin, requests) => {
      expect((await create(origin, '--account', 'net-main', '--participant', 'user-1', '--type', 'group', '--message', 'hello')).code).toBe(0)
      expect(requests[0]!.body).toEqual({ accountID: 'net-main', participantIDs: ['user-1'], type: 'group', messageText: 'hello' })
    })
  }, 20_000)

  it.each([
    [['--account', 'net-main', '--participant', 'user-1', '--participant', 'user-2', '--type', 'single'], /exactly one --participant/],
    [['--account', 'nope', '--participant', 'user-1'], /No account matches/],
    [['--account', 'net-main', '--participant', 'user-1', '--read-only'], /read-only/],
  ])('rejects %j without creating a chat', async (args, message) => {
    await withServer(async (origin, requests) => {
      const result = await create(origin, ...args)
      expect(result.code).not.toBe(0)
      expect(result.stderr).toMatch(message)
      expect(requests).toEqual([])
    })
  }, 20_000)
})
