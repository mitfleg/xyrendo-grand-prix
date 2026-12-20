const fs=require('node:fs'),path=require('node:path');
process.chdir(__dirname);
const esbuild=require('esbuild');
const result=esbuild.buildSync({entryPoints:['src/main.mjs'],bundle:true,charset:'utf8',minify:true,format:'iife',target:'es2021',legalComments:'inline',write:false});
const license=fs.readFileSync('vendor/LICENSE','utf8');
let game=fs.readFileSync('src/ui.html','utf8').replace('/*CSS*/',()=>fs.readFileSync('src/style.css','utf8')+'\n'+fs.readFileSync('src/replay.css','utf8')).replace('/*JS*/',()=> '/*'+license+'*/\ntry{'+result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'\n}catch(err){const el=document.getElementById("load");el.hidden=false;el.style.zIndex=100;el.textContent="Не удалось запустить 3D. Проверь WebGL 2 и аппаратное ускорение в браузере.";console.error(err)}');
fs.writeFileSync('docs/index.html',game);
console.log('Built',Buffer.byteLength(game));
