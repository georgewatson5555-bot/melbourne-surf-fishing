/* Pro settings and checks, shared by index.html (the county pages) and florida.html (the map).
   Pro is a year pass: one payment, then 365 days on each device where the unlock code is entered.
   The pages keep only fingerprints of the unlock codes, never the codes themselves. */
(function(){
  var P=window.MSF_PRO={
    price:"$20 for a year",
    days:365,
    /* The Stripe payment link for the year pass. Empty until George makes one; then the "Get Pro" buttons appear. */
    pay:"",
    /* SHA-256 of "scb1:" plus the unlock code on sale now. Only this code opens a new year. */
    code:"4a39bc19c16d7051524fc03f2d05b5a7d729e0c5a9e3ce90bd6200634480b5e6",
    /* Fingerprints of codes sold before. A pass opened with one of them runs on to its own end date. */
    old:[]
  };
  var K="msf-pro",KU="msf-pro-until",DAY=864e5;
  var FMT=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",month:"short",day:"numeric",year:"numeric"});
  function get(k){try{return window.localStorage.getItem(k);}catch(e){return null;}}
  function put(k,v){try{if(v==null)window.localStorage.removeItem(k);else window.localStorage.setItem(k,v);}catch(e){}}
  function known(h){return !!h&&(h===P.code||P.old.indexOf(h)>=0);}
  /* The end of this device's pass in milliseconds, or 0 when there is none. */
  P.until=function(){
    var h=get(K);if(!known(h))return 0;
    var u=Date.parse(get(KU)||"");
    /* unlocked before Pro became a year pass: the year starts now */
    if(!isFinite(u)){u=Date.now()+P.days*DAY;put(KU,new Date(u).toISOString());}
    return u;
  };
  P.on=function(){return P.until()>Date.now();};
  /* When this device's pass ran out, in milliseconds, or 0. */
  P.ended=function(){var h=get(K),u=Date.parse(get(KU)||"");return known(h)&&isFinite(u)&&u<=Date.now()?u:0;};
  P.lock=function(){put(K,null);put(KU,null);};
  P.fmt=function(ms){return FMT.format(new Date(ms));};
  function sha(t){
    if(!(window.crypto&&window.crypto.subtle&&window.TextEncoder))return Promise.reject(new Error("no crypto"));
    return window.crypto.subtle.digest("SHA-256",new TextEncoder().encode(t)).then(function(b){
      return Array.prototype.map.call(new Uint8Array(b),function(x){return ("0"+x.toString(16)).slice(-2);}).join("");});
  }
  /* Resolves to the pass's end date in milliseconds, or 0 when the code does not match.
     Rejects when the browser cannot check codes. A new code (a renewal) adds a year to any time
     still left; entering the same code again does not stack years. */
  P.unlock=function(code){
    code=String(code||"").toUpperCase().replace(/[^A-Z0-9-]/g,"");
    if(!code)return Promise.resolve(0);
    return sha("scb1:"+code).then(function(h){
      if(h!==P.code)return 0;
      var now=Date.now(),cur=P.until(),same=get(K)===h;
      if(same&&cur>now)return cur;
      var u=(!same&&cur>now?cur:now)+P.days*DAY;
      put(K,h);put(KU,new Date(u).toISOString());
      return u;
    });
  };
})();
