import { en } from "@/i18n/en";
import { appUrl } from "@/lib/settings";

/** The same wording as the hosted form, picked by what the server says will really happen. The widget itself is in English. */
const THANKS = JSON.stringify({
  person: en["pub.thanksSub"],
  ...Object.fromEntries((["message_and_call", "message", "call"] as const).flatMap((n) => (["soon", "later"] as const).map((w) => [`${n}.${w}`, en[`pub.next.${n}.${w}`]]))),
});

const TEXT = JSON.stringify({ consent: en["pub.consent"], privacyLine: en["pub.privacyLine"].split("{link}"), privacyLink: en["pubPrivacy.link"] });

/**
 * Embeddable lead-capture widget. Add to any website:
 *   <script src="https://YOUR-CRM/widget.js" data-agency="your-slug" data-color="#c2410c" async></script>
 * Optional: data-property="<propertyId>", data-title="Find your dream home", data-inline="#container-id"
 */
export function GET() {
  const api = appUrl("/api/public/leads/");
  const js = `(function(){
  var s=document.currentScript; if(!s) return;
  var slug=s.getAttribute('data-agency'); if(!slug){console.warn('PropPulse widget: data-agency missing');return;}
  var color=s.getAttribute('data-color')||'#c2410c';
  var title=s.getAttribute('data-title')||'Looking for a property?';
  var prop=s.getAttribute('data-property');
  var inline=s.getAttribute('data-inline');
  var qs=new URLSearchParams(location.search);
  var thanks=${THANKS};
  var text=${TEXT};
  var source=qs.get('utm_source')?('website:'+qs.get('utm_source')).slice(0,60):'website';
  var css='.ppw-btn{position:fixed;right:20px;bottom:20px;z-index:2147483000;background:'+color+';color:#fff;border:0;border-radius:999px;padding:14px 20px;font:600 15px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.2);cursor:pointer}'+
  '.ppw-box{font:14px system-ui;color:#111;background:#fff;border-radius:14px;padding:20px;box-shadow:0 12px 40px rgba(0,0,0,.25);width:min(340px,calc(100vw - 32px));box-sizing:border-box}'+
  '.ppw-float{position:fixed;right:20px;bottom:84px;z-index:2147483000;display:none}'+
  '.ppw-box h3{margin:0 0 12px;font-size:17px}.ppw-box input,.ppw-box select{width:100%;box-sizing:border-box;margin:0 0 10px;padding:10px;border:1px solid #ddd;border-radius:8px;font:inherit}'+
  '.ppw-box button{width:100%;background:'+color+';color:#fff;border:0;border-radius:8px;padding:11px;font:600 15px system-ui;cursor:pointer}'+
  '.ppw-box .ppw-ok{display:flex;gap:8px;align-items:flex-start;margin:0 0 8px;font-size:12px;color:#444}.ppw-box .ppw-ok input{width:16px;height:16px;margin:1px 0 0;flex:none}.ppw-box .ppw-priv{margin:0 0 10px;font-size:12px;color:#444}.ppw-box .ppw-priv a{color:inherit}.ppw-hp{position:absolute;left:-9999px}';
  var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
  var box=document.createElement('div');box.className='ppw-box'+(inline?'':' ppw-float');
  box.innerHTML='<h3></h3><form><input name="name" placeholder="Your name" required maxlength="120">'+
  '<input name="phone" type="tel" placeholder="Phone / WhatsApp" required maxlength="30">'+
  '<input name="email" type="email" placeholder="Email (optional)" maxlength="200">'+
  '<select name="intent"><option value="buy">I want to buy</option><option value="rent">I want to rent</option><option value="sell">I want to sell</option><option value="invest">I want to invest</option></select>'+
  '<input name="location" placeholder="Preferred area" maxlength="80">'+
  '<input name="budget" type="number" min="0" placeholder="Max budget" >'+
  '<input class="ppw-hp" name="website" tabindex="-1" autocomplete="off">'+
  '<label class="ppw-ok"><input name="consent" type="checkbox"><span></span></label><p class="ppw-priv"></p>'+
  '<button type="submit">Get a call back</button></form>';
  box.querySelector('h3').textContent=title;
  box.querySelectorAll('input[placeholder]').forEach(function(i){i.setAttribute('aria-label',i.placeholder);});
  box.querySelector('select').setAttribute('aria-label','What are you looking for?');
  box.querySelector('.ppw-ok span').textContent=text.consent;
  var priv=box.querySelector('.ppw-priv'),a=document.createElement('a');
  a.href='${appUrl("/privacy/")}'+encodeURIComponent(slug);a.target='_blank';a.rel='noopener';a.textContent=text.privacyLink;
  priv.append(text.privacyLine[0],a,text.privacyLine[1]||'');
  var form=box.querySelector('form');
  form.addEventListener('submit',function(e){e.preventDefault();var f=new FormData(form);var b=form.querySelector('button');b.disabled=true;b.textContent='Sending...';
    var payload={name:f.get('name'),phone:f.get('phone'),email:f.get('email')||null,intent:f.get('intent'),source:source,consent:f.get('consent')==='on',website:f.get('website'),
      locations:f.get('location')?[String(f.get('location'))]:[],budgetMax:f.get('budget')?Number(f.get('budget')):null,propertyId:prop||null,ref:qs.get('ref')||null};
    fetch('${api}'+encodeURIComponent(slug),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
    .then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Error');return j;})})
    .then(function(j){var n=j.followUp||{next:'person'};box.innerHTML='<h3>Thank you</h3><p role="status"></p>';box.querySelector('p').textContent=thanks[n.when?n.next+'.'+n.when:n.next]||thanks.person;})
    .catch(function(err){b.disabled=false;b.textContent='Get a call back';alert(err.message);});});
  if(inline){var c=document.querySelector(inline);if(c)c.appendChild(box);return;}
  document.body.appendChild(box);
  var btn=document.createElement('button');btn.className='ppw-btn';btn.textContent='Enquire now';
  btn.onclick=function(){box.style.display=box.style.display==='block'?'none':'block';};
  document.body.appendChild(btn);
})();`;
  return new Response(js, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" } });
}
