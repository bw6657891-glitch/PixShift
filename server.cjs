const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const handler=require('./api/dunhuang-render');
const host='127.0.0.1',port=Number(process.env.PORT||4173);
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png'};
http.createServer(async(req,res)=>{
  res.status=n=>{res.statusCode=n;return res};
  res.json=obj=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(obj))};
  try{
    if(req.headers.host!==host+':'+port && req.headers.host!=='localhost:'+port)return res.status(403).end();
    const route=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(route==='/api/dunhuang-render'){
      if(req.method==='POST'){
        if(req.headers.origin && req.headers.origin!=='http://'+req.headers.host)return res.status(403).end();
        if(!req.headers['content-type']?.startsWith('application/json'))return res.status(415).end();
        let bytes=0;const chunks=[];
        for await(const chunk of req){bytes+=chunk.length;if(bytes>4500000)return res.status(413).end();chunks.push(chunk)}
        req.body=JSON.parse(Buffer.concat(chunks).toString());
      }else if(req.method!=='GET')return res.status(405).end();
      return await handler(req,res);
    }
    const file=route==='/'?'index.html':route.slice(1);
    if(!/^(index\.html|studio\.(css|js)|[\u4e00-\u9fff]+\.png)$/.test(file))return res.status(404).end();
    const data=await fs.promises.readFile(path.join(__dirname,file));
    res.setHeader('Content-Type',types[path.extname(file)]);res.end(data);
  }catch(e){res.status(e.code==='ENOENT'?404:400).end()}
}).listen(port,host,()=>console.log('PixShift http://'+host+':'+port));
