import {h} from './dom.ts';

/** Explicit one-off share on the final screen. Never pass the witness or player profile. */
export function shareResult(score:number, seconds:number):HTMLElement {
  const panel=h('section',{class:'reveal__calm'});
  if(!globalThis.crypto?.randomUUID)return panel;
  const event={id:crypto.randomUUID(),kind:'result',score,seconds:Math.round(seconds)};
  const button=h('button',{class:'btn btn--quiet',attrs:{type:'button'},text:'Připojit výsledek ke STOPĚ'});
  const status=h('p',{attrs:{role:'status'}});
  panel.append(h('h2',{text:'Moje stopa'}),
    h('p',{text:'Pokud na neotvir.at sdílíš stopu, můžeš k ní teď Vlastě poslat výsledek této hry. Jen '+score+' bodů a '+event.seconds+' s. Bez jména, adresy a odpovědí.'}),
    button,status);
  button.addEventListener('click',async()=>{
    button.disabled=true;
    status.textContent='Odesílám…';
    try{
      const response=await fetch('https://neotvir.at/api/stopa',{
        method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({op:'pal',events:[event]}),referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6000),
      });
      if(response.ok){status.textContent='Výsledek je u tvé stopy.';return;}
      if(response.status===410){status.textContent='Na neotvir.at není aktivní sdílení stopy.';button.disabled=false;return;}
    }catch{ /* An interrupted response may already have reached the server. */ }
    status.textContent='Přijetí výsledku se nepodařilo potvrdit.';
    button.disabled=false;
  });
  return panel;
}
