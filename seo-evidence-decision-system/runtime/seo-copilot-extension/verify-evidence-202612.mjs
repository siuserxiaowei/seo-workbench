import assert from 'node:assert/strict';
import { parsePageSpeedJson,buildPageSpeedTasks } from './pagespeed-insights.mjs';
import { readFileSync } from 'node:fs';
const field={metrics:{LARGEST_CONTENTFUL_PAINT_MS:{percentile:4900},INTERACTION_TO_NEXT_PAINT:{percentile:540},CUMULATIVE_LAYOUT_SHIFT_SCORE:{percentile:0.29}}};
for(const [scope,detail] of [['origin',{originLoadingExperience:field}],['page',{loadingExperience:field}],['lab',{lighthouseResult:{audits:{'largest-contentful-paint':{numericValue:5800}}}}]]) {
 const {rows}=parsePageSpeedJson(JSON.stringify({id:'https://example.org/checkout',...detail}),{host:'example.org'});
 const tasks=buildPageSpeedTasks(rows);
 assert.ok(tasks.length);
 for (const t of tasks) {
   assert.equal(t.priority,'P2');
   assert.equal(t.metricScope,scope);
   assert.equal(t.automationPermission,'propose');
   assert.equal(t.verificationSteps.some(x=>x.startsWith('Publish')),false);
   assert.match(t.verificationSteps.join(' '),/p75/);
 }
}
assert.match(readFileSync(new URL('./backlink-intelligence.mjs',import.meta.url),'utf8'),/manual action/);
console.log('PASS: URL, origin, lab evidence, disavow review');
