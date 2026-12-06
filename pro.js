/* Pro settings, shared by index.html (the county pages) and florida.html (the map).
   Pro is a year pass that lives on a person's account (see account.js): one payment or a code, then 365 days
   on every device where they log in. A code can only be used while logged in. Nothing is unlocked or locked
   per device any more, and the pages hold no codes or code fingerprints: the codes are checked by Supabase. */
(function(){
  var P=window.MSF_PRO={
    price:"$20 for a year",
    days:365,
    /* The Stripe payment link for the year pass. Empty until George makes one; then the "Get Pro" buttons appear. */
    pay:""
  };
  var FMT=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",month:"short",day:"numeric",year:"numeric"});
  P.fmt=function(ms){return FMT.format(new Date(ms));};
  /* account.js replaces these with the account's Pro; without it, Pro is off */
  P.until=function(){return 0;};
  P.on=function(){return P.until()>Date.now();};
  P.ended=function(){return 0;};
  P.unlock=function(){return Promise.reject(new Error("Log in first, then enter the code."));};
  /* passes that were opened on a device before accounts (2026-12-05 to 12-06) are cleared */
  try{window.localStorage.removeItem("msf-pro");window.localStorage.removeItem("msf-pro-until");}catch(e){}
})();
