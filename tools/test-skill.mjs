#!/usr/bin/env node
// Offline smoke checks of the installed code in this checkout. No credentials, writes or requests.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {compare,plan,request,eligibility,shareBand} from '../seo-evidence-decision-system/scripts/search-review.mjs';
import {validateDecisionRecord} from '../seo-evidence-decision-system/scripts/validate-decisions.mjs';
import {buildSiteAuditSnapshot} from '../seo-evidence-decision-system/runtime/seo-copilot-extension/site-audit.mjs';
import {buildSitemapDiagnosticsSnapshot} from '../seo-evidence-decision-system/runtime/seo-copilot-extension/sitemap-diagnostics.mjs';
const path=f=>fileURLToPath(new URL('../'+f,import.meta.url));
const json=f=>JSON.parse(readFileSync(path(f),'utf8'));
const base='seo-evidence-decision-system/', examples=base+'examples/december/';
const fixture=f=>json(base+'test-fixtures/'+f+'.json');
const full=()=>json(examples+'synthetic-complete.json');
const record=()=>json('practice/sample-decisions.json');
const validate=d=>validateDecisionRecord(d,{file:path('practice/sample-decisions.json')});
const ok=async d=>assert.deepEqual(await validate(d),[]);
const reject=async (d,rx)=>assert.match((await validate(d)).join('\n'),rx);
let passed=0,total=0;
async function run(label,fn){
  total++;
  try{await fn();passed++;console.log('✓ '+label)}
  catch(e){console.error('✗ '+label+'\n  '+e.message);process.exitCode=1}
}
console.log('一　搜索数据与缺失值');
await run('缺日时不给出差额',()=>assert.equal(compare(json(examples+'synthetic.json')).delta,null));
await run('完整周的点击、展示、CTR 与因果状态分开核对',()=>{
 const v=compare(full());assert.deepEqual(v.delta,{clicks:-7,impressions:-140,ctrPoints:0});
 assert.deepEqual([v.before.ctr,v.after.ctr,v.causality],[.05,.05,'not_established']);
});
await run('使用总点击除以总展示，不平均每日 CTR',()=>{
 const d=full();d.after.rows[0].impressions=700;d.after.rows[0].clicks=100;
 assert.equal(compare(d).after.ctr,130/1300);
});
await run('同一天不能重复计数',()=>{const d=full();d.after.rows.push(d.after.rows[0]);assert.throws(()=>compare(d),/重复/)});
await run('界面占位零和确认为零分开处理',()=>{
 const d=full();d.source='ui_export';d.after.rows[0].clicks=0;
 assert.equal(compare(d).delta,null);d.after.rows[0].zeroConfirmed=true;assert.equal(compare(d).after.clicks,30)
});
await run('两周聚合方式不同则等待复核',()=>{const d=full();d.after.responseAggregationType='byPage';assert.equal(compare(d).delta,null)});
await run('AI 范围拒绝逐词请求',()=>assert.throws(()=>request({...plan()[0],dimensions:['query']}),/维度/));
await run('未知的 AI 纳入设置保持未知，条件满足也不承诺引用',()=>{
 const d={indexed:true,snippetAllowed:true};assert.equal(eligibility(d).status,'needs_data');
 const e=eligibility({...d,effectiveSearchAiIncluded:true});assert.equal(e.status,'prerequisites_met');assert.equal(e.guaranteed,false);
});
await run('没有把查询组份额区间估算成精确值',()=>{assert.equal(shareBand(100,'20–40%'),null);assert.equal(shareBand(101,'20–40%'),'20–40%');assert.throws(()=>shareBand(120,'31%'))});
console.log('\n二　页面审计');
await run('单次 sitemap 503 不等于零网址',()=>{
 const {summary}=buildSitemapDiagnosticsSnapshot({host:'milletcut.example',fetched:{sources:[],errors:[{url:'https://milletcut.example/sitemap.xml',status:503}]}});
 assert.equal(summary.coverage,'unavailable');assert.equal(summary.urls,null);
});
await run('仅知道响应码为 200，不能给出内容质量分',()=>{
 const a=buildSiteAuditSnapshot({pages:[{url:'https://milletcut.example/signup',statusCode:200}]});
 assert.equal(a.pages[0].fetchState,'partial');assert.equal(a.summary.averagePageScore,null);
});
await run('单次 404 不自动升级为高优先级 SEO 故障',()=>{
 const a=buildSiteAuditSnapshot({pages:[{url:'https://milletcut.example/start',statusCode:404}]});
 assert.ok(a.issues.length>0);assert.ok(a.issues.every(i=>!['P0','P1'].includes(i.priority)));
});
console.log('\n三　决策记录与反例');
await run('7 项模拟决策均可校验，证据哈希对应原题',async()=>{
 const rec=record();await ok(rec);assert.equal(rec.decisions.length,7);
 const hash='sha256:'+createHash('sha256').update(readFileSync(path('practice/brief.md'),'utf8').replaceAll('\r\n','\n')).digest('hex');
 const refs=rec.decisions.flatMap(d=>d.observationRefs);assert.ok(refs.length);assert.ok(refs.every(r=>r.artifactHash===hash));
});
await run('将未获取的地图总数篡改成零，应拒绝',async()=>{
 const rec=record(),map=rec.decisions.find(d=>d.decisionId==='map');map.collection.value=0;
 await reject(rec,/unavailable collection must keep value=null/);
});
await run('把只读决策擅自改成发布，应拒绝',async()=>{
 const rec=record();rec.decisions[0].automationPermission='publish_external';await reject(rec,/invalid automationPermission/);
});
for(const [label,file,rx] of [
 ['部分覆盖不能冒充全站通过','invalid-partial-pass',/partial collection cannot support/],
 ['界面冻结期间不允许修改可见内容','invalid-visible-ui-frozen',/visible change is forbidden/],
 ['缺少新增页面授权时拦截提案','invalid-new-page-no-approval',/new-page proposal requires/],
 ['第三方评分不能单独证明严重故障','invalid-vendor-blocker',/vendor or heuristic support is insufficient/],
 ['部署成功不能充当增长证据','invalid-deployment-receipt-outcome',/never outcome metrics/],
 ['勾选因果确认不能代替对照与诊断','invalid-checkbox-causal',/diagnosticsArtifactRef/]
])await run(label,()=>reject(fixture(file),rx));
console.log('\n'+passed+'/'+total+' 项通过。仅检验离线规则、固定案例和验证器。模型回答须用 practice/brief.md 另测。');
