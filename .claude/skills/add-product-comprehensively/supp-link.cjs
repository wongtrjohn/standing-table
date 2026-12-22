// node supp-link.cjs list.json → the private link that adds those supplements (see decodeSupps in index.html)
const list = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
const b64 = Buffer.from(JSON.stringify(list), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
if (b64.length > 20000) throw new Error('Too long for one link: split the list');
console.log('https://standing-table.vercel.app/?supps#supps=' + b64);
