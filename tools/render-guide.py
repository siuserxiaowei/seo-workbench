"""Regenerate guide.html following a GUIDE.md edit (requires pandoc)."""
from pathlib import Path
import re, subprocess
root=Path(__file__).resolve().parent.parent
shell=(root/'manual.html').read_text()
body=subprocess.check_output(['pandoc','--sandbox','-f','gfm-raw_html','-t','html5','--syntax-highlighting=none','--wrap=none'],input=(root/'GUIDE.md').read_bytes()).decode()
body=re.sub(r'<colgroup>.*?</colgroup>','',body,flags=re.S)
body=body.replace('<table','<div class="wrap"><table').replace('</table>','</table></div>')
captions=['打开工作台','练习对比','用 Codex 审站','导入 GSC 数据','判断 404','选题与交付','扩展与后端','命令与排错']
ids=re.findall(r'<h2 id="([^"]+)"',body)
assert len(ids)==len(captions)
menu='<nav class="actions" aria-label="教程目录">'+''.join('<a class="btn" href="#'+i+'">'+str(j+1)+'　'+label+'</a>' for j,(i,label) in enumerate(zip(ids,captions)))+'</nav>'
body=body.replace('</p>','</p>'+menu,1)
body=body.replace('<blockquote>', '<blockquote class="notice" style="margin-inline:0">')
shell=shell[:shell.index('<article class="doc">')]+'<article class="doc">'+body+'</article>'+shell[shell.index('<footer>'):]
shell=re.sub('<title>.*?</title>','<title>中文操作教程 · SEO 工作台</title>',shell)
shell=shell.replace('href="guide.html">操作教程','href="manual.html">命令行说明')
(root/'guide.html').write_text(shell)
