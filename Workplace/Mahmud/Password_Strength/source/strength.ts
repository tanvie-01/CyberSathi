export type StrengthLevel = 0 | 1 | 2 | 3 | 4
export type StrengthLevelKey = 'veryWeak' | 'weak' | 'fair' | 'strong' | 'veryStrong'
export type PasswordStrengthResult = { level: StrengthLevel; levelKey: StrengthLevelKey; lengthGraphemes: number; feedbackKeys: string[]; meetsTarget: boolean }

const DEFAULT_USER_INPUTS = ['cybersathi', 'cyber', 'sathi']
const BLOCKLIST = ['cybersathi', 'cyber sathi', 'bangladesh', 'dhaka', 'amarsonarbangla', 'joybangla', 'password', '12345678', 'qwerty', 'correct horse battery staple', 'correcthorsebatterystaple']
const LEVEL_KEYS: StrengthLevelKey[] = ['veryWeak', 'weak', 'fair', 'strong', 'veryStrong']
type Zxcvbn = (password: string, userInputs: string[]) => { score: StrengthLevel; sequence: Array<{ pattern: string; dictionaryName?: string; regexName?: string }> }
let evaluatorPromise: Promise<Zxcvbn> | undefined
let compromisedPasswordsPromise: Promise<Set<string>> | undefined

function loadEvaluator() {
  evaluatorPromise ??= Promise.all([import('@zxcvbn-ts/core'), import('@zxcvbn-ts/language-common'), import('@zxcvbn-ts/language-en')]).then(([core, common, english]) => {
    const evaluator = new core.ZxcvbnFactory({ dictionary: { ...common.dictionary, ...english.dictionary }, graphs: common.adjacencyGraphs, translations: english.translations, maxLength: 128 })
    return (password: string, userInputs: string[]) => evaluator.check(password, userInputs)
  })
  return evaluatorPromise
}

function loadCompromisedPasswords() {
  compromisedPasswordsPromise ??= import('./data/100k-most-used-passwords-NCSC.txt?raw').then(({ default: raw }) => new Set(
    raw.split(/\r?\n/)
      .map(normalized)
      .filter((entry) => countGraphemes(entry) >= 4),
  ))
  return compromisedPasswordsPromise
}

export function countGraphemes(value: string): number {
  return graphemes(value).length
}

function graphemes(value: string): string[] {
  if (typeof Intl.Segmenter === 'function') return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value), ({ segment }) => segment)
  return Array.from(value)
}

function normalized(value: string) { return value.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, '') }

// Only ASCII digits and punctuation are suffixes. In particular, this leaves Bangla intact.
function withoutCommonSuffix(value: string) { return value.replace(/[\x21-\x40\x5b-\x60\x7b-\x7e]+$/g, '') }

function containedEntry(password: string, entries: string[]) {
  const candidate = normalized(password)
  return entries.map(normalized).filter((entry) => countGraphemes(entry) >= 4).find((entry) => candidate.includes(entry))
}

function hasNearRepeat(chars: string[]) {
  if (chars.length < 8) return false
  for (let width = 1; width <= Math.min(4, chars.length); width += 1) {
    const positions = new Map<string, number[]>()
    for (let index = 0; index <= chars.length - width; index += 1) {
      const unit = chars.slice(index, index + width).join('')
      positions.set(unit, [...(positions.get(unit) ?? []), index])
    }
    for (const starts of positions.values()) {
      const covered = new Set<number>()
      for (const start of starts) for (let offset = 0; offset < width; offset += 1) covered.add(start + offset)
      if (covered.size / chars.length >= 0.7) return true
    }
  }
  return false
}

export async function evaluatePassword(password: string, userInputs = DEFAULT_USER_INPUTS): Promise<PasswordStrengthResult> {
  const lengthGraphemes = countGraphemes(password)
  const lowerGraphemes = graphemes(password.normalize('NFKC').toLocaleLowerCase())
  const distinct = new Set(lowerGraphemes).size
  const lowDiversity = distinct <= 3 || (lengthGraphemes >= 12 && distinct / lengthGraphemes < 0.2)
  const nearRepeat = hasNearRepeat(lowerGraphemes)
  const blocklistMatch = containedEntry(password, BLOCKLIST)
  const userInputMatch = containedEntry(password, userInputs)
  const blocklisted = Boolean(blocklistMatch)
  const obviousKeyboardPattern = /(?:qwerty|asdf|zxcv|qazwsx)/i.test(password.replace(/\s+/g, ''))
  const hasYear = /(?:19|20)\d{2}/.test(password)
  const [evaluator, compromisedPasswords] = await Promise.all([loadEvaluator(), loadCompromisedPasswords()])
  const normalizedPassword = normalized(password)
  const breached = compromisedPasswords.has(normalizedPassword) || compromisedPasswords.has(withoutCommonSuffix(normalizedPassword))
  const result = evaluator(password, userInputs)
  let level = result.score
  if (lengthGraphemes < 8) level = 0
  else if (lengthGraphemes < 15) level = Math.min(level, 2) as StrengthLevel
  if (obviousKeyboardPattern) level = Math.min(level, 1) as StrengthLevel
  if (lowDiversity || nearRepeat) level = Math.min(level, 1) as StrengthLevel
  const feedback = new Set<string>()
  if (breached) feedback.add('breached')
  if (blocklisted) feedback.add('blocklisted')
  if (userInputMatch) feedback.add('containsUserInfo')
  if (lowDiversity || nearRepeat) feedback.add('repeated')
  if (obviousKeyboardPattern) feedback.add('keyboardPattern')
  if (hasYear) feedback.add('dateOrYear')
  if (lengthGraphemes < 8) feedback.add('tooShort'); else if (lengthGraphemes < 15) feedback.add('belowTarget')
  for (const match of result.sequence) {
    if (match.pattern === 'repeat') feedback.add('repeated')
    if (match.pattern === 'sequence' || match.pattern === 'wordSequence') feedback.add('sequence')
    if (match.pattern === 'spatial') feedback.add('keyboardPattern')
    if (match.pattern === 'date' || (match.pattern === 'regex' && match.regexName === 'recentYear')) feedback.add('dateOrYear')
    if (match.pattern === 'dictionary' && match.dictionaryName === 'userInputs') feedback.add('containsUserInfo')
    // Dictionary words are fine inside a strong passphrase; only warn when they actually weaken the result.
    if (match.pattern === 'dictionary' && match.dictionaryName !== 'userInputs' && level < 3) feedback.add('commonPassword')
  }
  const containedMatch = blocklistMatch ?? userInputMatch
  if (containedMatch) {
    level = Math.min(level, 2) as StrengthLevel
    const remainder = normalized(password).replace(containedMatch, '')
    if (countGraphemes(remainder) < 8 || /^[\d\p{P}\p{S}]*$/u.test(remainder)) level = 0
  }
  const weaknessKeys = ['repeated', 'sequence', 'keyboardPattern', 'dateOrYear', 'blocklisted', 'containsUserInfo', 'commonPassword']
  if (weaknessKeys.some((key) => feedback.has(key))) level = Math.min(level, 2) as StrengthLevel
  if (blocklisted && hasYear) level = Math.min(level, 1) as StrengthLevel
  if (breached) level = 0
  if (level < 3 && lengthGraphemes >= 15) feedback.add('usePassphrase')
  if (level >= 3 && lengthGraphemes >= 15) feedback.add('goodLength')
  return { level, levelKey: LEVEL_KEYS[level], lengthGraphemes, feedbackKeys: [...feedback], meetsTarget: lengthGraphemes >= 15 && level >= 3 }
}
