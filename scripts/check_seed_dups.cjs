const fs = require('fs');

const content = fs.readFileSync('lib/data/marketplaceSeedData.ts', 'utf8');

// Check products
const productIds = [];
const productNames = [];
const prodMatches = content.match(/id:\s*['"]prod-[^'"]+['"]/g) || [];
console.log('Product matches count:', prodMatches.length);

const nameMatches = content.match(/name:\s*['"][^'"]+['"]/g) || [];
console.log('Name matches count:', nameMatches.length);

// Check orders
const orderMatches = content.match(/id:\s*['"]ord-[^'"]+['"]/g) || [];
console.log('Order matches count:', orderMatches.length);

// Check notifications
const notifMatches = content.match(/id:\s*['"]notif-[^'"]+['"]/g) || [];
console.log('Notification matches count:', notifMatches.length);

// Print any duplicates
function findDuplicates(arr) {
  const seen = new Set();
  const dups = [];
  arr.forEach(item => {
    if (seen.has(item)) dups.push(item);
    seen.add(item);
  });
  return dups;
}

console.log('Duplicate prod IDs:', findDuplicates(prodMatches));
console.log('Duplicate order IDs:', findDuplicates(orderMatches));
console.log('Duplicate notif IDs:', findDuplicates(notifMatches));
