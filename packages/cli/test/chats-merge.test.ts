import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'bun:test'

const cliRoot = fileURLToPath(new URL('..', import.meta.url))

type Chat = Record<string, unknown> & { id: string }
type Recorded = { method: string; path: string; body: unknown }

const single = (id: string, extra: Record<string, unknown> = {}): Chat => ({ id, title: id, type: 'single', accountID: 'acct', ...extra })

const chats: Record<string, Chat> = {
  '!a:beeper.local': single('!a:beeper.local'),
  '!b:beeper.local': single('!b:beeper.local'),
  '!group:beeper.local': single('!group:beeper.local', { type: 'group' }),
  '!member:beeper.local': single('!member:beeper.local', { mergedIntoChatID: '!merged:beeper.com' }),
  '!merged:beeper.com': single('!merged:beeper.com', { merge: { chatIDs: ['!member:beeper.local', '!other:beeper.local'] } }),
}

async function withServer(run: (origin: string, requests: Recorded[]) => Promise<void>, createRoomStatus = 200): Promise<void> {
  const requests: Recorded[] = []
  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(request) {
      const text = await request.text()
      const path = decodeURIComponent(new URL(request.url).pathname)
      if (request.method === 'GET') {
        if (path === '/v1/chats/search') return Response.json({ items: [chats['!a:beeper.local'], chats['!b:beeper.local']], hasMore: false })
        const chat = chats[path.replace('/v1/chats/', '')]
        return chat ? Response.json(chat) : Response.json({ message: 'not found' }, { status: 404 })
      }
      requests.push({ method: request.method, path, body: text ? JSON.parse(text) : undefined })
      if (path.endsWith('/createRoom')) {
        if (createRoomStatus !== 200) return Response.json({ error: 'merge limit reached' }, { status: createRoomStatus })
        return Response.json({ room_id: '!new:beeper.com' })
      }
      return Response.json({})
    },
  })
  try {
    await run(server.url.origin, requests)
  } finally {
    server.stop(true)
  }
}

async function cli(origin: string, ...args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  const child = Bun.spawn([process.execPath, './bin/dev.js', 'chats', ...args, '--base-url', origin, '--json'], {
    cwd: cliRoot,
    env: { ...process.env, BEEPER_ACCESS_TOKEN: 'test-token', BEEPER_CLI_CONFIG_DIR: '/tmp/beeper-cli-bun-test', BEEPER_NO_LOGO: '1' },
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const [code, stdout, stderr] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()])
  return { code, stdout, stderr }
}

describe('chats merge', () => {
  it('creates a merged chat with one space child per member', async () => {
    await withServer(async (origin, requests) => {
      const result = await cli(origin, 'merge', '--chat', '!a:beeper.local', '--chat', '!b:beeper.local', '--title', 'Sam')
      expect(result.code).toBe(0)
      expect(JSON.parse(result.stdout).data).toMatchObject({ chatID: '!new:beeper.com', memberChatIDs: ['!a:beeper.local', '!b:beeper.local'] })
      expect(requests).toEqual([{
        method: 'POST',
        path: '/_matrix/client/v3/createRoom',
        body: {
          creation_content: { type: 'com.beeper.union', 'com.beeper.union': true },
          initial_state: [
            { type: 'm.room.name', state_key: '', content: { name: 'Sam' } },
            { type: 'm.space.child', state_key: '!a:beeper.local', content: { via: ['beeper.com'] } },
            { type: 'm.space.child', state_key: '!b:beeper.local', content: { via: ['beeper.com'] } },
          ],
          preset: 'private_chat',
          visibility: 'private',
        },
      }])
    })
  }, 20_000)

  it('omits the room name without --title', async () => {
    await withServer(async (origin, requests) => {
      expect((await cli(origin, 'merge', '--chat', '!a:beeper.local', '--chat', '!b:beeper.local')).code).toBe(0)
      const body = requests[0]!.body as { initial_state: Array<{ type: string }> }
      expect(body.initial_state.map(event => event.type)).toEqual(['m.space.child', 'm.space.child'])
    })
  }, 20_000)

  it.each([
    [['!a:beeper.local'], /at least two/],
    [['!a:beeper.local', '!a:beeper.local'], /at least two/],
    [['!a:beeper.local', '!group:beeper.local'], /not a 1:1 chat/],
    [['!a:beeper.local', '!member:beeper.local'], /already part of merged chat !merged:beeper\.com/],
    [['!a:beeper.local', '!merged:beeper.com'], /already a merged chat/],
  ])('rejects %j before calling the server', async (members, message) => {
    await withServer(async (origin, requests) => {
      const result = await cli(origin, 'merge', ...members.flatMap(id => ['--chat', id]))
      expect(result.code).not.toBe(0)
      expect(result.stderr).toMatch(message)
      expect(requests).toEqual([])
    })
  }, 20_000)

  it('lists the matching IDs for an ambiguous selector without offering --pick', async () => {
    await withServer(async (origin, requests) => {
      const result = await cli(origin, 'merge', '--chat', 'Sam', '--chat', '!b:beeper.local')
      expect(result.code).toBe(6)
      expect(result.stderr).toMatch(/Ambiguous chat/)
      expect(result.stderr).toMatch(/!a:beeper\.local/)
      expect(result.stderr).not.toMatch(/--pick/)
      expect(requests).toEqual([])
    })
  }, 20_000)

  it('surfaces the server error and does not retry', async () => {
    await withServer(async (origin, requests) => {
      const result = await cli(origin, 'merge', '--chat', '!a:beeper.local', '--chat', '!b:beeper.local')
      expect(result.code).not.toBe(0)
      expect(result.stderr).toMatch(/merge limit reached/)
      expect(requests).toHaveLength(1)
    }, 500)
  }, 20_000)

  it('respects --read-only', async () => {
    await withServer(async (origin, requests) => {
      for (const args of [['merge', '--chat', '!a:beeper.local', '--chat', '!b:beeper.local'], ['unmerge', '--chat', '!merged:beeper.com']]) {
        const result = await cli(origin, ...args, '--read-only')
        expect(result.code).not.toBe(0)
        expect(result.stderr).toMatch(/read-only/)
      }
      expect(requests).toEqual([])
    })
  }, 20_000)
})

describe('chats unmerge', () => {
  it('leaves the merged room', async () => {
    await withServer(async (origin, requests) => {
      const result = await cli(origin, 'unmerge', '--chat', '!merged:beeper.com')
      expect(result.code).toBe(0)
      expect(JSON.parse(result.stdout).data).toMatchObject({ chatID: '!merged:beeper.com', memberChatIDs: ['!member:beeper.local', '!other:beeper.local'] })
      expect(requests).toEqual([{ method: 'POST', path: '/_matrix/client/v3/rooms/!merged:beeper.com/leave', body: {} }])
    })
  }, 20_000)

  it.each([
    ['!member:beeper.local', /part of merged chat !merged:beeper\.com/],
    ['!a:beeper.local', /not a merged chat/],
  ])('refuses to leave %s', async (chatID, message) => {
    await withServer(async (origin, requests) => {
      const result = await cli(origin, 'unmerge', '--chat', chatID)
      expect(result.code).not.toBe(0)
      expect(result.stderr).toMatch(message)
      expect(requests).toEqual([])
    })
  }, 20_000)
})
