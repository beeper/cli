import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'bun:test'

const cliRoot = fileURLToPath(new URL('..', import.meta.url))

type Recorded = { method: string; path: string; body: unknown }

const chats: Record<string, Record<string, unknown>> = {
  '!a:beeper.local': { id: '!a:beeper.local', localChatID: '101', title: 'Sam', type: 'single' },
  '!member:beeper.local': { id: '!member:beeper.local', title: 'Pat', type: 'single', mergedIntoChatID: '!merged:beeper.com' },
  '!merged:beeper.com': { id: '!merged:beeper.com', title: 'Pat', type: 'single', merge: { chatIDs: ['!member:beeper.local'] } },
}
const matrixAccount = { accountID: 'matrix', user: { id: '@me:beeper.com' } }
const privateNamePath = '/_matrix/client/v3/user/@me:beeper.com/rooms/!a:beeper.local/account_data/de.gematik.msc4431.room.name.private'

async function withServer(run: (origin: string, requests: Recorded[]) => Promise<void>, accounts: unknown[] = [{ accountID: 'whatsapp', user: { id: 'other-network-user' } }, matrixAccount]): Promise<void> {
  const requests: Recorded[] = []
  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(request) {
      const text = await request.text()
      const path = decodeURIComponent(new URL(request.url).pathname)
      if (request.method === 'GET') {
        if (path === '/v1/accounts') return Response.json(accounts)
        const selector = path.replace('/v1/chats/', '')
        const chat = chats[selector] ?? Object.values(chats).find(item => item.localChatID === selector)
        return chat ? Response.json(chat) : Response.json({ message: 'not found' }, { status: 404 })
      }
      requests.push({ method: request.method, path, body: text ? JSON.parse(text) : undefined })
      return Response.json({})
    },
  })
  try {
    await run(server.url.origin, requests)
  } finally {
    server.stop(true)
  }
}

async function rename(origin: string, ...args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  const child = Bun.spawn([process.execPath, './bin/dev.js', 'chats', 'rename', ...args, '--base-url', origin, '--json'], {
    cwd: cliRoot,
    env: { ...process.env, BEEPER_ACCESS_TOKEN: 'test-token', BEEPER_CLI_CONFIG_DIR: '/tmp/beeper-cli-bun-test', BEEPER_NO_LOGO: '1' },
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const [code, stdout, stderr] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()])
  return { code, stdout, stderr }
}

describe('chats rename', () => {
  it('still renames the chat itself without --for-me', async () => {
    await withServer(async (origin, requests) => {
      expect((await rename(origin, '--chat', '!a:beeper.local', '--title', 'Sam B')).code).toBe(0)
      expect(requests).toEqual([{ method: 'PATCH', path: '/v1/chats/!a:beeper.local', body: { title: 'Sam B' } }])
    })
  }, 20_000)

  it('sends the title untouched without --for-me, as before', async () => {
    await withServer(async (origin, requests) => {
      expect((await rename(origin, '--chat', '!a:beeper.local', '--title', ' Sam ')).code).toBe(0)
      expect(requests[0]!.body).toEqual({ title: ' Sam ' })
    })
  }, 20_000)

  it('writes the private name as room account data with --for-me', async () => {
    await withServer(async (origin, requests) => {
      const result = await rename(origin, '--chat', '101', '--for-me', '--title', 'Sam (work)')
      expect(result.code).toBe(0)
      expect(JSON.parse(result.stdout).data).toMatchObject({ chatID: '!a:beeper.local', forMe: true, title: 'Sam (work)' })
      expect(requests).toEqual([{ method: 'PUT', path: privateNamePath, body: { name: 'Sam (work)' } }])
    })
  }, 20_000)

  it('clears the private name with an empty object', async () => {
    await withServer(async (origin, requests) => {
      const result = await rename(origin, '--chat', '!a:beeper.local', '--for-me', '--clear')
      expect(result.code).toBe(0)
      expect(JSON.parse(result.stdout).data).toMatchObject({ chatID: '!a:beeper.local', forMe: true, title: null })
      expect(requests).toEqual([{ method: 'PUT', path: privateNamePath, body: {} }])
    })
  }, 20_000)

  it.each([
    [['--chat', '!merged:beeper.com', '--for-me', '--title', 'X'], /is a merged chat[\s\S]*chats rename --chat '!merged:beeper\.com' --title/],
    [['--chat', '!member:beeper.local', '--for-me', '--title', 'X'], /part of merged chat !merged:beeper\.com/],
    [['--chat', '!a:beeper.local', '--for-me'], /Provide --title or --clear/],
    [['--chat', '!a:beeper.local', '--for-me', '--title', 'X', '--clear'], /not both/],
    [['--chat', '!a:beeper.local', '--for-me', '--title', '  '], /Provide --title or --clear/],
    [['--chat', '!a:beeper.local', '--clear'], /only works with --for-me/],
    [['--chat', '!a:beeper.local'], /Missing required flag title/],
    [['--chat', '!a:beeper.local', '--for-me', '--title', 'X', '--read-only'], /read-only/],
  ])('rejects %j without writing', async (args, message) => {
    await withServer(async (origin, requests) => {
      const result = await rename(origin, ...args)
      expect(result.code).not.toBe(0)
      expect(result.stderr).toMatch(message)
      expect(requests).toEqual([])
    })
  }, 20_000)

  it('fails without writing when there is no matrix account to take the user ID from', async () => {
    await withServer(async (origin, requests) => {
      const result = await rename(origin, '--chat', '!a:beeper.local', '--for-me', '--title', 'X')
      expect(result.code).not.toBe(0)
      expect(result.stderr).toMatch(/Could not find your Beeper user ID/)
      expect(requests).toEqual([])
    }, [{ accountID: 'whatsapp', user: { id: 'other-network-user' } }])
  }, 20_000)
})
