import test from 'node:test';
import assert from 'node:assert/strict';
import { monthGrid, progress, shift, formatDate } from '../src/components/calendarTools.js';

test('calendar boundaries stay on civil dates including leap day and year rollover', () => {
    const feb = monthGrid('2028-02-14');
    assert.equal(feb.dates.length, 29);
    assert.equal(feb.blanks, 2);
    assert.equal(feb.previous, '2028-01-31');
    assert.equal(feb.next, '2028-03-01');
    assert.equal(shift('2028-02-29',1),feb.next);
    assert.equal(monthGrid('2027-12-08').next,'2028-01-01');
    assert.equal(monthGrid('2027-02-14').dates.length,28);
    assert.match(formatDate('2028-02-29',false), /29/);
    assert.ok(formatDate('2028-02-29',true));
});
test('stage switches on the correct day and an overdue estimate never implies harvest', () => {
    const cycle = {sown:'2027-06-15',days:125,stages:[
        {name:'initial',day:'2027-06-15'}, {name:'development',day:'2027-07-05'},
    ]};
    assert.equal(progress(cycle,'2027-06-14',false).label,'Planned');
    assert.equal(progress(cycle,'2027-07-04',false).label,'Initial growth');
    assert.equal(progress(cycle,'2027-07-05',false).label,'Crop development');
    assert.equal(progress(cycle,'2027-07-05',true).label,'फसल विकास');
    assert.deepEqual(progress(cycle,'2028-01-01',false),{label:'Check maturity',elapsed:200,percent:100});
    assert.deepEqual(progress({...cycle,finished:'2027-07-05'},'2028-01-01',false),
        {label:'Ended',elapsed:20,percent:16});
});
