/* Pro: a year pass that belongs to the angler's account, so it works on every phone and computer they sign in on.
   Each code is used once, on one account, and adds a year. The codes and the account live in account.js; this file holds the price and the payment link.
   Set pay to the Stripe payment link once it exists, and the Get Pro buttons appear. */
(function(){
  var A=window.MSF_ACCT||null,FMT=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",month:"short",day:"numeric",year:"numeric"});
  var P=window.MSF_PRO={price:"$20 for a year",days:365,pay:"",
    until:function(){return A?A.proUntil():0;},
    on:function(){return P.until()>Date.now();},
    ended:function(){var u=P.until();return u&&u<=Date.now()?u:0;},
    user:function(){return A?A.user():null;},
    fmt:function(ms){return FMT.format(new Date(ms));},
    refresh:function(){return A?A.loadPro():Promise.resolve(0);},
    activate:function(code){return A?A.activate(code):Promise.reject(new Error("no accounts"));},
    listen:function(cb){if(A)A.on(cb);},
    /* words for a failed activation */
    why:function(e){
      var c=e&&e.code;
      if(c==="ALREADY_YOURS")return "That code is already on your account.";
      if(c==="BAD_CODE")return "That code did not work. Check it for typing mistakes. Each code works once.";
      if(c==="SIGNED_OUT")return "Sign in first, then enter the code.";
      return A?A.message(e):"That did not go through. Try again.";
    }};
})();
