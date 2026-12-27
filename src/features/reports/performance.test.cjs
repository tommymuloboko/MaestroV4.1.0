const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const source = readFileSync(join(__dirname,'components/PerformanceDashboard.tsx'),'utf8');
const { outputText } = ts.transpileModule(source, {compilerOptions:{
  module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, jsx:ts.JsxEmit.ReactJSX,
}});
const dashboard = {};
new Function('exports','require',outputText)(dashboard,id=>id==='@/lib/utils/money'
  ? {formatMoney:String,formatVolume:String} : require(id));

function render(names) {
  const rows=names.map((attendant_name,i)=>({attendant_name,total_amount:100-i,
    total_volume:1,transaction_count:1,petrol:{volume:1},diesel:{volume:0}}));
  return renderToStaticMarkup(React.createElement(dashboard.PerformanceDashboard,{
    rows,totals:{totalSales:rows.reduce((sum,r)=>sum+r.total_amount,0),totalVolume:rows.length,totalTxns:rows.length},
  }));
}

test('the podium awards trophies only to the three leading identified attendants',()=>{
  const html=render(['Untagged','First','Second','Third','Fourth']);
  assert.equal((html.match(/class="ap-cup"/g)||[]).length,3);
  for(const [index,metal] of ['Gold','Silver','Bronze'].entries()){
    const name=['First','Second','Third'][index];
    const section=html.split('data-place="'+(index+1)+'"')[1].split('</strong>')[0];
    assert.ok(section.includes(metal+' trophy'));
    assert.ok(section.endsWith('<strong>'+name));
  }
});

test('the podium does not invent missing places',()=>{
  assert.equal((render(['First']).match(/class="ap-cup"/g)||[]).length,1);
  assert.match(render(['Unassigned']),/No identified attendants/);
  assert.doesNotMatch(render([]),/ap-podium/);
});
