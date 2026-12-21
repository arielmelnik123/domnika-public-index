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

// The listing feed sometimes sends "..." as the entire description.
// Only read public, same-origin property pages that were present in this scan.
const knownPropertyPage=/^https:\/\/(?:www\.)?bulgarianproperties\.com\/[A-Za-z0-9_-]+\/AD\d+BG_[\w-]+\.html$/
const hasCopy=s=>typeof s==='string'&&s.trim().length>=10&&/\p{L}{3}/u.test(s)
function rememberCopy(next,old){
 if(next.n!==2||old?.n!==2||hasCopy(next.details)||!hasCopy(old.details))return next
 if(old.c!==next.c||old.b!==next.b||old.m!==next.m||old.r!==next.r)return next
 return {...next,details:old.details,summaryAt:old.summaryAt||old.checked}
}
async function fillSummaries(){
 const until=Date.now()+75000
 const queue=[...rows.values()].filter(x=>x.n===2&&x.checked===now&&knownPropertyPage.test(x.url)&&(!hasCopy(x.details)||x.summaryAt<now-7*86400000))
 queue.sort((a,b)=>Number(hasCopy(a.details))-Number(hasCopy(b.details))||b.first-a.first)
 let filled=0,attempted=0
 for(const x of queue.slice(0,16)){
  if(Date.now()>=until)break
  await pause()
  attempted++
  try{
   const r=await fetch(x.url,{redirect:'error',signal:AbortSignal.timeout(8000),headers:{'User-Agent':'DOMNIKA-public-catalog/1.0 (+https://domnika.web.app)'}})
   if([403,429,503].includes(r.status))break
   if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))continue
   const $=load(await r.text())
   const s=clean($('meta[property="og:description"]').attr('content')||'')
   if(!hasCopy(s)||s.length>380||/@|https?:|www\.|\d{7}|no longer available|not available|property is sold|has been rented|<|>/i.test(s))continue
   x.details=s
   x.summaryAt=now
   filled++
  }catch{ /* Leave the original entry intact when a detail page times out. */ }
 }
 console.log('Public summaries',{attempted,filled})
}

function add(x){
 x.imgs=photos(x.imgs,x.n)
 if(!(x.p>0&&x.m>0&&x.r>0&&x.imgs[0]?.startsWith('https://')))return
 const first=rows.get(x.url)?.first||now
 rows.set(x.url,rememberCopy({...x,details:clean(x.details),first,checked:now},rows.get(x.url)))
 counts[x.n]=(counts[x.n]||0)+1
}
const regionData=[[8,"Айтос","aytos","burgas"],[9,"Аксаково","aksakovo","varna"],[10,"Алфатар","alfatar","silistra"],[11,"Антоново","antonovo","targovishte"],[12,"Априлци","apriltsi","lovech"],[13,"Ардино","ardino","kardzhali"],[14,"Асеновград","asenovgrad","plovdiv"],[15,"Ахелой","aheloy","burgas"],[16,"Ахтопол","ahtopol","burgas"],[17,"Балчик","balchik","dobrich"],[18,"Банкя","bankya","sofiya-(stolitsa)"],[19,"Банско","bansko","blagoevgrad"],[20,"Баня","banya","plovdiv"],[21,"Батак","batak","pazardzhik"],[22,"Батановци","batanovtsi","pernik"],[23,"Белене","belene","pleven"],[24,"Белица","belitsa","blagoevgrad"],[25,"Белово","belovo","pazardzhik"],[26,"Белоградчик","belogradchik","vidin"],[27,"Белослав","beloslav","varna"],[28,"Берковица","berkovitsa","montana"],[29,"Благоевград","blagoevgrad","blagoevgrad"],[30,"Бобов дол","bobov-dol","kyustendil"],[31,"Бобошево","boboshevo","kyustendil"],[32,"Божурище","bozhurishte","sofiya"],[33,"Бойчиновци","boychinovtsi","montana"],[34,"Болярово","bolyarovo","yambol"],[35,"Борово","borovo","ruse"],[36,"Ботевград","botevgrad","sofiya"],[37,"Брацигово","bratsigovo","pazardzhik"],[38,"Брегово","bregovo","vidin"],[39,"Брезник","breznik","pernik"],[40,"Брезово","brezovo","plovdiv"],[41,"Брусарци","brusartsi","montana"],[42,"Бухово","buhovo","sofiya-(stolitsa)"],[43,"Българово","balgarovo","burgas"],[44,"Бяла","byala","varna"],[45,"Бяла","byala","ruse"],[46,"Бяла Слатина","byala-slatina","vratsa"],[47,"Бяла черква","byala-cherkva","veliko-tarnovo"],[48,"Велики Преслав","veliki-preslav","shumen"],[49,"Велинград","velingrad","pazardzhik"],[50,"Ветово","vetovo","ruse"],[51,"Ветрен","vetren","pazardzhik"],[52,"Видин","vidin","vidin"],[53,"Враца","vratsa","vratsa"],[54,"Вълчедръм","valchedram","montana"],[55,"Вълчи дол","valchi-dol","varna"],[56,"Върбица","varbitsa","shumen"],[57,"Вършец","varshets","montana"],[58,"Габрово","gabrovo","gabrovo"],[59,"Генерал Тошево","general-toshevo","dobrich"],[60,"Главиница","glavinitsa","silistra"],[61,"Глоджево","glodzhevo","ruse"],[62,"Годеч","godech","sofiya"],[63,"Горна Оряховица","gorna-oryahovitsa","veliko-tarnovo"],[64,"Гоце Делчев","gotse-delchev","blagoevgrad"],[65,"Грамада","gramada","vidin"],[66,"Гулянци","gulyantsi","pleven"],[67,"Гурково","gurkovo","stara-zagora"],[68,"Гълъбово","galabovo","stara-zagora"],[69,"Две могили","dve-mogili","ruse"],[70,"Дебелец","debelets","veliko-tarnovo"],[71,"Девин","devin","smolyan"],[72,"Девня","devnya","varna"],[73,"Джебел","dzhebel","kardzhali"],[74,"Димитровград","dimitrovgrad","haskovo"],[75,"Димово","dimovo","vidin"],[76,"Добринище","dobrinishte","blagoevgrad"],[77,"Добрич","dobrich","dobrich"],[78,"Долна Митрополия","dolna-mitropoliya","pleven"],[79,"Долна Оряховица","dolna-oryahovitsa","veliko-tarnovo"],[80,"Долна баня","dolna-banya","sofiya"],[81,"Долни Дъбник","dolni-dabnik","pleven"],[82,"Долни чифлик","dolni-chiflik","varna"],[83,"Доспат","dospat","smolyan"],[84,"Драгоман","dragoman","sofiya"],[85,"Дряново","dryanovo","gabrovo"],[86,"Дулово","dulovo","silistra"],[87,"Дунавци","dunavtsi","vidin"],[88,"Дупница","dupnitsa","kyustendil"],[89,"Дългопол","dalgopol","varna"],[90,"Елена","elena","veliko-tarnovo"],[91,"Елин Пелин","elin-pelin","sofiya"],[92,"Елхово","elhovo","yambol"],[93,"Етрополе","etropole","sofiya"],[94,"Завет","zavet","razgrad"],[95,"Земен","zemen","pernik"],[96,"Златарица","zlataritsa","veliko-tarnovo"],[97,"Златица","zlatitsa","sofiya"],[98,"Златоград","zlatograd","smolyan"],[99,"Ивайловград","ivaylovgrad","haskovo"],[100,"Игнатиево","ignatievo","varna"],[101,"Искър","iskar","pleven"],[102,"Исперих","isperih","razgrad"],[103,"Ихтиман","ihtiman","sofiya"],[104,"Каблешково","kableshkovo","burgas"],[105,"Каварна","kavarna","dobrich"],[106,"Казанлък","kazanlak","stara-zagora"],[107,"Калофер","kalofer","plovdiv"],[108,"Камено","kameno","burgas"],[109,"Каолиново","kaolinovo","shumen"],[110,"Карлово","karlovo","plovdiv"],[111,"Карнобат","karnobat","burgas"],[112,"Каспичан","kaspichan","shumen"],[113,"Кермен","kermen","sliven"],[114,"Килифарево","kilifarevo","veliko-tarnovo"],[115,"Китен","kiten","burgas"],[116,"Клисура","klisura","plovdiv"],[117,"Кнежа","knezha","pleven"],[118,"Козлодуй","kozloduy","vratsa"],[119,"Койнаре","koynare","pleven"],[120,"Копривщица","koprivshtitsa","sofiya"],[121,"Костандово","kostandovo","pazardzhik"],[122,"Костенец","kostenets","sofiya"],[123,"Костинброд","kostinbrod","sofiya"],[124,"Котел","kotel","sliven"],[125,"Кочериново","kocherinovo","kyustendil"],[126,"Кресна","kresna","blagoevgrad"],[127,"Криводол","krivodol","vratsa"],[128,"Кричим","krichim","plovdiv"],[129,"Крумовград","krumovgrad","kardzhali"],[130,"Крън","kran","stara-zagora"],[131,"Кубрат","kubrat","razgrad"],[132,"Куклен","kuklen","plovdiv"],[133,"Кула","kula","vidin"],[134,"Кърджали","kardzhali","kardzhali"],[135,"Кюстендил","kyustendil","kyustendil"],[136,"Левски","levski","pleven"],[137,"Летница","letnitsa","lovech"],[138,"Ловеч","lovech","lovech"],[139,"Лозница","loznitsa","razgrad"],[140,"Лом","lom","montana"],[141,"Луковит","lukovit","lovech"],[142,"Лъки","laki","plovdiv"],[143,"Любимец","lyubimets","haskovo"],[144,"Лясковец","lyaskovets","veliko-tarnovo"],[145,"Мадан","madan","smolyan"],[146,"Маджарово","madzharovo","haskovo"],[147,"Малко Търново","malko-tarnovo","burgas"],[148,"Мартен","marten","ruse"],[149,"Мездра","mezdra","vratsa"],[150,"Мелник","melnik","blagoevgrad"],[151,"Меричлери","merichleri","haskovo"],[152,"Мизия","miziya","vratsa"],[153,"Момин проход","momin-prohod","sofiya"],[154,"Момчилград","momchilgrad","kardzhali"],[155,"Монтана","montana","montana"],[156,"Мъглиж","maglizh","stara-zagora"],[157,"Неделино","nedelino","smolyan"],[158,"Несебър","nesebar","burgas"],[159,"Николаево","nikolaevo","stara-zagora"],[160,"Никопол","nikopol","pleven"],[161,"Нова Загора","nova-zagora","sliven"],[162,"Нови Искър","novi-iskar","sofiya-(stolitsa)"],[163,"Нови пазар","novi-pazar","shumen"],[164,"Обзор","obzor","burgas"],[165,"Омуртаг","omurtag","targovishte"],[166,"Опака","opaka","targovishte"],[167,"Оряхово","oryahovo","vratsa"],[168,"Павел баня","pavel-banya","stara-zagora"],[169,"Павликени","pavlikeni","veliko-tarnovo"],[170,"Пазарджик","pazardzhik","pazardzhik"],[171,"Панагюрище","panagyurishte","pazardzhik"],[172,"Перник","pernik","pernik"],[173,"Перущица","perushtitsa","plovdiv"],[174,"Петрич","petrich","blagoevgrad"],[175,"Пещера","peshtera","pazardzhik"],[176,"Пирдоп","pirdop","sofiya"],[177,"Плачковци","plachkovtsi","gabrovo"],[178,"Плиска","pliska","shumen"],[179,"Полски Тръмбеш","polski-trambesh","veliko-tarnovo"],[180,"Поморие","pomorie","burgas"],[181,"Попово","popovo","targovishte"],[182,"Пордим","pordim","pleven"],[183,"Правец","pravets","sofiya"],[184,"Приморско","primorsko","burgas"],[185,"Провадия","provadiya","varna"],[186,"Първомай","parvomay","plovdiv"],[187,"Раднево","radnevo","stara-zagora"],[188,"Радомир","radomir","pernik"],[189,"Разград","razgrad","razgrad"],[190,"Разлог","razlog","blagoevgrad"],[191,"Ракитово","rakitovo","pazardzhik"],[192,"Раковски","rakovski","plovdiv"],[193,"Рила","rila","kyustendil"],[194,"Роман","roman","vratsa"],[195,"Рудозем","rudozem","smolyan"],[196,"Садово","sadovo","plovdiv"],[197,"Самоков","samokov","sofiya"],[198,"Сандански","sandanski","blagoevgrad"],[199,"Сапарева баня","sapareva-banya","kyustendil"],[200,"Свети Влас","sveti-vlas","burgas"],[201,"Свиленград","svilengrad","haskovo"],[202,"Свищов","svishtov","veliko-tarnovo"],[203,"Своге","svoge","sofiya"],[204,"Севлиево","sevlievo","gabrovo"],[205,"Сеново","senovo","ruse"],[206,"Септември","septemvri","pazardzhik"],[207,"Силистра","silistra","silistra"],[208,"Симеоновград","simeonovgrad","haskovo"],[209,"Симитли","simitli","blagoevgrad"],[210,"Славяново","slavyanovo","pleven"],[211,"Сливен","sliven","sliven"],[212,"Сливница","slivnitsa","sofiya"],[213,"Сливо поле","slivo-pole","ruse"],[214,"Смолян","smolyan","smolyan"],[215,"Смядово","smyadovo","shumen"],[216,"Созопол","sozopol","burgas"],[217,"Сопот","sopot","plovdiv"],[218,"Средец","sredets","burgas"],[219,"Стамболийски","stamboliyski","plovdiv"],[220,"Стражица","strazhitsa","veliko-tarnovo"],[221,"Стралджа","straldzha","yambol"],[222,"Стрелча","strelcha","pazardzhik"],[223,"Суворово","suvorovo","varna"],[224,"Сунгурларе","sungurlare","burgas"],[225,"Сухиндол","suhindol","veliko-tarnovo"],[226,"Съединение","saedinenie","plovdiv"],[227,"Сърница","sarnitsa","pazardzhik"],[228,"Твърдица","tvarditsa","sliven"],[229,"Тервел","tervel","dobrich"],[230,"Тетевен","teteven","lovech"],[231,"Тополовград","topolovgrad","haskovo"],[232,"Троян","troyan","lovech"],[233,"Трън","tran","pernik"],[234,"Тръстеник","trastenik","pleven"],[235,"Трявна","tryavna","gabrovo"],[236,"Тутракан","tutrakan","silistra"],[237,"Търговище","targovishte","targovishte"],[238,"Угърчин","ugarchin","lovech"],[239,"Хаджидимово","hadzhidimovo","blagoevgrad"],[240,"Харманли","harmanli","haskovo"],[241,"Хасково","haskovo","haskovo"],[242,"Хисаря","hisarya","plovdiv"],[243,"Цар Калоян","tsar-kaloyan","razgrad"],[244,"Царево","tsarevo","burgas"],[245,"Чепеларе","chepelare","smolyan"],[246,"Червен бряг","cherven-bryag","pleven"],[247,"Черноморец","chernomorets","burgas"],[248,"Чипровци","chiprovtsi","montana"],[249,"Чирпан","chirpan","stara-zagora"],[250,"Шабла","shabla","dobrich"],[251,"Шивачево","shivachevo","sliven"],[252,"Шипка","shipka","stara-zagora"],[253,"Шумен","shumen","shumen"],[254,"Ябланица","yablanitsa","lovech"],[255,"Якоруда","yakoruda","blagoevgrad"],[256,"Ямбол","yambol","yambol"],[257,"гара Бов","gara-bov","sofiya"],[258,"гара Лакатник","gara-lakatnik","sofiya"],[259,"ман. Клисурски манастир","man.-klisurski-manastir","montana"]]
const batch=Math.floor(now/10800000)%12
const regional=regionData.filter(([c],i)=>c===197||i%12===batch).sort(([a],[b])=>Number(b===197)-Number(a===197))
const province={}
for(const [c,name,id,reg] of regionData){towns[c]=name;province[c]=reg}

async function ski(){
 const home='https://skiproperty.bg'
 try{
 const $=load(await (await get(home+'/imoti-v-samokov.html')).text())
 for(const card of $('.offer')){
 const el=$(card),s=el.text().replace(/\s+/g,' ').trim(),a=el.find('a[href*="apartament/imot-"]').first(),href=a.attr('href'),img=el.find('img').first().attr('src')
 if(!href||!img||!s.includes('Продажба')||!/Самоков\s+Реф/.test(s)||/Продаден|Резервиран/i.test(s))continue
 const area=s.match(/(\d+(?:[.,]\d+)?)\s*м[2²]/i)
 if(!area)continue
 const m=Number(area[1].replace(',','.'))
 const price=s.slice(0,area.index).split('€').at(-1).trim()
 if(!/^\d{1,3}(?: \d{3}){1,3}$|^\d{4,8}$/.test(price))continue
 const p=Number(price.replaceAll(' ',''))
 const perMetre=Number(s.slice(area.index).match(/([\d.]+)\s*€\s*\/\s*м[2²]/)?.[1])
 if(perMetre&&Math.abs(p/m-perMetre)>Math.max(5,perMetre*0.015))continue
 const r=['ednostaen','dvustaen','tristaen','chetiristaen'].findIndex(x=>href.includes('/imoti-'+x+'-apartament/'))+1
 if(m&&p&&r&&href.startsWith('/imoti-')&&img.startsWith('/images/'))add({n:8,c:197,b:1,p,m,r,d:'Самоков',url:home+href,imgs:[home+img],details:el.find('.title').text()})
 }
 }catch(e){console.warn('SkiProperty',e.message)}
}
async function collect(n){
 const list=[...ids.entries()]
if(n===0||n===1)list.push(...regional.map(([c,x,id])=>[c,id]))
for(const [c,id] of list)for(const b of [1,0]){
 const path=(b?'prodazhbi':'naemi')+'/'
 let url=['https://www.imot.bg/obiavi/'+path+(c<8?'grad-'+id:'oblast-'+province[c]+'/gr-'+id),'https://www.olx.bg/nedvizhimi-imoti/'+path+'apartamenti/'+id+'/','','https://www.imoti.info/'+path+'grad-'+id][n]
 for(let page=1;page<=(c===197?5:c>=8?1:c<4?7:4);page++){
 try{
 const res=await get(url),$=load(new TextDecoder(n===0?'windows-1251':'utf8').decode(await res.arrayBuffer()))
 $('style,script').remove();const before=rows.size, total=counts[n]||0
 for(const card of $({0:'.item[id^=ida]',1:'[data-cy=l-card]',3:'.results .item'}[n])){
 const el=$(card), txt=sel=>el.find(sel).text().replace(/\s+/g,' ').trim()
 const photo=el.find(n===3?'img[alt]':'img[src]').first()
 const heading=n===3?photo.attr('alt')||'':n===0?txt('.title'):txt('h4,h6')
 const loc=n===0?txt('location'):n===3?heading:txt('[data-testid=location-date]').split(' - ')[0]
 if(c>=8?!loc.startsWith('гр. '+towns[c])||!['',','].includes(loc.slice(4+towns[c].length,5+towns[c].length).trim()):!loc.includes(towns[c]))continue
 const d=c>=8?towns[c]:loc.split(', ')[1]||towns[c]
 const href=el.find({0:'a[href*="/obiava-"]',1:'a[href^="/d/ad/"]',3:'a[href^="/obiava/"]'}[n]).attr('href')
 if(!href)continue
 const link=new URL(href,res.url)
 if(n===0&&link.hostname.endsWith('.imot.bg'))link.hostname='www.imot.bg'
 if(link.hostname.replace(/^www\./,'')!==['imot.bg','olx.bg','','imoti.info'][n])continue
 const details=n===3?txt('.parameters')+' '+txt('.description'):n===0?txt('.info'):heading
 const p=Number(txt(n===1?'[data-testid=ad-price]':'.price').replace(/\s/g,'').match(/(\d+)(?:[.,]\d\d)?€/)?.[1])
 const m=Number((n===3?details:el.text()).match(/(\d+)\s*(?:кв|м²)/)?.[1])
 const r=Number(heading.match(/(?:^|[^0-9])([1-9])\s*-?\s*ст(?:а|\.|\s|$)/i)?.[1])||['едноста','двуста','триста','четириста'].findIndex(k=>heading.toLowerCase().includes(k))+1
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
await Promise.all([ski(),...([0,1,3].map(collect)),...([2,4,5].map(more))])
await fillSummaries()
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
const status={checked:now,counts,total:rows.size,cities:new Set([...rows.values()].map(x=>x.c)).size,samokov:[...rows.values()].filter(x=>x.c===197&&x.b===1).length,batch}
console.log(status)
fs.writeFileSync('homes.json',JSON.stringify([...rows.values()]))
fs.writeFileSync('status.json',JSON.stringify(status))
