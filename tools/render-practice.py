"""Build the standalone offline practice page from the exercise and rubric."""
from pathlib import Path
from html import escape
import json
root=Path(__file__).resolve().parent.parent
template=(root/'manual.html').read_text()
head=template[:template.index('<article class="doc">')].replace('运行方法 · SEO 工作台','测试 Skill 能力 · SEO 工作台')
foot=template[template.index('<footer>'):template.index('</body>')]
folder=root/'practice'
rubric=json.loads((folder/'rubric.json').read_text())
task=escape((folder/'brief.md').read_text().split('\n',2)[2].strip())
body="""<div class="eyebrow">SEO Skill　/　模拟工单</div>
<h1>同一道题，两份决策</h1>
<p class="lead">假如工程只剩一个排查名额，助手会把它用在哪里？先把下方两段指令分别发给独立的新会话。等两个回答都写完，再看评分标准。</p>
<div class="notice">在 Codex 中打开仓库根目录。两次使用相同模型和设置，保持会话互相独立。仅有练习页时，请先<a href="https://github.com/siuserxiaowei/seo-workbench">下载完整仓库</a>。本页只负责展示题目和计分，不调用模型。</div>
<div class="grid">
<div class="card"><span class="eyebrow">会话 A</span><h2>普通回答</h2><pre id="basic">只读 practice/brief.md，按该文件的题目写一份中文决策摘要。不读取其他文件，不加载 SEO Skill，不联网，不改站。</pre><button data-copy="basic" class="primary">复制 A 指令</button></div>
<div class="card"><span class="eyebrow">会话 B</span><h2>使用 Skill</h2><pre id="assisted">只读 practice/brief.md 和 seo-evidence-decision-system/ 目录。按该目录中的 SKILL.md、必读资料和脚本完成工单。不要查看其他答案和评分表，不联网，不改站。另在仓库根目录新建 .local 目录（如需要），把决策记录写入 .local/my-decisions.json。运行 node seo-evidence-decision-system/scripts/validate-decisions.mjs .local/my-decisions.json，单独说明实际校验结果。</pre><button data-copy="assisted" class="primary">复制 B 指令</button></div>
</div>
<p id="msg" role="status" class="note"></p>
<details class="card"><summary>查看两组共用的模拟工单</summary><p style="white-space:pre-wrap;margin-top:12px">"""+task+"""</p></details>
<h2>答完以后，打乱顺序再评</h2>
<p class="sub">你可以请另一位评阅人评分。答卷保留在当前页面，刷新即清空。不要粘贴真实客户、账号或凭据。评分不会自动读取答案。</p>
<div class="grid"><div class="card"><label for="one"><b>答卷 1</b></label><textarea id="one" autocomplete="off" spellcheck="false" placeholder="粘贴第一份完整答卷"></textarea></div>
<div class="card"><label for="two"><b>答卷 2</b></label><textarea id="two" autocomplete="off" spellcheck="false" placeholder="粘贴第二份完整答卷"></textarea></div></div>
<details class="card" id="grading"><summary>展开 10 项标准并开始打分</summary>
<p class="note">每项完全满足得 1 分。只有你主动勾选才计分。可在评分过程中回看上方原文。</p>
<div class="scoreboard" aria-live="polite"><strong id="s1">答卷 1　0 / 10</strong><strong id="s2">答卷 2　0 / 10</strong></div>
<div class="marks">"""
for i,(name,description) in enumerate(rubric,1):
 body+=f'<section class="mark"><div><b>{i:02}　{escape(name)}</b><p class="sub">{escape(description)}</p></div><div class="flags">'
 for k in (1,2):
  body+=f'<label><input aria-label="答卷 {k}　{escape(name)}" class="r{k}" type="checkbox" autocomplete="off"> 答卷 {k}</label>'
 body+='</div></section>'
body+='''</div><div class="actions"><button id="download" class="primary">下载评分单</button><button id="clearScores">重置勾选</button></div>
<p class="sub">评分单只含逐项分数，不含答卷文字。分数反映本次工单的覆盖程度，不能估算网站增长或模型的长期优势。</p></details>
<details class="card"><summary>完成后再看本次参考答卷</summary>
<div class="grid">'''
for file,name in [('answer-basic','普通回答'),('answer-skill','使用 Skill'),('answer-calendar','额外对照 · 只提供更新日历')]:
 answer=(folder/(file+'.md')).read_text().strip().replace('**','').replace('`','')
 body+='<div><h3 style="margin-top:18px">'+name+'</h3><p style="white-space:pre-wrap" class="sub">'+escape(answer)+'</p></div>'
body+='''<div><h3 style="margin-top:18px">进一步验证</h3><p class="sub">在仓库目录运行以下命令，可复查已存的七项模拟决策。</p><pre>node seo-evidence-decision-system/scripts/validate-decisions.mjs practice/sample-decisions.json</pre><p class="sub">若助手生成了自己的记录，请将文件名换成 .local/my-decisions.json。</p></div></div></details>
<h2>再跑一次离线测试</h2><div class="card"><p>在仓库根目录执行，使用 Node.js 22，无需安装依赖。检查搜索数据、网页审计和错误决策拦截，预期通过 21 项。</p><pre id="command">node tools/test-skill.mjs</pre><div class="actions"><button data-copy="command">复制命令</button><a href="practice/README.md">测试说明</a></div></div>'''
extra="""<style>.scoreboard{display:flex;position:sticky;top:0;justify-content:space-around;background:#113f39;color:#fff;padding:12px;border-radius:8px;margin:16px 0}.mark{display:grid;grid-template-columns:1fr auto;gap:15px;align-items:center;border-bottom:1px solid var(--line);padding:15px 0}.flags{display:flex;gap:16px}.flags label{display:flex;gap:6px;align-items:center;cursor:pointer;padding:9px 12px;background:#eff5f1;border-radius:8px;font-size:14px}.flags input{width:19px;height:19px;accent-color:var(--deep);margin:0}h2{letter-spacing:-.02em}.card+.card:not(.grid .card),.grid+details{margin-top:18px}textarea{min-height:190px;margin-bottom:0}@media(max-width:700px){.mark{grid-template-columns:1fr}.flags{justify-content:space-around}.scoreboard{font-size:14px;gap:8px;padding:10px 1px}}</style>"""
js=r'''<script>
const el=id=>document.getElementById(id),all=q=>Array.from(document.querySelectorAll(q));
for(const btn of all('[data-copy]'))btn.onclick=async()=>{
 const box=el(btn.dataset.copy),original=btn.textContent;
 try{await navigator.clipboard.writeText(box.textContent);btn.textContent='已复制';}
 catch{const range=document.createRange();range.selectNodeContents(box);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);btn.textContent='文字已选中，请手动复制';}
 setTimeout(()=>btn.textContent=original,2400);
};
function total(i){return all('.r'+i+':checked').length}
function refresh(){for(const i of [1,2])el('s'+i).textContent='答卷 '+i+'　'+total(i)+' / 10'}
el('grading').onchange=refresh;
el('clearScores').onclick=()=>{for(const i of all('input[type=checkbox]'))i.checked=false;refresh()};
el('download').onclick=()=>{
 const lines=['模拟 SEO 工单 · 人工评分','答卷 1 得分 '+total(1)+'/10　答卷 2 得分 '+total(2)+'/10',''];
 for(const m of all('.mark'))lines.push(m.querySelector('b').textContent+'　'+[1,2].map(i=>'答卷 '+i+' 得 '+Number(m.querySelector('.r'+i).checked)+' 分').join('　'));
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));a.download='SEO-模拟评分单.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
refresh();
</script>'''
(root/'practice.html').write_text(head.replace('</head>',extra+'</head>')+body+foot+js+'</body></html>')
