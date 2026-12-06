/* Accounts for the site. Sign-in is Firebase Authentication and the angler's things are kept in Cloud Firestore, both reached over plain HTTPS with no SDK.
   Who can read and change what is set by the database rules, published in the Firebase console:
   - users/{uid}/logs/{county}: the angler's own log, baits and saved spots. Only that account can read or change it.
   - catches/{id}: catches in the local report. Anyone can read them. They carry no name, email or account, and the spot only when the angler shares it.
   - users/{uid}/own/{id}: which report catches are this angler's, so only they can change or remove them.
   - codes/{code} and redemptions/{code}: Pro codes. Only the site's owner can make or read codes. Each code works once, on one account.
   Shared by every page: the county pages, the Florida map, account.html and admin.html. */
(function(){
  "use strict";
  var KEY="AIzaSyCKfhujvRsKBS-eFo0Ug0Bh9hLpmUD_oL4",PROJECT="space-coast-bite";
  var AUTH="https://identitytoolkit.googleapis.com/v1/accounts:",TOKEN="https://securetoken.googleapis.com/v1/token?key="+KEY;
  var ROOT="projects/"+PROJECT+"/databases/(default)/documents",FS="https://firestore.googleapis.com/v1/";
  var K_SESS="msf-acct",K_PRO="msf-acct-pro",K_OUT="msf-outbox",K_DIRTY="msf-dirty",K_OWNER="msf-owner",DAY=864e5,PASS_DAYS=365;
  var DATA_KEY=/^msf-(?:([a-z][a-z-]*?)-)?(catches|baits|pins|gone)$/;
  var A=window.MSF_ACCT={days:PASS_DAYS};

  /* ---------- storage ---------- */
  var LS=(function(){try{var s=window.localStorage,k="msf-probe";s.setItem(k,"1");s.removeItem(k);return s;}catch(e){return null;}})();
  function lsGet(k){try{var v=LS?LS.getItem(k):null;return v==null?null:JSON.parse(v);}catch(e){return null;}}
  function lsSet(k,v){try{if(!LS)return;if(v==null)LS.removeItem(k);else LS.setItem(k,JSON.stringify(v));}catch(e){}}
  A.storage=!!LS;

  /* ---------- small helpers ---------- */
  function mkErr(code,msg,status){var e=new Error(msg||code);e.code=code;e.status=status||0;return e;}
  A.err=mkErr;
  var ETDAY=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"});
  function etDay(ms){var p={};ETDAY.formatToParts(new Date(ms)).forEach(function(x){p[x.type]=x.value;});return p.year+"-"+p.month+"-"+p.day;}
  A.etDay=etDay;
  var ABC="23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  function rnd(n,abc){abc=abc||"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";var a=new Uint32Array(n),s="";window.crypto.getRandomValues(a);for(var i=0;i<n;i++)s+=abc.charAt(a[i]%abc.length);return s;}
  A.newId=function(){return rnd(20);};
  A.newCode=function(){var s=rnd(12,ABC);return "SCB-"+s.slice(0,4)+"-"+s.slice(4,8)+"-"+s.slice(8);};
  A.normCode=function(s){
    var t=String(s||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
    if(/^SCB[A-Z0-9]{12}$/.test(t))return "SCB-"+t.slice(3,7)+"-"+t.slice(7,11)+"-"+t.slice(11);
    return String(s||"").toUpperCase().replace(/[^A-Z0-9-]/g,"");
  };

  /* ---------- Firestore values ---------- */
  function enc(v){
    if(v===null||v===undefined)return {nullValue:null};
    if(typeof v==="boolean")return {booleanValue:v};
    if(typeof v==="number")return Math.floor(v)===v&&Math.abs(v)<9e15?{integerValue:String(v)}:{doubleValue:v};
    if(typeof v==="string")return {stringValue:v};
    if(v instanceof Date)return {timestampValue:v.toISOString()};
    if(Array.isArray(v))return {arrayValue:{values:v.map(enc)}};
    var f={};Object.keys(v).forEach(function(k){if(v[k]!==undefined)f[k]=enc(v[k]);});return {mapValue:{fields:f}};
  }
  function dec(x){
    if(!x||typeof x!=="object")return null;
    if("stringValue" in x)return x.stringValue;
    if("integerValue" in x)return parseInt(x.integerValue,10);
    if("doubleValue" in x)return +x.doubleValue;
    if("booleanValue" in x)return !!x.booleanValue;
    if("timestampValue" in x)return Date.parse(x.timestampValue);
    if("arrayValue" in x)return (x.arrayValue.values||[]).map(dec);
    if("mapValue" in x)return decFields(x.mapValue.fields);
    return null;
  }
  function decFields(f){var o={};Object.keys(f||{}).forEach(function(k){o[k]=dec(f[k]);});return o;}
  function docOut(d){var o=decFields(d.fields);o._id=String(d.name||"").split("/").pop();return o;}
  function fields(o){var f={};Object.keys(o).forEach(function(k){if(o[k]!==undefined)f[k]=enc(o[k]);});return f;}
  function path(p){return ROOT+"/"+p;}
  A.fields=fields;A.path=path;

  /* ---------- network ---------- */
  function postAuth(url,body,form){
    return fetch(url,{method:"POST",headers:{"Content-Type":form?"application/x-www-form-urlencoded":"application/json"},body:form?body:JSON.stringify(body)})
      .then(function(r){return r.json().catch(function(){return {};}).then(function(j){
        if(!r.ok){var m=String(j&&j.error&&j.error.message||"HTTP_"+r.status);throw mkErr(m.split(" ")[0].split(":")[0],m,r.status);}
        return j;});},function(){throw mkErr("NETWORK","No connection");});
  }
  function fsReq(method,p,body,auth){
    var go=function(t){
      var h={"Content-Type":"application/json"};if(t)h.Authorization="Bearer "+t;
      return fetch(FS+p+(p.indexOf("?")<0?"?":"&")+"key="+KEY,{method:method,headers:h,body:body?JSON.stringify(body):undefined})
        .then(function(r){return r.text().then(function(tx){
          var j;try{j=tx?JSON.parse(tx):{};}catch(e){j={};}
          if(!r.ok){var er=Array.isArray(j)?(j[0]&&j[0].error):j.error;throw mkErr(String(er&&er.status||"HTTP_"+r.status),er&&er.message,r.status);}
          return j;});},function(){throw mkErr("NETWORK","No connection");});
    };
    return auth===false?go(null):token().then(go);
  }
  A.commit=function(writes){return fsReq("POST",ROOT+":commit",{writes:writes});};
  A.query=function(parent,q,auth){
    return fsReq("POST",(parent||ROOT)+":runQuery",{structuredQuery:q},auth).then(function(rows){
      return (Array.isArray(rows)?rows:[]).filter(function(r){return r&&r.document;}).map(function(r){return docOut(r.document);});
    });
  };
  A.get=function(p,auth){return fsReq("GET",path(p),null,auth).then(docOut,function(e){if(e.code==="NOT_FOUND")return null;throw e;});};
  function ff(f,op,v){return {fieldFilter:{field:{fieldPath:f},op:op,value:enc(v)}};}
  A.ff=ff;

  /* ---------- the session ---------- */
  var subs=[],syncSubs=[];
  function sess(){var s=lsGet(K_SESS);return s&&s.uid&&s.rt?s:null;}
  function emit(){var u=A.user();subs.slice().forEach(function(cb){try{cb(u);}catch(e){}});}
  A.on=function(cb){subs.push(cb);};
  A.onSync=function(cb){syncSubs.push(cb);};
  function fire(county,res){syncSubs.slice().forEach(function(cb){try{cb(county,res);}catch(e){}});}
  window.addEventListener("storage",function(e){if(e.key===K_SESS||e.key===K_PRO)emit();});
  A.user=function(){var s=sess();return s?{uid:s.uid,email:s.email,verified:!!s.verified}:null;};
  var refreshing=null;
  function token(){
    var s=sess();if(!s)return Promise.reject(mkErr("SIGNED_OUT"));
    if(s.id&&s.exp>Date.now())return Promise.resolve(s.id);
    if(refreshing)return refreshing;
    refreshing=postAuth(TOKEN,"grant_type=refresh_token&refresh_token="+encodeURIComponent(s.rt),true).then(function(j){
      refreshing=null;var c=sess();if(!c||c.uid!==j.user_id)throw mkErr("SIGNED_OUT");
      c.id=j.id_token;c.rt=j.refresh_token||c.rt;c.exp=Date.now()+(+j.expires_in||3600)*1000-120000;lsSet(K_SESS,c);return c.id;
    },function(e){
      refreshing=null;
      /* the account was deleted, turned off or signed out everywhere: forget the session but keep what is on this device */
      if(/^(TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_DISABLED|USER_NOT_FOUND|INVALID_ID_TOKEN)$/.test(e.code))A.signOut(true);
      throw e;
    });
    return refreshing;
  }
  A.token=token;
  function start(j,email){
    var s={uid:j.localId,email:String(j.email||email||"").toLowerCase(),verified:false,id:j.idToken,rt:j.refreshToken,exp:Date.now()+(+j.expiresIn||3600)*1000-120000};
    /* the log on this device belongs to whoever last signed in here; another account's log is cleared, not mixed in */
    var o=lsGet(K_OWNER);if(o&&o!==s.uid)clearLocal();
    lsSet(K_OWNER,s.uid);lsSet(K_SESS,s);lsSet(K_PRO,null);emit();
    return s;
  }
  A.signUp=function(email,pw){
    return postAuth(AUTH+"signUp?key="+KEY,{email:email,password:pw,returnSecureToken:true}).then(function(j){
      start(j,email);A.sendVerify().catch(function(){});return A.user();});
  };
  A.signIn=function(email,pw){
    return postAuth(AUTH+"signInWithPassword?key="+KEY,{email:email,password:pw,returnSecureToken:true}).then(function(j){
      start(j,email);return A.reload().catch(function(){return A.user();});});
  };
  A.reload=function(){
    return token().then(function(t){return postAuth(AUTH+"lookup?key="+KEY,{idToken:t});}).then(function(j){
      var u=j.users&&j.users[0],s=sess();
      if(u&&s){var was=!!s.verified;s.verified=!!u.emailVerified;if(u.email)s.email=String(u.email).toLowerCase();if(s.verified&&!was)s.exp=0;lsSet(K_SESS,s);emit();}
      return A.user();
    });
  };
  /* the emailed links open Firebase's own page, which then offers a way back to the account page */
  function back(){return /(^|\.)spacecoastbite\.com$/.test(location.hostname)?"https://spacecoastbite.com/account.html":undefined;}
  A.sendVerify=function(){return token().then(function(t){return postAuth(AUTH+"sendOobCode?key="+KEY,{requestType:"VERIFY_EMAIL",idToken:t,continueUrl:back()});});};
  A.sendReset=function(email){return postAuth(AUTH+"sendOobCode?key="+KEY,{requestType:"PASSWORD_RESET",email:email,continueUrl:back()});};
  /* keep = true when the sign-out was not asked for (the account was removed or signed out elsewhere): the log stays on the device */
  A.signOut=function(keep){
    lsSet(K_SESS,null);lsSet(K_PRO,null);
    if(!keep){clearLocal();lsSet(K_OWNER,null);}
    emit();
  };
  function clearLocal(){
    if(!LS)return;var ks=[];for(var i=0;i<LS.length;i++){var k=LS.key(i);if(DATA_KEY.test(k))ks.push(k);}
    ks.forEach(function(k){lsSet(k,null);});lsSet(K_DIRTY,null);
  }
  A.message=function(e){
    var c=e&&e.code||"";
    if(c==="NETWORK")return "No connection. Try again when you have signal.";
    if(c==="EMAIL_EXISTS")return "There is already an account with that email. Press Sign in instead.";
    if(/^(INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND)$/.test(c))return "That email and password do not match an account.";
    if(c==="WEAK_PASSWORD"||c==="PASSWORD_DOES_NOT_MEET_REQUIREMENTS")return "Use a longer password, at least 8 characters.";
    if(c==="INVALID_EMAIL"||c==="MISSING_EMAIL")return "Check the email address.";
    if(c==="MISSING_PASSWORD")return "Type your password.";
    if(c==="TOO_MANY_ATTEMPTS_TRY_LATER")return "Too many tries. Wait a few minutes, then try again.";
    if(c==="USER_DISABLED")return "This account has been turned off.";
    if(c==="EXPIRED_OOB_CODE"||c==="INVALID_OOB_CODE")return "That link has expired or was already used. Ask for a new one.";
    if(c==="CREDENTIAL_TOO_OLD_LOGIN_AGAIN")return "Sign in again, then try once more.";
    if(c==="SIGNED_OUT")return "Sign in first.";
    if(c==="PERMISSION_DENIED")return "The site would not allow that.";
    if(c==="RESOURCE_EXHAUSTED")return "The site is busy. Try again later.";
    return "That did not go through. Try again.";
  };

  /* ---------- Pro: a year for each code used on the account ---------- */
  function proCache(){var p=lsGet(K_PRO),u=A.user();return p&&u&&p.uid===u.uid?p:null;}
  A.proUntil=function(){var p=proCache();return p?(+p.until||0):0;};
  A.loadPro=function(){
    var u=A.user();if(!u)return Promise.resolve(0);
    return A.query(null,{from:[{collectionId:"redemptions"}],where:ff("uid","EQUAL",u.uid),limit:100}).then(function(rows){
      var list=rows.map(function(r){return {code:r._id,at:+r.at||0};}).sort(function(a,b){return a.at-b.at;}),until=0;
      list.forEach(function(r){until=Math.max(until,r.at)+PASS_DAYS*DAY;});
      var c=A.user();if(c&&c.uid===u.uid){lsSet(K_PRO,{uid:u.uid,until:until,codes:list.map(function(r){return r.code;}),at:Date.now()});emit();}
      return until;
    });
  };
  A.proStale=function(){var p=proCache();return !p||Date.now()-(+p.at||0)>6*3600*1000;};
  A.activate=function(code){
    var u=A.user();if(!u)return Promise.reject(mkErr("SIGNED_OUT"));
    code=A.normCode(code);if(!/^[A-Z0-9-]{8,24}$/.test(code))return Promise.reject(mkErr("BAD_CODE"));
    var mine=function(){var q=proCache();return !!(q&&q.codes&&q.codes.indexOf(code)>=0);};
    if(mine())return Promise.reject(mkErr("ALREADY_YOURS"));
    return A.commit([{update:{name:path("redemptions/"+code),fields:fields({uid:u.uid,email:u.email})},updateTransforms:[{fieldPath:"at",setToServerValue:"REQUEST_TIME"}],currentDocument:{exists:false}}])
      .then(function(){return A.loadPro();},function(e){
        if(e.code==="NETWORK"||e.code==="SIGNED_OUT")throw e;
        return A.loadPro().then(function(){throw mkErr(mine()?"ALREADY_YOURS":"BAD_CODE");},function(){throw mkErr("BAD_CODE");});
      });
  };

  /* ---------- the log, baits and saved spots: kept on the device and copied to the account ---------- */
  function pre(county){return county==="brevard"?"msf-":"msf-"+county+"-";}
  function arr(a){return Array.isArray(a)?a.filter(function(x){return x&&typeof x==="object";}):[];}
  function obj(o){return o&&typeof o==="object"&&!Array.isArray(o)?o:{};}
  A.localGet=function(county){
    var p=pre(county),c=lsGet(p+"catches"),b=lsGet(p+"baits");
    return {catches:arr(c&&c.items),baits:arr(b&&b.items),pins:arr(lsGet(p+"pins")),gone:obj(lsGet(p+"gone"))};
  };
  A.localSet=function(county,d){
    var p=pre(county),now=new Date().toISOString();
    lsSet(p+"catches",{v:1,items:d.catches,updatedAt:now});lsSet(p+"baits",{v:1,items:d.baits,updatedAt:now});lsSet(p+"pins",d.pins);lsSet(p+"gone",d.gone);
  };
  A.localCounties=function(){
    var out={};if(!LS)return [];
    for(var i=0;i<LS.length;i++){var m=DATA_KEY.exec(LS.key(i)||"");if(m)out[m[1]||"brevard"]=1;}
    Object.keys(obj(lsGet(K_DIRTY))).forEach(function(c){out[c]=1;});
    return Object.keys(out);
  };
  function kCatch(c){return c&&c.id?String(c.id):"";}
  function kBait(b){return b?"b:"+String(b.fish||"")+"|"+String(b.fishName||"").toLowerCase()+"|"+String(b.bait||"").toLowerCase():"";}
  function kPin(p){return p&&p.id?String(p.id):"";}
  A.baitKey=kBait;
  /* remember a deletion, so the copy on another phone does not bring it back */
  A.tomb=function(county,key){if(!key)return;var p=pre(county),g=obj(lsGet(p+"gone"));g[key]=Date.now();lsSet(p+"gone",g);};
  function mergeList(a,b,gone,kf){
    var m={},order=[];
    var add=function(x){
      var k=kf(x);if(!k)return;var o=m[k];
      if(!o){m[k]=x;order.push(k);return;}
      var w=(+x.u||0)>(+o.u||0)?x:o,l=w===x?o:x;
      if(!w.pub&&l.pub){w=JSON.parse(JSON.stringify(w));w.pub=l.pub;if(l.rep)w.rep=l.rep;}
      m[k]=w;
    };
    a.forEach(add);b.forEach(add);
    return order.map(function(k){return m[k];}).filter(function(x){var t=gone[kf(x)];return !(t&&t>=(+x.u||0));});
  }
  function mergeGone(a,b){var o={},cut=Date.now()-400*DAY;[a,b].forEach(function(g){Object.keys(obj(g)).forEach(function(k){var t=+g[k]||0;if(t>cut&&t>(o[k]||0))o[k]=t;});});return o;}
  function mergeAll(x,y){var g=mergeGone(x.gone,y.gone);return {catches:mergeList(x.catches,y.catches,g,kCatch),baits:mergeList(x.baits,y.baits,g,kBait),pins:mergeList(x.pins,y.pins,g,kPin),gone:g};}
  function sig(d){
    var f=function(list,kf){return list.map(function(x){return kf(x)+"="+JSON.stringify(x);}).sort().join("\n");};
    return [f(d.catches,kCatch),f(d.baits,kBait),f(d.pins,kPin),Object.keys(d.gone).sort().map(function(k){return k+":"+d.gone[k];}).join(",")].join("\n#\n");
  }
  A.merge=mergeAll;
  A.pullLog=function(county){
    var u=A.user();if(!u)return Promise.reject(mkErr("SIGNED_OUT"));
    return A.get("users/"+u.uid+"/logs/"+county).then(function(o){
      if(!o)return null;var j;try{j=JSON.parse(o.json||"{}");}catch(e){j={};}
      return {catches:arr(j.catches),baits:arr(j.baits),pins:arr(j.pins),gone:obj(j.gone)};
    });
  };
  A.pushLog=function(county,d){
    var u=A.user();if(!u)return Promise.reject(mkErr("SIGNED_OUT"));
    return A.commit([{update:{name:path("users/"+u.uid+"/logs/"+county),fields:fields({json:JSON.stringify(d)})},updateTransforms:[{fieldPath:"at",setToServerValue:"REQUEST_TIME"}]}]);
  };
  function dirty(county,on){var d=obj(lsGet(K_DIRTY));if(on)d[county]=Date.now();else delete d[county];lsSet(K_DIRTY,Object.keys(d).length?d:null);}
  A.dirty=function(){return Object.keys(obj(lsGet(K_DIRTY)));};
  var running={},again={};
  /* bring the device and the account together for one county: deletions win over older copies, the newest edit wins */
  A.sync=function(county){
    var u=A.user();if(!u)return Promise.resolve(null);
    if(running[county]){again[county]=true;return running[county];}
    dirty(county,true);
    var p=A.pullLog(county).then(function(remote){
      var cur=A.user();if(!cur||cur.uid!==u.uid)throw mkErr("SIGNED_OUT");
      var local=A.localGet(county),merged=mergeAll(local,remote||{catches:[],baits:[],pins:[],gone:{}}),changed=sig(merged)!==sig(local);
      if(changed){A.localSet(county,merged);fire(county,{changed:true});}
      var push=!remote||sig(merged)!==sig(remote);
      return (push?A.pushLog(county,merged):Promise.resolve()).then(function(){
        if(sig(A.localGet(county))===sig(merged))dirty(county,false);else again[county]=true;
        return {changed:changed,pushed:push};
      });
    });
    running[county]=p;
    var done=function(){running[county]=null;if(again[county]){again[county]=false;setTimeout(function(){A.sync(county).catch(function(){});},60);}};
    p.then(done,done);
    return p;
  };
  A.syncAll=function(){
    var list=A.localCounties(),bad=0,i=0;
    var next=function(){if(i>=list.length)return Promise.resolve(bad);var c=list[i++];return A.sync(c).then(next,function(){bad++;return next();});};
    return next();
  };

  /* ---------- the local report: catches anglers post, with the spot only when they share it ---------- */
  var PUB_FIELDS=["county","mode","fish","name","n","bait","day","ck","spot","where"];
  function queue(o){
    /* signed out after the account was signed out elsewhere: the change waits for that account to sign in again */
    var u=A.user(),uid=u?u.uid:lsGet(K_OWNER);if(!uid)return;
    o.uid=uid;o.t=Date.now();
    var q=arr(lsGet(K_OUT)).filter(function(x){return !(x.id===o.id&&x.uid===o.uid);});
    q.push(o);lsSet(K_OUT,q.slice(-300));
  }
  function drop(o){lsSet(K_OUT,arr(lsGet(K_OUT)).filter(function(x){return !(x.id===o.id&&x.uid===o.uid&&x.t===o.t);}));}
  function applyOp(o){
    var name=path("catches/"+o.id),own=path("users/"+o.uid+"/own/"+o.id);
    return A.get("catches/"+o.id,false).then(function(have){
      if(o.op==="del")return have?A.commit([{"delete":name},{"delete":own}]):A.commit([{"delete":own}]).catch(function(){});
      if(have)return A.commit([{update:{name:name,fields:fields(o.data)},updateMask:{fieldPaths:PUB_FIELDS}}]);
      return A.commit([{update:{name:name,fields:fields(o.data)},updateTransforms:[{fieldPath:"at",setToServerValue:"REQUEST_TIME"}],currentDocument:{exists:false}},
        {update:{name:own,fields:fields({c:o.data.county})},currentDocument:{exists:false}}]);
    });
  }
  var flushing=null;
  A.flush=function(){
    if(flushing)return flushing;
    var step=function(){
      var cur=A.user();if(!cur)return Promise.resolve();
      var o=arr(lsGet(K_OUT)).filter(function(x){return x.uid===cur.uid;})[0];if(!o)return Promise.resolve();
      return applyOp(o).then(function(){drop(o);return step();},function(e){
        if(e.code==="NETWORK"||e.code==="SIGNED_OUT"||e.code==="UNAVAILABLE"||e.code==="RESOURCE_EXHAUSTED"||/^HTTP_5/.test(e.code))throw e;
        drop(o);return step();   /* refused for good: drop it so the rest can go */
      });
    };
    flushing=step().then(function(){flushing=null;},function(){flushing=null;});
    return flushing;
  };
  A.pending=function(){var u=A.user();return u?arr(lsGet(K_OUT)).filter(function(x){return x.uid===u.uid;}).length:0;};
  /* data: {county, mode, fish, name, n, day, bait?, spot?, where?} */
  A.post=function(id,data){
    var d={county:data.county,mode:data.mode,fish:data.fish,name:String(data.name||"fish").slice(0,60),n:data.n,day:data.day,ck:data.county+"|"+data.day};
    if(data.bait)d.bait=String(data.bait).slice(0,60);
    if(data.where){d.spot=String(data.spot||"other").slice(0,40);d.where=String(data.where).slice(0,80);}
    queue({op:"put",id:id,data:d});return A.flush();
  };
  A.unpost=function(id){if(!id)return Promise.resolve();queue({op:"del",id:id});return A.flush();};
  /* recent report catches for one county, newest day first; anyone can read them */
  A.recent=function(county,days){
    var lo=county+"|"+etDay(Date.now()-(days||21)*DAY),hi=county+"|~";
    return A.query(null,{from:[{collectionId:"catches"}],where:{compositeFilter:{op:"AND",filters:[ff("ck","GREATER_THAN_OR_EQUAL",lo),ff("ck","LESS_THAN_OR_EQUAL",hi)]}},
      orderBy:[{field:{fieldPath:"ck"},direction:"DESCENDING"}],limit:80},false).then(function(rows){
      return rows.map(function(r){return {id:r._id,county:r.county,mode:r.mode,fish:r.fish,name:r.name,n:+r.n||1,bait:r.bait||"",day:r.day,spot:r.spot||"",where:r.where||"",at:r.at||0};});
    });
  };
  /* the angler's own catches in the report */
  A.myCatches=function(){
    var u=A.user();if(!u)return Promise.reject(mkErr("SIGNED_OUT"));
    return A.query(path("users/"+u.uid),{from:[{collectionId:"own"}],limit:500}).then(function(rows){
      if(!rows.length)return [];
      return fsReq("POST",ROOT+":batchGet",{documents:rows.map(function(r){return path("catches/"+r._id);})},false).then(function(res){
        return (Array.isArray(res)?res:[]).filter(function(x){return x&&x.found;}).map(function(x){var o=docOut(x.found);o.id=o._id;return o;})
          .sort(function(a,b){return String(b.day).localeCompare(String(a.day));});
      });
    });
  };
  /* stop showing the spot of a catch, or take it out of the report, from the account page; the county log is told too */
  A.markLog=function(pubId,change){
    A.localCounties().forEach(function(county){
      var d=A.localGet(county),hit=false;
      d.catches.forEach(function(c){if(c.pub===pubId){hit=true;if(change==="out")c.rep=0;if(change==="hide")c.share=false;c.u=Date.now();}});
      if(hit){A.localSet(county,d);if(A.user())A.sync(county).catch(function(){});}
    });
  };

  /* ---------- delete the account and everything it put on the site ---------- */
  A.deleteAccount=function(pw){
    var u=A.user();if(!u)return Promise.reject(mkErr("SIGNED_OUT"));
    var uid=u.uid,email=u.email;
    return A.signIn(email,pw).then(function(){
      return Promise.all([A.query(path("users/"+uid),{from:[{collectionId:"own"}],limit:500}),A.query(path("users/"+uid),{from:[{collectionId:"logs"}],limit:100})]);
    }).then(function(r){
      var w=[];
      r[0].forEach(function(o){w.push({"delete":path("catches/"+o._id)});w.push({"delete":path("users/"+uid+"/own/"+o._id)});});
      r[1].forEach(function(o){w.push({"delete":path("users/"+uid+"/logs/"+o._id)});});
      var chunks=[];for(var i=0;i<w.length;i+=400)chunks.push(w.slice(i,i+400));
      return chunks.reduce(function(p,c){return p.then(function(){return A.commit(c);});},Promise.resolve());
    }).then(function(){return token();}).then(function(t){return postAuth(AUTH+"delete?key="+KEY,{idToken:t});}).then(function(){
      lsSet(K_OUT,arr(lsGet(K_OUT)).filter(function(x){return x.uid!==uid;}));
      A.signOut(false);
    });
  };

  /* catch up on anything waiting when a page opens */
  if(A.user())setTimeout(function(){A.flush();if(A.proStale())A.loadPro().catch(function(){});},1500);
})();
