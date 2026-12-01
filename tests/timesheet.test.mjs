import assert from 'node:assert/strict';
import test from 'node:test';
import {timesheetCsv,timesheetRows} from '../src/lib/timesheet.mjs';

test('uses the Pacific reporting month and includes only recorded hours',()=>{
 const event={id:'one',timestamp:'2027-02-01T07:59:59.8',quantity_unit:'hours',quantity_value:0.26666668,to_entity:'action',
  notes:'Completed act: Prepare supplies',details:{activity:'act_completion',details:{duration_minutes:16}}};
 const graph={
  nodes:[{id:'action',title:'Prepare supplies'},{id:'project',title:'Food bank'}],
  edges:[{from:'action',to:'project',relation:'part_of'}],
  work:[event,{...event,id:'two',timestamp:'2027-02-01T08:00:00Z',details:{activity:'volunteer',details:{organization:'Food bank',contact:'Volunteer lead'}}},
   {...event,id:'three',quantity_unit:'count'},{...event,id:'four',timestamp:'invalid'}],
 };
 const [january]=timesheetRows(graph,'2027-01');
 assert.deepEqual(january,{id:'one',date:'2027-01-31',category:'other',project:'Food bank',description:event.notes,organization:'',contact:'',hours:16/60});
 assert.equal(timesheetRows(graph,'2027-01').length,1);
 const [february]=timesheetRows(graph,'2027-02');
 assert.equal(february.category,'volunteer');
 assert.equal(february.date,'2027-02-01');
 assert.equal(february.organization,'Food bank');
 assert.equal(february.hours,event.quantity_value);
});

test('exports reporting fields and escapes CSV and spreadsheet formulas',()=>{
 const csv=timesheetCsv('Member',[{date:'2027-01-31',category:'paid_work',project:'Project, 1',
  description:'Sorted "boxes"',organization:' =1+1',contact:'+1 555 0100',hours:1.25}]);
 assert.match(csv,/"Member","2027-01-31","Paid work","Project, 1","Sorted ""boxes""","' =1\+1","'\+1 555 0100","1.25","Self-reported"/);
});
