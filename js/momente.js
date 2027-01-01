/* Statisches Statusarchiv: keine externen Dienste, keine Metadaten-Auswertung. */
(function(){
  'use strict';
  let archive, folge=[], dialog, media, frame, statusIndex=0, itemIndex=0, elapsed=0, last=0;
  let paused=false, ready=false, muted=true, opener, previousOverflow, generation=0;
  // Telefon-Hochformat (seit 16.11.2026): Folien ohne Text bekommen die Klasse momente-ohne-text;
  // das Medium nutzt dann die ganze Fläche (Regeln in css/momente.css).
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const date=s=>new Intl.DateTimeFormat('de-DE',{dateStyle:'long',timeZone:'UTC'}).format(new Date(s));
  const item=()=>folge[statusIndex].items[itemIndex];
  // Eine Audioinstanz; der Nutzerwunsch bleibt unabhängig von Videounterbrechungen.
  const music=new Audio();music.preload='none';music.volume=.3;
  const songs=(window.MOMENTE_SONGS||[]).filter(s=>s.title&&typeof s.src==='string'&&/^assets\/audio\/momente\/[\w./-]+\.mp3$/.test(s.src)&&!s.src.includes('..'));
  let musicPanel, musicIndex=0, musicWanted=false, musicError='', musicAttempt=0, videoClaim=false;
  const homeMusic=()=>document.getElementById('home-music');
  // Kleine Musikleiste der Galerie (♪ öffnet den Player, ▶/Ⅱ spielt direkt ab); wird bei jedem Seitenaufbau neu angelegt.
  let galleryBar=null;
  const galleryActive=()=>Boolean(galleryBar&&galleryBar.isConnected);
  function videoHasSound(){return Boolean(dialog&&media&&media.tagName==='VIDEO'&&!muted&&!media.muted&&!media.ended&&!paused&&(videoClaim||!media.paused));}
  function musicUI(){
    const home=homeMusic();
    if(home){
      const active=musicWanted&&!music.paused;
      home.textContent=active?'♫':'♪';
      home.setAttribute('aria-pressed',String(active));
      home.title=musicError||(musicWanted?'Musik pausieren':'Small Escape abspielen');
      home.setAttribute('aria-label',home.title);
      home.disabled=!songs.some(s=>s.src.endsWith('/small-escape.mp3'));
    }
    // Direktknöpfe in Galerie und Viewer: dieselbe Funktion wie „Musik abspielen/pausieren“ im Player.
    document.querySelectorAll('[data-music="quick"]').forEach(b=>{
      const label=musicWanted?'Musik pausieren':'Musik abspielen';
      b.textContent=musicWanted?'Ⅱ':'▶';b.setAttribute('aria-pressed',String(musicWanted));
      b.setAttribute('aria-label',label);b.title=musicError||label;b.disabled=!songs.length;
    });
    if(!musicPanel)return;
    const song=songs[musicIndex];
    musicPanel.querySelector('#music-current').textContent=song?song.title:'Keine Musik hinterlegt';
    const play=musicPanel.querySelector('#music-play');
    play.textContent=musicWanted?'Musik pausieren':'Musik abspielen';play.setAttribute('aria-pressed',String(musicWanted));play.disabled=!song;
    musicPanel.querySelector('#music-select').value=String(musicIndex);
    musicPanel.querySelector('#music-mute').textContent=music.muted?'Stummschaltung aufheben':'Stummschalten';
    musicPanel.querySelector('#music-mute').setAttribute('aria-pressed',String(music.muted));
    musicPanel.querySelector('#music-state').textContent=musicError||(musicWanted?(document.hidden?'Musik pausiert im Hintergrund':videoHasSound()?'Musik pausiert während Videoton':music.paused?'Musik wird geladen …':'Musik läuft'):'Musik aus / pausiert');
    musicPanel.querySelector('#music-state').title=musicPanel.querySelector('#music-state').textContent;
  }
  function syncMusic(){
    const allowed=(dialog||homeMusic()||galleryActive())&&musicWanted&&songs.length&&!document.hidden&&!videoHasSound();
    if(!allowed){musicAttempt++;music.pause();musicUI();return;}
    if(!music.getAttribute('src'))music.src=songs[musicIndex].src;
    if(music.paused){
      const attempt=++musicAttempt;
      music.play().then(()=>{if(attempt===musicAttempt)musicUI();}).catch(error=>{
        if(attempt!==musicAttempt||error.name==='AbortError')return;
        musicWanted=false;musicError='Musik konnte nicht gestartet werden. Bitte erneut abspielen.';musicUI();
      });
    }
    musicUI();
  }
  function selectSong(index,activate=false){
    if(!songs.length)return;
    if(activate)musicWanted=true;
    musicAttempt++;music.pause();musicIndex=(index+songs.length)%songs.length;musicError='';
    music.removeAttribute('src');music.load();syncMusic();
  }
  function disableMusic(){musicWanted=false;musicAttempt++;music.pause();music.removeAttribute('src');music.load();musicError='';musicUI();}
  // Der kleine Startseitenknopf nutzt dieselbe Audioinstanz wie der Statusplayer.
  // Er öffnet keinen Player und beginnt bei bewusster Aktivierung mit Small Escape.
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-music="quick"]')){musicWanted=!musicWanted;musicError='';syncMusic();return;}
    // In der Galerie klappt ein Klick außerhalb den Player ein (er überlagert sonst Kacheln).
    if(!dialog&&galleryActive()&&musicOpenIn(galleryBar)&&!galleryBar.contains(event.target))setMusicOpen(false);
    if(!event.target.closest('#home-music'))return;
    if(musicWanted){musicWanted=false;musicError='';syncMusic();return;}
    const index=songs.findIndex(s=>s.src.endsWith('/small-escape.mp3'));
    if(index<0)return;
    if(index!==musicIndex)selectSong(index,true);
    else{musicWanted=true;musicError='';syncMusic();}
  });
  function mountMusic(){
    if(!musicPanel){
      musicPanel=el('section');musicPanel.id='momente-music';musicPanel.setAttribute('aria-label','Hintergrundmusik');
      musicPanel.innerHTML='<div><strong id="music-current"></strong><button type="button" id="music-collapse" title="Musikplayer einklappen" aria-label="Musikplayer einklappen">✕</button></div><div id="music-zeit"><span id="music-elapsed">0:00</span><input id="music-seek" type="range" min="0" max="0" step="0.1" value="0" aria-label="Position im Song" disabled><span id="music-duration">–:––</span></div><div><button type="button" id="music-prev" title="Vorheriger Song" aria-label="Vorheriger Song">‹</button><label for="music-select">Song</label><select id="music-select"></select><button type="button" id="music-next" title="Nächster Song" aria-label="Nächster Song">›</button></div><div><button type="button" id="music-play">Musik abspielen</button><button type="button" id="music-off">Ausschalten</button></div><div><label for="music-volume">Lautstärke</label><input id="music-volume" type="range" min="0" max="100" value="30"><button type="button" id="music-mute">Stummschalten</button></div><label><input type="checkbox" id="music-auto" checked> Nächsten Song automatisch abspielen</label><small id="music-state" role="status"></small>';
      const select=musicPanel.querySelector('#music-select');
      songs.forEach((song,index)=>{const option=el('option','',song.title);option.value=index;select.append(option);});
      musicPanel.querySelector('#music-play').onclick=()=>{musicWanted=!musicWanted;musicError='';syncMusic();};
      musicPanel.querySelector('#music-off').onclick=disableMusic;
      select.onchange=()=>selectSong(Number(select.value),true);
      musicPanel.querySelector('#music-prev').onclick=()=>selectSong(musicIndex-1,true);
      musicPanel.querySelector('#music-next').onclick=()=>selectSong(musicIndex+1,true);
      musicPanel.querySelector('#music-collapse').onclick=()=>setMusicOpen(false);
      musicPanel.querySelector('#music-volume').oninput=e=>{music.volume=Number(e.target.value)/100;musicUI();};
      musicPanel.querySelector('#music-mute').onclick=()=>{music.muted=!music.muted;musicUI();};
      // Zeitleiste: Ziehen zeigt die Zielzeit sofort, gesprungen wird beim Loslassen.
      const seek=musicPanel.querySelector('#music-seek');
      seek.oninput=()=>{musicSeeking=true;musicTime();};
      seek.onchange=()=>{if(isFinite(music.duration))music.currentTime=Number(seek.value);musicSeeking=false;musicTime();};
      ['music-prev','music-next','music-select'].forEach(id=>{musicPanel.querySelector('#'+id).disabled=songs.length<2;});
    }
    musicPanel.hidden=true;musicUI();musicTime();
  }
  // Der Player hängt am Viewer, solange er offen ist, sonst an der Galerieleiste.
  function musicHost(){return dialog?dialog.querySelector('#momente-controls'):galleryActive()?galleryBar:null;}
  function musicOpenIn(host){return Boolean(host&&musicPanel&&!musicPanel.hidden&&musicPanel.parentElement===host);}
  function setMusicOpen(expanded){
    const host=musicHost();if(!host)return;
    if(!musicPanel||musicPanel.parentElement!==host){mountMusic();host.append(musicPanel);}
    musicPanel.hidden=!expanded;
    const button=host.querySelector('[data-music="toggle"]');
    button.setAttribute('aria-expanded',String(expanded));
    button.title=expanded?'Musikplayer einklappen':'Musikplayer öffnen';button.setAttribute('aria-label',button.title);
    if(!expanded&&musicPanel.contains(document.activeElement))button.focus();
  }
  music.addEventListener('playing',musicUI);
  // Zeitleiste des Players (Laufzeit / Position / Gesamtdauer). Vor dem ersten Abspielen ist die Dauer
  // wegen preload='none' unbekannt; die Leiste bleibt dann deaktiviert.
  let musicSeeking=false;
  const musicClock=t=>isFinite(t)&&t>=0?Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'):'–:––';
  function musicTime(){
    if(!musicPanel)return;
    const seek=musicPanel.querySelector('#music-seek'),d=music.duration,ok=isFinite(d)&&d>0;
    seek.disabled=!ok;seek.max=ok?String(d):'0';
    if(!musicSeeking)seek.value=ok?String(music.currentTime):'0';
    const pos=ok?Number(seek.value):0;
    musicPanel.querySelector('#music-elapsed').textContent=musicClock(pos);
    musicPanel.querySelector('#music-duration').textContent=ok?musicClock(d):'–:––';
    seek.setAttribute('aria-valuetext',ok?musicClock(pos)+' von '+musicClock(d):'Noch nicht geladen');
  }
  ['timeupdate','loadedmetadata','durationchange','emptied','seeked'].forEach(t=>music.addEventListener(t,musicTime));
  music.addEventListener('error',()=>{if(!music.getAttribute('src'))return;musicWanted=false;musicAttempt++;music.pause();music.removeAttribute('src');music.load();musicError='Audiodatei nicht verfügbar. Bitte einen anderen Song wählen oder erneut versuchen.';musicUI();});
  music.addEventListener('ended',()=>{
    // Ohne geöffneten Player gilt die Voreinstellung „automatisch weiter“.
    const auto=!musicPanel||musicPanel.querySelector('#music-auto').checked;
    if((dialog||galleryActive())&&musicWanted&&auto)selectSong(musicIndex+1);
    else{musicWanted=false;musicUI();}
  });
  function localPath(s){return typeof s==='string'&&/^assets\/momente\/[\w./-]+$/.test(s)&&!s.includes('..');}
  function safeExternalUrl(s){try{return typeof s==='string'&&new URL(s).protocol==='https:';}catch{return false;}}
  function validate(data){
    if(data.schemaVersion!==1||!Array.isArray(data.statuses))throw Error('Unbekanntes Datenformat');
    const ids=new Set();
    data.statuses.forEach(s=>{
      if(!s.id||ids.has(s.id)||!s.title||!/^\d{4}-\d{2}-\d{2}$/.test(s.publishedAt)||!Number.isFinite(Date.parse(s.publishedAt))||!localPath(s.cover)||!Array.isArray(s.items)||!s.items.length)throw Error('Ungültige Statusmeldung');
      ids.add(s.id);
      s.items.forEach(i=>{if(!['image','video'].includes(i.type)||!localPath(i.src)|| (i.duration!==undefined&&(!Number.isFinite(i.duration)||i.duration<=0))||(i.externalUrl!==undefined&&!safeExternalUrl(i.externalUrl))||(i.externalOnly!==undefined&&(typeof i.externalOnly!=='boolean'||!i.externalUrl)))throw Error('Ungültiges Medienelement');});
    });
    data.statuses.sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
    // Reisekarten sind optional: Fehlerhafte Kartendaten blenden nur die Karte aus, nie das Archiv.
    try{
      if(data.karten!==undefined){
        if(!Array.isArray(data.karten))throw Error('karten ist keine Liste');
        const orte=new Set();
        data.karten.forEach(k=>{
          if(!k.id||!k.titel||!Array.isArray(k.orte)||!k.orte.length)throw Error('Ungültige Karte');
          k.orte.forEach(o=>{if(!o.id||orte.has(o.id)||typeof o.name!=='string'||!o.name||!Number.isFinite(o.lat)||!Number.isFinite(o.lon)||Math.abs(o.lat)>90||Math.abs(o.lon)>180)throw Error('Ungültiger Kartenort');orte.add(o.id);
            // Besuchstage sind Zusatz: ungültige Angaben weglassen statt die Karte zu verwerfen.
            if(o.tage!==undefined&&!(Array.isArray(o.tage)&&o.tage.length&&o.tage.every(t=>/^\d{4}-\d{2}-\d{2}$/.test(t)&&Number.isFinite(Date.parse(t)))))delete o.tage;});
        });
        data.statuses.forEach(s=>s.items.forEach(i=>{if(i.ort!==undefined&&!orte.has(i.ort))throw Error('Unbekannter Ort '+i.ort);}));
      }
      if(data.reiseuebersicht!==undefined){
        const u=data.reiseuebersicht,ok=p=>p&&typeof p.name==='string'&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
        if(!data.karten||!ok(u.start)||(u.frueher!==undefined&&(!Array.isArray(u.frueher)||!u.frueher.every(f=>ok(f)&&Number.isInteger(f.jahr)))))throw Error('Ungültige Reiseübersicht');
        // Bilder früherer Reisen sind Zusatz: nur lokale Pfade unter assets/momente/frueher/, sonst weglassen.
        (u.frueher||[]).forEach(f=>{if(f.bilder!==undefined&&!(Array.isArray(f.bilder)&&f.bilder.length&&f.bilder.every(b=>b&&typeof b.src==='string'&&/^assets\/momente\/frueher\/[\w-]+\/[\w-]+\.webp$/.test(b.src)&&typeof b.alt==='string'&&(b.text===undefined||typeof b.text==='string'))))delete f.bilder;});
      }
    }catch(e){console.warn('Momente-Karte:',e.message);delete data.karten;delete data.reiseuebersicht;}
    return data;
  }
  async function renderNature(){
    const grid=document.getElementById('momente-grid');if(!grid)return;
    const message=document.getElementById('momente-state');
    if(songs.length&&!grid.parentElement.querySelector('#momente-galerie-musik')){
      galleryBar=el('div');galleryBar.id='momente-galerie-musik';galleryBar.setAttribute('role','group');galleryBar.setAttribute('aria-label','Hintergrundmusik');
      galleryBar.innerHTML='<button type="button" id="galerie-music-quick" data-music="quick">▶</button><button type="button" id="galerie-music-toggle" data-music="toggle" aria-controls="momente-music" aria-expanded="false" title="Musikplayer öffnen" aria-label="Musikplayer öffnen">♪</button>';
      const bar=galleryBar;
      bar.querySelector('#galerie-music-toggle').onclick=()=>setMusicOpen(!musicOpenIn(bar));
      bar.addEventListener('keydown',e=>{if(e.key==='Escape'&&musicOpenIn(bar)){e.preventDefault();setMusicOpen(false);}});
      grid.parentElement.prepend(galleryBar);musicUI();
    }
    try{
      if(!archive){
        if(location.protocol==='file:'){
          if(!window.MOMENTE_DATA)throw Error('Lokaler Datenspiegel fehlt');
          archive=validate(structuredClone(window.MOMENTE_DATA));
        }else{
          const r=await fetch('daten/momente.json');if(!r.ok)throw Error('HTTP '+r.status);archive=validate(await r.json());
        }
      }
      if(!grid.isConnected)return;
      grid.replaceChildren();message.textContent=archive.statuses.length?(archive.statuses.every(s=>s.demo)?'Demo-Archiv · Die folgenden Medien und Texte sind reine Funktionsbeispiele.':'Archivierte Statusmeldungen · Neueste zuerst.'):'Noch keine Momente archiviert.';
      // ENTWURF Gruppierung: Jahresüberschriften, Reisen als eigener Block. GRUPPIEREN=false stellt die alte flache Liste her.
      const GRUPPIEREN=true;
      // ENTWURF Reisedarstellung: 'flagge' = Flagge auf der Kachel, 'block' = eigener Reiseblock, 'beides'.
      // Zum Vergleich per Adresse wählbar, z. B. index.html?reise=block#nature
      const REISE=(['flagge','block','beides'].find(x=>x===new URLSearchParams(location.search).get('reise')))||'flagge';
      const notizen=await lokaleNotizen();if(!grid.isConnected)return;lokaleBilderAnhaengen(notizen);
      const nav=grid.parentElement.querySelector('.momente-jahre');if(nav)nav.remove();
      const reisen=GRUPPIEREN?reiseGruppen(archive):[];
      const jahre=[...new Set(archive.statuses.map(s=>s.publishedAt.slice(0,4)))];
      if(GRUPPIEREN&&jahre.length>1){
        const n=el('nav','momente-jahre');n.setAttribute('aria-label','Zu einem Jahr springen');
        jahre.forEach(j=>{const a=el('a','',j);a.href='#momente-jahr-'+j;a.onclick=e=>{e.preventDefault();const z=document.getElementById('momente-jahr-'+j);if(z)z.scrollIntoView({behavior:reduced.matches?'auto':'smooth'});};n.append(a);});
        grid.before(n);
      }
      let jahr='',block=null,blockReise=null;
      archive.statuses.forEach((s,index)=>{
        const card=el('button','momente-card');card.type='button';
        const img=el('img');img.src=s.cover;img.alt=s.coverAlt||'';img.loading='lazy';
        const body=el('span','momente-card-body');
        if(s.demo)body.append(el('small','','DEMO · Keine persönliche Statusmeldung'));
        body.append(el('strong','',s.title),el('small','',date(s.publishedAt)+' · '+s.items.length+' Elemente'));
        if(s.description)body.append(el('span','',s.description));card.append(img,body);card.onclick=()=>open(index,card);
        const lokal=notizen&&lokaleHerkunft(s,notizen);
        if(lokal){const b=el('small','momente-lokal-herkunft'+(lokal.genau?' ist-genau':''),'🔒 '+lokal.text);b.title='Nur lokal sichtbar'+(lokal.erklaerung?': '+lokal.erklaerung:'');body.prepend(b);}
        if(!GRUPPIEREN){grid.append(card);return;}
        const j=s.publishedAt.slice(0,4);
        if(j!==jahr){jahr=j;block=null;blockReise=null;const h=el('h3','momente-jahr',j);h.id='momente-jahr-'+j;grid.append(h);}
        const treffer=reisen.find(x=>s.publishedAt>=x.von&&s.publishedAt<=x.bis)||null;
        if(treffer&&FLAGGEN[treffer.flagge]&&REISE!=='block'){const f=el('span','momente-card-flagge');f.innerHTML=FLAGGEN[treffer.flagge];f.title=treffer.titel;f.setAttribute('role','img');f.setAttribute('aria-label',treffer.titel);card.classList.add('hat-flagge');card.prepend(f);}
        const r=REISE==='flagge'?null:treffer;
        if(r!==blockReise||!block){
          blockReise=r;
          if(r){block=el('section','momente-reise');const h=el('h4','momente-reise-titel');if(FLAGGEN[r.flagge]){const f=el('span','momente-titel-flagge');f.innerHTML=FLAGGEN[r.flagge];f.setAttribute('aria-hidden','true');h.append(f,' ');}else h.append('📍 ');h.append(r.titel);const t=el('small','',r.zeitraum);h.append(' ',t);const g=el('div','momente-grid momente-reise-grid');block.append(h,g);grid.append(block);block=g;}
          else block=grid;
        }
        block.append(card);
      });
      karteEinrichten();
    }catch(e){message.textContent='Das Archiv konnte nicht geladen werden. Bitte daten/momente.json prüfen und die Datenspiegel mit scripts/spiegel-synchronisieren.py aktualisieren.';console.warn('Momente:',e.message);}
  }
  // ENTWURF: Reisezeiträume aus den Reisekarten (Besuchstage, plus ein Tag für den Rückblick am Folgetag)
  // und aus früheren Reisen, die ausdrücklich 'tage' tragen. Nur Daten, keine Ortsangaben aus den Medien.
  function reiseGruppen(a){
    const plus=(t,n)=>{const d=new Date(t+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
    const fmt=(von,bis)=>{const f=o=>new Intl.DateTimeFormat('de-DE',Object.assign({timeZone:'UTC'},o));const v=new Date(von+'T00:00:00Z'),b=new Date(bis+'T00:00:00Z');
      return v.getUTCMonth()===b.getUTCMonth()?f({day:'numeric'}).format(v)+'.–'+f({day:'numeric',month:'long'}).format(b):f({day:'numeric',month:'long'}).format(v)+' – '+f({day:'numeric',month:'long'}).format(b);};
    const liste=[];
    (a.karten||[]).forEach(k=>{const t=k.orte.flatMap(o=>o.tage||[]).sort();if(!t.length)return;
      const von=t[0],bis=plus(t[t.length-1],1);liste.push({titel:k.titel.replace(/\s*\d{4}$/,''),flagge:k.flaggeLand||'',von,bis,zeitraum:fmt(von,bis)});});
    ((a.reiseuebersicht||{}).frueher||[]).forEach(f=>{const t=f.tage;if(!(Array.isArray(t)&&t.length===2&&t.every(x=>/^\d{4}-\d{2}-\d{2}$/.test(x))&&t[0]<=t[1]))return;
      liste.push({titel:f.name,flagge:f.flaggeLand||'',von:t[0],bis:t[1],zeitraum:fmt(t[0],t[1])});});
    return liste;
  }
  // Vereinfachte Flaggen als SVG (Windows zeigt Flaggen-Emojis nur als Buchstaben). Seitenverhältnis 3:2, ohne Wappenkrone.
  const FLAGGEN={
    JP:'<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#bc002d"/></svg>',
    ES:'<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#aa151b"/><rect y="5" width="30" height="10" fill="#f1bf00"/></svg>',
    HR:'<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#171796"/><rect width="30" height="13.33" fill="#fff"/><rect width="30" height="6.67" fill="#f00"/><path d="M12 5.5h6v6.5a3 3 0 0 1-6 0z" fill="#fff" stroke="#f00" stroke-width=".4"/><path d="M12 5.5h1.2v1.2H12zm2.4 0h1.2v1.2h-1.2zm2.4 0H18v1.2h-1.2zM13.2 6.7h1.2v1.2h-1.2zm2.4 0h1.2v1.2h-1.2zM12 7.9h1.2v1.2H12zm2.4 0h1.2v1.2h-1.2zm2.4 0H18v1.2h-1.2zM13.2 9.1h1.2v1.2h-1.2zm2.4 0h1.2v1.2h-1.2zM12 10.3h1.2v1.2H12zm2.4 0h1.2v1.2h-1.2zm2.4 0H18v1.2h-1.2zM13.2 11.5h1.2v1.2h-1.2zm2.4 0h1.2v1.2h-1.2zm-1.2 1.2h1.2v1.2h-1.2z" fill="#f00"/></svg>'
  };
  // Lokale Arbeitsnotizen: nur auf dem eigenen Rechner (localhost) aus einer nicht veröffentlichten Datei.
  // Online wird nichts angefragt und nichts angezeigt.
  let notizenCache;
  async function lokaleNotizen(){
    if(notizenCache!==undefined)return notizenCache;
    notizenCache=null;
    if(!['127.0.0.1','localhost'].includes(location.hostname))return null;
    try{const r=await fetch('outputs/momente-lokal.json',{cache:'no-store'});if(r.ok)notizenCache=await r.json();}catch(e){}
    return notizenCache;
  }
  // Lokale Zusatzbilder früherer Reisen (z. B. Fotos mit Personen): stehen nur in outputs/momente-lokal.json,
  // die Bilder nur in outputs/momente-lokal/. Nie im öffentlichen Archiv; online lädt lokaleNotizen() nichts.
  function lokaleBilderAnhaengen(n){
    const z=n&&n.fruehBilder,u=archive.reiseuebersicht;if(!z||!u)return;
    (u.frueher||[]).forEach(f=>{const extra=z[f.id];if(!Array.isArray(extra))return;
      const neu=extra.filter(b=>b&&typeof b.src==='string'&&/^outputs\/momente-lokal\/[\w-]+\.webp$/.test(b.src)&&typeof b.alt==='string'&&!(f.bilder||[]).some(x=>x.src===b.src));
      if(neu.length)f.bilder=[...(f.bilder||[]),...neu];});
  }
  function lokaleHerkunft(s,n){
    const tab=n.herkunft||{};const p=s.provenance||{};
    if(n.status&&n.status[s.id])return n.status[s.id];
    if(p.sourceRecordingRef&&tab.aufnahme)return tab.aufnahme;
    const z={};s.items.forEach(i=>{const m=(i.provenance||{}).matchMethod;if(m)z[m]=(z[m]||0)+1;});
    const m=Object.keys(z).sort((a,b)=>z[b]-z[a])[0];
    return (m&&tab[m])||null;
  }
  // liste: Folge, durch die der Viewer blättert – sonst alle Statusmeldungen, bei früheren Reisen nur deren Bilder.
  function open(index,card,startItem=0,liste=archive.statuses){
    if(dialog)close();folge=liste;opener=card;statusIndex=index;itemIndex=startItem;paused=reduced.matches;
    dialog=el('dialog','momente-viewer');dialog.setAttribute('aria-label','Momente – Status-Viewer');
    dialog.innerHTML='<div class="momente-shell"><div class="momente-progress" aria-hidden="true"></div><div class="momente-toolbar"><div class="momente-heading" aria-live="polite"></div><button type="button" data-action="close" title="Viewer schließen" aria-label="Viewer schließen">✕</button></div><div class="momente-stage"><button type="button" class="momente-arrow momente-prev" data-action="prev" aria-label="Vorheriges Element">‹</button><button type="button" class="momente-arrow momente-next" data-action="next" aria-label="Nächstes Element">›</button></div><div class="momente-caption" tabindex="0" aria-label="Bildunterschrift"></div><div id="momente-controls" role="group" aria-label="Medienwiedergabe"><button type="button" data-action="pause"></button><button type="button" data-action="sound"></button><button type="button" id="music-quick" data-music="quick">▶</button><button type="button" id="music-toggle" data-music="toggle" aria-controls="momente-music" aria-expanded="false" aria-label="Musikplayer öffnen" title="Musikplayer öffnen">♪</button></div><div class="momente-meta"></div><div class="momente-help">Links / rechts: wechseln · Leertaste: Pause · Escape: schließen</div></div>';
    // Bild und Text bilden gemeinsam den Lesebereich; der Text verdeckt keine Medien.
    const content=el('div','momente-content');
    const shell=dialog.querySelector('.momente-shell'),initialStage=dialog.querySelector('.momente-stage');
    shell.insertBefore(content,initialStage);content.append(initialStage,dialog.querySelector('.momente-caption'));
    // Ein in der Galerie geöffneter Player wandert eingeklappt in den Viewer.
    const galleryToggle=galleryActive()&&galleryBar.querySelector('[data-music="toggle"]');
    if(galleryToggle){galleryToggle.setAttribute('aria-expanded','false');galleryToggle.title='Musikplayer öffnen';galleryToggle.setAttribute('aria-label',galleryToggle.title);}
    mountMusic();dialog.querySelector('#momente-controls').append(musicPanel);
    dialog.querySelector('#music-toggle').onclick=()=>setMusicOpen(!musicOpenIn(musicHost()));musicUI();
    document.body.append(dialog);previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.addEventListener('keydown',e=>{if(e.key==='Escape'&&!musicPanel.hidden){e.preventDefault();e.stopPropagation();setMusicOpen(false);return;}if(e.target.closest('input,select,summary,#momente-music'))return;if(e.key==='ArrowRight'){e.preventDefault();step(1);}if(e.key==='ArrowLeft'){e.preventDefault();step(-1);}if(e.code==='Space'&&!e.target.closest('button,a')){e.preventDefault();toggle();}});
    dialog.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{const a=b.dataset.action;if(a==='close')close();else if(a==='pause')toggle();else if(a==='sound'){muted=!muted;if(media&&media.tagName==='VIDEO'){if(!muted){videoClaim=!paused;syncMusic();}media.muted=muted;}syncMusic();buttons();}else step(a==='next'?1:-1);});
    const stage=dialog.querySelector('.momente-stage');let touch;
    stage.addEventListener('touchstart',e=>{touch={x:e.changedTouches[0].clientX,y:e.changedTouches[0].clientY};},{passive:true});
    stage.addEventListener('touchend',e=>{if(!touch)return;const dx=e.changedTouches[0].clientX-touch.x,dy=e.changedTouches[0].clientY-touch.y;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)){e.preventDefault();step(dx<0?1:-1);}touch=null;},{passive:false});
    stage.onclick=e=>{if(e.target.closest('button,a,.momente-caption'))return;step(e.clientX<stage.getBoundingClientRect().left+stage.clientWidth/2?-1:1);};
    dialog.showModal();show();dialog.querySelector('[data-action="close"]').focus();
  }
  function buttons(){
    if(!dialog)return;
    const video=media&&media.tagName==='VIDEO',p=dialog.querySelector('[data-action="pause"]');
    p.textContent=paused?'▶':'Ⅱ';p.setAttribute('aria-pressed',String(paused));
    p.title=(video?'Video':'Statusfolge')+(paused?' fortsetzen':' pausieren');p.setAttribute('aria-label',p.title);
    const s=dialog.querySelector('[data-action="sound"]');
    if(!video&&document.activeElement===s)p.focus();
    s.hidden=!video;s.disabled=!video;
    s.textContent=muted?'🔇':'🔊';s.title=muted?'Videoton einschalten':'Videoton ausschalten';s.setAttribute('aria-label',s.title);s.setAttribute('aria-pressed',String(!muted));
    // Native Video-Steuerung bleibt aus: Pause und Ton gibt es genau einmal in dieser Leiste.
  }
  function stopMedia(){cancelAnimationFrame(frame);videoClaim=false;if(media){if(media.tagName==='VIDEO'){media.onpause=media.onplay=media.onended=media.onplaying=media.onwaiting=null;media.pause();media.removeAttribute('src');media.load();}media.remove();media=null;}}
  // Schließen beendet die Musik nicht mehr: Die Galerie hat eigene Knöpfe zum Pausieren.
  function close(){if(!dialog)return;generation++;stopMedia();musicPanel.remove();dialog.close();dialog.remove();dialog=null;syncMusic();document.body.style.overflow=previousOverflow;if(opener&&opener.isConnected)opener.focus();}
  function setCaption(element,text,externalUrl,externalLabel){
    element.replaceChildren();
    String(text).split(/(🇯🇵)/u).forEach(teil=>{
      if(teil==='🇯🇵'){
        const flagge=el('span','momente-flag momente-flag-jp',teil);
        flagge.setAttribute('role','img');flagge.setAttribute('aria-label','Flagge Japans');element.append(flagge);
      }else if(teil)element.append(document.createTextNode(teil));
    });
    if(externalUrl){
      const link=el('a','momente-external-link',externalLabel||'Externen Link öffnen');
      link.href=externalUrl;link.target='_blank';link.rel='noopener noreferrer';element.append(link);
    }
  }
  function show(){
    stopMedia();const token=++generation;elapsed=0;last=0;ready=false;
    const s=folge[statusIndex],i=item(),stage=dialog.querySelector('.momente-stage');
    stage.querySelectorAll('.momente-message').forEach(n=>n.remove());
    const progress=dialog.querySelector('.momente-progress');progress.replaceChildren();s.items.forEach((_,n)=>{const segment=el('div','momente-segment');segment.append(el('span'));if(n<itemIndex)segment.firstChild.style.width='100%';progress.append(segment);});
    const heading=dialog.querySelector('.momente-heading');heading.replaceChildren(el('span','',s.title),el('small','',(s.demo?'DEMO · ':'')+(s.zeitText||date(s.publishedAt))+' · '+(itemIndex+1)+' / '+s.items.length));
    const caption=dialog.querySelector('.momente-caption');setCaption(caption,i.text||'',i.externalOnly?null:i.externalUrl,i.externalLabel);caption.scrollTop=0;
    dialog.classList.toggle('momente-ohne-text',!caption.textContent.trim());
    dialog.querySelector('.momente-meta').textContent=[i.location,i.date?date(i.date):null,i.textIncomplete?'Text in der Bildschirmaufnahme abgeschnitten':null].filter(Boolean).join(' · ');
    if(i.externalOnly){
      media=el('a','momente-link-preview');media.href=i.externalUrl;media.target='_blank';media.rel='noopener noreferrer';media.setAttribute('aria-label',i.externalLabel||'Externen Link öffnen');
      // Vorschau nach Ziel: YouTube rot mit ▶, GitHub dunkel mit </>, sonst neutral mit ↗ – der Host kommt aus der Adresse.
      let host='';try{host=new URL(i.externalUrl).hostname.replace(/^www\./,'');}catch{}
      const art=/(^|\.)(youtube\.com|youtu\.be)$/.test(host)?'youtube':/(^|\.)github\.com$/.test(host)?'github':'sonst';
      media.classList.add('momente-link-'+art);
      media.append(el('span','momente-link-preview-icon',art==='youtube'?'▶':art==='github'?'</>':'↗'),el('strong','',i.externalLabel||'Externen Link öffnen'),el('small','',art==='youtube'?'youtube.com':host));
      ready=true;stage.prepend(media);syncMusic();buttons();frame=requestAnimationFrame(tick);return;
    }
    media=el(i.type==='video'?'video':'img','momente-media');media.style.objectFit=i.fit==='cover'?'cover':'contain';media.style.objectPosition=i.objectPosition||'center';
    const fail=()=>{if(token!==generation)return;paused=true;videoClaim=false;ready=false;syncMusic();buttons();stage.append(el('div','momente-message','Medium nicht verfügbar. Mit dem Pfeil zum nächsten Element wechseln.'));};
    media.onerror=fail;
    if(i.type==='video'){
      media.setAttribute('aria-label',i.alt||'Statusvideo');
      media.playsInline=true;media.muted=muted;media.preload='metadata';
      media.onloadeddata=()=>{if(token!==generation)return;ready=true;if(!paused)playVideo(token);};
      media.onended=()=>{if(token!==generation)return;videoClaim=false;if(!paused)step(1);else syncMusic();};
      media.onplay=()=>{if(token===generation)syncMusic();};
      media.onpause=()=>{if(token===generation){videoClaim=false;syncMusic();}};
      media.onvolumechange=()=>{if(token===generation)syncMusic();};
      media.onwaiting=()=>{ready=false;};media.onplaying=()=>{ready=true;};
    }else{media.alt=i.alt||'Statusbild';media.onload=()=>{if(token===generation){ready=true;last=0;}};}
    videoClaim=i.type==='video'&&!muted&&!paused;syncMusic();
    media.src=i.src;stage.prepend(media);buttons();frame=requestAnimationFrame(tick);
  }
  function playVideo(token){videoClaim=!muted;syncMusic();const result=media.play();if(result)result.catch(()=>{if(token===generation){paused=true;videoClaim=false;syncMusic();buttons();}});}
  function toggle(){if(!dialog)return;paused=!paused;last=0;if(media.tagName==='VIDEO'){if(paused){videoClaim=false;media.pause();}else playVideo(generation);}syncMusic();buttons();}
  function tick(now){
    if(!dialog)return;const dt=last?now-last:0;last=now;
    if(!paused&&ready){let fraction;if(item().type==='image'){elapsed+=dt;fraction=elapsed/((item().duration||6)*1000);}else fraction=Number.isFinite(media.duration)&&media.duration>0?media.currentTime/media.duration:0;
      dialog.querySelectorAll('.momente-segment span')[itemIndex].style.width=Math.min(100,fraction*100)+'%';if(item().type==='image'&&fraction>=1){step(1);return;}}
    frame=requestAnimationFrame(tick);
  }
  function step(direction){itemIndex+=direction;if(itemIndex<0){if(statusIndex===0){itemIndex=0;show();return;}statusIndex--;itemIndex=folge[statusIndex].items.length-1;}else if(itemIndex>=folge[statusIndex].items.length){statusIndex++;if(statusIndex>=folge.length){close();return;}itemIndex=0;}show();}
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog&&!paused)toggle();syncMusic();});
  window.addEventListener('hashchange',()=>{if(location.hash.split('/')[0]!=='#nature'){musicWanted=false;close();disableMusic();}});
  window.addEventListener('pagehide',()=>{musicWanted=false;close();disableMusic();});
  window.stopMomente=()=>{musicWanted=false;close();disableMusic();};
  // ── Reisekarte (seit 23.12.2026, überarbeitet 26.12.2026) ─────────────────
  // Daten: archive.karten[] (Ortsname + Koordinate der Sehenswürdigkeit, Reihenfolge = erster Besuch)
  // und je Folie das Feld "ort". Keine Aufnahmezeiten, keine Kamera-GPS-Werte, keine Dateinamen.
  // Leaflet und die OSM-Kacheln werden erst beim Umschalten auf „Karte“ geladen.
  // Vorschaubilder (240 px, ~10 KB) liegen unter assets/momente/vorschau/ und werden aus dem Pfad
  // der Folie abgeleitet (vorschauVon); fehlt eines, wird das Original bzw. ein Videostandbild genommen.
  // Bedienung auf Touchgeräten: ein Finger scrollt die Seite, zwei Finger verschieben und zoomen die Karte.
  let karte=null,karteEbene=null,karteReise=null,karteOrt=null,karteReiseAktiv=null,pinEbene=null,tour=null,ortFolien=new Map();
  const BUENDEL_PX=46;        // Fotopunkte, die näher als so viele Pixel liegen, werden zu einem Bündel
  const TOUR_MS=4200;         // Verweildauer je Ort beim Abspielen einer Reise
  const FLUG_S=1.1;           // Dauer der Kamerafahrt zu einem Ort (Sekunden)
  const grob=()=>window.matchMedia('(pointer:coarse)').matches;
  const ruhig=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const vorschauVon=src=>src.replace(/^assets\/momente\//,'assets/momente/vorschau/').replace(/\.[a-z0-9]+$/i,'.webp');
  function karteEinrichten(){
    tourStoppen();
    const schalter=document.getElementById('momente-ansicht'),bereich=document.getElementById('momente-karte');
    if(!schalter||!bereich)return;
    if(karte&&!karte.getContainer().isConnected){karte.remove();karte=null;karteEbene=null;pinEbene=null;}
    const reisen=archive.karten||[];
    schalter.hidden=!reisen.length;if(!reisen.length)return;
    // Folien je Ort einmal sammeln (die Punkte werden bei jedem Zoom neu gezeichnet).
    ortFolien=new Map();
    archive.statuses.forEach((s,statusNr)=>s.items.forEach((i,n)=>{if(!i.ort)return;
      const liste=ortFolien.get(i.ort)||[];let g=liste.find(x=>x.statusNr===statusNr);
      if(!g){g={status:s,statusNr,folien:[]};liste.push(g);}g.folien.push(n);ortFolien.set(i.ort,liste);}));
    const uebersicht=Boolean(archive.reiseuebersicht);
    // Voreinstellung: Übersicht „Alle Reisen“, sonst die neueste Reise.
    if(!(karteReise==='alle'&&uebersicht)&&!reisen.some(r=>r.id===karteReise))karteReise=uebersicht?'alle':reisen[reisen.length-1].id;
    karteOrt=null;
    schalter.querySelectorAll('[data-ansicht]').forEach(b=>b.onclick=()=>ansichtWechseln(b.dataset.ansicht));
    const wahl=document.getElementById('momente-reisen');wahl.replaceChildren();
    if(uebersicht){const b=el('button','','🌍 Alle Reisen');b.type='button';b.dataset.reise='alle';b.onclick=()=>reiseOeffnen('alle');wahl.append(b);}
    [...reisen].reverse().forEach(r=>{const b=el('button','',r.titel);b.type='button';b.dataset.reise=r.id;b.onclick=()=>reiseOeffnen(r.id);wahl.append(b);});
    ansichtWechseln('status');
  }
  function ansichtWechseln(ansicht){
    const istKarte=ansicht==='karte';tourStoppen();
    document.querySelectorAll('#momente-ansicht [data-ansicht]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ansicht===ansicht)));
    document.getElementById('momente-grid').hidden=istKarte;
    document.getElementById('momente-state').hidden=istKarte;
    document.getElementById('momente-karte').hidden=!istKarte;
    if(istKarte)karteZeichnen(true);
  }
  // Alle Folien eines Ortes, nach Status gruppiert (neuester zuerst).
  const folienAm=ortId=>[...(ortFolien.get(ortId)||[])].reverse();
  const bilderAm=ortId=>(ortFolien.get(ortId)||[]).reduce((n,g)=>n+g.folien.length,0);
  // Titelbild eines Ortes: erste Folie des ältesten Status.
  function titelbild(ortId){const g=(ortFolien.get(ortId)||[])[0];return g?g.status.items[g.folien[0]]:null;}
  // Vorschaubild als <img>; Rückfall: Original (Bild) oder Standbild ins Canvas (Video).
  function vorschauBild(item){
    const img=el('img');img.alt='';img.loading='lazy';img.decoding='async';img.src=vorschauVon(item.src);
    img.onerror=()=>{img.onerror=null;
      if(item.type!=='video'){img.src=item.src;return;}
      const c=el('canvas');c.width=160;c.height=160;c.setAttribute('aria-hidden','true');img.replaceWith(c);standbildAnfordern(c,item.src);};
    return img;
  }
  const nichtUnterkunft=reise=>reise.orte.filter(o=>!o.unterkunft);
  function nummernVon(reise){const n={};nichtUnterkunft(reise).forEach((o,k)=>{n[o.id]=k+1;});return n;}
  function karteZeichnen(neuAusrichten,animieren=neuAusrichten){
    const flaeche=document.getElementById('momente-karte-flaeche');if(!flaeche)return;
    const alle=karteReise==='alle'&&archive.reiseuebersicht;
    const reise=(archive.karten||[]).find(r=>r.id===karteReise);if(!reise&&!alle)return;
    document.querySelectorAll('#momente-reisen [data-reise]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.reise===karteReise)));
    if(alle)uebersichtPanel();else panelZeichnen(reise);
    if(typeof L==='undefined'){
      if(typeof window.ladeKartenRessourcen!=='function'){flaeche.textContent='Kartenbibliothek nicht verfügbar.';return;}
      flaeche.textContent='Karte wird geladen …';
      window.ladeKartenRessourcen().then(()=>{if(flaeche.isConnected){flaeche.textContent='';karteZeichnen(true);}})
        .catch(()=>{flaeche.textContent='Die Karte konnte nicht geladen werden.';});
      return;
    }
    if(!karte)karteAnlegen(flaeche);
    // Übersicht: auf schmalen Bildschirmen niedrigere Karte (Welt ist breiter als hoch), siehe css/momente.css.
    document.getElementById('momente-karte').classList.toggle('ist-uebersicht',Boolean(alle));
    karte.invalidateSize();
    if(karteEbene)karteEbene.remove();
    if(alle){kartenHoehe(null);karte.invalidateSize();uebersichtZeichnen(neuAusrichten,animieren);return;}
    const punkte=reise.orte.map(o=>[o.lat,o.lon]);
    karteReiseAktiv=reise;
    // Erst den Ausschnitt setzen, dann zeichnen: Linie und Bündelung rechnen in Bildschirmpixeln.
    if(neuAusrichten||!karte._loaded){kartenHoehe(L.latLngBounds(punkte));karte.invalidateSize();karte.fitBounds(L.latLngBounds(punkte),{...reiseRand(),animate:false});}
    karteEbene=L.layerGroup().addTo(karte);
    // Durchgezogen mit weißem Rand: OSM zeichnet Fährlinien selbst blau gestrichelt, das wäre verwechselbar.
    const linien=[L.polyline(punkte,{className:'momente-route-rand',weight:5,interactive:false}),L.polyline(punkte,{className:'momente-route',weight:2.5,interactive:false})];
    linien.forEach(l=>l.addTo(karteEbene));
    if(animieren&&!ruhig()){linien.forEach(linieEinzeichnen);flaeche.classList.add('momente-karte-neu');setTimeout(()=>flaeche.classList.remove('momente-karte-neu'),1800);}
    pinsZeichnen();
  }
  function karteAnlegen(flaeche){
    // Touch: kein Ziehen mit einem Finger, damit die Seite scrollt; Zwei-Finger-Geste verschiebt und zoomt.
    karte=L.map(flaeche,{scrollWheelZoom:false,zoomSnap:.5,dragging:!grob()});
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,updateWhenIdle:true,
      attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende'}).addTo(karte);
    // Mausrad erst nach einem Klick in die Karte, damit die Seite beim Scrollen nicht hängen bleibt.
    karte.on('click',()=>karte.scrollWheelZoom.enable());
    karte.on('mouseout',()=>karte.scrollWheelZoom.disable());
    // Bündelung hängt vom Maßstab ab und wird nach jedem Zoom neu berechnet.
    karte.on('zoomend',pinsZeichnen);
    // Kurzer Hinweis über der Karte, wenn eine Geste nicht die Karte bewegt.
    const hinweis=el('div','momente-karte-hinweis');hinweis.setAttribute('aria-hidden','true');flaeche.append(hinweis);let uhr=0;
    const zeigen=text=>{hinweis.textContent=text;hinweis.classList.add('sichtbar');clearTimeout(uhr);uhr=setTimeout(()=>hinweis.classList.remove('sichtbar'),1500);};
    flaeche.addEventListener('touchmove',e=>{if(e.touches.length===1&&!karte.dragging.enabled())zeigen('Karte mit zwei Fingern verschieben');},{passive:true});
    flaeche.addEventListener('wheel',()=>{if(!karte.scrollWheelZoom.enabled())zeigen('Zum Zoomen erst in die Karte klicken');},{passive:true});
    // Jede eigene Bewegung der Karte hält eine laufende Reise an.
    ['pointerdown','wheel'].forEach(t=>flaeche.addEventListener(t,()=>tourStoppen(),{passive:true}));
  }
  // Linie wie mit dem Stift einzeichnen (nur beim Öffnen einer Reise).
  function linieEinzeichnen(linie){
    const p=linie.getElement&&linie.getElement();if(!p||!p.getTotalLength)return;
    const len=p.getTotalLength();if(!len)return;
    p.style.strokeDasharray=len;p.style.strokeDashoffset=len;p.getBoundingClientRect();
    p.style.transition='stroke-dashoffset 1.5s ease-in-out';p.style.strokeDashoffset='0';
    setTimeout(()=>{p.style.transition='';p.style.strokeDasharray='';p.style.strokeDashoffset='';},1600);
  }
  // ── Übersicht „Alle Reisen“ ──
  // Fluglinien starten bei „Deutschland“ (geografische Mitte), nie an einem Flughafen.
  // Frühere Reisen: nur Ort und Jahr, ohne Bilder; Fluglinie nur bei "flug": true (sonst Zug/Auto).
  function reiseMitte(r){const o=nichtUnterkunft(r);return [o.reduce((s,x)=>s+x.lat,0)/o.length,o.reduce((s,x)=>s+x.lon,0)/o.length];}
  // Flacher Bogen (quadratische Bézierkurve), nach Norden gewölbt; Rückgabe: Stützpunkte.
  function bogen(a,b){
    const dx=b[1]-a[1],dy=b[0]-a[0],len=Math.hypot(dx,dy)||1;let nx=-dy/len,ny=dx/len;if(ny<0){nx=-nx;ny=-ny;}
    const c=[(a[0]+b[0])/2+ny*len*.18,(a[1]+b[1])/2+nx*len*.18],pts=[];
    for(let i=0;i<=32;i++){const s=i/32,u=1-s;pts.push([u*u*a[0]+2*u*s*c[0]+s*s*b[0],u*u*a[1]+2*u*s*c[1]+s*s*b[1]]);}
    return pts;
  }
  function beschriftung(cls,text){return L.divIcon({className:'momente-etikett '+cls,html:'<span>'+escapeText(text)+'</span>',iconSize:[0,0]});}
  function escapeText(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  // Reise öffnen; mit Kamerafahrt, wenn die Karte schon steht.
  function reiseOeffnen(id){
    tourStoppen();
    const reise=(archive.karten||[]).find(r=>r.id===id);
    if(!karte||!karte._loaded||ruhig()||(id==='alle'&&!archive.reiseuebersicht)||(id!=='alle'&&!reise)){karteReise=id;karteOrt=null;karteZeichnen(true);return;}
    karteReise=id;karteOrt=null;
    if(karteEbene){karteEbene.remove();karteEbene=null;}if(pinEbene){pinEbene.remove();pinEbene=null;}karteReiseAktiv=null;
    const ziel=id==='alle'?uebersichtsGrenzen():L.latLngBounds(reise.orte.map(o=>[o.lat,o.lon]));
    document.getElementById('momente-karte').classList.toggle('ist-uebersicht',id==='alle');kartenHoehe(id==='alle'?null:ziel);karte.invalidateSize();
    const opt=id==='alle'?uebersichtsRand():reiseRand();
    if(id==='alle')uebersichtPanel();else panelZeichnen(reise);
    document.querySelectorAll('#momente-reisen [data-reise]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.reise===id)));
    karte.once('moveend',()=>{if(karteReise===id)karteZeichnen(false,true);});
    karte.flyToBounds(ziel,{...opt,duration:1.4});
  }
  function uebersichtsGrenzen(){
    const u=archive.reiseuebersicht;
    return L.latLngBounds([[u.start.lat,u.start.lon],...(archive.karten||[]).map(reiseMitte),...(u.frueher||[]).map(f=>[f.lat,f.lon])]);
  }
  // Rand um eine Reise: seitlich Platz für die breiten Bündel („13 Orte“), oben für den aktiven Fotopunkt.
  const reiseRand=()=>({paddingTopLeft:[58,46],paddingBottomRight:[58,30],maxZoom:14});
  // Telefon: Kartenhöhe nach dem Seitenverhältnis der Reise (Japan ist breit, La Palma hoch), damit kein
  // halber Bildschirm leeres Meer zeigt und die Bildleiste sofort sichtbar ist. Grenzen: 260 px bis 46 % der Höhe.
  function kartenHoehe(grenzen){
    const bereich=document.getElementById('momente-karte');if(!bereich)return;
    if(!grenzen||!window.matchMedia('(max-width:900px)').matches){bereich.style.removeProperty('--karte-h');return;}
    const a=L.CRS.EPSG3857.latLngToPoint(grenzen.getNorthWest(),10),b=L.CRS.EPSG3857.latLngToPoint(grenzen.getSouthEast(),10);
    const breite=document.getElementById('momente-karte-flaeche').clientWidth||bereich.clientWidth,verh=Math.abs(b.y-a.y)/Math.max(1,Math.abs(b.x-a.x));
    bereich.style.setProperty('--karte-h',Math.round(Math.min(innerHeight*.46,Math.max(260,(breite-116)*verh+76)))+'px');
  }
  // Seitlicher Rand für die Reise-Etiketten; auf schmalen Bildschirmen kleiner, sonst schrumpft die Welt.
  function uebersichtsRand(){const rand=Math.min(80,Math.round(karte.getSize().x*.08));return {paddingTopLeft:[rand,40],paddingBottomRight:[rand,20],maxZoom:5};}
  // ── Anreise früherer Reisen: Flug, Zug, Auto, Taxi ──
  // Symbole als eigenes SVG in Akzentfarbe (Emoji wären bunt und je System verschieden); Flug wie bei Japan als ✈︎.
  const ANREISE_SVG={
    zug:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="2.5" width="14" height="14.5" rx="3.5" fill="currentColor"/><rect x="7.5" y="5.5" width="9" height="4.5" rx="1" fill="#fff"/><circle cx="9" cy="13.5" r="1.4" fill="#fff"/><circle cx="15" cy="13.5" r="1.4" fill="#fff"/><path d="M8.5 17.5 6 21.5M15.5 17.5 18 21.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    auto:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 11.5 7.5 6h9l2 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><rect x="2.5" y="11" width="19" height="6.5" rx="2.2" fill="currentColor"/><circle cx="7.5" cy="17.5" r="2.3" fill="currentColor" stroke="#fff" stroke-width="1.2"/><circle cx="16.5" cy="17.5" r="2.3" fill="currentColor" stroke="#fff" stroke-width="1.2"/></svg>',
    bus:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="14.5" rx="2.5" fill="currentColor"/><rect x="5" y="5.5" width="14" height="5" rx=".8" fill="#fff"/><circle cx="7.5" cy="14" r="1.3" fill="#fff"/><circle cx="16.5" cy="14" r="1.3" fill="#fff"/><path d="M6.5 17.5v3M17.5 17.5v3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    taxi:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="3" rx=".8" fill="currentColor"/><path d="M5.5 12.5 7.5 7h9l2 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><rect x="2.5" y="12" width="19" height="6" rx="2.2" fill="currentColor"/><circle cx="7.5" cy="18.2" r="2.1" fill="currentColor" stroke="#fff" stroke-width="1.2"/><circle cx="16.5" cy="18.2" r="2.1" fill="currentColor" stroke="#fff" stroke-width="1.2"/></svg>'
  };
  const ANREISE_NAME={flug:'Flug',zug:'Zug',auto:'Auto',taxi:'Taxi',bus:'Reisebus'};
  const ANREISE_SCHLUESSEL={reisebus:'bus'};   // Schreibweise in den Daten -> Symbol
  // "Zug + Taxi" -> ['zug','taxi']; unbekannte Angaben fallen weg.
  function anreiseArten(texte,flug){
    const arten=[];texte.forEach(t=>t.split('+').forEach(x=>{const t=x.trim().toLowerCase(),k=ANREISE_SCHLUESSEL[t]||t;if(ANREISE_NAME[k]&&!arten.includes(k))arten.push(k);}));
    if(flug&&!arten.includes('flug'))arten.unshift('flug');return arten;
  }
  function anreiseSymbol(art,winkel){
    return art==='flug'?'<span style="transform:rotate('+(winkel||0).toFixed(0)+'deg)">✈\uFE0E</span>':'<span class="momente-anreise-svg">'+ANREISE_SVG[art]+'</span>';
  }
  // Symbol nur zeigen, wenn die Linie auf dem Bildschirm mindestens 70 px lang ist –
  // in der Weltansicht lägen die Deutschland-Symbole sonst übereinander.
  let fruehSymbole=[];
  function symboleAnpassen(){
    if(!karte)return;
    fruehSymbole.forEach(({m,a,b})=>{const e=m.getElement();if(!e)return;
      e.classList.toggle('ist-versteckt',karte.latLngToLayerPoint(a).distanceTo(karte.latLngToLayerPoint(b))<70);});
  }
  function uebersichtZeichnen(neuAusrichten,animieren){
    karteReiseAktiv=null;if(pinEbene){pinEbene.remove();pinEbene=null;}
    const u=archive.reiseuebersicht,reisen=archive.karten||[],start=[u.start.lat,u.start.lon],frueher=u.frueher||[];
    if(neuAusrichten||!karte._loaded)karte.fitBounds(uebersichtsGrenzen(),{...uebersichtsRand(),animate:false});
    karteEbene=L.layerGroup().addTo(karte);
    // Gleicher Ort, mehrere Jahre (Australien 2015 und 2016): ein Punkt, eine Linie, Jahre im Tooltip.
    const punkte=new Map();
    frueher.forEach(f=>{const k=f.lat+','+f.lon,p=punkte.get(k)||{f,jahre:[],flug:false,anreise:new Set()};p.jahre.push(f.jahr);p.flug=p.flug||f.flug===true;
      if(typeof f.anreise==='string'&&f.anreise)p.anreise.add(f.anreise);punkte.set(k,p);});
    fruehSymbole=[];
    punkte.forEach(({f,jahre,flug,anreise},schluessel)=>{
      // Anreise als dünne gestrichelte Linie ab „Deutschland“ mit Symbol in der Bogenmitte (seit 29.12.2026).
      // Leiser als die Reisen mit Bildern; das Symbol erscheint erst, wenn die Linie lang genug ist (symboleAnpassen).
      const arten=anreiseArten([...anreise],flug);
      if(arten.length){
        const pts=bogen(start,[f.lat,f.lon]),boden=!arten.includes('flug');
        L.polyline(pts,{className:'momente-flug momente-flug-frueher'+(boden?' momente-weg-boden':''),weight:boden?2:1.5,dashArray:boden?'4 6':'3 6',interactive:false}).addTo(karteEbene);
        const a=karte.latLngToLayerPoint(pts[15]),b=karte.latLngToLayerPoint(pts[17]),w=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
        const m=L.marker(pts[16],{icon:L.divIcon({className:'momente-flugzeug momente-anreise-symbol',html:arten.map(x=>anreiseSymbol(x,w)).join(''),iconSize:[22*arten.length,22]}),interactive:false,keyboard:false}).addTo(karteEbene);
        fruehSymbole.push({m,a:start,b:[f.lat,f.lon]});
      }
      L.circleMarker([f.lat,f.lon],{radius:6,weight:2,className:'momente-frueher'}).bindTooltip(escapeText(f.name+' · '+jahre.sort().join(', ')),{direction:'top',offset:[0,-6]})
        .on('click',e=>{e.target.openTooltip();fruehZeigen(schluessel);}).addTo(karteEbene);
    });
    karte.off('zoomend',symboleAnpassen).on('zoomend',symboleAnpassen);symboleAnpassen();
    reisen.forEach(r=>{
      const ziel=reiseMitte(r),pts=bogen(start,ziel);
      const linie=L.polyline(pts,{className:'momente-flug',weight:2,dashArray:'6 8',interactive:false}).addTo(karteEbene);
      // Flugzeug in Bogenmitte, in Flugrichtung gedreht (Bildschirmwinkel aus Nachbarpunkten).
      const winkel=k=>{const a=karte.latLngToLayerPoint(pts[Math.max(0,k-1)]),b=karte.latLngToLayerPoint(pts[Math.min(32,k+1)]);return Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;};
      const flugzeug=L.marker(pts[16],{icon:L.divIcon({className:'momente-flugzeug',html:'<span style="transform:rotate('+winkel(16).toFixed(0)+'deg)">✈\uFE0E</span>',iconSize:[22,22]}),interactive:false,keyboard:false}).addTo(karteEbene);
      if(animieren&&!ruhig())flugAnimieren(linie,flugzeug,pts,winkel);
      const m=L.marker(ziel,{icon:beschriftung('momente-etikett-reise',r.titel),title:r.titel+' – Karte öffnen',alt:r.titel,zIndexOffset:500,riseOnHover:true});
      m.on('click',()=>reiseOeffnen(r.id));m.addTo(karteEbene);
    });
    L.marker(start,{icon:beschriftung('momente-etikett-start',u.start.name),interactive:false,keyboard:false}).addTo(karteEbene);
  }
  // Flug einblenden: Das Flugzeug fliegt bis zur Bogenmitte, die Linie wächst bis zum Ziel.
  function flugAnimieren(linie,flugzeug,pts,winkel){
    const dauer=1600,t0=performance.now(),span=()=>flugzeug.getElement()&&flugzeug.getElement().firstChild;
    const schritt=jetzt=>{
      if(!linie._map)return;
      const t=Math.min(1,(jetzt-t0)/dauer),e=1-Math.pow(1-t,3),k=Math.max(1,Math.round(32*e)),f=Math.min(16,k);
      linie.setLatLngs(pts.slice(0,k+1));flugzeug.setLatLng(pts[f]);const s=span();if(s)s.style.transform='rotate('+winkel(f).toFixed(0)+'deg)';
      if(t<1)requestAnimationFrame(schritt);
    };
    linie.setLatLngs(pts.slice(0,2));flugzeug.setLatLng(pts[0]);requestAnimationFrame(schritt);
  }
  function uebersichtPanel(){
    const panel=document.getElementById('momente-karte-panel'),u=archive.reiseuebersicht;panel.replaceChildren();panel.classList.remove('ist-ort');
    panel.append(el('h3','','Alle Reisen'),el('p','momente-karte-tipp','Reise antippen – hier oder auf der Karte –, um ihre Orte und Bilder zu sehen. Gestrichelt: Anreise ab Deutschland – Flug, Zug, Bus oder Auto; die Symbole erscheinen beim Hineinzoomen.'));
    const liste=el('ul','momente-karte-reiseliste');
    [...(archive.karten||[])].reverse().forEach(r=>{
      const li=el('li'),b=el('button','momente-karte-reise');b.type='button';
      const orte=nichtUnterkunft(r),bilder=orte.reduce((n,o)=>n+bilderAm(o.id),0);
      // Collage aus drei Orten (Anfang, Mitte, Ende der Reise).
      const collage=el('span','momente-karte-collage');collage.setAttribute('aria-hidden','true');
      [...new Set([0,Math.floor(orte.length/2),orte.length-1])].forEach(k=>{const t=titelbild(orte[k].id);if(t)collage.append(vorschauBild(t));});
      const text=el('span','momente-karte-reise-text');text.append(el('strong','',r.titel),el('small','',orte.length+' Orte · '+bilder+' Bilder'));
      b.append(collage,text);b.onclick=()=>reiseOeffnen(r.id);li.append(b);liste.append(li);
    });
    panel.append(liste);
    const frueher=[...(u.frueher||[])].sort((a,b)=>b.jahr-a.jahr||a.name.localeCompare(b.name,'de'));
    if(!frueher.length)return;
    panel.append(el('h4','','Frühere Reisen'),el('p','momente-karte-tipp','Ort, Jahr und Anreise, dazu einige ausgewählte Bilder.'));
    const fl=el('ul','momente-karte-liste momente-karte-frueherliste');
    frueher.forEach(f=>{
      const li=el('li'),b=el('button');b.type='button';b.dataset.frueh=f.id;
      if(f.bilder){const d=el('span','momente-karte-frueher-daumen');d.append(vorschauBild({type:'image',src:f.bilder[0].src}));b.append(d);}
      else b.append(el('span','momente-karte-nr momente-karte-frueher-nr',''));
      b.append(el('span','',f.name));
      const jahr=el('small','momente-karte-frueher-jahr',String(f.jahr)),text=anreiseText(f);
      if(text){const s=el('span','momente-anreise-liste');s.innerHTML=anreiseArten(anreiseListe(f),f.flug===true).map(x=>anreiseSymbol(x,0)).join('');
        s.title=text;s.setAttribute('role','img');s.setAttribute('aria-label','Anreise: '+text);jahr.prepend(s);}
      b.append(jahr);
      b.onclick=()=>{fruehFliegen(f);fruehZeigen(fruehSchluessel(f),true);};
      li.append(b);fl.append(li);
    });
    panel.append(fl);
  }
  // ── Frühere Reisen mit Bildern (seit 29.12.2026) ─────────────────────────
  // Wenige ausgewählte Bilder je Reise (assets/momente/frueher/), ohne Statusmeldung und ohne Ortsangaben
  // je Bild. Gleicher Punkt, mehrere Jahre (Australien): eine Ansicht mit beiden Reisen.
  const fruehSchluessel=f=>f.lat+','+f.lon;
  const anreiseListe=f=>typeof f.anreise==='string'?[f.anreise]:[];
  const anreiseText=f=>anreiseArten(anreiseListe(f),f.flug===true).map(x=>ANREISE_NAME[x]).join(' + ');
  function fruehFliegen(f){
    if(!karte)return;const z=f.land?4:f.region?7:10;   // Land / Region (Ort unbekannt) / Ort
    const tip=()=>karteEbene&&karteEbene.eachLayer(l=>{if(l.getTooltip&&l.getTooltip()&&l.getLatLng&&l.getLatLng().equals([f.lat,f.lon]))l.openTooltip();});
    if(ruhig()){karte.setView([f.lat,f.lon],z);tip();}else{karte.once('moveend',tip);karte.flyTo([f.lat,f.lon],z,{duration:FLUG_S+.3});}
  }
  // Bilderfolge für den Viewer: eine Pseudo-Statusmeldung, die nur im Viewer lebt (nicht in der Galerie).
  const fruehFolge=f=>({title:f.name,zeitText:String(f.jahr),items:f.bilder.map(b=>({type:'image',src:b.src,alt:b.alt,text:b.text||b.alt,fit:'contain',duration:6}))});
  function fruehZeigen(schluessel,fokus){
    const panel=document.getElementById('momente-karte-panel');
    const reisen=(archive.reiseuebersicht.frueher||[]).filter(f=>fruehSchluessel(f)===schluessel).sort((a,b)=>b.jahr-a.jahr);
    if(!panel||!reisen.length||karteReise!=='alle')return;
    tourStoppen();panel.replaceChildren();panel.classList.add('ist-ort');panel.onkeydown=null;
    const nav=el('div','momente-karte-nav'),zurueck=el('button','momente-karte-zurueck','← Alle Reisen');zurueck.type='button';
    zurueck.onclick=()=>{uebersichtPanel();const b=panel.querySelector('[data-frueh="'+reisen[0].id+'"]');if(b){b.focus({preventScroll:true});b.scrollIntoView({block:'nearest'});}};
    nav.append(zurueck);panel.append(nav);
    reisen.forEach(f=>{
      const titel=el('h3','momente-karte-ortstitel');titel.append(el('span','',f.name+' '+f.jahr));panel.append(titel);
      const text=anreiseText(f);if(text)panel.append(el('p','momente-karte-besuch momente-karte-anreise','Anreise: '+text));
      if(!f.bilder){panel.append(el('p','momente-karte-tipp','Keine Bilder ausgewählt.'));return;}
      const reihe=el('div','momente-karte-folien'),liste=[fruehFolge(f)];
      f.bilder.forEach((bild,n)=>{
        const b=el('button');b.type='button';b.setAttribute('aria-label',f.name+' '+f.jahr+', Bild '+(n+1)+' von '+f.bilder.length+': '+bild.alt);
        b.append(vorschauBild({type:'image',src:bild.src}));b.onclick=()=>open(0,b,n,liste);reihe.append(b);
      });
      panel.append(reihe);
    });
    if(fokus)zurueck.focus({preventScroll:true});
  }
  // Fotopunkte zeichnen: rundes Titelbild mit Nummer (Reihenfolge des ersten Besuchs).
  // Nahe beieinander liegende Orte werden gebündelt (Klick zoomt hinein).
  function pinsZeichnen(){
    if(!karte||!karteReiseAktiv)return;
    if(pinEbene)pinEbene.remove();
    pinEbene=L.layerGroup().addTo(karte);
    const nummern=nummernVon(karteReiseAktiv),buendel=[];
    // Unterkünfte werden nie gebündelt; sie liegen ohnehin unter den Ortspunkten (zIndexOffset).
    karteReiseAktiv.orte.forEach(o=>{
      const p=karte.latLngToLayerPoint([o.lat,o.lon]);
      const b=!o.unterkunft&&buendel.find(x=>!x.orte[0].unterkunft&&x.p.distanceTo(p)<BUENDEL_PX);
      if(b){b.orte.push(o);b.p=b.p.multiplyBy(b.orte.length-1).add(p).divideBy(b.orte.length);}else buendel.push({p,orte:[o]});
    });
    let lfd=0;
    buendel.forEach(b=>{
      const innen=el('span','momente-pin-innen');innen.style.setProperty('--i',String(lfd++));
      if(b.orte.length===1){
        const o=b.orte[0],nr=nummern[o.id];
        if(o.unterkunft){
          innen.textContent='🏠';
          const m=L.marker([o.lat,o.lon],{icon:L.divIcon({className:'momente-pin momente-pin-haus'+(o.id===karteOrt?' aktiv':''),html:innen,iconSize:[26,26]}),title:'Unterkunft',alt:'Unterkunft',zIndexOffset:-100});
          m.on('click',()=>ortWaehlen(o.id,false));m.addTo(pinEbene);return;
        }
        const t=titelbild(o.id);if(t)innen.append(vorschauBild(t));innen.append(el('b','',String(nr)));
        const icon=L.divIcon({className:'momente-pin momente-pin-foto'+(o.ungefaehr?' momente-pin-ungefaehr':'')+(o.id===karteOrt?' aktiv':''),html:innen,iconSize:[44,44]});
        const m=L.marker([o.lat,o.lon],{icon,title:nr+'. '+o.name+' – Bilder zeigen',alt:o.name,zIndexOffset:o.id===karteOrt?800:0,riseOnHover:true});
        m.on('click',()=>ortWaehlen(o.id,false));m.addTo(pinEbene);return;
      }
      const orte=b.orte.filter(o=>!o.unterkunft),aktiv=b.orte.some(o=>o.id===karteOrt);
      const fotos=el('span','momente-pin-stapel');fotos.setAttribute('aria-hidden','true');
      orte.slice(0,3).forEach(o=>{const t=titelbild(o.id);if(t)fotos.append(vorschauBild(t));});
      innen.append(fotos,el('span','momente-pin-zahl',(orte.length||b.orte.length)+' Orte'));
      const icon=L.divIcon({className:'momente-pin momente-pin-buendel'+(aktiv?' aktiv':''),html:innen,iconSize:[104,40]});
      const titel=(orte.length?orte.map(o=>nummern[o.id]+'. '+o.name).join(', '):'Unterkünfte')+' – heranzoomen';
      const m=L.marker(karte.layerPointToLatLng(b.p),{icon,title:titel,alt:titel,zIndexOffset:500});
      m.on('click',()=>{tourStoppen();const g=L.latLngBounds(b.orte.map(o=>[o.lat,o.lon])),opt={padding:[60,60],maxZoom:Math.max(karte.getZoom()+2,15)};
        if(ruhig())karte.fitBounds(g,opt);else karte.flyToBounds(g,{...opt,duration:FLUG_S});});
      m.addTo(pinEbene);
    });
  }
  // Ort wählen. zoomen: aus der Liste/Tour (Kamerafahrt auf den Ort), sonst nur nachführen.
  function ortWaehlen(ortId,zoomen=true,ausTour=false){
    if(!ausTour)tourStoppen();
    const reise=(archive.karten||[]).find(r=>r.id===karteReise),o=reise&&reise.orte.find(x=>x.id===ortId);if(!o)return;
    karteOrt=ortId;panelZeichnen(reise);
    if(karte&&karte._loaded){
      const ziel=[o.lat,o.lon],z=Math.max(karte.getZoom(),14);
      if(zoomen){if(ruhig())karte.setView(ziel,z);else karte.flyTo(ziel,z,{duration:FLUG_S});}
      else if(!karte.getBounds().pad(-.1).contains(ziel)){if(ruhig())karte.panTo(ziel,{animate:false});else karte.panTo(ziel);}
      pinsZeichnen();
    }
    if(ausTour)return;
    const panel=document.getElementById('momente-karte-panel');
    const fokus=panel.querySelector('.momente-karte-folien button')||panel.querySelector('button');if(fokus)fokus.focus({preventScroll:true});
    const kopf=panel.querySelector('.momente-karte-nav');
    if(kopf&&kopf.getBoundingClientRect().bottom>innerHeight-40)karteInsBild();
  }
  // Telefon: Das Panel liegt unter der Karte. So weit scrollen, dass die Karte oben anliegt (unter der festen
  // Kopfleiste) – dann sind Karte und erste Bilder zugleich zu sehen.
  function karteInsBild(){
    const flaeche=document.getElementById('momente-karte-flaeche');if(!flaeche||!window.matchMedia('(max-width:900px)').matches)return;
    const leiste=document.querySelector('body > nav'),oben=(leiste?leiste.getBoundingClientRect().bottom:0)+8;
    const d=flaeche.getBoundingClientRect().top-oben;if(Math.abs(d)>4)window.scrollTo({top:scrollY+d,behavior:ruhig()?'auto':'smooth'});
  }
  // ── Reise abspielen: Ort für Ort mit Kamerafahrt; jede eigene Eingabe hält an. ──
  function tourStarten(reise,ab=0){
    tourStoppen();const orte=nichtUnterkunft(reise);if(!orte.length)return;
    tour={reise:reise.id,n:ab,uhr:0};karteInsBild();
    const schritt=()=>{
      if(!tour)return;
      if(tour.n>=orte.length){tourStoppen();karteOrt=null;reiseOeffnen(reise.id);return;}
      ortWaehlen(orte[tour.n].id,true,true);tour.n++;tour.uhr=setTimeout(schritt,TOUR_MS);
    };
    schritt();
  }
  function tourStoppen(){
    if(!tour)return;clearTimeout(tour.uhr);tour=null;
    const panel=document.getElementById('momente-karte-panel');if(!panel)return;
    panel.querySelectorAll('.momente-karte-tourleiste').forEach(n=>n.remove());
    panel.querySelectorAll('.momente-karte-tour').forEach(b=>{b.textContent='▶ Reise abspielen';b.setAttribute('aria-pressed','false');});
  }
  // Video-Vorschaubilder ohne vorberechnetes Bild: je Video ein Standbild ins Canvas kopieren und das Video sofort freigeben.
  // Sonst hält Chrome pro Video eine Verbindung offen (max. 6 je Server) und weitere Vorschaubilder warten.
  const standbildWarte=[];let standbildAktiv=0;
  function standbildAnfordern(canvas,src){standbildWarte.push({canvas,src});setTimeout(standbildWeiter);}   // erst nach dem Einhängen ins Panel
  function standbildWeiter(){
    while(standbildAktiv<3&&standbildWarte.length){
      const {canvas,src}=standbildWarte.shift();if(!canvas.isConnected)continue;
      standbildAktiv++;const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';
      let fertig=false;
      const ende=()=>{if(fertig)return;fertig=true;clearTimeout(uhr);v.removeAttribute('src');v.load();standbildAktiv--;standbildWeiter();};
      const uhr=setTimeout(ende,15000);
      v.onseeked=()=>{try{const s=Math.min(v.videoWidth,v.videoHeight),c=canvas.getContext('2d');
        c.drawImage(v,(v.videoWidth-s)/2,(v.videoHeight-s)/2,s,s,0,0,canvas.width,canvas.height);}catch(e){}ende();};
      v.onloadedmetadata=()=>{v.currentTime=Math.min(.5,(v.duration||1)/2);};
      v.onerror=ende;v.src=src;
    }
  }
  // Besuchstage kompakt: „4. Sept.“ (kurz) bzw. „1. und 5. September“ (lang), Monate zusammengefasst.
  function tageText(tage,kurz){
    const mon=new Intl.DateTimeFormat('de-DE',{month:kurz?'short':'long',timeZone:'UTC'}),gruppen=[];
    tage.forEach(t=>{const d=new Date(t),m=mon.format(d),g=gruppen[gruppen.length-1];
      if(g&&g.m===m)g.t.push(d.getUTCDate()+'.');else gruppen.push({m,t:[d.getUTCDate()+'.']});});
    return gruppen.map(g=>(g.t.length>1?g.t.slice(0,-1).join(', ')+' und '+g.t[g.t.length-1]:g.t[0])+' '+g.m).join(' · ');
  }
  function panelZeichnen(reise){
    const panel=document.getElementById('momente-karte-panel');panel.replaceChildren();
    const o=karteOrt&&reise.orte.find(x=>x.id===karteOrt),nummern=nummernVon(reise),folge=nichtUnterkunft(reise);
    panel.classList.toggle('ist-ort',Boolean(o));
    panel.onkeydown=null;
    if(!o){
      // Ohne Auswahl: Orte in Reihenfolge – zugleich die Tastatur-Alternative zu den Punkten.
      // Auf dem Telefon als waagrechte Bildleiste direkt unter der Karte (css/momente.css).
      const kopf=el('div','momente-karte-kopf'),tb=el('button','momente-karte-tour',tour?'■ Anhalten':'▶ Reise abspielen');
      tb.type='button';tb.setAttribute('aria-pressed',String(Boolean(tour)));tb.onclick=()=>{if(tour)tourStoppen();else tourStarten(reise);};
      kopf.append(el('h3','',reise.titel),tb);
      const bilder=folge.reduce((n,x)=>n+bilderAm(x.id),0);
      panel.append(kopf,el('p','momente-karte-tipp',folge.length+' Orte · '+bilder+' Bilder, in der Reihenfolge des ersten Besuchs. Foto antippen – hier oder auf der Karte.'));
      const liste=el('ol','momente-karte-liste momente-karte-orte');
      reise.orte.forEach(x=>{
        const li=el('li',x.unterkunft?'ist-unterkunft':''),b=el('button');b.type='button';b.dataset.ort=x.id;
        if(x.unterkunft)b.append(el('span','momente-karte-nr momente-karte-haus','🏠'),el('span','momente-karte-name','Unterkunft'));
        else{
          const bild=el('span','momente-karte-daumen'),t=titelbild(x.id);if(t)bild.append(vorschauBild(t));bild.append(el('b','',String(nummern[x.id])));
          const anzahl=bilderAm(x.id);
          b.append(bild,el('span','momente-karte-name',x.name),el('small','',(x.tage?tageText(x.tage.slice(0,1),true)+' · ':'')+(anzahl===1?'1 Bild':anzahl+' Bilder')));
        }
        b.onclick=()=>ortWaehlen(x.id);li.append(b);liste.append(li);
      });
      panel.append(liste);return;
    }
    // Ortsansicht: Navigation (zurück, vorheriger/nächster Ort), dann die Bilder nach Status.
    const nav=el('div','momente-karte-nav'),zurueck=el('button','momente-karte-zurueck','← Alle Orte');zurueck.type='button';
    zurueck.onclick=()=>{const alt=karteOrt;tourStoppen();karteOrt=null;panelZeichnen(reise);pinsZeichnen();
      const b=panel.querySelector('[data-ort="'+alt+'"]');if(b){b.focus({preventScroll:true});b.scrollIntoView({block:'nearest',inline:'center'});}};
    nav.append(zurueck);
    const pos=folge.indexOf(o);
    const gehe=d=>{const z=folge[pos+d];if(z)ortWaehlen(z.id);};
    if(pos>=0){
      const schritt=el('span','momente-karte-schritt'),vor=el('button','','‹'),nach=el('button','','›');
      vor.type=nach.type='button';vor.setAttribute('aria-label','Vorheriger Ort');nach.setAttribute('aria-label','Nächster Ort');
      vor.disabled=pos===0;nach.disabled=pos===folge.length-1;vor.onclick=()=>gehe(-1);nach.onclick=()=>gehe(1);
      schritt.append(vor,el('span','',(pos+1)+' / '+folge.length),nach);nav.append(schritt);
      // Pfeiltasten im Panel blättern zwischen den Orten.
      panel.onkeydown=e=>{if(e.target.closest('input,select,textarea'))return;if(e.key==='ArrowLeft'&&pos>0){e.preventDefault();gehe(-1);}if(e.key==='ArrowRight'&&pos<folge.length-1){e.preventDefault();gehe(1);}};
    }
    panel.append(nav);
    if(tour&&tour.reise===reise.id){
      const leiste=el('div','momente-karte-tourleiste'),stopp=el('button','momente-karte-tour','■ Anhalten');stopp.type='button';stopp.setAttribute('aria-pressed','true');
      stopp.onclick=()=>tourStoppen();const balken=el('span','momente-karte-tourbalken');balken.style.setProperty('--dauer',TOUR_MS+'ms');
      leiste.append(stopp,balken);panel.append(leiste);
    }
    const titel=el('h3','momente-karte-ortstitel');
    if(o.unterkunft)titel.textContent='🏠 Unterkunft';else titel.append(el('span','momente-karte-nr',String(nummern[o.id])),el('span','',o.name));
    panel.append(titel);
    if(o.tage)panel.append(el('p','momente-karte-besuch','Dort am '+tageText(o.tage,false)));
    if(o.ungefaehr)panel.append(el('p','momente-karte-tipp','Lage ungefähr – der Punkt ist geschätzt.'));
    if(o.unterkunft)return;   // Unterkünfte: nur Überschrift, keine Bilder
    folienAm(o.id).forEach(g=>{
      const kopf=el('h4','',g.status.title.replace(/\s*·\s*\d{1,2}\.\s+\S+\s+\d{4}$/,''));kopf.append(el('small','','Status vom '+date(g.status.publishedAt)));   // Veröffentlichung, nicht Besuch
      const reihe=el('div','momente-karte-folien');
      g.folien.forEach(n=>{
        const i=g.status.items[n],b=el('button');b.type='button';
        b.setAttribute('aria-label',g.status.title+', Bild '+(n+1)+' von '+g.status.items.length+(i.alt?': '+i.alt:''));
        b.append(vorschauBild(i));if(i.type==='video')b.append(el('span','momente-karte-play','▶'));
        b.onclick=()=>{tourStoppen();open(g.statusNr,b,n);};reihe.append(b);
      });
      panel.append(kopf,reihe);
    });
  }
  window.renderNature=renderNature;
})();
