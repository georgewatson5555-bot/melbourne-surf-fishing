/* Accounts for the fishing site: log in or create an account (email and password), Pro on the account, and the
   angler's log kept with the account, and photos (see the end of this file).
   Logins run on Supabase (supabase.com). The browser keeps the login session and its copy of the log; the email,
   password, Pro end date and the account's copy of the log live in Supabase. Codes are checked on Supabase's side (redeem_code), so each
   friend code can open one account only. A Pro year bought through Stripe reaches the account through the Supabase Edge Function
   stripe-webhook; the end of this file greets buyers coming back. Loaded after pro.js by index.html and florida.html. */
(function(){
  "use strict";
  var A=window.MSF_ACCT={
    /* the Supabase project (its address and its public "publishable" key, which is meant to be in web pages) */
    url:"https://qseitwxgquhtkpmordzo.supabase.co",
    key:"sb_publishable_yKomgHrQyFCpiio6HWmMKw_rwbkXMVN",
    ready:false
  };
  A.ready=!!(A.url&&A.key);
  var P=window.MSF_PRO||null,KS="msf-acct",KP="msf-acct-pro",DAY=864e5;
  function get(k){try{return window.localStorage.getItem(k);}catch(e){return null;}}
  function put(k,v){try{if(v==null)window.localStorage.removeItem(k);else window.localStorage.setItem(k,v);}catch(e){}}
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function session(){try{var s=JSON.parse(get(KS)||"null");return s&&s.access_token&&s.user?s:null;}catch(e){return null;}}
  function keep(j){
    if(!j||!j.access_token)return null;
    var s={access_token:j.access_token,refresh_token:j.refresh_token||"",expires_at:j.expires_at?j.expires_at*1000:Date.now()+(j.expires_in||3600)*1000,user:{id:j.user&&j.user.id,email:j.user&&j.user.email}};
    put(KS,JSON.stringify(s));return s;
  }
  function call(path,opt){
    opt=opt||{};
    var h={"apikey":A.key,"Content-Type":"application/json"};
    if(opt.token)h.Authorization="Bearer "+opt.token;
    if(opt.headers)Object.keys(opt.headers).forEach(function(k){h[k]=opt.headers[k];});
    return fetch(A.url+path,{method:opt.method||"POST",headers:h,body:opt.body?JSON.stringify(opt.body):undefined}).then(function(r){
      return r.text().then(function(t){var j=null;try{j=t?JSON.parse(t):null;}catch(e){}if(!r.ok){var err=new Error((j&&(j.msg||j.message||j.error_description||j.error))||("HTTP "+r.status));err.status=r.status;err.code=j&&(j.code||j.error_code);throw err;}return j;});
    });
  }
  /* a valid access token, refreshed when it is within a minute of running out */
  function token(){
    var s=session();if(!s)return Promise.resolve(null);
    if(s.expires_at-Date.now()>60000)return Promise.resolve(s.access_token);
    if(!s.refresh_token){put(KS,null);return Promise.resolve(null);}
    return call("/auth/v1/token?grant_type=refresh_token",{body:{refresh_token:s.refresh_token}}).then(function(j){var n=keep(j);return n?n.access_token:null;},function(e){if(e.status===400||e.status===401){put(KS,null);put(KP,null);}return null;});
  }
  A.user=function(){var s=session();return s?s.user:null;};
  /* this account's Pro end in ms, as last read from Supabase (0 when none) */
  A.proUntil=function(){if(!session())return 0;var u=Date.parse(get(KP)||"");return isFinite(u)?u:0;};
  A.refresh=function(){
    if(!A.ready)return Promise.resolve(0);
    return token().then(function(t){
      if(!t)return 0;var s=session();
      return call("/rest/v1/profiles?select=pro_until&id=eq."+encodeURIComponent(s.user.id),{method:"GET",token:t}).then(function(rows){
        var u=rows&&rows[0]&&rows[0].pro_until?Date.parse(rows[0].pro_until):0;put(KP,u?new Date(u).toISOString():null);return u||0;
      });
    }).catch(function(){return A.proUntil();});
  };
  function friendly(e,what){
    var m=String(e&&e.message||""),c=String(e&&e.code||"");
    if(/invalid login|invalid_credentials/i.test(m+c))return "That email and password don't match an account.";
    if(/already registered|user_already_exists/i.test(m+c))return "There is already an account with that email. Log in instead.";
    if(/password/i.test(m)&&/(least|short|weak)/i.test(m))return "Use a password of at least 8 characters.";
    if(/rate limit|over_email_send_rate_limit|too many/i.test(m+c))return "Too many tries in a short time. Wait a few minutes and try again.";
    if(/code not valid/i.test(m))return "That code did not match. Check it and try again.";
    if(/code already used/i.test(m))return "That code has already been used on another account.";
    if(/email/i.test(m)&&/invalid/i.test(m))return "Check the email address.";
    if(/Failed to fetch|NetworkError|Load failed/i.test(m))return "Could not reach the login service. Check your connection and try again.";
    return what+" did not work: "+m;
  }
  A.signUp=function(email,pw){
    return call("/auth/v1/signup",{body:{email:email,password:pw}}).then(function(j){
      if(j&&j.access_token){keep(j);return A.refresh().then(function(){return "Account created. You are logged in.";});}
      if(j&&j.session){keep(j.session);return A.refresh().then(function(){return "Account created. You are logged in.";});}
      return "Account created. Check your email to confirm it, then log in.";
    },function(e){throw new Error(friendly(e,"Creating the account"));});
  };
  A.signIn=function(email,pw){
    return call("/auth/v1/token?grant_type=password",{body:{email:email,password:pw}}).then(function(j){keep(j);return A.refresh();},function(e){throw new Error(friendly(e,"Logging in"));});
  };
  A.signOut=function(){
    var s=session();put(KS,null);put(KP,null);
    if(s)call("/auth/v1/logout",{token:s.access_token}).catch(function(){});
    return Promise.resolve();
  };
  A.recover=function(email){
    var back=location.origin+location.pathname.replace(/[^\/]*$/,"")+"florida.html";
    return call("/auth/v1/recover?redirect_to="+encodeURIComponent(back),{body:{email:email}}).then(function(){return "If that email has an account, a link to set a new password is on its way. It can take a few minutes.";},function(e){throw new Error(friendly(e,"Sending the email"));});
  };
  A.setPassword=function(pw){
    return token().then(function(t){if(!t)throw new Error("The reset link has run out. Ask for a new one.");
      return call("/auth/v1/user",{method:"PUT",token:t,body:{password:pw}}).then(function(){return "Your new password is set. You are logged in.";},function(e){throw new Error(friendly(e,"Setting the password"));});});
  };
  A.redeem=function(code){
    return token().then(function(t){if(!t)throw new Error("Log in first, then enter the code.");
      return call("/rest/v1/rpc/redeem_code",{token:t,body:{p_code:code}}).then(function(u){var ms=Date.parse(u);put(KP,isFinite(ms)?new Date(ms).toISOString():null);return isFinite(ms)?ms:0;},function(e){throw new Error(friendly(e,"Checking the code"));});});
  };
  A.deleteMe=function(){
    return token().then(function(t){if(!t)throw new Error("Log in first.");
      return call("/rest/v1/rpc/delete_my_account",{token:t,body:{}}).then(function(){put(KS,null);put(KP,null);return "Your account is deleted.";},function(e){throw new Error(friendly(e,"Deleting the account"));});});
  };
  /* A password-reset link lands here with #access_token=...&type=recovery: keep that session so a new password can be set. */
  (function(){
    if(!A.ready||!/access_token=/.test(location.hash))return;
    var q={};location.hash.slice(1).split("&").forEach(function(p){var i=p.indexOf("=");if(i>0)q[decodeURIComponent(p.slice(0,i))]=decodeURIComponent(p.slice(i+1).replace(/\+/g," "));});
    if(!q.access_token)return;
    var claims={};try{claims=JSON.parse(atob(q.access_token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));}catch(e){}
    keep({access_token:q.access_token,refresh_token:q.refresh_token,expires_in:+q.expires_in||3600,expires_at:+q.expires_at||0,user:{id:claims.sub,email:claims.email}});
    A.recovery=q.type==="recovery";
    try{history.replaceState(null,"",location.pathname+location.search);}catch(e){}
  })();

  /* Pro comes only from the account: nothing is unlocked or locked per device, and a code needs a login. */
  if(P){
    P.until=function(){return A.proUntil();};
    P.on=function(){return P.until()>Date.now();};
    P.ended=function(){var u=A.proUntil();return u&&u<=Date.now()?u:0;};
    P.unlock=function(code){return A.redeem(code);};
    P.account=A;
  }
  /* after logging in or creating an account: use a code that was entered while logged out */
  function afterLogin(first){
    var c=A.pending;A.pending=null;
    if(!c)return Promise.resolve(first+"You are logged in.");
    return A.redeem(c).then(function(ms){return first+"You are logged in, and your code unlocked Pro until "+(P?P.fmt(ms):new Date(ms).toDateString())+".";},
      function(e){return first+"You are logged in, but the code did not work: "+(e&&e.message||"try it again below.");});
  }

  /* The account box, shown in the Pro card (county pages) and the Pro box on the map. host: an element; done(on): called after a change. */
  A.box=function(host,done,note,first){
    if(!host)return;
    var u=A.user(),msg=first||"";
    function draw(m,busy){
      /* keep what was typed in the email and code boxes across a redraw (never the password) */
      var keepEm=host.querySelector("#acct-email"),keepCode=host.querySelector("#acct-code");
      if(keepEm&&keepEm.value)A.lastEmail=keepEm.value;
      var codeTyped=keepCode?keepCode.value:"";
      u=A.user();var pu=A.proUntil(),h="";
      if(A.recovery&&u){
        h='<p class="lockmsg"><b>Set a new password</b> for '+esc(u.email||"your account")+'.</p>'
          +'<form class="acct-form" data-act="newpw"><label for="acct-npw" class="sr">New password</label><input id="acct-npw" type="password" autocomplete="new-password" minlength="8" placeholder="New password, 8 or more characters" required><button type="submit" class="btn">Save password</button></form>';
      }else if(u){
        h='<p class="lockmsg">Logged in as <b>'+esc(u.email||"")+'</b>. '+(pu>Date.now()?'<b>Pro until '+esc(P?P.fmt(pu):new Date(pu).toDateString())+'</b> on every device where you log in.':(pu?"This account's Pro year ended on "+esc(P?P.fmt(pu):new Date(pu).toDateString())+".":"This account doesn't have Pro yet."))+" Your log, baits and saved spots are kept in this account.</p>"
          +codeForm("Unlock")
          +'<div class="pro-row"><button type="button" class="btn ghost" data-act="out">Log out</button><button type="button" class="btn ghost" data-act="del">Delete my account</button></div><p class="fine">Logging out takes your log off this device. It stays in your account with your Pro, ready on any device where you log in.</p>';
      }else{
        h='<p class="lockmsg">'+esc(note||"Pro lives on your account, so it works on every device where you log in. Codes work only with an account.")+"</p>"
          +codeForm("Use code")
          +'<form class="acct-form" data-act="in"><label for="acct-email" class="sr">Email</label><input id="acct-email" type="email" autocomplete="email" inputmode="email" placeholder="Email" required>'
          +'<label for="acct-pw" class="sr">Password</label><input id="acct-pw" type="password" autocomplete="current-password" minlength="8" placeholder="Password, 8 or more characters" required>'
          +'<div class="pro-row" style="margin-top:0"><button type="submit" class="btn">Log in</button><button type="button" class="btn ghost" data-act="up">Create account</button><button type="button" class="linkbtn" data-act="forgot">Forgot password?</button></div></form>';
      }
      host.innerHTML=h+'<p class="pro-msg" role="status">'+esc(m||"")+"</p>"+(u||A.recovery?"":'<p class="fine">Your email and password are kept by Supabase, the service that runs the logins, only to log you in and remember your Pro. Logged in, your catch log, baits and saved spots are kept in your account too, so they show on every device where you log in. Catches you log then also go into the county\'s catch report, with the spot only if you share it.</p>');
      var em2=host.querySelector("#acct-email");if(em2&&A.lastEmail&&!em2.value)em2.value=A.lastEmail;
      var cd2=host.querySelector("#acct-code");if(cd2&&codeTyped&&!cd2.value&&!/unlocked|used/i.test(m||""))cd2.value=codeTyped;
      [].forEach.call(host.querySelectorAll("button,input"),function(el){el.disabled=!!busy;});
    }
    function codeForm(label){return '<form class="pro-row" data-act="code"><label for="acct-code" class="sr">Unlock code</label><input id="acct-code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" placeholder="Unlock code"'+(A.pending&&!A.user()?' value="'+esc(A.pending)+'"':"")+'><button type="submit" class="btn">'+label+"</button></form>";}
    /* done(message) lets the page redraw itself; it passes the message back in when it redraws this box */
    function run(p,after){draw("Working...",true);p.then(function(m){A.recovery=false;msg=typeof m==="string"?m:after||"";draw(msg);if(done)done(msg);},function(e){draw(e&&e.message||"Something went wrong. Try again.");});}
    host.addEventListener("submit",function(e){
      var f=e.target.closest("form");if(!f||!host.contains(f))return;e.preventDefault();
      var act=f.getAttribute("data-act");
      if(act==="in"){var em=(host.querySelector("#acct-email")||{}).value||"",pw=(host.querySelector("#acct-pw")||{}).value||"";run(A.signIn(em.trim(),pw).then(function(){return afterLogin("");}));}
      else if(act==="code"){var c=String((host.querySelector("#acct-code")||{}).value||"").toUpperCase().replace(/[^A-Z0-9-]/g,"");if(!c)return;
        /* logged out: keep the code, and send them to the account form first */
        if(!A.user()){A.pending=c;draw("Create an account or log in first. Your code will be used as soon as you are in.");var f=host.querySelector("#acct-email");if(f)f.focus();return;}
        run(A.redeem(c).then(function(ms){return ms?"Pro is unlocked until "+(P?P.fmt(ms):new Date(ms).toDateString())+". Thank you.":"That code did not match.";}));}
      else if(act==="newpw"){var np=(host.querySelector("#acct-npw")||{}).value||"";run(A.setPassword(np));}
    });
    host.addEventListener("click",function(e){
      var b=e.target.closest("button[data-act]");if(!b||!host.contains(b)||b.type==="submit")return;
      var act=b.getAttribute("data-act"),em=(host.querySelector("#acct-email")||{}).value||"",pw=(host.querySelector("#acct-pw")||{}).value||"";
      if(act==="up"){if(!/.+@.+\..+/.test(em.trim())){draw("Enter your email and a password of at least 8 characters, then press Create account.");return;}if(pw.length<8){draw("Use a password of at least 8 characters.");return;}
        run(A.signUp(em.trim(),pw).then(function(m){return A.user()?afterLogin("Account created. "):m;}));}
      else if(act==="forgot"){if(!/.+@.+\..+/.test(em.trim())){draw("Enter your email above, then press Forgot password.");return;}run(A.recover(em.trim()));}
      else if(act==="out")run(A.signOut().then(function(m){return typeof m==="string"&&m?m:"You are logged out. Your log is safe in your account.";}));
      else if(act==="del"){
        if(b.getAttribute("data-sure")!=="1"){b.setAttribute("data-sure","1");b.textContent="Press again: deletes the account and its Pro for good";return;}
        run(A.deleteMe());
      }
    });
    draw(msg);
    if(u)A.refresh().then(function(){draw(msg);if(done)done(msg);});
  };

  /* ---------- The angler's log follows the account, and the local report ----------
     The log, the baits the angler trusts and their saved spots stay in this browser as before. Logged in, they are
     also kept in Supabase (table logs, one row per county, readable only by that account), so every device where the
     angler logs in shows the same log. Each change carries a time (u) and deletions are remembered (msf-<county>-gone),
     so the newest change wins and a deletion on one phone reaches the others.
     Catches logged while logged in also go into the county's catch report (table catches), which anyone can read.
     Nothing on them says who posted them; which catches are whose is kept apart (catch_owners) where the site can't
     read it, and only post_catch, remove_catch and my_catches use it. The spot goes in only when the angler shares it. */
  var K_OUT="msf-outbox",K_DIRTY="msf-dirty",K_OWNER="msf-owner",SYNC_DAY=864e5;
  var DATA_KEY=/^msf-(?:([a-z][a-z-]*?)-)?(catches|baits|pins|gone)$/,subs=[],syncSubs=[];
  function lsGet(k){var v=get(k);if(v==null)return null;try{return JSON.parse(v);}catch(e){return null;}}
  function lsSet(k,v){put(k,v==null?null:JSON.stringify(v));}
  function mkErr(code,msg,status){var e=new Error(msg||code);e.code=code;e.status=status||0;return e;}
  function arr(a){return Array.isArray(a)?a.filter(function(x){return x&&typeof x==="object";}):[];}
  function obj(o){return o&&typeof o==="object"&&!Array.isArray(o)?o:{};}
  var ETDAY=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"});
  function etDay(ms){var p={};ETDAY.formatToParts(new Date(ms)).forEach(function(x){p[x.type]=x.value;});return p.year+"-"+p.month+"-"+p.day;}
  A.etDay=etDay;
  A.newId=function(){var abc="abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",a=new Uint32Array(20),s="";window.crypto.getRandomValues(a);for(var i=0;i<20;i++)s+=abc.charAt(a[i]%abc.length);return s;};
  /* a request that needs the login; fails with code SIGNED_OUT when there is none */
  function rest(path,opt){opt=opt||{};return token().then(function(t){if(!t)throw mkErr("SIGNED_OUT");opt.token=t;return call(path,opt);});}
  /* worth trying again later: no connection, the login has to be renewed, or the service had a problem */
  function retryable(e){return !e||!e.status||e.code==="SIGNED_OUT"||e.status===401||e.status===408||e.status===429||e.status>=500;}

  /* ---- the device's copy, one set per county (Brevard's keys have no county name in them) ---- */
  function pre(county){return county==="brevard"?"msf-":"msf-"+county+"-";}
  A.localGet=function(county){
    var p=pre(county),c=lsGet(p+"catches"),b=lsGet(p+"baits");
    return {catches:arr(c&&c.items),baits:arr(b&&b.items),pins:arr(lsGet(p+"pins")),gone:obj(lsGet(p+"gone"))};
  };
  A.localSet=function(county,d){
    var p=pre(county),now=new Date().toISOString();
    lsSet(p+"catches",{v:1,items:d.catches,updatedAt:now});lsSet(p+"baits",{v:1,items:d.baits,updatedAt:now});lsSet(p+"pins",d.pins);lsSet(p+"gone",d.gone);
  };
  A.localCounties=function(){
    var out={};
    try{var s=window.localStorage;for(var i=0;i<s.length;i++){var m=DATA_KEY.exec(s.key(i)||"");if(m)out[m[1]||"brevard"]=1;}}catch(e){}
    Object.keys(obj(lsGet(K_DIRTY))).forEach(function(c){out[c]=1;});
    return Object.keys(out);
  };
  function clearLocal(){
    try{var s=window.localStorage,ks=[];for(var i=0;i<s.length;i++){var k=s.key(i);if(DATA_KEY.test(k||""))ks.push(k);}ks.forEach(function(k){s.removeItem(k);});}catch(e){}
    lsSet(K_DIRTY,null);
  }
  function kCatch(c){return c&&c.id?String(c.id):"";}
  function kBait(b){return b?"b:"+String(b.fish||"")+"|"+String(b.fishName||"").toLowerCase()+"|"+String(b.bait||"").toLowerCase():"";}
  function kPin(p){return p&&p.id?String(p.id):"";}
  A.baitKey=kBait;
  /* remember a deletion, so a copy on another device does not bring it back */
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
  function mergeGone(a,b){var o={},cut=Date.now()-400*SYNC_DAY;[a,b].forEach(function(g){Object.keys(obj(g)).forEach(function(k){var t=+g[k]||0;if(t>cut&&t>(o[k]||0))o[k]=t;});});return o;}
  function mergeAll(x,y){var g=mergeGone(x.gone,y.gone);return {catches:mergeList(x.catches,y.catches,g,kCatch),baits:mergeList(x.baits,y.baits,g,kBait),pins:mergeList(x.pins,y.pins,g,kPin),gone:g};}
  function sig(d){
    var f=function(list,kf){return list.map(function(x){return kf(x)+"="+JSON.stringify(x);}).sort().join("\n");};
    return [f(d.catches,kCatch),f(d.baits,kBait),f(d.pins,kPin),Object.keys(d.gone).sort().map(function(k){return k+":"+d.gone[k];}).join(",")].join("\n#\n");
  }

  /* ---- the account's copy ---- */
  A.pullLog=function(county){
    var u=A.user();if(!u)return Promise.reject(mkErr("SIGNED_OUT"));
    return rest("/rest/v1/logs?select=data&county=eq."+encodeURIComponent(county)+"&user_id=eq."+encodeURIComponent(u.id),{method:"GET"}).then(function(rows){
      var d=rows&&rows[0]&&rows[0].data;if(!d||typeof d!=="object")return null;
      return {catches:arr(d.catches),baits:arr(d.baits),pins:arr(d.pins),gone:obj(d.gone)};
    });
  };
  A.pushLog=function(county,d){
    var u=A.user();if(!u)return Promise.reject(mkErr("SIGNED_OUT"));
    return rest("/rest/v1/logs?on_conflict=user_id,county",{method:"POST",headers:{"Prefer":"resolution=merge-duplicates,return=minimal"},body:{user_id:u.id,county:county,data:d}});
  };
  function dirty(county,on){var d=obj(lsGet(K_DIRTY));if(on)d[county]=Date.now();else delete d[county];lsSet(K_DIRTY,Object.keys(d).length?d:null);}
  A.dirty=function(){return Object.keys(obj(lsGet(K_DIRTY)));};
  A.onSync=function(cb){syncSubs.push(cb);};
  function fire(county,res){syncSubs.slice().forEach(function(cb){try{cb(county,res);}catch(e){}});}
  var running={},again={};
  /* bring this device and the account together for one county */
  A.sync=function(county){
    var u=A.user();if(!u)return Promise.resolve(null);
    if(running[county]){again[county]=true;return running[county];}
    dirty(county,true);
    var p=A.pullLog(county).then(function(remote){
      var cur=A.user();if(!cur||cur.id!==u.id)throw mkErr("SIGNED_OUT");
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
  /* every county this device has a log for; resolves to how many did not make it */
  A.syncAll=function(){
    var list=A.localCounties(),bad=0,i=0;
    var next=function(){if(i>=list.length)return Promise.resolve(bad);var c=list[i++];return A.sync(c).then(next,function(){bad++;return next();});};
    return next();
  };

  /* ---- the local report: changes wait here (msf-outbox) until they reach Supabase ---- */
  function queue(o){
    var u=A.user(),uid=u?u.id:lsGet(K_OWNER);if(!uid)return;
    o.uid=uid;o.t=Date.now();
    var q=arr(lsGet(K_OUT)).filter(function(x){return !(x.id===o.id&&x.uid===o.uid);});
    q.push(o);lsSet(K_OUT,q.slice(-300));
  }
  function drop(o){lsSet(K_OUT,arr(lsGet(K_OUT)).filter(function(x){return !(x.id===o.id&&x.uid===o.uid&&x.t===o.t);}));}
  function applyOp(o){
    if(o.op==="del")return rest("/rest/v1/rpc/remove_catch",{body:{p_id:o.id}});
    var d=o.data;
    return rest("/rest/v1/rpc/post_catch",{body:{p_id:o.id,p_county:d.county,p_mode:d.mode,p_fish:d.fish,p_name:d.name,p_n:d.n,p_day:d.day,p_bait:d.bait||null,p_spot:d.where?d.spot||"other":null,p_place:d.where||null}});
  }
  var flushing=null;
  A.flush=function(){
    if(flushing)return flushing;
    var step=function(){
      var cur=A.user();if(!cur)return Promise.resolve();
      var o=arr(lsGet(K_OUT)).filter(function(x){return x.uid===cur.id;})[0];if(!o)return Promise.resolve();
      return applyOp(o).then(function(){drop(o);return step();},function(e){if(retryable(e))throw e;drop(o);return step();});
    };
    flushing=step().then(function(){flushing=null;},function(){flushing=null;});
    return flushing;
  };
  A.queued=function(){var u=A.user();return u?arr(lsGet(K_OUT)).filter(function(x){return x.uid===u.id;}).length:0;};
  /* data: {county, mode, fish, name, n, day, bait?, spot?, where?}; where (and spot) only when the angler shares the spot */
  A.post=function(id,data){
    var d={county:data.county,mode:data.mode,fish:data.fish,name:String(data.name||"fish").slice(0,60),n:data.n,day:data.day};
    if(data.bait)d.bait=String(data.bait).slice(0,60);
    if(data.where){d.spot=String(data.spot||"other").slice(0,40);d.where=String(data.where).slice(0,80);}
    queue({op:"put",id:id,data:d});return A.flush();
  };
  A.unpost=function(id){if(!id)return Promise.resolve();queue({op:"del",id:id});return A.flush();};
  /* the report's recent catches for one county; anyone can read them */
  A.recent=function(county,days){
    var since=etDay(Date.now()-(days||30)*SYNC_DAY);
    return call("/rest/v1/catches?select=id,county,mode,fish,name,n,bait,day,spot,place&county=eq."+encodeURIComponent(county)+"&day=gte."+since+"&order=day.desc,created_at.desc&limit=80",{method:"GET"}).then(function(rows){
      return (Array.isArray(rows)?rows:[]).map(function(r){return {id:r.id,county:r.county,mode:r.mode,fish:r.fish,name:r.name,n:+r.n||1,bait:r.bait||"",day:r.day,spot:r.spot||"",where:r.place||""};});
    });
  };
  /* the logged-in angler's own catches in the report, from any device */
  A.myCatches=function(){
    return rest("/rest/v1/rpc/my_catches",{body:{}}).then(function(rows){
      return (Array.isArray(rows)?rows:[]).map(function(r){return {id:r.id,county:r.county,mode:r.mode,fish:r.fish,name:r.name,n:+r.n||1,bait:r.bait||"",day:r.day,spot:r.spot||"",where:r.place||""};});
    });
  };

  /* ---- photos: a fish someone caught or the beach. Claude looks at each one in the photos Edge Function first,
     and only a photo it approves is kept; anyone can see those. ---- */
  var FN="/functions/v1/photos",K_PON="msf-photos-on";
  A.photoUrl=function(path,small){return A.url+"/storage/v1/object/public/photos/"+(small?String(path).replace(/\.jpg$/,"_t.jpg"):String(path));};
  function pOnSet(on){try{window.sessionStorage.setItem(K_PON,JSON.stringify({at:Date.now(),on:!!on}));}catch(e){}}
  var pOnAsk=null;
  /* whether uploads are switched on (Claude's key is set on Supabase), asked at most every half hour */
  A.photosOn=function(){
    try{var c=JSON.parse(window.sessionStorage.getItem(K_PON)||"null");if(c&&Date.now()-c.at<30*60000)return Promise.resolve(!!c.on);}catch(e){}
    if(pOnAsk)return pOnAsk;
    pOnAsk=fetch(A.url+FN,{headers:{apikey:A.key}}).then(function(r){return r.json();}).then(function(j){var on=!!(j&&j.on);pOnSet(on);pOnAsk=null;return on;},function(){pOnAsk=null;return false;});
    return pOnAsk;
  };
  function fnErr(status,j){var e=mkErr(j&&j.code||"FAILED",j&&j.reason||"",status);e.reason=j&&j.reason||"";return e;}
  function fnRead(r){return r.json().catch(function(){return null;}).then(function(j){return {r:r,j:j};});}
  /* meta: {county, mode, kind ("catch" or "beach"), spot, catchId, w, h}; img and thumb are JPEG blobs */
  A.addPhoto=function(meta,img,thumb){
    return token().then(function(t){
      if(!t)throw mkErr("SIGNED_OUT");
      var f=new FormData();f.append("action","upload");
      Object.keys(meta).forEach(function(k){if(meta[k]!=null&&meta[k]!=="")f.append(k,String(meta[k]));});
      f.append("img",img,"photo.jpg");f.append("thumb",thumb,"thumb.jpg");
      return fetch(A.url+FN,{method:"POST",headers:{apikey:A.key,Authorization:"Bearer "+t},body:f}).then(fnRead);
    }).then(function(x){
      if(x.r.ok&&x.j&&x.j.ok&&x.j.photo){pOnSet(true);return x.j.photo;}
      if(x.j&&x.j.code==="off")pOnSet(false);
      throw fnErr(x.r.status,x.j);
    });
  };
  /* q: {id} or {catchId}, or {all:true} for every photo of this account */
  A.dropPhoto=function(q){
    return token().then(function(t){
      if(!t)throw mkErr("SIGNED_OUT");
      return fetch(A.url+FN,{method:"POST",headers:{apikey:A.key,Authorization:"Bearer "+t,"Content-Type":"application/json"},body:JSON.stringify(q&&q.all?{action:"delete_mine"}:{action:"delete",id:q.id||null,catchId:q.catchId||null})}).then(fnRead);
    }).then(function(x){if(!x.r.ok)throw fnErr(x.r.status,x.j);return x.j&&x.j.removed||0;});
  };
  /* a county's photos from the last few days; anyone can see them */
  A.photos=function(county,days){
    var since=new Date(Date.now()-(days||14)*DAY).toISOString();
    return call("/rest/v1/photos?select=id,created_at,mode,kind,spot,catch_id,path,w,h&county=eq."+encodeURIComponent(county)+"&created_at=gte."+encodeURIComponent(since)+"&order=created_at.desc&limit=300",{method:"GET"}).then(function(rows){return Array.isArray(rows)?rows:[];});
  };
  /* someone saw a photo that should not be there: two reports hide it until it is looked at */
  A.reportPhoto=function(id){
    return token().then(function(t){var o={body:{p_id:id}};if(t)o.token=t;return call("/rest/v1/rpc/report_photo",o);});
  };

  /* ---- who is logged in on this device ---- */
  A.on=function(cb){subs.push(cb);};
  var lastId=(A.user()||{}).id||"";
  function check(){
    var u=A.user(),id=u&&u.id||"";if(id===lastId)return;
    lastId=id;
    if(id){
      /* the log on this device belongs to whoever last logged in here; another account's log is cleared, not mixed in */
      var o=lsGet(K_OWNER);if(o&&o!==id)clearLocal();
      lsSet(K_OWNER,id);
      A.syncAll().then(function(){return A.flush();}).catch(function(){});
    }
    subs.slice().forEach(function(cb){try{cb(u);}catch(e){}});
  }
  A.check=check;
  window.addEventListener("storage",function(e){if(e.key===KS)check();});
  ["signIn","signUp","refresh","setPassword"].forEach(function(n){
    var f=A[n];A[n]=function(){return Promise.resolve(f.apply(A,arguments)).then(function(v){check();return v;},function(e){check();throw e;});};
  });
  /* logging out takes the log off this device once it is safely in the account; if it could not be saved, it stays */
  var signOut0=A.signOut;
  A.signOut=function(){
    if(!A.user())return signOut0.apply(A,arguments).then(function(v){check();return v;});
    var uid=A.user().id,args=arguments;
    var save=Promise.race([A.syncAll().then(function(bad){return A.flush().then(function(){return bad+A.queued();});}),new Promise(function(r){setTimeout(function(){r(1);},8000);})]);
    return save.catch(function(){return 1;}).then(function(bad){
      if(!bad){clearLocal();lsSet(K_OWNER,null);}
      return signOut0.apply(A,args).then(function(v){check();return bad?"You are logged out. Some of your log hadn't reached your account yet, so it stays on this device until you log in again.":v;});
    });
  };
  var deleteMe0=A.deleteMe;
  A.deleteMe=function(){
    var u=A.user(),uid=u&&u.id,args=arguments;
    /* the account's photos go first, files and all, while the login still works */
    var photos=Promise.race([A.dropPhoto({all:true}).catch(function(){}),new Promise(function(r){setTimeout(r,8000);})]);
    return photos.then(function(){return deleteMe0.apply(A,args);}).then(function(v){
      clearLocal();lsSet(K_OWNER,null);lsSet(K_OUT,arr(lsGet(K_OUT)).filter(function(x){return x.uid!==uid;}));check();return v;
    });
  };
  /* catch up when a page opens */
  if(A.user()){
    var o0=lsGet(K_OWNER);if(!o0)lsSet(K_OWNER,A.user().id);
    setTimeout(function(){A.flush();},1500);
  }

  /* ---- back from Stripe: the payment link sends buyers to florida.html?paid=1. The year reaches the account through the
     Supabase Edge Function stripe-webhook, usually within seconds: say so until it shows, then say when Pro is on. ---- */
  (function(){
    if(!A.ready||!/[?&]paid=1(?:&|$)/.test(location.search))return;
    try{var q=location.search.replace(/([?&])paid=1(&|$)/,function(x,a,b){return b?a:"";});if(q==="?")q="";history.replaceState(null,"",location.pathname+q+location.hash);}catch(e){}
    var before=A.proUntil(),t0=Date.now(),tries=0,bar=null;
    function show(h,end){
      if(!document.body){document.addEventListener("DOMContentLoaded",function(){show(h,end);});return;}
      if(!bar){
        bar=document.createElement("div");bar.id="paid-note";bar.setAttribute("role","status");
        bar.style.cssText="position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:1002;width:max-content;max-width:min(560px,92vw);display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:6px;background:var(--ink,#0D2B3E);color:var(--bg,#FFFFFF);font-size:14px;line-height:1.4;box-shadow:0 6px 24px rgba(0,0,0,.28)";
        document.body.appendChild(bar);
      }
      bar.innerHTML='<p style="margin:0">'+h+"</p>"+(end?'<button type="button" aria-label="Close" style="flex:none;background:none;border:0;color:inherit;font:inherit;font-size:20px;line-height:1;cursor:pointer;padding:0 2px">&times;</button>':"");
      var x=bar.querySelector("button");if(x)x.addEventListener("click",function(){if(bar){bar.parentNode.removeChild(bar);bar=null;}});
    }
    function mail(){return P&&P.contact?'<a style="color:inherit" href="mailto:'+esc(P.contact)+'">'+esc(P.contact)+"</a>":'the address on the <a style="color:inherit" href="terms.html#contact">terms page</a>';}
    function tick(){
      if(!A.user()){show("<b>Payment received.</b> Log in with the account you bought Pro for, and Pro will be there.",true);return;}
      A.refresh().then(function(){
        var pu=A.proUntil();
        if(pu>Math.max(before,t0)+DAY){
          show("<b>Pro is on</b> until "+esc(P?P.fmt(pu):new Date(pu).toDateString())+", on every device where you log in. Thanks for buying!",true);
          try{window.dispatchEvent(new Event("msf-pro"));}catch(e){}
          return;
        }
        if(++tries>=30){show("<b>Your payment went through</b>, but Pro hasn't reached your account yet. Reload this page in a few minutes. If it isn't on 15 minutes after you paid, email "+mail()+" with the email on your Stripe receipt.",true);return;}
        setTimeout(tick,3000);
      });
    }
    show("<b>Payment received.</b> Turning on Pro for your account&hellip;",false);
    setTimeout(tick,1200);
  })();
})();
