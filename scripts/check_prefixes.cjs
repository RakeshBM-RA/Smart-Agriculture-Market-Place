const fs = require('fs');
const en = JSON.parse(fs.readFileSync('lib/locales/en.json', 'utf8'));

const prefixes = {};
Object.keys(en).forEach(k => {
  const prefix = k.includes('.') ? k.split('.')[0] : 'root';
  prefixes[prefix] = (prefixes[prefix] || 0) + 1;
});

console.log('Key prefixes in en.json:');
console.table(prefixes);
