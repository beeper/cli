import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'bun:test'

const cliRoot = fileURLToPath(new URL('..', import.meta.url))

type Recorded = { method: string; path: string; body: unknown }

const labels = [
  { id: '!work:beeper.com', name: 'Work' },
  { id: '!dup1:beeper.com', name: 'Clients' },
  { id: '!dup2:beeper.com', name: 'Clients' },
]
const chats: Record<string, { id: string; localChatID: string; title: string }> = {
  '!a:beeper.local': { id: '!a:beeper.local', localChatID: '101', title: 'Sam' },
  '!b:beeper.local': { id: '!b:beeper.local', localChatID: '102', title: 'Pat' },
}

async function withServer(run: (origin: string, requests: Recorded[]) => Promise<void>, writeStatus = 200): Promise<void> {
  const requests: Recorded[] = []
  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(request) {
      const text = await request.text()
      const path = decodeURIComponent(new URL(request.url).pathname)
      if (request.method === 'GET') {
        if (path === '/v1/labels') return Response.json(labels)
        const selector = path.replace('/v1/chats/', '')
        const chat = chats[selector] ?? Object.values(chats).find(item => item.localChatID === selector)
        return chat ? Response.json(chat) : Response.json({ message: 'not found' }, { status: 404 })
      }
      requests.push({ method: request.method, path, body: text ? JSON.parse(text) : undefined })
      if (writeStatus !== 200) return Response.json({ error: 'label limit reached' }, { status: writeStatus })
      return Response.json(path.endsWith('/createRoom') ? { room_id: '!new:beeper.com' } : {})
    },
  })
  try {
    await run(server.url.origin, requests)
  } finally {
    server.stop(true)
  }
}

async function cli(origin: string, ...args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  const child = Bun.spawn([process.execPath, './bin/dev.js', 'labels', ...args, '--base-url', origin, '--json'], {
    cwd: cliRoot,
    env: { ...process.env, BEEPER_ACCESS_TOKEN: 'test-token', BEEPER_CLI_CONFIG_DIR: '/tmp/beeper-cli-bun-test', BEEPER_NO_LOGO: '1' },
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const [code, stdout, stderr] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()])
  return { code, stdout, stderr }
}

const createRoom = (children: string[]) => ({
  method: 'POST',
  path: '/_matrix/client/v3/createRoom',
  body: {
    creation_content: { type: 'm.space', 'com.beeper.label': true },
    initial_state: [
      { type: 'm.room.name', state_key: '', content: { name: 'Family' } },
      ...children.map(id => ({ type: 'm.space.child', state_key: id, content: { via: ['beeper.com'] } })),
    ],
    preset: 'private_chat',
    visibility: 'private',
  },
})

describe('labels create', () => {
  it('creates an empty label', async () => {
    await withServer(async (origin, requests) => {
      const result = await cli(origin, 'create', 'Family')
      expect(result.code).toBe(0)
      expect(JSON.parse(result.stdout).data).toMatchObject({ id: '!new:beeper.com', name: 'Family', chatIDs: [] })
      expect(requests).toEqual([createRoom([])])
    })
  }, 20_000)

  it('adds each --chat once as a space child, by Matrix chat ID', async () => {
    await withServer(async (origin, requests) => {
      const result = await cli(origin, 'create', 'Family', '--chat', '101', '--chat', '!b:beeper.local', '--chat', '!a:beeper.local')
      expect(result.code).toBe(0)
      expect(requests).toEqual([createRoom(['!a:beeper.local', '!b:beeper.local'])])
    })
  }, 20_000)

  it('trims the name and rejects an empty one', async () => {
    await withServer(async (origin, requests) => {
      expect((await cli(origin, 'create', '  Family ')).code).toBe(0)
      expect(requests).toEqual([createRoom([])])

      const empty = await cli(origin, 'create', '  ')
      expect(empty.code).toBe(2)
      expect(empty.stderr).toMatch(/cannot be empty/)
      expect(requests).toHaveLength(1)
    })
  }, 20_000)

  it('surfaces the server error and does not retry', async () => {
    await withServer(async (origin, requests) => {
      const result = await cli(origin, 'create', 'Family')
      expect(result.code).not.toBe(0)
      expect(result.stderr).toMatch(/label limit reached/)
      expect(requests).toHaveLength(1)
    }, 500)
  }, 20_000)
})

describe('labels delete', () => {
  it.each([['Work'], ['work'], ['!work:beeper.com']])('leaves the label room for %s', async selector => {
    await withServer(async (origin, requests) => {
      const result = await cli(origin, 'delete', selector)
      expect(result.code).toBe(0)
      expect(JSON.parse(result.stdout).data).toMatchObject({ id: '!work:beeper.com', name: 'Work' })
      expect(requests).toEqual([{ method: 'POST', path: '/_matrix/client/v3/rooms/!work:beeper.com/leave', body: {} }])
    })
  }, 20_000)

  it.each([
    ['!a:beeper.local', 5, /No label matches/],
    ['Missing', 5, /No label matches/],
    ['Clients', 6, /Ambiguous label[\s\S]*!dup1:beeper\.com[\s\S]*!dup2:beeper\.com/],
  ])('refuses %s without leaving any room', async (selector, code, message) => {
    await withServer(async (origin, requests) => {
      const result = await cli(origin, 'delete', selector)
      expect(result.code).toBe(code)
      expect(result.stderr).toMatch(message)
      expect(requests).toEqual([])
    })
  }, 20_000)
})

describe('labels --read-only', () => {
  it('rejects create and delete', async () => {
    await withServer(async (origin, requests) => {
      for (const args of [['create', 'Family'], ['delete', 'Work']]) {
        const result = await cli(origin, ...args, '--read-only')
        expect(result.code).not.toBe(0)
        expect(result.stderr).toMatch(/read-only/)
      }
      expect(requests).toEqual([])
    })
  }, 20_000)
})
