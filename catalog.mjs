import fs from 'node:fs'
import {load} from 'cheerio'
const towns='София|Пловдив|Варна|Бургас|Русе|Стара Загора|Плевен|Велико Търново'.split('|')
const ids='sofiya plovdiv varna burgas ruse stara-zagora pleven veliko-tarnovo'.split(' ')
const now=Date.now(), rows=new Map(), counts={}
const photos=(arr,n)=>[...new Set(arr.filter(u=>/^https:\/\//.test(u)&&!/(\/icons?\/|\.svg|sprite|logo|blank\.|placeholder)/i.test(u)&&(n!==0||u.includes('photosimotbg/'))))]
const clean=s=>s.replace(/\s+/g,' ').replace(/\S+@\S+|(?:\+?359|0)(?:[\s().-]*\d){8,9}/g,'').trim().slice(0,850)
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
const get=async url=>{const a=await fetch(url,{signal:AbortSignal.timeout(18000),headers:{'User-Agent':'DOMNIKA-public-catalog/1.0 (+https://domnika.web.app)'}});if(!a.ok) throw Error(a.status);return a}
try{
 const old=fs.existsSync('homes.json')?read('homes.json'):await (await get('https://domnika.web.app/homes.json')).json()
 for(const x of old)if(x.checked>now-259200000&&x.n<6){x.imgs=photos(x.imgs,x.n);if(x.imgs.length)rows.set(x.url,{...x,details:clean(x.details||'')})}
}catch(e){console.warn(e.message)}
function add(x){
 x.imgs=photos(x.imgs,x.n)
 if(!(x.p>0&&x.m>0&&x.r>0&&x.imgs[0]?.startsWith('https://')))return
 const first=rows.get(x.url)?.first||now
 rows.set(x.url,{...x,details:clean(x.details),first,checked:now})
 counts[x.n]=(counts[x.n]||0)+1
}
async function collect(n){
 for(const b of [0,1])for(const [c,id] of ids.entries()){
 const path=(b?'prodazhbi':'naemi')+'/'
 let url=['https://www.imot.bg/obiavi/'+path+'grad-'+id,'https://www.olx.bg/nedvizhimi-imoti/'+path+'apartamenti/'+id+'/','','https://www.imoti.info/'+path+'grad-'+id][n]
 for(let page=1;page<=(c<4?7:4);page++){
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
 const details=n===3?txt('.parameters')+' '+txt('.description'):n===0?txt('.info'):heading
 const p=Number(txt(n===1?'[data-testid=ad-price]':'.price').replace(/\s/g,'').match(/(\d+)(?:[.,]\d\d)?€/)?.[1])
 const m=Number((n===3?details:el.text()).match(/(\d+)\s*(?:кв|м²)/)?.[1])
 const r=Number(heading.match(/([1-9])\s*-?\s*ста/i)?.[1])||['едноста','двуста','триста','четириста'].findIndex(k=>heading.toLowerCase().includes(k))+1
 const imgs=el.find('img[src]').map((_,i)=>$(i).attr('src').replace(/^\/\//,'https://')).get().filter(u=>/^https:\/\//.test(u)).slice(0,5)
 add({b,c,d,n,url:(n===3?'https://imoti.info':link.origin)+link.pathname,details,p,m,r,imgs})
 }
 if((counts[n]||0)===total){console.log(n,id,$('title').text().slice(0,70));break}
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
const cities=['Sofia','Plovdiv','Varna','Burgas','Ruse','Stara Zagora','Pleven','Veliko Tarnovo']
const pause=()=>new Promise(resolve=>setTimeout(resolve,1700))
async function more(n){
 const links=n===2?['properties-for-rent-in-Sofia.html','rental-properties-in-plovdiv.html','rental-properties-in-Varna.html',...cities.slice(0,4).map(x=>'Properties_in_the_town_of_'+x+'/index.html')].map(x=>'https://www.bulgarianproperties.com/'+x):n===4?['https://realting.com/bulgaria/property-to-rent/apartments','https://realting.com/bulgaria/apartments']:['https://www.homes.bg/']
 for(const link of links){
 try{
 const html=await (await get(link)).text(),$=load(html)
 if(n===2)for(const item of html.split(/<script data-id="\d+" type="application\/ld\+json">/).slice(1))try{
 const j=JSON.parse(item.split('</script>')[0]),url=j.url,c=cities.indexOf(j.address.addressLocality)
 if(c<0||!/^https:\/\/(www\.)?bulgarianproperties\.com\//.test(url)||!/apartment|studio/i.test(url)||!/for_sale|for_rent/.test(url))continue
 const p=Number(item.match(/class="(?:new|regular)-price">\s*([\d ,]+)\s*<span/)?.[1]?.replace(/[^\d]/g,'')),r=/studio/i.test(url)?1:Number(url.match(/(\d)-bedroom/i)?.[1])+1
 const img=item.match(/data-src="(https:\/\/static\.bulgarianproperties\.com[^"]+)"/)?.[1]
 if(img)add({n,b:+url.includes('for_sale'),c,d:j.address.streetAddress||towns[c],url,p,m:+j.floorSize.value,r,imgs:[img],details:j.description||''})
 }catch{}
 if(n===4)for(const card of $('.objects-list .teaser-tile')){
 const e=$(card),url=e.find('a').first().attr('href')||'',img=e.find('img').first().attr('src')
 const c=cities.indexOf(e.find('.route').first().text().split(',')[0].trim()),p=Number(e.find('.price-item').first().attr('data-price-eur')?.replace(/[\s€]/g,''))
 if(!img||c<0||!/^https:\/\/realting\.com\/bulgaria\/property(-to-rent)?\/\d+/.test(url))continue
 add({c,n,b:+url.includes('/property/'),url,imgs:[img],p,m:parseFloat(e.find('[title="Area"]').first().text()),r:parseInt(e.find('[title="Rooms"]').first().text()),d:towns[c],details:e.find('.desc').text()})
 }
 if(n===5)for(const card of $('a[href^="/offer/apartament-"]')){
 const e=$(card),href=e.attr('href'),addr=e.find('.address').text().split(',').map(s=>s.trim()),c=towns.indexOf(addr.pop())
 const details=e.find('.title').text().trim(),price=e.find('.price tr').first().text(),img=e.find('img').first().attr('src')
 if(!img||c<0||!price.includes('EUR')||!/^\/offer\/apartament-(za-prodazhba|pod-naem)\//.test(href))continue
 const r=['','едностаен','двустаен','тристаен','четиристаен','петстаен'].indexOf(details.split(',')[0].trim().toLowerCase())
 add({n,c,b:+href.includes('za-prodazhba'),url:'https://www.homes.bg'+href,imgs:[img],r,p:Number(price.replace(/\D/g,'')),m:Number(details.match(/(\d+)\s*m²/)?.[1]),d:addr.join(', ').replace(/^(жк|кв)\.\s*/i,'')||towns[c],details})
 }
 }catch(e){console.log(n,e.message)}
 await pause()
 }
}
await Promise.all([...([0,1,3].map(collect)),...([2,4,5].map(more))])
if(fs.existsSync('partners.json'))for(const endpoint of read('partners.json')){
try{
 if(!/^https:\/\//.test(endpoint))continue
 const items=await (await get(endpoint)).json()
 for(const x of items){
 const match=String(x.url).match(/^https:\/\/(?:www\.)?facebook\.com\/(marketplace\/item\/\d+|groups\/[\w.-]+\/posts\/\d+)\/?$/)
 if(!match||!x.publicationAuthorized||!Number.isFinite(x.checked)||x.checked>now||now-x.checked>259200000||![0,1].includes(x.b)||!towns[x.c]||![x.m,x.r,x.p].every(Number.isFinite)||!Array.isArray(x.imgs))continue
 const {b,c,m,p,r,url}=x
 add({b,c,m,p,r,url,n:match[1].startsWith('marketplace')?6:7,details:String(x.details||''),imgs:x.imgs.slice(0,5),d:String(x.d||towns[c])})
 }
}catch(e){console.warn('Feed error',e.message)}
}
if(!Object.keys(counts).length)throw Error('No source refreshed')
const status={checked:now,counts,total:rows.size}
console.log(status)
fs.writeFileSync('homes.json',JSON.stringify([...rows.values()]))
fs.writeFileSync('status.json',JSON.stringify(status))
