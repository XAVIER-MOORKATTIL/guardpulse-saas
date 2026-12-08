const QUANTIFIER = '(?:[*+?]|\\{\\d+(?:,\\d*)?\\})'
const nestedQuantifierPattern = new RegExp(
  `\\((?:\\\\.|[^()])*${QUANTIFIER}(?:\\\\.|[^()])*\\)${QUANTIFIER}`,
)

const auditRegex = (pattern) => {
  if (typeof pattern !== 'string') {
    throw new TypeError('Regex pattern must be a string.')
  }

  const findings = []
  let riskScore = 0

  try {
    new RegExp(pattern)
  } catch (error) {
    findings.push(`Invalid regular expression: ${error.message}`)
    riskScore = 100
  }

  if (/\.\*[\s\S]*\.\*/.test(pattern)) {
    findings.push('Multiple greedy .* segments can overlap and cause excessive backtracking.')
    riskScore += 40
  }

  if (nestedQuantifierPattern.test(pattern)) {
    findings.push('A quantified group contains another quantifier, which can cause exponential backtracking.')
    riskScore += 50
  }

  const hasGreedyGroup = /(?:\.\*|\.\+|\([^)]*\)[*+])/.test(pattern)
  const startsAnchored = pattern.startsWith('^')
  const endsAnchored = /(?<!\\)\$$/.test(pattern)
  if (hasGreedyGroup && (!startsAnchored || !endsAnchored)) {
    findings.push('Greedy matching is not anchored at both ends and may scan excessive input.')
    riskScore += 20
  }

  riskScore = Math.min(riskScore, 100)
  const isVulnerable = riskScore >= 40

  return {
    isVulnerable,
    complexityClass: isVulnerable ? 'O(2^n) Exponential' : 'O(n) Linear',
    riskScore,
    findings,
    safeSuggestion: isVulnerable
      ? 'Replace overlapping wildcards and nested quantifiers with specific character classes, anchors, or bounded quantifiers.'
      : 'No obvious ReDoS pattern was detected. Keep input lengths bounded and review this pattern as it evolves.',
  }
}

module.exports = auditRegex
