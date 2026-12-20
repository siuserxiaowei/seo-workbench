#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {request,readRows,compare,plan,eligibility,shareBand} from './search-review.mjs';
const [, , op, param,scope]=process.argv;
try{
 const input=op==='plan'?null:JSON.parse(readFileSync(param||0,'utf8'));
 const actions={plan:()=>plan(param,scope),request:()=>request(input),rows:()=>readRows(input.request,input.response,input.source),compare:()=>compare(input),eligibility:()=>eligibility(input),share:()=>shareBand(input.impressions,input.band)};
 if(!Object.hasOwn(actions,op))throw Error('用法：plan [web|webMultimodal|discover] [generativeAi|overall]，或 request / rows / compare / eligibility / share [文件.json]');
 console.log(JSON.stringify(actions[op](),null,2));
}catch(e){console.error(e instanceof SyntaxError?'输入 JSON 格式有误':e.message);process.exitCode=1;}
