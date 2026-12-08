import { describe, expect, test } from 'vitest'
import { countGraphemes, evaluatePassword } from './strength'

describe('evaluatePassword', () => {
  test.each(['iloveyou', 'sunshine', 'football'])('marks known leaked password %s as breached', async (password) => {
    const result = await evaluatePassword(password)
    expect(result.level).toBe(0)
    expect(result.feedbackKeys[0]).toBe('breached')
  })

  test('matches a leaked password after stripping an ASCII suffix', async () => {
    const result = await evaluatePassword('Sunshine2024!')
    expect(result.level).toBe(0)
    expect(result.feedbackKeys[0]).toBe('breached')
  })

  test.each(['mY7#qL9!vR2$kW5@', 'নীল আকাশে সাদা মেঘ ভাসে রোজ'])('does not flag unrelated password %s as breached', async (password) => {
    expect((await evaluatePassword(password)).feedbackKeys).not.toContain('breached')
  })

  test.each([
    ['ioioioioioioioioioiooioioioioioioio', 1],
    ['ioioioioioioioioioioioioioioioioioio', 1],
    ['ilovebangladesh2024forever', 2],
    ['Tanvir@CyberSathi2026', 1],
    ['correct horse battery staple', 1],
    ['a'.repeat(30), 0],
    ['abcdefghijklmnopqrstuvwxyz', 0],
    ['passwordpasswordpassword', 0],
  ] as const)('caps observed weak password %s at level %i', async (password, maximum) => {
    expect((await evaluatePassword(password)).level).toBeLessThanOrEqual(maximum)
  })

  test.each([
    'mY7#qL9!vR2$kW5@',
    'orchid telescope velvet canoe',
    'river candle ocean tiger',
  ])('keeps observed strong password %s at strong or better', async (password) => {
    expect((await evaluatePassword(password)).level).toBeGreaterThanOrEqual(3)
  })

  test('detects low diversity independently of zxcvbn', async () => {
    const result = await evaluatePassword('aaabbbcccaaabbbccc')
    expect(result.level).toBeLessThanOrEqual(1)
    expect(result.feedbackKeys).toContain('repeated')
  })

  test('detects a near-repeat with a broken unit', async () => {
    const result = await evaluatePassword('abcabcabcXabcabcabc')
    expect(result.level).toBeLessThanOrEqual(1)
    expect(result.feedbackKeys).toContain('repeated')
  })

  test('never combines Strong or Very strong with weakness feedback', async () => {
    const weaknessKeys = ['repeated', 'sequence', 'keyboardPattern', 'dateOrYear', 'blocklisted', 'containsUserInfo', 'commonPassword']
    const passwords = ['ioioioioioioioioioiooioioioioioioio', 'ilovebangladesh2024forever', 'Tanvir@CyberSathi2026', 'correct horse battery staple', 'abcdefghijklmnopqrstuvwxyz', 'mY7#qL9!vR2$kW5@', 'orchid telescope velvet canoe', 'river candle ocean tiger']
    for (const password of passwords) {
      const result = await evaluatePassword(password)
      if (result.feedbackKeys.some((key) => weaknessKeys.includes(key))) expect(result.level).toBeLessThanOrEqual(2)
    }
  })

  test.each(['abc', 'password', '12345678', 'cybersathi2026'])(`marks %s very weak`, async (password) => {
    const result = await evaluatePassword(password)
    expect(result.level).toBe(0)
    if (password.startsWith('cybersathi')) expect(result.feedbackKeys).toContain('blocklisted')
  })
  test('detects repetition', async () => { const result = await evaluatePassword('aaaaaaaaaaaaaaaa'); expect(result.level).toBeLessThanOrEqual(1); expect(result.feedbackKeys).toContain('repeated') })
  test('detects keyboard patterns', async () => { const result = await evaluatePassword('qwertyuiopasdfg'); expect(result.level).toBeLessThanOrEqual(1); expect(result.feedbackKeys).toContain('keyboardPattern') })
  test('caps passwords under target at fair', async () => { expect((await evaluatePassword('vN7!kP2@zQ9$xR')).level).toBeLessThanOrEqual(2) })
  test('accepts a long unrelated passphrase', async () => { const result = await evaluatePassword('orchid telescope velvet canoe'); expect(result.level).toBeGreaterThanOrEqual(3); expect(result.meetsTarget).toBe(true) })
  test('counts Bangla graphemes and accepts Unicode/spaces', async () => { const value = 'নীল আকাশে সাদা মেঘ ভাসে রোজ'; const result = await evaluatePassword(value); expect(result.lengthGraphemes).toBe(countGraphemes(value)); expect(result.lengthGraphemes).toBeGreaterThanOrEqual(15) })
  test.each([64, 100])('evaluates %i characters without truncation', async (length) => { expect((await evaluatePassword('x'.repeat(length))).lengthGraphemes).toBe(length) })
  test('does not require uppercase or symbols', async () => { const result = await evaluatePassword('orbit meadow lantern pebble'); expect(result.meetsTarget).toBe(true) })
  test('does not warn about common words inside a strong passphrase', async () => {
    const result = await evaluatePassword('river candle ocean tiger')
    expect(result.level).toBeGreaterThanOrEqual(3)
    expect(result.feedbackKeys).not.toContain('commonPassword')
  })
  test('meetsTarget agrees with the final level when a keyboard pattern caps it', async () => {
    const result = await evaluatePassword('qwertyXk9#mPz2vLr8nQ')
    expect(result.level).toBeLessThanOrEqual(1)
    expect(result.meetsTarget).toBe(false)
  })
  test('blocklists local words with a year or symbol suffix', async () => {
    const result = await evaluatePassword('Dhaka2024!')
    expect(result.level).toBe(0)
    expect(result.feedbackKeys).toContain('blocklisted')
  })
  test('does not blocklist a Bangla passphrase', async () => {
    const result = await evaluatePassword('নীল আকাশে সাদা মেঘ ভাসে রোজ')
    expect(result.feedbackKeys).not.toContain('blocklisted')
    expect(result.level).toBeGreaterThan(0)
  })
  test('does not blocklist digit-only or symbol-only input by accident', async () => {
    expect((await evaluatePassword('!@#$%^&*()_+{}|:<>?')).feedbackKeys).not.toContain('blocklisted')
  })
})
