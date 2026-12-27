const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const Excel=require('exceljs');
const code=ts.transpileModule(fs.readFileSync('src/components/common/reportFiles.ts','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
}).outputText;
const api={};
new Function('exports','require',code)(api,require);
const parts=[
  {name:'Grade totals',headers:['Grade','Litres','Sales (ZMW)'],rows:[['Diesel',123.456,4567.89],['Grand total',123.456,4567.89]]},
  {name:'Shifts / details',headers:['Rank','Attendant','Tag','Transactions','Litres','Sales (ZMW)','Status'],
    rows:Array.from({length:165},(_,i)=>[i===0?'Gold':i+1,'Alex & Lee','000123',4,123.456,'4,567.89','Open'])}
];
test('workbook preserves numbers, identifiers, filter ranges, sections and frozen headers',async()=>{
  const file=await api.reportFile('xlsx','Sales','Test station',parts);
  const book=new Excel.Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  assert.equal(book.worksheets.length,2);
  const sheet=book.worksheets[1];
  assert.equal(sheet.views[0].ySplit,4);
  assert.equal(sheet.autoFilter,'A4:G169');
  assert.equal(sheet.getCell('C5').value,'000123');
  assert.equal(sheet.getCell('F5').value,4567.89);
  assert.equal(book.worksheets[0].getCell('B6').value,123.456);
  assert.equal(book.worksheets[0].getCell('D5').numFmt,'0.0%');
  assert.equal(book.worksheets[0].getCell('D5').value,1);
});
test('PDF paginates long reports',async()=>{
  const file=await api.reportFile('pdf','Sales','Test station',parts);
  const content=Buffer.from(await file.arrayBuffer()).toString('latin1');
  assert.ok(content.startsWith('%PDF'));
  assert.ok(content.match(/\/Type\s*\/Page\b/g).length>2);
});
test('print escapes text, retains totals and includes the last record',()=>{
  const html=api.reportHtml('<Sales>','Test station',parts);
  assert.ok(html.includes('&lt;Sales&gt;')&&html.includes('Alex &amp; Lee'));
  assert.ok(html.includes('Grand total')&&html.includes('>165<'));
});
