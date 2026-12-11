import { describe, expect, it } from 'vitest'
import {
  AiTextAttachmentError,
  aiPromptCombinedLength,
  aiPromptWithAttachment,
  isSupportedAiTextFile,
  readAiTextAttachment,
} from './aiTextAttachment'

describe('readAiTextAttachment', () => {
  it('reads a small UTF-8 text file', async () => {
    const file = new File(['job failed'], 'incident.log')
    expect(isSupportedAiTextFile(file)).toBe(true)
    expect(await readAiTextAttachment(file)).toEqual({ name: 'incident.log', text: 'job failed' })
  })

  it('rejects unsupported, oversized, and invalid UTF-8 files', async () => {
    expect(isSupportedAiTextFile(new File(['a'], 'image.png'))).toBe(false)
    await expect(readAiTextAttachment(new File(['a'], 'image.png'))).rejects.toMatchObject({
      reason: 'type',
    })
    await expect(
      readAiTextAttachment(new File(['x'.repeat(8193)], 'large.txt')),
    ).rejects.toMatchObject({ reason: 'size' })
    await expect(
      readAiTextAttachment(new File([new Uint8Array([0xff])], 'bad.md')),
    ).rejects.toMatchObject({ reason: 'encoding' })
  })
})

describe('aiPromptWithAttachment', () => {
  it('keeps the question first, supports up to 3 text files, and bounds total chars', () => {
    expect(aiPromptWithAttachment('Why?', { name: 'trace.log', text: 'ERROR' })).toContain(
      'Why?\n\n[Reference file: trace.log]\nERROR',
    )
    const multi = aiPromptWithAttachment('Compare logs', [
      { name: 'a.log', text: 'ERR_1' },
      { name: 'b.log', text: 'ERR_2' },
    ])
    expect(multi).toContain('[Reference file: a.log]\nERR_1\n[/Reference file]')
    expect(multi).toContain('[Reference file: b.log]\nERR_2\n[/Reference file]')
    expect(
      aiPromptCombinedLength('Compare logs', [{ name: 'a.log', text: 'x'.repeat(4000) }]),
    ).toBeGreaterThan(4000)

    expect(() =>
      aiPromptWithAttachment('Why?', { name: 'long.log', text: 'x'.repeat(4000) }),
    ).toThrow(AiTextAttachmentError)
    expect(() =>
      aiPromptWithAttachment('Too many', [
        { name: '1.log', text: 'a' },
        { name: '2.log', text: 'b' },
        { name: '3.log', text: 'c' },
        { name: '4.log', text: 'd' },
      ]),
    ).toThrow(AiTextAttachmentError)
  })
})
