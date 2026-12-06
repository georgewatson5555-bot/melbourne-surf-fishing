/* Accounts for the fishing site: log in or create an account (email and password), and Pro on the account.
   Logins run on Supabase (supabase.com). The site keeps only the login session in this browser; the email,
   password and Pro end date live in Supabase. Codes are checked on Supabase's side (redeem_code), so each
   friend code can open one account only. Loaded after pro.js by index.html and florida.html. */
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
        h='<p class="lockmsg">Logged in as <b>'+esc(u.email||"")+'</b>. '+(pu>Date.now()?'<b>Pro until '+esc(P?P.fmt(pu):new Date(pu).toDateString())+'</b> on every device where you log in.':(pu?"This account's Pro year ended on "+esc(P?P.fmt(pu):new Date(pu).toDateString())+".":"This account doesn't have Pro yet."))+"</p>"
          +codeForm("Unlock")
          +'<div class="pro-row"><button type="button" class="btn ghost" data-act="out">Log out</button><button type="button" class="btn ghost" data-act="del">Delete my account</button></div><p class="fine">Logging out keeps Pro on your account. Log in again on any device to get it back.</p>';
      }else{
        h='<p class="lockmsg">'+esc(note||"Pro lives on your account, so it works on every device where you log in. Codes work only with an account.")+"</p>"
          +codeForm("Use code")
          +'<form class="acct-form" data-act="in"><label for="acct-email" class="sr">Email</label><input id="acct-email" type="email" autocomplete="email" inputmode="email" placeholder="Email" required>'
          +'<label for="acct-pw" class="sr">Password</label><input id="acct-pw" type="password" autocomplete="current-password" minlength="8" placeholder="Password, 8 or more characters" required>'
          +'<div class="pro-row" style="margin-top:0"><button type="submit" class="btn">Log in</button><button type="button" class="btn ghost" data-act="up">Create account</button><button type="button" class="linkbtn" data-act="forgot">Forgot password?</button></div></form>';
      }
      host.innerHTML=h+'<p class="pro-msg" role="status">'+esc(m||"")+"</p>"+(u||A.recovery?"":'<p class="fine">Your email and password are kept by Supabase, the service that runs the logins, only to log you in and remember your Pro. Catch logs and saved spots stay on your device.</p>');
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
      else if(act==="out")run(A.signOut().then(function(){return "You are logged out.";}));
      else if(act==="del"){
        if(b.getAttribute("data-sure")!=="1"){b.setAttribute("data-sure","1");b.textContent="Press again: deletes the account and its Pro for good";return;}
        run(A.deleteMe());
      }
    });
    draw(msg);
    if(u)A.refresh().then(function(){draw(msg);if(done)done(msg);});
  };
})();
