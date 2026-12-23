const crypto = require('crypto');

// 32 characters, no 0/O/1/I/L to avoid confusion when read aloud to a support rep.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ID_PATTERN = /^SP-[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/;

function chunk(n) {
  let out = '';
  for (let i = 0; i < n; i++) out += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return out;
}

// ~32^10 (about 1.1e15) combinations, generated with a CSPRNG: unique in practice and not guessable.
function generateMemberId() {
  return `SP-${chunk(5)}-${chunk(5)}`;
}

function isValidMemberId(id) {
  return typeof id === 'string' && ID_PATTERN.test(id.toUpperCase());
}

module.exports = { generateMemberId, isValidMemberId };
