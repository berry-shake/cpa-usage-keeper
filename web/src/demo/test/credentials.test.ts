// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest'
import { DemoData } from '../data'
import { defaultPrice } from '../pricing'
import type { Sample } from '../scenario'
import { createDemoTransport, DEMO_API_KEY, DEMO_PASSWORD } from '../transport'
import type { UsageCredentialsResponse } from '@/lib/types'

const now = Date.parse('2026-11-13T12:00:00Z')
const sample = (input: number, overrides: Partial<Sample> = {}): Sample => ({
  age_seconds: 0, identity: 'codex-pro20', auth_type: 1, key: 'key-1', model: 'alpha', failed: false,
  latency_ms: 1000, ttft_ms: 100, input_tokens: input, output_tokens: input / 5, reasoning_tokens: input / 10,
  cache_read_tokens: input * 3 / 10, cache_creation_tokens: input / 10, total_tokens: input * 6 / 5,
  ...overrides,
})
const fixtures = [
  sample(10),
  sample(20, { age_seconds: 60, failed: true }),
  sample(30, { age_seconds: 120, model: 'beta', key: 'key-2' }),
  sample(40, { age_seconds: 180, identity: 'openai-api', auth_type: 2 }),
  sample(990, { age_seconds: 240, identity: 'unknown-identity' }),
  sample(770, { age_seconds: 8 * 3600 + 1 }),
]
const makeData = (samples = fixtures) => {
  const data = new DemoData(() => now, undefined, samples)
  for (const event of data.all()) {
    event.cost_usd = event.failed ? 0 : event.tokens.input_tokens / 10
    event.cost_available = !event.failed
  }
  return data
}
const scope = (query = 'range=8h') => new URLSearchParams(query)

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('demo credential statistics', () => {
  it('aggregates successful and failed requests, all token fields, stored prices and models for both identity kinds', () => {
    const response = makeData().credentials(scope())
    expect(response.credentials).toHaveLength(2)
    const oauth = response.credentials.find(item => item.source_key === 'auth:codex-pro20')!
    expect(oauth).toMatchObject({
      source: 'codex-pro20', source_type: 'codex', success_count: 2, failure_count: 1, total_count: 3,
      input_tokens: 60, output_tokens: 12, reasoning_tokens: 6, cached_tokens: 18, cache_read_tokens: 18,
      cache_creation_tokens: 6, total_tokens: 72, total_cost: 4, cost_available: false,
    })
    expect(oauth.models?.map(model => model.model)).toEqual(['alpha', 'beta'])
    expect(oauth.models?.[0]).toMatchObject({ success_count: 1, failure_count: 1, total_count: 2, total_tokens: 36, total_cost: 1, cost_available: false })
    expect(oauth.models?.[1]).toMatchObject({ total_count: 1, total_tokens: 36, total_cost: 3, cost_available: true })
    expect(response.credentials.find(item => item.source_key === 'provider:openai-api')).toMatchObject({
      source_type: 'openai', success_count: 1, failure_count: 0, total_count: 1, total_tokens: 48, total_cost: 4, cost_available: true,
    })
  })

  it('scopes by API key and ignores request-event-only filters, including the lifetime-query shortcut', () => {
    const data = makeData()
    const keyOne = data.credentials(scope('range=8h&api_key_id=key-1'))
    expect(keyOne.credentials.find(item => item.source_key === 'auth:codex-pro20')).toMatchObject({ total_count: 2, total_tokens: 36, total_cost: 1 })
    const keyTwo = data.credentials(scope('range=8h&api_key_id=key-2'))
    expect(keyTwo.credentials).toHaveLength(1)
    expect(keyTwo.credentials[0]).toMatchObject({ total_count: 1, total_tokens: 36, total_cost: 3 })
    expect(data.credentials(scope('range=8h&api_key_id=key-1&model=absent&source=missing&auth_type=2&result=success'))).toEqual(keyOne)
    expect(data.credentials(scope('source=missing&auth_type=2'))).toEqual(data.credentials(scope()))
    expect(data.credentials(scope('range=8h&api_key_id=unknown'))).toEqual({ credentials: [] })
  })

  it('uses inclusive rolling bounds and half-open custom hour/day bounds without an unbounded fallback', () => {
    const data = makeData([
      sample(10, { age_seconds: 0 }), sample(20, { age_seconds: 3600 }),
      sample(30, { age_seconds: 8 * 3600 }), sample(40, { age_seconds: 8 * 3600 + 1 }),
    ])
    expect(data.credentials(scope()).credentials[0].total_count).toBe(3)
    expect(data.credentials(scope('range=custom&unit=hour&start=2026-11-13T04:00:00Z&end=2026-11-13T11:00:00Z')).credentials[0]).toMatchObject({ total_count: 2, input_tokens: 50 })
    expect(data.credentials(scope('range=custom&unit=day&start=2026-11-12&end=2026-11-12'))).toEqual({ credentials: [] })
    expect(() => data.credentials(scope('range=invalid'))).toThrow('invalid range')
  })

  it('retains deleted identity history, skips unknown identities and keeps stable bucket keys across provider alias edits', () => {
    const data = makeData()
    const before = data.credentials(scope())
    data.markIdentityDeleted('codex-pro20')
    expect(data.credentials(scope())).toEqual(before)
    data.setIdentityAlias('openai-api', 'Friendly upstream')
    const provider = data.credentials(scope()).credentials.find(item => item.source_key === 'provider:openai-api')!
    expect(provider).toMatchObject({ source: 'Friendly upstream', source_key: 'provider:openai-api', total_count: 1, total_tokens: 48 })
    data.setIdentityAlias('openai-api', 'sk-secret-looking-value')
    expect(data.credentials(scope()).credentials.find(item => item.source_key === provider.source_key)?.source).not.toContain('sk-')
  })

  it('sorts equally frequent models by name and normalizes blank model names', () => {
    const data = makeData([sample(10, { model: 'zeta' }), sample(10, { model: ' beta ' }), sample(10, { model: ' ' })])
    expect(data.credentials(scope()).credentials[0].models?.map(model => model.model)).toEqual(['beta', 'unknown', 'zeta'])
    expect(makeData([]).credentials(scope())).toEqual({ credentials: [] })
  })

  it('never reprices persisted events after the current pricing configuration changes', () => {
    let multiplier = 1
    const data = new DemoData(() => now, model => ({ ...defaultPrice(model, 0), model_multiplier: multiplier }), [sample(1000)])
    const before = data.credentials(scope())
    multiplier = 100
    expect(data.credentials(scope())).toEqual(before)
    data.all()[0].cost_usd = undefined
    expect(() => data.credentials(scope())).toThrow('unbackfilled credential cost')
  })

  it('serves the admin route locally, rejects anonymous and key-viewer access, and reports invalid ranges', async () => {
    const network = vi.fn(() => Promise.reject(new Error('unexpected network request')))
    vi.stubGlobal('fetch', network)
    const demo = createDemoTransport(() => now, { rankingFetch: network })
    try {
      const request = (path: string, init?: RequestInit) => demo.request('/api/v1' + path, init)
      expect((await request('/usage/credentials?range=8h')).status).toBe(401)
      await request('/auth/login', { method: 'POST', body: JSON.stringify({ password: DEMO_PASSWORD }) })
      const response = await request('/usage/credentials?range=8h&api_key_id=key-1')
      expect(response.status).toBe(200)
      const value = await response.json() as UsageCredentialsResponse
      expect(value.credentials.some(item => item.source_key?.startsWith('auth:'))).toBe(true)
      expect(value.credentials.some(item => item.source_key?.startsWith('provider:'))).toBe(true)
      const rows = demo.data.query(scope('range=8h&api_key_id=key-1'))
      expect(value.credentials.reduce((n, item) => n + item.total_count, 0)).toBe(rows.length)
      expect(value.credentials.reduce((n, item) => n + (item.total_tokens || 0), 0)).toBe(rows.reduce((n, event) => n + event.tokens.total_tokens, 0))
      expect((await request('/usage/credentials?range=invalid')).status).toBe(400)
      rows[0].cost_usd = undefined
      expect((await request('/usage/credentials?range=8h&api_key_id=key-1')).status).toBe(500)
      await request('/auth/api-key-login', { method: 'POST', body: JSON.stringify({ apiKey: DEMO_API_KEY }) })
      expect((await request('/usage/credentials?range=8h&api_key_id=key-2')).status).toBe(403)
      expect(network).not.toHaveBeenCalled()
    } finally { demo.close() }
  })
})
