(function(){
  var P=window.MSF_PRO={
    price:"$20 for a year",
    days:365,
    /* The Stripe payment link for the year pass. Empty until there is one; then the "Get Pro" buttons appear for anyone logged in.
       Stripe sends the payment to the Supabase Edge Function stripe-webhook, which adds the year to the account that paid. */
    pay:"https://buy.stripe.com/4gM3cxgLte6abbW02h1ZS00",
    /* where buyers write for help and refunds (terms.html has it too) */
    contact:"floridaanglerguide@gmail.com",
    terms:"terms.html"
  };
  var FMT=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",month:"short",day:"numeric",year:"numeric"});
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  P.fmt=function(ms){return FMT.format(new Date(ms));};
  P.until=function(){return 0;};
  P.on=function(){return P.until()>Date.now();};
  P.ended=function(){return 0;};
  P.unlock=function(){return Promise.reject(new Error("Log in first, then enter the code."));};
  /* The payment link for one account: Stripe hands the account's id back with the payment (client_reference_id),
     so the year goes on that account, whatever email is typed at the checkout. */
  P.buyUrl=function(u){
    if(!P.pay||!u||!u.id)return "";
    var url=P.pay+(P.pay.indexOf("?")<0?"?":"&")+"client_reference_id="+encodeURIComponent(u.id);
    if(u.email)url+="&prefilled_email="+encodeURIComponent(u.email);
    return url;
  };
  /* The buy part of a Pro box. u: the logged-in user, or null. more: extra fine print (HTML). "" when there is no payment link. */
  P.buyHtml=function(u,more){
    if(!P.pay)return "";
    var terms=P.terms?' <a href="'+esc(P.terms)+'#refunds">Terms, refunds and privacy</a>.':"";
    if(!u||!u.id)return '<p class="lockmsg"><b>Pro is '+esc(P.price)+'.</b> Log in or create an account below first, so Pro goes on your account. The buy button shows up here then.</p>';
    return '<div class="pro-row"><a class="btn" href="'+esc(P.buyUrl(u))+'" data-buy>Get Pro, '+esc(P.price)+' &#8599;</a></div>'
      +'<p class="fine">One payment through Stripe, not a subscription. Pro goes on '+(u.email?'<b>'+esc(u.email)+'</b>':"this account")+' about a minute after you pay. Refunds within 7 days of buying.'+terms+(more?" "+more:"")+"</p>";
  };
  try{window.localStorage.removeItem("msf-pro");window.localStorage.removeItem("msf-pro-until");}catch(e){}
})();
