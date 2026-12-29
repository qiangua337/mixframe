import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const types={html:'text/html',svg:'image/svg+xml',css:'text/css',mjs:'text/javascript'}
const server=createServer(async(req,res)=>{
 const f=req.url.split('?')[0].slice(1)||'index.html'
 if(!/^[a-z]+\.(html|mjs|css|svg)$/.test(f)||!['HEAD','GET'].includes(req.method))return res.writeHead(404).end()
 try{
  const content=await readFile(new URL('./dist/'+f,import.meta.url))
  res.writeHead(200,{'Content-Type':types[f.split('.').pop()]+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
  res.end(content)
 }catch{res.writeHead(404).end()}
})
server.listen(55291,'127.0.0.1',()=>console.log('http://127.0.0.1:55291/'))

