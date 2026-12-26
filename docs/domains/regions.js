'use strict';
// Shared by the static page generator, planner and signed-in practice checkout.
// Rates are estimates, expressed as local cents per USD. Orders stay in USD cents.
const DomainRegions = (() => {
  const markets = {
    ca: {country:'Canada', currency:'CAD', rate:140, locale:'en-CA'},
    us: {country:'United States', currency:'USD', rate:100, locale:'en-US'}
  };
  function pricing(region) {
    const market=markets[region];
    const local=cents=>Math.round(cents * market.rate / 100);
    const amount=cents=>'$'+(cents/100).toFixed(2);
    return {...market, amount, quote(first,renew,years) {
      const start=local(first), annual=local(renew);
      return {start,annual,total:start+annual*(years-1)};
    }};
  }
  const key='ass.pricing.region';
  function current() {
    try {
      const saved=sessionStorage.getItem(key);
      if(Object.hasOwn(markets,saved))return saved;
    } catch { /* Privacy mode. Explicit region links still work. */ }
    return 'us';
  }
  function remember(region) {
    if(!Object.hasOwn(markets,region))return;
    try { sessionStorage.setItem(key,region); } catch {}
  }
  return {markets,pricing,current,remember};
})();
if(typeof module!=='undefined')module.exports=DomainRegions;
else window.DomainRegions=DomainRegions;
