/* Brevard Fishing (spacecoastbite.com): the website's own data loader.
   Inside Claude the page is handed its data, and this file does nothing.
   On the open web it builds the same conditions document in the visitor's browser, from the
   National Weather Service API and NOAA's tides API, keeps the catch log in this browser's
   storage, and reads the hand-written report summaries from curated.json. */
(function(){
"use strict";
if(window.claude&&typeof window.claude.use==="function")return;

/* The county. Brevard is built in; another county arrives as window.MSF_COUNTY from its county-<id>.js file. */
var CO=window.MSF_COUNTY||null,CL=CO&&CO.live||{};
var CFG={grid:CL.grid||"MLB/60,51",office:CL.office||"MLB",srf:CL.srf!=null?CL.srf:"Melbourne Beach",srfOffice:CL.srfOffice||CL.office||"MLB",cwfOffice:CL.cwfOffice||CL.office||"MLB",marine:CL.marine!==false,near:CL.near||"AMZ552",off:CL.off||"AMZ572",
  point:CL.point||"28.068,-80.56",coops:CL.coops||"8721604",obs:CL.obs||"",windFrom:CL.windFrom||"Trident Pier",gauge:CL.gauge||"The Port Canaveral wind gauge",
  inland:CL.inland||"MLB/52,54",inlandName:CL.inlandName||"west Melbourne",curated:CL.curated||"curated.json",pre:CO?"msf-"+CO.id+"-":"msf-"};
var NWS="https://api.weather.gov",GRID=NWS+"/gridpoints/"+CFG.grid;   /* the forecast grid square over the county's beaches */
var COOPS="https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?station="+CFG.coops+"&units=english&time_zone=lst_ldt&format=json&application=MelbourneSurfFishing&";  /* Trident Pier, Port Canaveral */
var HOUR=36e5,K_FEED=CFG.pre+"feed-v1",FRESH=15*60*1000,EVERY=30*60*1000,ID="local";
var DIRS=["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
var WD=["SUNDAY","MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY"];
/* winds that blow off the land, for the beach's facing (CO.shore; Brevard faces east-northeast) */
var OFFSHORE=(function(){var sh=CO&&typeof CO.shore==="number"?CO.shore:null;if(sh==null)return {SSW:1,SW:1,WSW:1,W:1,WNW:1};var o={};DIRS.forEach(function(d,i){if(Math.abs(((i*22.5-(sh+180)+540)%360)-180)<=50)o[d]=1;});return o;})();

/* ---------- storage ---------- */
var LS=(function(){try{var s=window.localStorage,k="msf-probe";s.setItem(k,"1");s.removeItem(k);return s;}catch(e){return null;}})();
function lsGet(k){try{var v=LS?LS.getItem(k):null;return v==null?null:JSON.parse(v);}catch(e){return null;}}
function lsSet(k,v){if(!LS)throw new Error("no storage");LS.setItem(k,JSON.stringify(v));}

/* ---------- small helpers ---------- */
function pad(n){return (n<10?"0":"")+n;}
function nums(s){return (String(s==null?"":s).match(/\d+(?:\.\d+)?/g)||[]).map(Number);}
function mid(s){var n=nums(s);return n.length?(n.length>1?(n[0]+n[1])/2:n[0]):null;}
function num(v){return typeof v==="number"&&isFinite(v)?v:null;}
function sentenceCase(s){s=String(s||"").trim();return s?s.charAt(0).toUpperCase()+s.slice(1).toLowerCase():"";}
function cap(s){s=String(s||"").trim().toLowerCase();return s?s.charAt(0).toUpperCase()+s.slice(1):"";}
function clip(s,n){s=String(s||"").replace(/\s+/g," ").trim();if(s.length<=n)return s;var cut=s.slice(0,n),i=cut.lastIndexOf(". ");return i>80?cut.slice(0,i+1):cut.replace(/\s+\S*$/,"")+"...";}
function mode(a){var c={},best="",n=0;a.forEach(function(x){c[x]=(c[x]||0)+1;if(c[x]>n){n=c[x];best=x;}});return best;}
function deg(d){var i=DIRS.indexOf(String(d||"").toUpperCase());return i<0?null:i*22.5;}
function dirName(g){return DIRS[Math.round((((g%360)+360)%360)/22.5)%16];}
function meanWind(list){
  var x=0,y=0,s=0,n=0;
  list.forEach(function(w){if(w.mph==null)return;s+=w.mph;n++;var g=deg(w.dir);if(g==null)return;var wt=Math.max(w.mph,1),r=g*Math.PI/180;x+=wt*Math.sin(r);y+=wt*Math.cos(r);});
  if(!n)return null;
  return {dir:(Math.abs(x)>1e-9||Math.abs(y)>1e-9)?dirName(Math.atan2(x,y)*180/Math.PI):null,mph:Math.round(s/n)};
}

/* ---------- the county's local time (Eastern, or Central in the western Panhandle) ---------- */
var LTZ=(window.MSF_COUNTY&&window.MSF_COUNTY.tz)||"America/New_York";
var FMT=new Intl.DateTimeFormat("en-CA",{timeZone:LTZ,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
var F_UNTIL=new Intl.DateTimeFormat("en-US",{timeZone:LTZ,weekday:"short",hour:"numeric"});
function etParts(ms){var o={};FMT.formatToParts(new Date(ms)).forEach(function(p){o[p.type]=p.value;});return o;}
function etKey(ms){var p=etParts(ms);return p.year+"-"+p.month+"-"+p.day;}
function etOffset(ms){ms=Math.floor(ms/60000)*60000;var p=etParts(ms);return Math.round((Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute)-ms)/60000);}
function etISO(ms){var p=etParts(ms),off=etOffset(ms),a=Math.abs(off);return p.year+"-"+p.month+"-"+p.day+"T"+p.hour+":"+p.minute+":00"+(off<0?"-":"+")+pad(Math.floor(a/60))+":"+pad(a%60);}
function etLocalToMs(str){
  var m=/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(str||""));if(!m)return NaN;
  var wall=Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5]);return wall-etOffset(wall+5*HOUR)*60000;
}
function addDays(k,n){var d=new Date(k+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function dow(k){return new Date(k+"T12:00:00Z").getUTCDay();}

/* ---------- fetching ---------- */
function getJSON(url,ms){
  var ctl=typeof AbortController==="function"?new AbortController():null,timer=setTimeout(function(){if(ctl)ctl.abort();},ms||12000);
  return fetch(url,ctl?{signal:ctl.signal}:{}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();})
    .then(function(j){clearTimeout(timer);return j;},function(e){clearTimeout(timer);throw e;});
}
function soft(p){return p.then(function(v){return v;},function(){return null;});}
function latestProduct(type,office){
  return getJSON(NWS+"/products/types/"+type+"/locations/"+(office||CFG.office)).then(function(l){
    var g=l&&l["@graph"];if(!Array.isArray(g)||!g.length||!g[0].id)throw new Error("no product");
    return getJSON(NWS+"/products/"+encodeURIComponent(g[0].id));
  });
}

/* ---------- reading the Weather Service's forecasts ---------- */
function hourRows(hourly){
  var ps=hourly&&hourly.properties&&hourly.properties.periods;if(!Array.isArray(ps))return [];
  return ps.map(function(p){
    var st=String(p&&p.startTime||""),pop=p&&p.probabilityOfPrecipitation;
    return {t:Date.parse(st),key:st.slice(0,10),h:+st.slice(11,13),mph:mid(p&&p.windSpeed),dir:p&&p.windDirection,pop:pop?num(pop.value):null,temp:num(p&&p.temperature),short:String(p&&p.shortForecast||"")};
  }).filter(function(r){return /^\d{4}-\d{2}-\d{2}$/.test(r.key)&&isFinite(r.h);});
}
function dayRows(daily){
  var ps=daily&&daily.properties&&daily.properties.periods,o={};if(!Array.isArray(ps))return o;
  ps.forEach(function(p){
    if(!p||!p.isDaytime)return;var k=String(p.startTime||"").slice(0,10);if(o[k])return;
    var g=/gusts as high as (\d+) mph/i.exec(String(p.detailedForecast||"")),pop=p.probabilityOfPrecipitation;
    o[k]={hi:num(p.temperature),mph:mid(p.windSpeed),dir:p.windDirection,sky:String(p.shortForecast||""),gust:g?+g[1]:null,pop:pop?num(pop.value):null};
  });
  return o;
}
/* a forecast period's name, such as REST OF TODAY or SUNDAY NIGHT, as a date */
function periodDate(name,base){
  var n=String(name||"").toUpperCase().replace(/\s+/g," ").trim(),night=/NIGHT|OVERNIGHT|EVENING/.test(n)&&!/ AND /.test(n);
  if(/TODAY|THIS AFTERNOON|THIS MORNING|TONIGHT|OVERNIGHT|THIS EVENING/.test(n))return {key:base,night:night};
  for(var i=0;i<7;i++)if(n.indexOf(WD[i])===0||n.indexOf(WD[i].slice(0,3)+" ")===0||n===WD[i].slice(0,3)){var d=1;while(d<8&&dow(addDays(base,d))!==i)d++;return {key:addDays(base,d),night:night};}
  return null;
}
function surfFeet(s){
  s=String(s||"").toLowerCase();var n=nums(s);if(!n.length)return null;
  if(/less than|or less|under/.test(s))return Math.max(.5,n[0]-.5);
  return Math.round((n.length>1&&/\bto\b/.test(s)?(n[0]+n[1])/2:n[0])*10)/10;
}
function field(body,label){var m=new RegExp("^"+label+"\\**\\.+[ \\t]*(.*)$","im").exec(body);return m?m[1].replace(/[.\s]+$/,"").trim():"";}
function level(s,allow){s=cap(String(s||"").split(/[\s.,]/)[0]);return allow.indexOf(s)>=0?s:null;}
/* the Surf Zone Forecast: the section whose zone names or beaches include CFG.srf (Melbourne Beach for Brevard) */
function parseSRF(prod){
  if(!prod||typeof prod.productText!=="string")return null;
  var issued=Date.parse(prod.issuanceTime),base=etKey(isFinite(issued)?issued:Date.now());
  /* each segment from its zone line on, so an office's general outlook (Tallahassee) is not mistaken for a beach */
  var sec=prod.productText.split("$$").map(function(s){var u=/^[A-Z]{2}[ZC]\d{3}[0-9A-Z>\-\n]*?\d{6}-[ \t]*$/m.exec(s);return u?s.slice(u.index):"";})
    .filter(function(s){return s&&s.split(/\n\./)[0].toLowerCase().indexOf(CFG.srf.toLowerCase())>=0;})[0];
  if(!sec)return null;
  var out={issued:issued,waterText:null,periods:{}},re=/\n\.([A-Z][A-Z ]*?)\.\.\.[ \t]*\n([\s\S]*?)(?=\n\.[A-Z]|\n&&|$)/g,m,n=0;
  while((m=re.exec(sec))){
    var body=m[2];if(!/Rip Current Risk/i.test(body))continue;
    var w=field(body,"Water Temperature");if(w&&!out.waterText)out.waterText=cap(w.replace(/^in the\s+/i,""));
    var pd=periodDate(m[1],base);if(!pd||pd.night||out.periods[pd.key])continue;
    out.periods[pd.key]={rip:level(field(body,"Rip Current Risk"),["Low","Moderate","High"]),surfFt:surfFeet(field(body,"Surf Height")),storms:level(field(body,"Thunderstorm Potential"),["None","Low","Moderate","High"])};n++;
  }
  return n?out:null;
}
/* Zone codes in a product's UGC line. Offices group zones: "AMZ450-452-454-070745-" (Jacksonville),
   "AMZ650-670-062000-" (Miami), "GMZ042>044-" (Key West, a range). The six digits are the expiry time. */
function ugcZones(line){
  var out=[],pre="";
  String(line||"").replace(/\s+/g,"").replace(/-$/,"").split("-").forEach(function(p){
    if(/^\d{6}$/.test(p))return;
    var m=/^([A-Z]{2}[ZC])?(\d{3})(?:>(\d{3}))?$/.exec(p);if(!m)return;
    if(m[1])pre=m[1];if(!pre)return;
    for(var z=+m[2],b=m[3]?+m[3]:+m[2];z<=b;z++)out.push(pre+("00"+z).slice(-3));
  });
  return out;
}
/* the part of a product for one zone: from its UGC line to the end of that segment */
function zoneBlock(t,zone){
  var segs=String(t||"").split("$$");
  for(var i=0;i<segs.length;i++){
    var re=/^([A-Z]{2}[ZC]\d{3}[0-9A-Z>\-\n]*?\d{6}-)[ \t]*$/mg,m;
    while((m=re.exec(segs[i])))if(ugcZones(m[1]).indexOf(zone)>=0)return segs[i].slice(m.index);
  }
  return null;
}
/* the synopsis paragraph: ".SYNOPSIS..." (Melbourne, Jacksonville, Tampa Bay) or ".Synopsis for ...\n\n" (Miami) */
function synopsisText(t){
  var m=/\.SYNOPSIS\b[^.]*?\.\.\.[ \t]*([\s\S]*?)(?=\$\$|\n\.[A-Z]|$)/i.exec(String(t||""));if(!m)return "";
  /* the first paragraph that is not a headline such as ...SMALL CRAFT SHOULD EXERCISE CAUTION... (Mobile) */
  var ps=m[1].split(/\n[ \t]*\n/).map(function(p){return p.replace(/^\s*\.\.\.[^\n]*?\.\.\.\s*/,"").replace(/\s+/g," ").trim();}).filter(Boolean);
  return ps[0]||"";
}
/* "Seas 2 to 3 feet", "Seas around 2 ft", "Seas less than 2 ft", "Seas 1 foot or less" as one number in feet */
function seasFeet(x){
  var s=/Seas (around |near |up to |less than )?(\d+)(?: to (\d+))? (?:foot|feet|ft)( or less)?/i.exec(String(x||"").replace(/\s+/g," "));
  if(!s)return null;var v=s[3]?(+s[2]+ +s[3])/2:+s[2];
  return /less than/i.test(s[1]||"")||s[4]?Math.round(v*6)/10:v;
}
/* the Coastal Waters Forecast: the synopsis, and seas for the zone off the county's beaches */
function parseCWF(prod){
  var t=prod&&prod.productText;if(typeof t!=="string")return null;
  var issued=Date.parse(prod.issuanceTime),base=etKey(isFinite(issued)?issued:Date.now()),out={issued:issued,synopsis:synopsisText(t),days:{},n:0};
  var blk=zoneBlock(t,CFG.near);if(!blk)return out.synopsis?out:null;
  var re=/\n\.([A-Z][A-Z ]*?)\.\.\.([\s\S]*?)(?=\n\.[A-Z]|$)/g,m;
  while((m=re.exec(blk))){
    var pd=periodDate(m[1],base);if(!pd||pd.night)continue;
    var v=seasFeet(m[2]);
    if(v!=null&&out.days[pd.key]==null){out.days[pd.key]=v;out.n++;}
  }
  return out;
}
/* the boating side of the Coastal Waters Forecast: 0 to 20 nm (AMZ552) and 20 to 60 nm (AMZ572),
   day by day, plus advisories in each zone's headline and the Gulf Stream's west wall from the synopsis */
var CARD={NORTH:"N",NORTHEAST:"NE",EAST:"E",SOUTHEAST:"SE",SOUTH:"S",SOUTHWEST:"SW",WEST:"W",NORTHWEST:"NW"};
var STAYIN=/SMALL CRAFT ADVISORY|GALE WARNING|STORM WARNING|HAZARDOUS SEAS|HURRICANE|TROPICAL STORM/;
var DAYWORD=/(SUNDAY|MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|TODAY|TONIGHT|THIS AFTERNOON|THIS EVENING|THIS MORNING|OVERNIGHT)/;
function hourOf(s){var m=/(\d{1,2})(?::\d\d)?\s*(AM|PM)/.exec(s);if(!m)return null;var h=+m[1]%12;return m[2]==="PM"?h+12:h;}
function hazardDays(head,base){
  var hz=/\.\.\.([A-Z][^]*?)\.\.\./g,h,txt=null,o={};
  while((h=hz.exec(head))){var x=h[1].replace(/\s+/g," ");if(STAYIN.test(x)){txt=x;break;}}
  if(!txt)return o;
  var parts=/^(.*?)(?:\b(?:THROUGH|UNTIL|TO)\b(.*))?$/.exec(txt),from=parts[1].split(/\bFROM\b/)[1]||"",to=parts[2]||"";
  var a=DAYWORD.exec(from),b=DAYWORD.exec(to),start=a?periodDate(a[1],base):null,end=b?periodDate(b[1],base):null;
  var k0=start?start.key:base,k1=end?end.key:base,hs=hourOf(from),he=hourOf(to);
  if(hs!=null&&hs>=15&&start)k0=addDays(k0,1);
  if(he!=null&&he<=9&&end)k1=addDays(k1,-1);
  for(var k=k0,n=0;k<=k1&&n<8;k=addDays(k,1),n++)o[k]=1;
  return o;
}
var SHORTDIR=/\b(NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW|NE|SE|SW|NW|N|E|S|W)\b(?= winds| (?:around )?\d+ (?:to \d+ )?(?:knots|kt))/;
var CHOP=/(?:intracoastal|inland|bay|lake|sound|river) waters (?:will be |are |becoming )?(smooth|mostly smooth|a light chop|light chop|a moderate chop|moderate chop|choppy|rough|very rough)/i;
function zoneDays(t,zone,base){
  var blk=zoneBlock(t,zone);if(!blk)return null;
  var f=blk.search(/\n\.[A-Z]/),head=f<0?blk:blk.slice(0,f);
  var stay=hazardDays(head,base),caution=/EXERCISE CAUTION/i.test(head),out={},n=0,m;
  var re=/\n\.([A-Z][A-Z ]*?)\.\.\.([\s\S]*?)(?=\n\.[A-Z]|\n\s*\n|$)/g;
  while((m=re.exec(blk))){
    var pd=periodDate(m[1],base);if(!pd||pd.night||out[pd.key])continue;
    var x=m[2].replace(/\s+/g," ").trim(),d={seas:null,occ:null,kt:null,gust:null,dir:null,dir2:null,period:"",sec:null,icw:"",ts:/thunderstorm/i.test(x),fog:/dense fog/i.test(x),sca:!!stay[pd.key],scec:caution&&n===0};
    var s=/Seas (around |near |up to |less than )?(\d+)(?: to (\d+))? (?:foot|feet|ft)(?:,? occasionally (?:to |up to )?(\d+) (?:foot|feet|ft))?/i.exec(x);
    if(s){var lo=+s[2],hi=s[3]?+s[3]:lo;if(/less than|up to/i.test(s[1]||"")||/^Seas \d+ (?:foot|feet|ft) or less/i.test(s[0]+x.slice(s.index+s[0].length,s.index+s[0].length+8)))lo=0;d.seas=[lo,hi];if(s[4]&&+s[4]>hi)d.occ=+s[4];}
    var g=/gusts (?:up )?to (\d+) (?:knots|kt)\b/i.exec(x);if(g)d.gust=+g[1];
    var y=x.replace(/gusts (?:up )?to \d+ (?:knots|kt)\b/ig,""),kn=[],km,kr=/(\d+)(?: to (\d+))? (?:knots|kt)\b( or less)?/ig;
    while((km=kr.exec(y))){kn.push([km[3]?0:+km[1],km[2]?+km[2]:+km[1]]);}
    if(/less than (\d+) (?:knots|kt)\b/i.test(y))kn.push([0,+/less than (\d+) (?:knots|kt)\b/i.exec(y)[1]]);
    if(kn.length)d.kt=[Math.min.apply(null,kn.map(function(q){return q[0];})),Math.max.apply(null,kn.map(function(q){return q[1];}))];
    var dm=/\b(north|northeast|east|southeast|south|southwest|west|northwest)\b(?= winds| (?:around )?\d+ (?:to \d+ )?(?:knots|kt))/i.exec(y),ds=SHORTDIR.exec(y);
    if(dm&&(!ds||dm.index<=ds.index))d.dir=CARD[dm[1].toUpperCase()];else if(ds)d.dir=ds[1];
    var bm=/becoming (north|northeast|east|southeast|south|southwest|west|northwest)\b/i.exec(y),bs=/becoming (NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW|NE|SE|SW|NW|N|E|S|W)\b/.exec(y);
    var b2=bm?CARD[bm[1].toUpperCase()]:bs?bs[1]:null;if(b2&&b2!==d.dir)d.dir2=b2;
    var wv=/Wave Detail: ([^.]*?)\./i.exec(x);
    if(wv){var w0=wv[1].split(/ and /i)[0].replace(/\bfeet\b/ig,"ft").replace(/\bfoot\b/ig,"ft").trim();d.period=w0.charAt(0).toUpperCase()+w0.slice(1);var sm=/at (\d+) seconds/i.exec(w0);d.sec=sm?+sm[1]:null;}
    var ic=/(smooth|mostly smooth|a light chop|a moderate chop|choppy|rough|very rough) on the intracoastal waters/i.exec(x)||CHOP.exec(x);
    if(ic)d.icw=ic[1].toLowerCase().replace(/^(light|moderate) chop$/,"a $1 chop");
    out[pd.key]=d;n++;
  }
  return n?out:null;
}
function gulfStream(t){
  var i=t.search(/(?:west wall|shoreward edge) of the Gulf Stream/i);if(i<0)return null;
  var j=t.indexOf("$$",i),blk=t.slice(i,j<0?t.length:j),list=[],m,seen={};
  var re=/(\d+) (?:nautical miles|NM) (?:(?:north|south|east|west|northeast|northwest|southeast|southwest)(?: (?:north|south|east|west|northeast|northwest|southeast|southwest))? )?of ([A-Z][A-Za-z .']*?)\.(?=\s|$)/g;
  while((m=re.exec(blk))){var k=m[2].trim();if(!seen[k]){seen[k]=1;list.push({from:k,nm:+m[1]});}}
  var hz=/\.GULF STREAM HAZARDS\.\.\.([\s\S]*?)(?=\n\s*\n|\n\.[A-Z]|$)/.exec(t)||/Gulf Stream Hazards:[ \t]*([^\n]*(?:\n(?![ \t]*\n)[^\n]*)*)/i.exec(t);
  var hzt=hz?hz[1].replace(/\s+/g," ").replace(/\.$/,"").trim():"";
  return list.length?{list:list,hazards:/^none$/i.test(hzt)?"":hzt}:null;
}
function parseMarine(prod){
  var t=prod&&prod.productText;if(typeof t!=="string")return null;
  var issued=Date.parse(prod.issuanceTime),base=etKey(isFinite(issued)?issued:Date.now());
  var near=zoneDays(t,CFG.near,base),off=zoneDays(t,CFG.off,base),gs=gulfStream(t);
  return near||off||gs?{near:near||{},off:off||{},gulf:gs}:null;
}
function alertList(a,seen){
  var fs=a&&Array.isArray(a.features)?a.features:[],out=[];
  fs.forEach(function(f){
    var p=f&&f.properties||{},e=String(p.event||"").trim(),end=Date.parse(p.ends||p.expires);if(!e||seen[e])return;seen[e]=1;
    out.push(e+(isFinite(end)?" until "+F_UNTIL.format(new Date(end)).replace(",",""):""));
  });
  return out;
}

/* ---------- building the conditions document the page reads ---------- */
function build(p){
  var now=Date.now(),today=etKey(now),problems=[];
  var rows=hourRows(p.hourly),drow=dayRows(p.daily),srf=parseSRF(p.srf),cwf=parseCWF(p.cwf),mar=parseMarine(p.cwf);
  if(!rows.length)problems.push("The Weather Service's hourly forecast did not load");
  if(!srf&&CFG.srf)problems.push("The surf zone forecast did not load, so surf height and rip current risk are missing");
  if(!cwf&&CFG.marine)problems.push("The marine forecast did not load");

  var obs={windFrom:CFG.windFrom,at:null,windDir:null,windMph:null,gustMph:null,pressureMb:null,pressureChange6h:null,airF:null,sky:null};
  var w=p.wind&&Array.isArray(p.wind.data)?p.wind.data[0]:null;
  if(w&&w.s!==""&&isFinite(+w.s)){
    var wm=etLocalToMs(w.t);obs.at=isFinite(wm)?etISO(wm):etISO(now);
    obs.windMph=Math.round(+w.s*1.15078);obs.gustMph=w.g!==""&&isFinite(+w.g)?Math.round(+w.g*1.15078):null;
    obs.windDir=w.dr&&deg(w.dr)!=null?String(w.dr).toUpperCase():(w.d!==""&&isFinite(+w.d)?dirName(+w.d):null);
  }else{
    problems.push(CFG.gauge+" did not answer, so the wind shown is the forecast for this hour");
    if(rows[0]&&rows[0].mph!=null){obs.at=etISO(now);obs.windMph=Math.round(rows[0].mph);obs.windDir=rows[0].dir||null;obs.windFrom="forecast for this hour";}
  }
  var pr=p.press&&Array.isArray(p.press.data)?p.press.data.filter(function(x){return x&&x.v!==""&&isFinite(+x.v);}):[];
  if(pr.length){obs.pressureMb=+pr[pr.length-1].v;if(pr.length>1)obs.pressureChange6h=Math.round((+pr[pr.length-1].v-+pr[0].v)*10)/10;}
  var at=p.airt&&Array.isArray(p.airt.data)?p.airt.data[0]:null;
  obs.airF=at&&at.v!==""&&isFinite(+at.v)?Math.round(+at.v):(rows[0]?rows[0].temp:null);
  obs.sky=rows[0]&&rows[0].short?sentenceCase(rows[0].short):null;

  var days=[];
  for(var i=0;i<7;i++){
    var k=addDays(today,i),hrs=rows.filter(function(r){return r.key===k;}),d=drow[k]||null;
    var am=meanWind(hrs.filter(function(r){return r.h>=6&&r.h<=11;})),pm=meanWind(hrs.filter(function(r){return r.h>=12&&r.h<=18;}));
    var whole=d&&d.mph!=null?{dir:d.dir||null,mph:Math.round(d.mph)}:null,cur=i===0&&obs.windMph!=null?{dir:obs.windDir,mph:obs.windMph}:null;
    if(!am)am=cur||pm||whole;if(!pm)pm=cur||am||whole;
    if(!am&&!pm)continue;
    var light=hrs.filter(function(r){return r.h>=6&&r.h<=18;}),pops=light.map(function(r){return r.pop;}).filter(function(v){return v!=null;}),temps=light.map(function(r){return r.temp;}).filter(function(v){return v!=null;});
    var pop=pops.length?Math.max.apply(null,pops):(d&&d.pop!=null?d.pop:null);
    var e={date:k,am:am,pm:pm,gustMph:d?d.gust:null,surfFt:null,surfFrom:null,rip:null,storms:null,
      rainPct:pop==null?null:Math.round(pop/5)*5,
      sky:d&&d.sky?sentenceCase(d.sky):(light.length?sentenceCase(mode(light.map(function(r){return r.short;}))):null),
      hiF:d&&d.hi!=null?d.hi:(temps.length?Math.max.apply(null,temps):null)};
    var s=srf&&srf.periods[k];
    if(s){e.surfFt=s.surfFt;e.surfFrom=s.surfFt!=null?"surf zone forecast":null;e.rip=s.rip;e.storms=s.storms;}
    else if(cwf&&cwf.days[k]!=null){
      var off=am&&OFFSHORE[am.dir]&&pm&&OFFSHORE[pm.dir];
      e.surfFt=Math.round(cwf.days[k]*.85*(off?.8:1)*2)/2;e.surfFrom="estimated from offshore seas";
    }
    var mn=mar&&mar.near[k]||null,mf=mar&&mar.off[k]||null;
    if(mn||mf)e.marine={near:mn,off:mf};
    if(mn&&mn.icw)e.icw=mn.icw;
    days.push(e);
  }

  var seen={},alerts=alertList(p.alertsA,seen).concat(alertList(p.alertsB,seen));
  var rain=[];if(days[0]&&days[0].date===today&&days[0].rainPct!=null)rain.push("today "+days[0].rainPct+"%");
  var tm=days.filter(function(x){return x.date===addDays(today,1);})[0];if(tm&&tm.rainPct!=null)rain.push("tomorrow "+tm.rainPct+"%");
  var radar=(rain.length?"Chance of rain "+rain.join(", ")+".":"")+(days[0]&&days[0].date===today&&days[0].storms?" Thunderstorm potential today: "+days[0].storms.toLowerCase()+".":"");

  var cur2=p.curated&&typeof p.curated==="object"?p.curated:null,age=cur2&&cur2.updatedAt?(now-Date.parse(cur2.updatedAt))/HOUR:Infinity;
  var reps=cur2&&Array.isArray(cur2.reports)?cur2.reports.filter(function(r){var t=Date.parse(String(r&&r.date||"")+"T12:00:00Z");var u=r&&r.until?Date.parse(String(r.until)+"T23:59:00Z"):NaN;return isFinite(t)&&((now-t)/HOUR<=35*24||(isFinite(u)&&now<=u));}):[];
  var feed={v:1,site:true,updatedAt:new Date(now).toISOString(),obs:obs,waterTempText:srf?srf.waterText:null,days:days,
    marine:{issued:cwf&&isFinite(cwf.issued)?etISO(cwf.issued):null,summary:cwf?clip(cwf.synopsis,330):"",advisories:alerts},
    radar:{summary:radar.trim()},alerts:alerts,reports:reps,problems:problems,
    reportsReadAt:cur2&&cur2.updatedAt?String(cur2.updatedAt):null};
  if(cur2&&age<=240&&cur2.bite)feed.bite=cur2.bite;
  if(cur2&&age<=168&&cur2.hints&&typeof cur2.hints==="object")feed.hints=cur2.hints;
  if(cur2&&age<=72&&cur2.clarity&&typeof cur2.clarity==="object")feed.clarity=cur2.clarity;
  /* the same hand-written word on the bite, for the lagoon and for offshore */
  var modes={};
  if(cur2&&cur2.modes&&typeof cur2.modes==="object")["inshore","offshore"].forEach(function(m){
    var x=cur2.modes[m],o={};if(!x||typeof x!=="object")return;
    if(age<=240&&x.bite)o.bite=String(x.bite);
    if(age<=168&&x.hints&&typeof x.hints==="object")o.hints=x.hints;
    if(Object.keys(o).length)modes[m]=o;
  });
  if(Object.keys(modes).length)feed.modes=modes;
  if(mar&&mar.gulf)feed.gulfStream=mar.gulf;
  /* freshwater: wind and rain from a forecast square inland, where the lakes are */
  var irows=hourRows(p.inHourly);
  if(irows.length){
    var idays={};
    for(var q=0;q<7;q++){
      var ik=addDays(today,q),ih=irows.filter(function(r){return r.key===ik;});if(!ih.length)continue;
      var iam=meanWind(ih.filter(function(r){return r.h>=6&&r.h<=11;})),ipm=meanWind(ih.filter(function(r){return r.h>=12&&r.h<=18;}));
      if(!iam)iam=ipm;if(!ipm)ipm=iam;if(!iam)continue;
      var ipops=ih.filter(function(r){return r.h>=6&&r.h<=18;}).map(function(r){return r.pop;}).filter(function(v){return v!=null;});
      idays[ik]={am:iam,pm:ipm,rainPct:ipops.length?Math.round(Math.max.apply(null,ipops)/5)*5:null};
    }
    feed.inland={name:CFG.inlandName,days:idays,now:irows[0]&&irows[0].mph!=null?{dir:irows[0].dir||null,mph:Math.round(irows[0].mph),temp:irows[0].temp}:null,
      hours:irows.filter(function(r){return isFinite(r.t)&&r.t>=now-HOUR&&r.t<=now+72*HOUR;}).map(function(r){return {t:r.t,mph:r.mph==null?null:Math.round(r.mph),dir:r.dir||null,pop:r.pop,temp:r.temp};})};
  }
  feed.hours=rows.filter(function(r){return isFinite(r.t)&&r.t>=now-HOUR&&r.t<=now+72*HOUR;}).map(function(r){return {t:r.t,mph:r.mph==null?null:Math.round(r.mph),dir:r.dir||null,pop:r.pop,temp:r.temp};});
  return {feed:feed,catches:cur2&&cur2.catches&&Array.isArray(cur2.catches.items)?cur2.catches:null};
}
/* Weather Service station observations, reshaped to look like the NOAA gauge's answers */
function obsRows(j){
  var out={wind:null,press:null,airt:null},f=j&&Array.isArray(j.features)?j.features.map(function(x){return x&&x.properties;}).filter(Boolean):[];
  var val=function(q){return q&&typeof q.value==="number"&&isFinite(q.value)?q.value:null;};
  var kt=function(q){var v=val(q);if(v==null)return "";return String(Math.round((/m_s/.test(String(q.unitCode))?v*1.94384:v/1.852)*10)/10);};
  var w=f.filter(function(p){return val(p.windSpeed)!=null&&isFinite(Date.parse(p.timestamp));})[0];
  if(w){var p=etParts(Date.parse(w.timestamp));out.wind={data:[{t:p.year+"-"+p.month+"-"+p.day+" "+p.hour+":"+p.minute,s:kt(w.windSpeed),g:kt(w.windGust),d:val(w.windDirection)==null?"":String(val(w.windDirection)),dr:""}]};}
  var pr=f.filter(function(p){return val(p.barometricPressure)!=null&&isFinite(Date.parse(p.timestamp));});
  if(pr.length){var t0=Date.parse(pr[0].timestamp),old=pr.filter(function(p){var a=(t0-Date.parse(p.timestamp))/HOUR;return a>=4.5&&a<=7.5;}).pop();
    out.press={data:(old?[old]:[]).concat([pr[0]]).map(function(p){return {v:String(Math.round(val(p.barometricPressure)/10)/10)};})};}
  var a=f.filter(function(p){return val(p.temperature)!=null;})[0];
  if(a)out.airt={data:[{v:String(Math.round(val(a.temperature)*9/5+32))}]};
  return out;
}
function load(){
  /* an inland county's lakes are in the same forecast square as its town: ask once */
  var hp=getJSON(GRID+"/forecast/hourly");
  var want={
    hourly:hp,daily:getJSON(GRID+"/forecast"),inHourly:CFG.inland===CFG.grid?hp:getJSON(NWS+"/gridpoints/"+CFG.inland+"/forecast/hourly"),
    srf:CFG.srf?latestProduct("SRF",CFG.srfOffice):Promise.resolve(null),cwf:CFG.marine?latestProduct("CWF",CFG.cwfOffice):Promise.resolve(null),
    alertsA:getJSON(NWS+"/alerts/active?point="+CFG.point),alertsB:getJSON(NWS+"/alerts/active?zone="+CFG.near),
    curated:getJSON(CFG.curated+"?h="+Math.floor(Date.now()/HOUR))
  },names;
  /* a county with no NOAA gauge nearby reads the wind, pressure and air temperature from a Weather Service station instead */
  if(!CFG.obs){want.wind=getJSON(COOPS+"date=latest&product=wind");want.press=getJSON(COOPS+"range=6&product=air_pressure");want.airt=getJSON(COOPS+"date=latest&product=air_temperature");}
  else{var ob=soft(getJSON(NWS+"/stations/"+CFG.obs+"/observations?start="+new Date(Date.now()-7.5*HOUR).toISOString().slice(0,19)+"Z")).then(obsRows);
    want.wind=ob.then(function(o){return o.wind;});want.press=ob.then(function(o){return o.press;});want.airt=ob.then(function(o){return o.airt;});}
  names=Object.keys(want);
  return Promise.all(names.map(function(n){return soft(want[n]);})).then(function(vals){var p={};names.forEach(function(n,i){p[n]=vals[i];});return build(p);});
}

/* ---------- the documents, served to the page the way Claude's database serves them ---------- */
var feedDoc=null,catchDoc=null,subs={},building=null,first=null,tries=0,SHORT=2*60*1000;
function read(path){
  if(path==="feed/current")return feedDoc;
  if(path==="feed/catches")return catchDoc;
  if(path.indexOf("data/users/"+ID+"/")===0)return lsGet(CFG.pre+path.split("/").pop());
  return null;
}
function snap(path){var v=read(path);return {id:path.split("/").pop(),exists:v!=null,data:function(){return v==null?undefined:JSON.parse(JSON.stringify(v));}};}
function emit(path){(subs[path]||[]).slice().forEach(function(cb){try{cb(snap(path));}catch(e){}});}
function refresh(force){
  if(building)return building;
  var cached=lsGet(K_FEED);
  if(!feedDoc&&cached&&cached.feed){feedDoc=cached.feed;catchDoc=cached.catches||null;}
  /* a copy with something missing is kept for 2 minutes, not 15, so the next look tries again */
  var gaps=cached&&cached.feed&&Array.isArray(cached.feed.problems)&&cached.feed.problems.length>0;
  if(!force&&feedDoc&&cached&&cached.at&&Date.now()-cached.at<(gaps?SHORT:FRESH))return Promise.resolve();
  building=load().then(function(r){
    building=null;
    if(r.catches){catchDoc=r.catches;emit("feed/catches");}
    /* keep the last good copy when a check comes back empty; never show an empty check as a check */
    var useful=r.feed.days.length>0||r.feed.obs.windMph!=null;
    if(useful&&(r.feed.days.length>0||!feedDoc||!feedDoc.days||!feedDoc.days.length)){
      feedDoc=r.feed;
      try{lsSet(K_FEED,{at:Date.now(),feed:feedDoc,catches:catchDoc});}catch(e){}
      emit("feed/current");
    }
    /* something did not answer: try again in 90 seconds, up to three times in a row */
    if(r.feed.problems.length&&tries<3){tries++;setTimeout(function(){refresh(true);},90*1000);}else if(!r.feed.problems.length)tries=0;
  },function(){building=null;});
  return building;
}
function ready(){if(!first){var r=refresh(false);first=feedDoc?Promise.resolve():r;}return first;}
function ref(path){
  var isFeed=path.indexOf("feed/")===0,mine=path.indexOf("data/users/"+ID+"/")===0;
  return {id:path.split("/").pop(),path:path,
    get:function(){return isFeed?ready().then(function(){return snap(path);}):Promise.resolve(snap(path));},
    set:function(v){
      if(!mine)return Promise.reject({code:"permission-denied"});
      try{lsSet(CFG.pre+path.split("/").pop(),v);}catch(e){return Promise.reject({code:"unavailable"});}
      setTimeout(function(){emit(path);},0);return Promise.resolve();
    },
    onSnapshot:function(cb){
      (subs[path]=subs[path]||[]).push(cb);
      if(isFeed)ready().then(function(){if(read(path)!=null)cb(snap(path));});else setTimeout(function(){cb(snap(path));},0);
      return function(){subs[path]=(subs[path]||[]).filter(function(x){return x!==cb;});};
    }};
}
var db={doc:ref,collection:function(p){return {doc:function(id){return ref(p+"/"+id);}};}};
window.claude={site:true,storage:!!LS,use:function(name){return Promise.resolve(name==="db"?db:name==="user"?{id:function(){return Promise.resolve(ID);}}:null);}};
window.MSF_LIVE={load:load,build:build,refresh:refresh,parseSRF:parseSRF,parseCWF:parseCWF,parseMarine:parseMarine,periodDate:periodDate};
setInterval(function(){refresh(false);},EVERY);
document.addEventListener("visibilitychange",function(){if(!document.hidden)refresh(false);});
})();
