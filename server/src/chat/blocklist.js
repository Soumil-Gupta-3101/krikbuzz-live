// Local English and Hindi/Hinglish abuse/harassment blocklist.
const BLOCKED_TERMS = [
  // English
  'fuck',
  'fucker',
  'fucking',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'dick',
  'cunt',
  'slut',
  'whore',
  'retard',
  'faggot',
  'kys',
  'kill yourself',
  // Hindi / Hinglish
  'madarchod',
  'behenchod',
  'bhenchod',
  'bhosdike',
  'bhosdi',
  'chutiya',
  'chutiye',
  'harami',
  'haramkhor',
  'kamina',
  'kamine',
  'kutte',
  'kutti',
  'gaandu',
  'gandu',
  'randi',
  'lauda',
  'loda',
  'mc',
  'bc',
];

const NORMALIZED_PATTERNS = BLOCKED_TERMS.map((term) => {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i');
});

/**
 * Normalize common leetspeak substitutions for blocklist matching.
 * @param {string} text
 * @returns {string}
 */
function normalizeText(text) {
  return text
    .toLowerCase()
    .replaceAll('0', 'o')
    .replaceAll('1', 'i')
    .replaceAll('3', 'e')
    .replaceAll('4', 'a')
    .replaceAll('5', 's')
    .replaceAll('@', 'a')
    .replaceAll('$', 's');
}

/**
 * Check whether text matches the local English + Hindi/Hinglish blocklist.
 * @param {string} text
 * @returns {boolean}
 */
export function isBlockedByList(text) {
  const normalized = normalizeText(text);
  return NORMALIZED_PATTERNS.some((re) => re.test(text) || re.test(normalized));
}
