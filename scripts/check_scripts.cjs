const fs = require('fs');

const en = JSON.parse(fs.readFileSync('lib/locales/en.json', 'utf8'));
const kn = JSON.parse(fs.readFileSync('lib/locales/kn.json', 'utf8'));
const hi = JSON.parse(fs.readFileSync('lib/locales/hi.json', 'utf8'));

// Kannada Unicode range: \u0C80-\u0CFF
const kannadaRegex = /[\u0C80-\u0CFF]/;
// Devanagari Unicode range: \u0900-\u097F
const devanagariRegex = /[\u0900-\u097F]/;

let knHasKannada = 0;
let knEnglishOnly = 0;

let hiHasDevanagari = 0;
let hiEnglishOnly = 0;

Object.keys(en).forEach(k => {
  if (kannadaRegex.test(kn[k])) {
    knHasKannada++;
  } else {
    knEnglishOnly++;
  }

  if (devanagariRegex.test(hi[k])) {
    hiHasDevanagari++;
  } else {
    hiEnglishOnly++;
  }
});

console.log('Kannada stats:');
console.log('  Keys with real Kannada script:', knHasKannada);
console.log('  Keys with untranslated English:', knEnglishOnly);

console.log('\nHindi stats:');
console.log('  Keys with real Devanagari script:', hiHasDevanagari);
console.log('  Keys with untranslated English:', hiEnglishOnly);
