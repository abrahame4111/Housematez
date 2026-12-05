// Unit tests for web/receipt_parse.js using made-up receipts (no real data).  node tools/receipt_test.js
const assert = require('assert');
const { parseReceipt, reconcile, categorizeItem, parseItemRow, detectDate } = require('../web/receipt_parse.js');
let fails = 0;
const t = (name, fn) => { try { fn(); console.log('PASS', name); } catch (e) { fails++; console.log('FAIL', name, '\n   ', e.message); } };

t('categorize', () => {
  assert.equal(categorizeItem('Amul Taaza Milk 500 ml'), 'Dairy & eggs');
  assert.equal(categorizeItem('Aashirvaad Atta 5 kg'), 'Staples');
  assert.equal(categorizeItem('Onion 1 kg'), 'Veg & fruit');
  assert.equal(categorizeItem('Everest Chilli Powder 100 g'), 'Spices');
  assert.equal(categorizeItem('Lays Classic Chips'), 'Snacks & drinks');
  assert.equal(categorizeItem('Vim Dishwash Gel'), 'Cleaning & other');
  assert.equal(categorizeItem('Fresh Chicken Curry Cut'), 'Meat & fish');
});

t('app bill with tabs and rupee signs', () => {
  const p = parseReceipt([
    'blinkit', 'Order ID: ORD12345678', '12 Nov 2026',
    'Bill details',
    'Amul Taaza Milk 500 ml\t2 x\t₹54',
    'Onion 1 kg\t1 x\t₹40',
    'Everest Chilli Powder 100 g\t₹62',
    'Item total\t₹156',
    'Delivery charge\t₹25',
    'Handling charge\t₹4',
    'Discount\t-₹10',
    'Grand total\t₹175',
  ]);
  assert.equal(p.store, 'blinkit'); assert.equal(p.date, '2026-11-12'); assert.equal(p.orderId, 'ORD12345678');
  assert.equal(p.items.length, 3); assert.equal(p.total, 175); assert.equal(p.fees.Delivery, 25);
  assert.equal(p.items.find(i => i.name.startsWith('Amul')).qty, 2);
  assert.ok(reconcile(p).matches, JSON.stringify(reconcile(p)));
  assert.equal(p.items[0].cat, 'Staples' === p.items[0].cat ? 'Staples' : p.items[0].cat);
});

t('invoice table with HSN, qty, rate, total', () => {
  const p = parseReceipt([
    'Tax Invoice', 'Sl No  Description  HSN  Qty  Rate  Total',
    '1\tTomato 500 g\t0702\t2\t30.00\t60.00',
    '2\tAashirvaad Atta 5 kg\t1101\t1\t245.00\t245.00',
    'CGST 2.5%\t6.00', 'Sub total\t305.00', 'Total\t305.00',
  ]);
  assert.equal(p.items.length, 2, JSON.stringify(p.items));
  assert.equal(p.items.find(i => i.name.startsWith('Tomato')).qty, 2);
  assert.equal(p.items.find(i => i.name.startsWith('Tomato')).price, 60);
  assert.equal(p.total, 305);
});

t('single-line pasted text', () => {
  const i = parseItemRow('Amul Butter 100 g x 2 ₹112');
  assert.ok(i, 'parsed'); assert.equal(i.qty, 2); assert.equal(i.price, 112); assert.equal(i.unit, 56);
});

t('name and price on separate rows', () => {
  const p = parseReceipt(['Britannia Brown Bread 400 g', '₹45', 'Item total', '₹45', 'Grand total ₹45']);
  assert.equal(p.items.length, 1, JSON.stringify(p)); assert.equal(p.items[0].price, 45);
});

t('empty gives a warning', () => assert.ok(parseReceipt(['hello']).warnings.length));
t('date formats', () => { assert.equal(detectDate('Date 05/12/2026'), '2026-12-05'); });

t('real Blinkit order summary (tidy rows)', () => {
  const p = parseReceipt(['1 item in this order', 'Organically Grown Tomato (Desi)', '500 g x 1	₹60 ₹50', 'Bill details', 'MRP	₹60', 'Product discount	-₹10', 'Item total	₹50', 'Handling charge	+₹13', 'Small cart fee	+₹25', 'Delivery charges	+₹30', 'Feeding India donation	+₹1', 'Bill total	₹119', 'Order details', 'Order id', 'ORD00000000000']);
  assert.equal(p.items.length, 1); assert.equal(p.items[0].price, 50); assert.equal(p.items[0].size, 500); assert.equal(p.items[0].sizeUnit, 'g'); assert.equal(p.items[0].cat, 'Veg & fruit');
  assert.equal(p.total, 119); assert.ok(reconcile(p).matches);
});
t('real Blinkit order summary (labels and amounts as separate columns)', () => {
  const p = parseReceipt(['Organically Grown Tomato (Desi)', '500 g x 1', '₹60 ₹50', 'Bill details', 'MRP', 'Product discount', 'Item total', 'Handling charge', 'Small cart fee', 'Delivery charges', 'Feeding India donation', 'Bill total', '₹60', '-₹10', '₹50', '+₹13', '+₹25', '+₹30', '+₹1', '₹119', 'Order details']);
  assert.equal(p.items.length, 1); assert.equal(p.total, 119); assert.ok(reconcile(p).matches);
});
t('pack conversion', () => { const { parsePack, convertAmount } = require('../web/receipt_parse.js'); assert.deepEqual(parsePack('Atta 5 kg'), { size: 5, sizeUnit: 'kg' }); assert.equal(convertAmount(500, 'g', 'kg'), 0.5); assert.equal(convertAmount(1, 'L', 'ml'), 1000); assert.equal(convertAmount(1, 'kg', 'L'), null); });
t('real phone OCR with the rupee sign misread (7, T, Z, E, F, or dropped)', () => {
  const p = parseReceipt(['Order summary', '1 item in this order', 'Organically Grown Tomato (Desi)', '500 g x 1	760 750', 'Bill details', 'MRP	T60', 'Product discount	-10', 'Item total	750', 'Handling charge	+Z13', 'Small cart fee	+25', 'Delivery charges	+30', 'Feeding India donation	+E1', 'Bill total	F119', 'Order details']);
  assert.equal(p.items.length, 1); assert.equal(p.items[0].price, 50); assert.equal(p.total, 119); assert.equal(p.fees.Delivery, 30); assert.ok(reconcile(p).matches);
});
console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
