import fs from 'node:fs'
import {load} from 'cheerio'
const towns='София|Пловдив|Варна|Бургас|Русе|Стара Загора|Плевен|Велико Търново'.split('|')
const ids='sofiya plovdiv varna burgas ruse stara-zagora pleven veliko-tarnovo'.split(' ')
const now=Date.now(), rows=new Map(), counts={}
const clean=s=>s.replace(/\s+/g,' ').replace(/\S+@\S+|(?:\+?359|0)(?:[\s().-]*\d){8,9}/g,'').trim().slice(0,850)
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
const get=async url=>{const a=await fetch(url,{signal:AbortSignal.timeout(18000),headers:{'User-Agent':'DOMNIKA-public-catalog/1.0 (+https://domnika.web.app)'}});if(!a.ok) throw Error(a.status);return a}
try{
 const old=fs.existsSync('homes.json')?read('homes.json'):await (await get('https://domnika.web.app/homes.json')).json()
 for(const x of old)if(x.checked>now-259200000&&x.n<6)rows.set(x.url,{...x,details:clean(x.details||'')})
}catch(e){console.warn(e.message)}
function add(x){
 if(!(x.p>0&&x.m>0&&x.r>0&&x.imgs[0]?.startsWith('https://')))return
 const first=rows.get(x.url)?.first||now
 rows.set(x.url,{...x,details:clean(x.details),first,checked:now})
 counts[x.n]=(counts[x.n]||0)+1
}
async function collect(n){
 for(const b of [0,1])for(const [c,id] of ids.entries()){
 const path=(b?'prodazhbi':'naemi')+'/'
 let url=['https://www.imot.bg/obiavi/'+path+'grad-'+id,'https://www.olx.bg/nedvizhimi-imoti/'+path+'apartamenti/'+id+'/','','https://www.imoti.info/'+path+'grad-'+id][n]
 for(let page=1;page<=4;page++){
 try{
 const res=await get(url),$=load(new TextDecoder(n===0?'windows-1251':'utf8').decode(await res.arrayBuffer()))
 const before=rows.size, total=counts[n]||0
 for(const card of $({0:'.item[id^=ida]',1:'[data-cy=l-card]',3:'.results .item'}[n])){
 const el=$(card), txt=sel=>el.find(sel).text().replace(/\s+/g,' ').trim()
 const photo=el.find(n===3?'img[alt]':'img[src]').first()
 const heading=n===3?photo.attr('alt')||'':n===0?txt('.title'):txt('h4,h6')
 const loc=n===0?txt('location'):n===3?heading:txt('[data-testid=location-date]').split(' - ')[0]
 if(!loc.includes(towns[c]))continue
 const d=loc.split(', ')[1]||towns[c]
 const href=el.find({0:'a[href*="/obiava-"]',1:'a[href^="/d/ad/"]',3:'a[href^="/obiava/"]'}[n]).attr('href')
 if(!href)continue
 const link=new URL(href,res.url)
 if(link.hostname.replace(/^www\./,'')!==['imot.bg','olx.bg','','imoti.info'][n])continue
 const details=n===3?txt('.parameters,.description'):n===0?txt('.info'):heading
 const p=Number(txt(n===1?'[data-testid=ad-price]':'.price').replace(/\s/g,'').match(/(\d+)(?:[.,]\d\d)?€/)?.[1])
 const m=Number((n===3?details:el.text()).match(/(\d+)\s*(?:кв|м²)/)?.[1])
 const r=Number(heading.match(/([1-9])\s*-?\s*ста/i)?.[1])||['едноста','двуста','триста','четириста'].findIndex(k=>heading.toLowerCase().includes(k))+1
 const imgs=el.find('img[src]').map((_,i)=>$(i).attr('src').replace(/^\/\//,'https://')).get().filter(u=>/^https:\/\//.test(u)).slice(0,5)
 add({b,c,d,n,url:link.origin+link.pathname,details,p,m,r,imgs})
 }
 if((counts[n]||0)===total||page>1&&rows.size===before&&page>=4)break
 const next=$('a[href]').filter((_,a)=>$(a).text().trim()===String(page+1)).first().attr('href')
 if(!next)break
 const target=new URL(next,res.url)
 if(target.origin!==new URL(res.url).origin||!target.pathname.includes(id)||!target.pathname.includes(path)||target.href===url)break
 url=target.href
 }catch(e){console.log(n,id,e.message);break}
 finally{await new Promise(resolve=>setTimeout(resolve,1300))}
 }
 }
}
await Promise.all([0,1,3].map(collect))
if(!Object.keys(counts).length)throw Error('No source refreshed')
const status={checked:now,counts,total:rows.size}
console.log(status)
fs.writeFileSync('homes.json',JSON.stringify([...rows.values()]))
fs.writeFileSync('status.json',JSON.stringify(status))
