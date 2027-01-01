import { describe, expect, it } from 'vitest'
import {
  buildSupportTelegramText,
  normalizeImageIds,
  normalizeSupportBody,
  previewOf,
  sniffImageMime,
} from '../src/lib/support/chat'

describe('support chat helpers', () => {
  it('keeps text and image ids within limits', () => {
    expect(normalizeSupportBody('  hello  ')).toBe('hello')
    expect(normalizeSupportBody('x'.repeat(2001))).toBeNull()
    expect(normalizeImageIds(['a'.repeat(32)])).toEqual(['a'.repeat(32)])
    expect(normalizeImageIds(['not-an-id'])).toBeNull()
    expect(normalizeImageIds(['a'.repeat(32), 'a'.repeat(32)])).toEqual(['a'.repeat(32)])
  })

  it('represents images as text in previews and Telegram notices', () => {
    expect(previewOf('', 2)).toBe('[2 images]')
    const text = buildSupportTelegramText({
      conversation: {
        id: 12,
        user_id: null,
        visitor_name: 'Ada',
        visitor_email: 'ada@example.com',
        page_url: '/pricing',
      } as any,
      body: 'Need help with an invoice',
      imageCount: 1,
      sentAt: new Date('2026-12-31T16:00:00.000Z'),
      firstMessage: true,
    })
    expect(text).toContain('CPS support · new conversation #12')
    expect(text).toContain('From: Ada <ada@example.com> (guest)')
    expect(text).toContain('Need help with an invoice')
    expect(text).toContain('[1 image attached]')
    expect(text).toContain('/admin/support?c=12')
    expect(text).toContain('UTC+8')
  })

  it('sniffs common image types from magic bytes', () => {
    expect(sniffImageMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))).toBe('image/png')
    expect(sniffImageMime(Buffer.from([0xff, 0xd8, 0xff, 0x00]))).toBe('image/jpeg')
    expect(sniffImageMime(Buffer.from('GIF89a'))).toBe('image/gif')
    expect(sniffImageMime(Buffer.from('not-an-image'))).toBeNull()
  })
})
