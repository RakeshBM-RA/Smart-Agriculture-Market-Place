const fs = require('fs');

const en = JSON.parse(fs.readFileSync('lib/locales/en.json', 'utf8'));
const kn = JSON.parse(fs.readFileSync('lib/locales/kn.json', 'utf8'));
const hi = JSON.parse(fs.readFileSync('lib/locales/hi.json', 'utf8'));

const enKeys = Object.keys(en);
const knKeys = new Set(Object.keys(kn));
const hiKeys = new Set(Object.keys(hi));

const missingInKn = enKeys.filter(k => !knKeys.has(k));
const missingInHi = enKeys.filter(k => !hiKeys.has(k));

console.log('Total en keys:', enKeys.length);
console.log('Total kn keys:', Object.keys(kn).length);
console.log('Total hi keys:', Object.keys(hi).length);

console.log('Missing in kn:', missingInKn.length, missingInKn.slice(0, 10));
console.log('Missing in hi:', missingInHi.length, missingInHi.slice(0, 10));
