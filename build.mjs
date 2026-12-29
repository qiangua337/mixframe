import {mkdir,copyFile,readFile} from 'node:fs/promises'
const assets=['index.html','mark.svg','style.css','app.mjs','math.mjs','data.mjs','brief.mjs','chart.mjs']
await mkdir('dist',{recursive:true})
for(const f of assets)await copyFile('public/'+f,'dist/'+f)
if(!(await readFile('dist/index.html','utf8')).includes('Mixframe')) throw Error('Missing title')
console.log('Built '+assets.length+' local assets in dist. No network dependencies.')

