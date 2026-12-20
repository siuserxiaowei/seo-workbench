import {lstatSync, mkdirSync, realpathSync, symlinkSync, readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const name='seo-evidence-decision-system';
const source=realpathSync(fileURLToPath(new URL('../'+name,import.meta.url)));
if(!readFileSync(join(source,'SKILL.md'),'utf8').includes('name: '+name+'\n'))throw new Error('找不到预期的 Skill 入口');
const root=join(homedir(),'.agents','skills'), dest=join(root,name);
const existing=[dest,join(homedir(),'.codex','skills',name)].filter(p=>lstatSync(p,{throwIfNoEntry:false}));
if(existing.length){
 const same=existing.every(p=>{try{return realpathSync(p)===source;}catch{return false;}});
 console.log(same?'已连接当前副本，无需操作。':'发现同名目录或链接，已停止，未覆盖任何内容。');
 for(const p of existing)console.log(p);
 if(!same)process.exitCode=1;
}else if(process.argv.length===3 && process.argv[2]==='--apply'){
 mkdirSync(root,{recursive:true});
 symlinkSync(source,dest,'dir');
 console.log('已创建链接',dest);
}else{
 console.log('预览，只读。将使用此目录',source);
 console.log('拟创建链接',dest);
 console.log('确认路径后运行 node tools/link-skill.mjs --apply');
}
