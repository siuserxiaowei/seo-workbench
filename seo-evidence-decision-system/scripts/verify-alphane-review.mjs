import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const old=name=>read('runtime/seo-copilot-extension/fixtures/alphane-20260804/alphane-geo-'+name+'.json');
const updated=name=>read('examples/december/alphane-'+name+'.json');
const {prompts}=old('prompts'),{required_pages}=old('page-briefs');
const {reviews}=updated('review'),briefs=updated('briefs-v26'),{observations}=updated('observations');
const lookup=new Map(observations.map(r=>[r.path,r])), unique=new Map(reviews.map(r=>[r.original,r]));
assert.equal(lookup.size,observations.length);assert.equal(unique.size,14);assert.equal(reviews.length,15);
assert.deepEqual(reviews.map(r=>[r.prompt,r.original,r.locale,r.intent]),prompts.map(r=>[r.prompt,r.target_url,r.locale,r.intent]));
assert.deepEqual(['retain','check_redirect','review_candidate','needs_owner'].map(k=>[...unique.values()].filter(r=>r.route===k).length),[4,2,6,2]);
for(const r of reviews) {
  const o=lookup.get(r.original);assert.equal(o.status,r.status);assert.equal(r.permission,'review_only');
  if(r.candidate){assert.equal(lookup.get(r.candidate).status,200);assert.equal(r.candidate.split('/')[1],r.locale);}
  if(r.route==='review_candidate'){assert.equal(r.status,404);assert.ok(lookup.get(r.candidate).bodyRead);assert.ok(r.candidate_title);}
  if(r.route==='check_redirect')assert.equal(new URL(o.location).pathname,r.candidate);
  if(r.route==='needs_owner'){assert.equal(r.candidate,null);assert.equal(r.status,404);}
}
assert.equal(briefs.length,6);assert.deepEqual(briefs.map(r=>r.legacy),required_pages.map(r=>r.url));
for(const b of briefs){
  assert.equal(b.allowNewPages,false);assert.equal(b.uiFrozen,true);assert.equal(b.schemaRequired,false);
  assert.equal(b.candidate,unique.get(b.legacy).candidate);assert.equal(b.schemaToCheck.some(t=>['FAQPage','HowTo'].includes(t)),false);
}
console.log('PASS 15 questions, 14 original URLs, 6 briefs, local snapshots and review boundaries');
