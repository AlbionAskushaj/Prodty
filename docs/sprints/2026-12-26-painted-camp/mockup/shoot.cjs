const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');const D=process.argv[2],only=process.argv[3]
const T={webp:'image/webp',png:'image/png',html:'text/html',json:'application/json',woff2:'font/woff2'}
const A='fox,deer,owl,mole,heron,frog,mouse,badger,goose,hedgehog'
const S={first:'t=0&a=fox',two:'t=2&a=fox,heron,frog',full:'t=6&p=speaking&a='+A}
const s=http.createServer((q,r)=>{const f=path.join(D,decodeURIComponent(q.url.split('?')[0]));if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.setHeader('content-type',T[f.split('.').pop()]||'');r.end(fs.readFileSync(f))}).listen(4197,async()=>{const b=await chromium.launch()
await Promise.all([['wide',1440,900],['phone',390,844]].flatMap(([n,w,h])=>Object.keys(S).filter(k=>!only||only.includes(k)).map(async k=>{const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:2});p.on('console',m=>console.log(m.text()));p.on('pageerror',e=>console.log(String(e)));await p.goto('http://localhost:4197/camp.html?'+S[k]);await p.waitForSelector('body[data-ok]',{timeout:15000,state:'attached'});await p.screenshot({path:`${D}/../${k}-${n}.png`})})))
await b.close();s.close()})
