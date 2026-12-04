import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./client', () => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  del: vi.fn(),
}))

import { get } from './client'
import {
  getNotificationChannel,
  getNotificationRule,
  listNotificationChannels,
  listNotificationDeliveryLogs,
  listNotificationRules,
} from './notifications'

const mockedGet = vi.mocked(get)

describe('notification response adapters', () => {
  beforeEach(() => mockedGet.mockReset())

  it('maps channel snake_case fields for the UI', async () => {
    mockedGet.mockResolvedValue([
      {
        id: 1,
        tenantId: 'ta',
        channelCode: 'mail',
        channelName: 'Mail',
        channelType: 'EMAIL',
        configJson: {},
        enabled: true,
        createdAt: '2026-09-21T00:00:00Z',
      },
    ] as never)

    await expect(listNotificationChannels('ta')).resolves.toMatchObject([
      {
        id: 1,
        tenantId: 'ta',
        channelCode: 'mail',
        channelName: 'Mail',
        channelType: 'EMAIL',
        configJson: {},
        createdAt: '2026-09-21T00:00:00Z',
      },
    ])
  })

  it('maps rule and delivery snake_case fields for the UI', async () => {
    mockedGet
      .mockResolvedValueOnce([
        {
          id: 2,
          tenantId: 'ta',
          ruleName: 'Failures',
          channelCode: 'mail',
          eventTypes: 'JOB_FAILED',
        },
      ] as never)
      .mockResolvedValueOnce([
        {
          id: 3,
          tenantId: 'ta',
          ruleId: 2,
          channelCode: 'mail',
          eventType: 'JOB_FAILED',
          deliveryStatus: 'SUCCESS',
        },
      ] as never)

    await expect(listNotificationRules('ta')).resolves.toMatchObject([
      {
        tenantId: 'ta',
        ruleName: 'Failures',
        channelCode: 'mail',
        eventTypes: 'JOB_FAILED',
      },
    ])
    await expect(listNotificationDeliveryLogs('ta')).resolves.toMatchObject([
      {
        tenantId: 'ta',
        ruleId: 2,
        channelCode: 'mail',
        eventType: 'JOB_FAILED',
        deliveryStatus: 'SUCCESS',
      },
    ])
  })

  it('returns a channel and a rule by identifier', async () => {
    mockedGet
      .mockResolvedValueOnce({
        id: 1,
        tenantId: 'ta',
        channelCode: 'mail',
        channelName: 'Mail',
        channelType: 'EMAIL',
      } as never)
      .mockResolvedValueOnce({
        id: 2,
        tenantId: 'ta',
        ruleName: 'Failures',
        channelCode: 'mail',
        eventTypes: 'JOB_FAILED',
      } as never)

    await expect(getNotificationChannel('mail', 'ta')).resolves.toMatchObject({
      channelCode: 'mail',
      channelName: 'Mail',
    })
    await expect(getNotificationRule(2, 'ta')).resolves.toMatchObject({
      ruleName: 'Failures',
      channelCode: 'mail',
    })
  })

  it('preserves masked JSON and maps delivery diagnostics from the wire response', async () => {
    mockedGet.mockResolvedValue([
      {
        id: 3,
        tenantId: 'ta',
        channelCode: 'mail',
        eventType: 'JOB_FAILED',
        deliveryStatus: 'FAILED',
        attempt: 2,
        errorMessage: 'connection unavailable',
        payloadJson: { token: '****', message: 'example' },
        errorArgs: { password: '****' },
      },
    ] as never)

    await expect(listNotificationDeliveryLogs('ta')).resolves.toMatchObject([
      {
        channelCode: 'mail',
        attempt: 2,
        errorMessage: 'connection unavailable',
        payloadJson: { token: '****', message: 'example' },
        errorArgs: { password: '****' },
      },
    ])
  })
})
