/** Local, pure data transforms. No authentication, requests or mutations. All dates PT. */
export const calendar = Object.freeze({
  checked:'2026-12-20', released:'2026-12-02', completed:'2026-12-18',
  spam:['2026-12-08','2026-12-09'], notice:'2026-12-16', january:'preannounced',
  reference:['2026-11-25','2026-12-01'], followup:['2026-12-19','2026-12-25'], earliestReview:'2026-12-26'
});
function ensure(value, why) {if (!value) throw new Error(why);}
function dateKey(value) {
  ensure(typeof value==='string' && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0,10)===value,'日期须为真实的 YYYY-MM-DD，按太平洋时间填写');
  return value;
}
export function dates(from,to) {
  const start=Date.parse(dateKey(from)),end=Date.parse(dateKey(to));
  ensure(end>=start && end-start<=520*86400000,'日期倒置或窗口超过本工具的 521 天限制');
  return Array.from({length:(end-start)/86400000+1},(_,i)=>new Date(start+86400000*i).toISOString().slice(0,10));
}
export function request({startDate,endDate,type='web',dimensions=['date'],scope='generativeAi',rowLimit=1000,startRow=0}) {
  dates(startDate,endDate);
  ensure(['web','webMultimodal','discover'].includes(type),'仅接受 web、webMultimodal 或 discover');
  ensure(['overall','generativeAi'].includes(scope),'未知报告范围');
  if(scope==='generativeAi') ensure(startDate>='2026-05-18','AI 报告历史自 2026-05-18 PT 起');
  const supported=type==='discover'?['date','page','country']:['date','page','country','device'];
  ensure(Array.isArray(dimensions) && dimensions.length>0 && new Set(dimensions).size===dimensions.length &&
    dimensions.every(v=>supported.includes(v)),'该报告不支持所选维度或重复维度。AI 口径没有逐词明细，Discover 不用 device');
  ensure(Number.isSafeInteger(rowLimit)&&rowLimit>0&&rowLimit<=25000&&Number.isSafeInteger(startRow)&&startRow>=0,'分页参数无效');
  return {startDate,endDate,type,scope,dimensions,rowLimit,startRow};
}
export function plan(type='web',scope='generativeAi') {
  return [calendar.reference,calendar.followup].map(([startDate,endDate])=>request({startDate,endDate,type,scope}));
}
export function shareBand(impressions, band) {
  if(!Number.isSafeInteger(impressions)||impressions<=100||!band)return null;
  const bins=['0–20%','20–40%','40–60%','60–80%','80–100%'];
  ensure(typeof band==='string'&&bins.includes(band),'请保留 Insights 的五档区间，不能推算精确份额');
  return band;
}
export function eligibility(input={}) {
  const factors=['indexed','snippetAllowed','effectiveSearchAiIncluded'];
  const missing=factors.filter(k=>typeof input[k]!=='boolean');
  const blocked=factors.filter(k=>input[k]===false);
  return {status:blocked.length?'ineligible':missing.length?'needs_data':'prerequisites_met',blocked,missing,guaranteed:false};
}
function count(value,source,verified) {
  if(value==null||['','~','-','—'].includes(value))return null;
  ensure(Number.isSafeInteger(value)&&value>=0,'点击和展示须为非负整数或未知');
  return value===0 && source==='ui_export' && verified!==true ? null:value;
}
export function readRows(query,response,source='api') {
  const spec=request(query);
  ensure(['api','ui_export'].includes(source),'未知数据来源');
  ensure(response && typeof response==='object' && !Array.isArray(response) && !response.error,'报告缺失或含 API 错误');
  ensure(!Object.keys(query).some(k=>!Object.hasOwn(spec,k)),'此核对器只接受生成器支持的无过滤请求，避免混用不同口径');
  for (const key of ['scope','type','startDate','endDate']) {
    if(Object.hasOwn(response,key)) ensure(response[key]===spec[key],'响应标记与请求范围、来源或日期不符');
  }
  const rows=response.rows===undefined?[]:response.rows;
  ensure(Array.isArray(rows)&&rows.length<=spec.rowLimit,'rows 须为数组且不可超出请求行数');
  const agg=response.responseAggregationType||'unspecified';
  ensure(['unspecified','byPage','byProperty'].includes(agg),'不支持的聚合方式');
  ensure(!((spec.type==='discover'||spec.dimensions.includes('page'))&&agg==='byProperty'),'站点与页面聚合口径不匹配');
  const seen=new Set();
  const cleaned=rows.map(r=>{
    ensure(r && Array.isArray(r.keys)&&r.keys.length===spec.dimensions.length&&r.keys.every(v=>typeof v==='string'&&v.trim()),'行维度与请求不匹配');
    if(spec.scope==='generativeAi') ensure(r.position==null && r.query==null,'请核对报告来源，生成式 AI 不应带逐词数据或平均排名');
    const d=spec.dimensions.indexOf('date');
    if(d!==-1){const day=dateKey(r.keys[d]);ensure(day>=spec.startDate&&day<=spec.endDate,'响应含窗口外日期');}
    const key=JSON.stringify(r.keys);ensure(!seen.has(key),'重复的维度组合，禁止重复计数');seen.add(key);
    const clicks=count(r.clicks,source,r.zeroConfirmed),impressions=count(r.impressions,source,r.zeroConfirmed);
    ensure(!(impressions===0 && clicks>0),'展示为零但点击为正，请核对来源');
    return {keys:r.keys,clicks,impressions,ctr:impressions>0 && clicks!==null? clicks/impressions:null,
      raw:{clicks:r.clicks??null,impressions:r.impressions??null}};
  });
  return {scope:spec.scope,type:spec.type,aggregation:agg,source,rows:cleaned,coverage:cleaned.length?'observed_rows_only':'needs_data',nextPagePossible:rows.length===spec.rowLimit};
}
function week(spec,response,source,asOf) {
  const report=readRows(spec,response,source);
  const expected=dates(spec.startDate,spec.endDate);
  const usable=report.rows.filter(r=>r.clicks!==null&&r.impressions!==null&&r.keys[0]<asOf);
  const missing=expected.filter(d=>!usable.some(r=>r.keys[0]===d));
  const finalized=!response.metadata?.first_incomplete_date && !response.metadata?.firstIncompleteDate;
  const observed={start:spec.startDate,end:spec.endDate,missing,complete:!missing.length && finalized,finalized,aggregation:report.aggregation};
  if(!observed.complete)return {...observed,clicks:null,impressions:null,ctr:null};
  const sum=k=>usable.reduce((a,r)=>a+r[k],0);
  const clicks=sum('clicks'),impressions=sum('impressions');
  ensure(Number.isSafeInteger(clicks)&&Number.isSafeInteger(impressions),'汇总超出整数精度');
  return {...observed,clicks,impressions,ctr:impressions?clicks/impressions:null};
}
export function compare(input){
  const {asOf,type,scope,property,source,before,after,confirmedSameFilters,eventsReviewedThrough}=input;
  dateKey(asOf);
  ensure(typeof property==='string'&&property.trim() && property.length<=256 && !/[\r\n@?#]/.test(property),'请提供单个无凭据的站点标识');
  ensure(['api','ui_export'].includes(source)&&type&&scope,'请明确数据来源、搜索类型与范围');
  for(const block of [before,after]) {
    if(block?.property!==undefined) ensure(block.property===property,'检测到不同的站点标识');
    if(block?.source!==undefined) ensure(block.source===source,'不允许混用 API 和界面导出');
  }
  const [q1,q2]=plan(type,scope);
  const a=week(q1,before,source,asOf),b=week(q2,after,source,asOf);
  const reasons=[];
  if(asOf<calendar.earliestReview)reasons.push('12 月 25 日 PT 尚未完整结束，先观察');
  if(!a.complete||!b.complete)reasons.push('缺日、占位零、采集未结束或指标缺失，请补证据');
  if(confirmedSameFilters!==true||a.aggregation!==b.aggregation||a.aggregation==='unspecified')reasons.push('同一资源、设备、国家、聚合和过滤条件尚未核对');
  if(asOf>calendar.checked && (!eventsReviewedThrough || dateKey(eventsReviewedThrough)<calendar.followup[1] || eventsReviewedThrough>asOf))
    reasons.push('请核对 12 月 20 日以后的官方事件记录，并填入实际复核日期');
  const delta=reasons.length?null:{clicks:b.clicks-a.clicks,impressions:b.impressions-a.impressions,
    ctrPoints:a.ctr===null||b.ctr===null?null:(b.ctr-a.ctr)*100};
  return {property,asOf,type,scope,source,timeZone:'America/Los_Angeles',status:reasons.length?'awaiting_followup':'observed_change',
    reasons,before:a,after:b,delta,context:['11 月核心更新刚结束','感恩节、黑五与圣诞周','12 月反垃圾与核心更新重叠','复核同期部署、站点事件和追踪变动'],
    interpretation:'仅比较同口径的观测值。总量已包含对应 AI 数据，禁止相加。缺失不补零，不推断因果。',
    permission:'read_only',causality:'not_established'};
}
