/* Statisches Statusarchiv: keine externen Dienste, keine Metadaten-Auswertung. */
(function(){
  'use strict';
  let archive, dialog, media, frame, statusIndex=0, itemIndex=0, elapsed=0, last=0;
  let paused=false, ready=false, muted=true, opener, previousOverflow, generation=0;
  // Telefon-Hochformat (seit 16.11.2026): Folien ohne Text bekommen die Klasse momente-ohne-text;
  // das Medium nutzt dann die ganze Fläche (Regeln in css/momente.css).
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const date=s=>new Intl.DateTimeFormat('de-DE',{dateStyle:'long',timeZone:'UTC'}).format(new Date(s));
  const item=()=>archive.statuses[statusIndex].items[itemIndex];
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
          k.orte.forEach(o=>{if(!o.id||orte.has(o.id)||typeof o.name!=='string'||!o.name||!Number.isFinite(o.lat)||!Number.isFinite(o.lon)||Math.abs(o.lat)>90||Math.abs(o.lon)>180)throw Error('Ungültiger Kartenort');orte.add(o.id);});
        });
        data.statuses.forEach(s=>s.items.forEach(i=>{if(i.ort!==undefined&&!orte.has(i.ort))throw Error('Unbekannter Ort '+i.ort);}));
      }
      if(data.reiseuebersicht!==undefined){
        const u=data.reiseuebersicht,ok=p=>p&&typeof p.name==='string'&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
        if(!data.karten||!ok(u.start)||(u.frueher!==undefined&&(!Array.isArray(u.frueher)||!u.frueher.every(f=>ok(f)&&Number.isInteger(f.jahr)))))throw Error('Ungültige Reiseübersicht');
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
      archive.statuses.forEach((s,index)=>{
        const card=el('button','momente-card');card.type='button';
        const img=el('img');img.src=s.cover;img.alt=s.coverAlt||'';img.loading='lazy';
        const body=el('span','momente-card-body');
        if(s.demo)body.append(el('small','','DEMO · Keine persönliche Statusmeldung'));
        body.append(el('strong','',s.title),el('small','',date(s.publishedAt)+' · '+s.items.length+' Elemente'));
        if(s.description)body.append(el('span','',s.description));card.append(img,body);card.onclick=()=>open(index,card);grid.append(card);
      });
      karteEinrichten();
    }catch(e){message.textContent='Das Archiv konnte nicht geladen werden. Bitte daten/momente.json prüfen und die Datenspiegel mit scripts/spiegel-synchronisieren.py aktualisieren.';console.warn('Momente:',e.message);}
  }
  function open(index,card,startItem=0){
    if(dialog)close();opener=card;statusIndex=index;itemIndex=startItem;paused=reduced.matches;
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
    const s=archive.statuses[statusIndex],i=item(),stage=dialog.querySelector('.momente-stage');
    stage.querySelectorAll('.momente-message').forEach(n=>n.remove());
    const progress=dialog.querySelector('.momente-progress');progress.replaceChildren();s.items.forEach((_,n)=>{const segment=el('div','momente-segment');segment.append(el('span'));if(n<itemIndex)segment.firstChild.style.width='100%';progress.append(segment);});
    const heading=dialog.querySelector('.momente-heading');heading.replaceChildren(el('span','',s.title),el('small','',(s.demo?'DEMO · ':'')+date(s.publishedAt)+' · '+(itemIndex+1)+' / '+s.items.length));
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
  function step(direction){itemIndex+=direction;if(itemIndex<0){if(statusIndex===0){itemIndex=0;show();return;}statusIndex--;itemIndex=archive.statuses[statusIndex].items.length-1;}else if(itemIndex>=archive.statuses[statusIndex].items.length){statusIndex++;if(statusIndex>=archive.statuses.length){close();return;}itemIndex=0;}show();}
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog&&!paused)toggle();syncMusic();});
  window.addEventListener('hashchange',()=>{if(location.hash.split('/')[0]!=='#nature'){musicWanted=false;close();disableMusic();}});
  window.addEventListener('pagehide',()=>{musicWanted=false;close();disableMusic();});
  window.stopMomente=()=>{musicWanted=false;close();disableMusic();};
  // ── Reisekarte (seit 23.12.2026) ──────────────────────────────────────────
  // Daten: archive.karten[] (Ortsname + Koordinate der Sehenswürdigkeit, Reihenfolge = erster Besuch)
  // und je Folie das Feld "ort". Keine Aufnahmezeiten, keine Kamera-GPS-Werte, keine Dateinamen.
  // Leaflet und die OSM-Kacheln werden erst beim Umschalten auf „Karte“ geladen.
  let karte=null,karteEbene=null,karteReise=null,karteOrt=null,karteReiseAktiv=null,pinEbene=null;
  const BUENDEL_PX=34;   // Punkte, die näher als so viele Pixel liegen, werden zu einem Bündel
  function karteEinrichten(){
    const schalter=document.getElementById('momente-ansicht'),bereich=document.getElementById('momente-karte');
    if(!schalter||!bereich)return;
    if(karte&&!karte.getContainer().isConnected){karte.remove();karte=null;karteEbene=null;}
    const reisen=archive.karten||[];
    schalter.hidden=!reisen.length;if(!reisen.length)return;
    const uebersicht=Boolean(archive.reiseuebersicht);
    // Voreinstellung: Übersicht „Alle Reisen“, sonst die neueste Reise.
    if(!(karteReise==='alle'&&uebersicht)&&!reisen.some(r=>r.id===karteReise))karteReise=uebersicht?'alle':reisen[reisen.length-1].id;
    karteOrt=null;
    schalter.querySelectorAll('[data-ansicht]').forEach(b=>b.onclick=()=>ansichtWechseln(b.dataset.ansicht));
    const wahl=document.getElementById('momente-reisen');wahl.replaceChildren();
    if(uebersicht){const b=el('button','','🌍 Alle Reisen');b.type='button';b.dataset.reise='alle';
      b.onclick=()=>{karteReise='alle';karteOrt=null;karteZeichnen(true);};wahl.append(b);}
    [...reisen].reverse().forEach(r=>{
      const b=el('button','',r.titel);b.type='button';b.dataset.reise=r.id;
      b.onclick=()=>{karteReise=r.id;karteOrt=null;karteZeichnen(true);};wahl.append(b);
    });
    ansichtWechseln('status');
  }
  function ansichtWechseln(ansicht){
    const istKarte=ansicht==='karte';
    document.querySelectorAll('#momente-ansicht [data-ansicht]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ansicht===ansicht)));
    document.getElementById('momente-grid').hidden=istKarte;
    document.getElementById('momente-state').hidden=istKarte;
    document.getElementById('momente-karte').hidden=!istKarte;
    if(istKarte)karteZeichnen(true);
  }
  // Alle Folien eines Ortes, chronologisch nach Status (älteste zuerst) gruppiert.
  function folienAm(ortId){
    const gruppen=[];
    archive.statuses.forEach((s,statusNr)=>{
      const folien=[];s.items.forEach((i,n)=>{if(i.ort===ortId)folien.push(n);});
      if(folien.length)gruppen.push({status:s,statusNr,folien});
    });
    return gruppen.reverse();
  }
  function karteZeichnen(neuAusrichten){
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
    if(!karte){
      karte=L.map(flaeche,{scrollWheelZoom:false,zoomSnap:.5});
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,updateWhenIdle:true,
        attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende'}).addTo(karte);
      // Mausrad erst nach einem Klick in die Karte, damit die Seite beim Scrollen nicht hängen bleibt.
      karte.on('click',()=>karte.scrollWheelZoom.enable());
      karte.on('mouseout',()=>karte.scrollWheelZoom.disable());
      // Bündelung hängt vom Maßstab ab und wird nach jedem Zoom neu berechnet.
      karte.on('zoomend',pinsZeichnen);
    }
    // Übersicht: auf schmalen Bildschirmen niedrigere Karte (Welt ist breiter als hoch), siehe css/momente.css.
    document.getElementById('momente-karte').classList.toggle('ist-uebersicht',Boolean(alle));
    karte.invalidateSize();
    if(karteEbene)karteEbene.remove();
    if(alle){uebersichtZeichnen(neuAusrichten);return;}
    const punkte=reise.orte.map(o=>[o.lat,o.lon]);
    karteReiseAktiv=reise;
    // Erst den Ausschnitt setzen, dann zeichnen: Linie und Bündelung rechnen in Bildschirmpixeln.
    if(neuAusrichten||!karte._loaded)karte.fitBounds(L.latLngBounds(punkte),{padding:[28,28],maxZoom:14,animate:false});
    karteEbene=L.layerGroup().addTo(karte);
    // Durchgezogen mit weißem Rand: OSM zeichnet Fährlinien selbst blau gestrichelt, das wäre verwechselbar.
    L.polyline(punkte,{className:'momente-route-rand',weight:5,interactive:false}).addTo(karteEbene);
    L.polyline(punkte,{className:'momente-route',weight:2.5,interactive:false}).addTo(karteEbene);
    pinsZeichnen();
  }
  // ── Übersicht „Alle Reisen“ ──
  // Fluglinien starten bei „Deutschland“ (geografische Mitte), nie an einem Flughafen.
  // Frühere Reisen: nur Ort und Jahr, ohne Bilder und ohne Anreiselinie (Verkehrsmittel unbekannt).
  function reiseMitte(r){const o=r.orte.filter(x=>!x.unterkunft);return [o.reduce((s,x)=>s+x.lat,0)/o.length,o.reduce((s,x)=>s+x.lon,0)/o.length];}
  // Flacher Bogen (quadratische Bézierkurve), nach Norden gewölbt; Rückgabe: Stützpunkte.
  function bogen(a,b){
    const dx=b[1]-a[1],dy=b[0]-a[0],len=Math.hypot(dx,dy)||1;let nx=-dy/len,ny=dx/len;if(ny<0){nx=-nx;ny=-ny;}
    const c=[(a[0]+b[0])/2+ny*len*.18,(a[1]+b[1])/2+nx*len*.18],pts=[];
    for(let i=0;i<=32;i++){const s=i/32,u=1-s;pts.push([u*u*a[0]+2*u*s*c[0]+s*s*b[0],u*u*a[1]+2*u*s*c[1]+s*s*b[1]]);}
    return pts;
  }
  function beschriftung(cls,text){return L.divIcon({className:'momente-etikett '+cls,html:'<span>'+escapeText(text)+'</span>',iconSize:[0,0]});}
  function escapeText(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function reiseOeffnen(id){karteReise=id;karteOrt=null;karteZeichnen(true);const b=document.querySelector('#momente-reisen [data-reise="'+id+'"]');if(b)b.focus({preventScroll:true});}
  function uebersichtZeichnen(neuAusrichten){
    karteReiseAktiv=null;if(pinEbene){pinEbene.remove();pinEbene=null;}
    const u=archive.reiseuebersicht,reisen=archive.karten||[],start=[u.start.lat,u.start.lon],frueher=u.frueher||[];
    const alle=[start,...reisen.map(reiseMitte),...frueher.map(f=>[f.lat,f.lon])];
    if(neuAusrichten||!karte._loaded){
      // Seitlicher Rand für die Reise-Etiketten; auf schmalen Bildschirmen kleiner, sonst schrumpft die Welt.
      const rand=Math.min(80,Math.round(karte.getSize().x*.08));
      karte.fitBounds(L.latLngBounds(alle),{paddingTopLeft:[rand,40],paddingBottomRight:[rand,20],maxZoom:5,animate:false});}
    karteEbene=L.layerGroup().addTo(karte);
    frueher.forEach(f=>{
      L.circleMarker([f.lat,f.lon],{radius:6,weight:2,className:'momente-frueher'}).bindTooltip(f.name+' · '+f.jahr,{direction:'top',offset:[0,-6]})
        .on('click',e=>e.target.openTooltip()).addTo(karteEbene);
    });
    reisen.forEach(r=>{
      const ziel=reiseMitte(r),pts=bogen(start,ziel);
      L.polyline(pts,{className:'momente-flug',weight:2,dashArray:'6 8',interactive:false}).addTo(karteEbene);
      // Flugzeug in Bogenmitte, in Flugrichtung gedreht (Bildschirmwinkel aus Nachbarpunkten).
      const p1=karte.latLngToLayerPoint(pts[15]),p2=karte.latLngToLayerPoint(pts[17]),w=Math.atan2(p2.y-p1.y,p2.x-p1.x)*180/Math.PI;
      L.marker(pts[16],{icon:L.divIcon({className:'momente-flugzeug',html:'<span style="transform:rotate('+w.toFixed(0)+'deg)">✈\uFE0E</span>',iconSize:[22,22]}),interactive:false,keyboard:false}).addTo(karteEbene);
      const m=L.marker(ziel,{icon:beschriftung('momente-etikett-reise',r.titel),title:r.titel+' – Karte öffnen',alt:r.titel,zIndexOffset:500,riseOnHover:true});
      m.on('click',()=>reiseOeffnen(r.id));m.addTo(karteEbene);
    });
    L.marker(start,{icon:beschriftung('momente-etikett-start',u.start.name),interactive:false,keyboard:false}).addTo(karteEbene);
  }
  function uebersichtPanel(){
    const panel=document.getElementById('momente-karte-panel'),u=archive.reiseuebersicht;panel.replaceChildren();
    panel.append(el('h3','','Alle Reisen'),el('p','momente-karte-tipp','Gestrichelt: Flüge ab Deutschland (ohne Abflugort). Reise wählen, um Orte und Bilder zu sehen.'));
    panel.append(el('h4','','Mit Bildern aus den Status'));
    const liste=el('ul','momente-karte-liste');
    [...(archive.karten||[])].reverse().forEach(r=>{
      const li=el('li'),b=el('button');b.type='button';
      const orte=r.orte.filter(o=>!o.unterkunft),bilder=orte.reduce((n,o)=>n+folienAm(o.id).reduce((m,g)=>m+g.folien.length,0),0);
      b.append(el('span','momente-karte-nr momente-karte-haus','✈'),el('span','',r.titel),el('small','',orte.length+' Orte · '+bilder+' Bilder'));
      b.onclick=()=>reiseOeffnen(r.id);li.append(b);liste.append(li);
    });
    panel.append(liste);
    const frueher=[...(u.frueher||[])].sort((a,b)=>b.jahr-a.jahr||a.name.localeCompare(b.name,'de'));
    if(!frueher.length)return;
    panel.append(el('h4','','Frühere Reisen'),el('p','momente-karte-tipp','Nur Ort und Jahr, ohne Bilder.'));
    const fl=el('ul','momente-karte-liste');
    frueher.forEach(f=>{
      const li=el('li'),b=el('button');b.type='button';
      b.append(el('span','momente-karte-nr momente-karte-frueher-nr',''),el('span','',f.name),el('small','',String(f.jahr)));
      b.onclick=()=>{if(!karte)return;karte.setView([f.lat,f.lon],f.land?4:10);
        karteEbene.eachLayer(l=>{if(l.getTooltip&&l.getTooltip()&&l.getLatLng&&l.getLatLng().equals([f.lat,f.lon]))l.openTooltip();});};
      li.append(b);fl.append(li);
    });
    panel.append(fl);
  }
  // Punkte zeichnen; nahe beieinander liegende werden gebündelt (Zahl = Anzahl Orte, Klick zoomt hinein).
  function pinsZeichnen(){
    if(!karte||!karteReiseAktiv)return;
    if(pinEbene)pinEbene.remove();
    pinEbene=L.layerGroup().addTo(karte);
    const nummern={};let nummer=0;karteReiseAktiv.orte.forEach(o=>{if(!o.unterkunft)nummern[o.id]=++nummer;});
    const buendel=[];
    // Unterkünfte werden nie gebündelt; sie liegen ohnehin unter den Ortspunkten (zIndexOffset).
    karteReiseAktiv.orte.forEach(o=>{
      const p=karte.latLngToLayerPoint([o.lat,o.lon]);
      const b=!o.unterkunft&&buendel.find(x=>!x.orte[0].unterkunft&&x.p.distanceTo(p)<BUENDEL_PX);
      if(b){b.orte.push(o);b.p=b.p.multiplyBy(b.orte.length-1).add(p).divideBy(b.orte.length);}else buendel.push({p,orte:[o]});
    });
    buendel.forEach(b=>{
      if(b.orte.length===1){
        const o=b.orte[0],nr=nummern[o.id];
        const icon=L.divIcon({className:'momente-pin'+(o.unterkunft?' momente-pin-haus':'')+(o.ungefaehr?' momente-pin-ungefaehr':'')+(o.id===karteOrt?' aktiv':''),
          html:o.unterkunft?'🏠':String(nr),iconSize:o.unterkunft?[26,26]:[30,30]});
        const m=L.marker([o.lat,o.lon],{icon,title:o.unterkunft?'Unterkunft':nr+'. '+o.name,alt:o.name,zIndexOffset:o.unterkunft?-100:0,riseOnHover:true});
        m.on('click',()=>ortWaehlen(o.id,false));m.addTo(pinEbene);return;
      }
      const orte=b.orte.filter(o=>!o.unterkunft),aktiv=b.orte.some(o=>o.id===karteOrt);
      const icon=L.divIcon({className:'momente-pin momente-pin-buendel'+(aktiv?' aktiv':''),html:(orte.length||b.orte.length)+' Orte',iconSize:[64,28]});
      const titel=(orte.length?orte.map(o=>nummern[o.id]+'. '+o.name).join(', '):'Unterkünfte')+' – heranzoomen';
      const mitte=karte.layerPointToLatLng(b.p);
      const m=L.marker(mitte,{icon,title:titel,alt:titel,zIndexOffset:500});
      m.on('click',()=>karte.fitBounds(L.latLngBounds(b.orte.map(o=>[o.lat,o.lon])),{padding:[60,60],maxZoom:Math.max(karte.getZoom()+2,15)}));
      m.addTo(pinEbene);
    });
  }
  function ortWaehlen(ortId,zoomen=true){
    karteOrt=ortId;karteZeichnen(false);
    const reise=archive.karten.find(r=>r.id===karteReise),o=reise&&reise.orte.find(x=>x.id===ortId);
    // Aus der Liste gewählt: auf den Ort zoomen, damit er nicht in einem Bündel verschwindet.
    if(o&&karte){if(zoomen)karte.setView([o.lat,o.lon],Math.max(karte.getZoom(),14));else if(!karte.getBounds().contains([o.lat,o.lon]))karte.panTo([o.lat,o.lon]);}
    const panel=document.getElementById('momente-karte-panel');
    const ziel=panel.querySelector('.momente-karte-folien button')||panel.querySelector('button');if(ziel)ziel.focus({preventScroll:true});
  }
  // Video-Vorschaubilder: je Video ein Standbild ins Canvas kopieren und das Video sofort freigeben.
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
  function panelZeichnen(reise){
    const panel=document.getElementById('momente-karte-panel');panel.replaceChildren();
    const o=karteOrt&&reise.orte.find(x=>x.id===karteOrt);
    if(!o){
      // Ohne Auswahl: Ortsliste in Reihenfolge – zugleich die Tastatur-Alternative zu den Punkten.
      panel.append(el('h3','',reise.titel),el('p','momente-karte-tipp','Punkt oder Ort wählen, um die Bilder dazu zu sehen.'));
      const liste=el('ol','momente-karte-liste');let nummer=0;
      reise.orte.forEach(x=>{
        const li=el('li'),b=el('button');b.type='button';
        const anzahl=folienAm(x.id).reduce((n,g)=>n+g.folien.length,0);
        b.append(el('span','momente-karte-nr'+(x.unterkunft?' momente-karte-haus':''),x.unterkunft?'🏠':String(++nummer)),el('span','',x.unterkunft?'Unterkunft':x.name));
        if(!x.unterkunft)b.append(el('small','',anzahl===1?'1 Bild':anzahl+' Bilder'));
        b.onclick=()=>ortWaehlen(x.id);li.append(b);liste.append(li);
      });
      panel.append(liste);return;
    }
    const zurueck=el('button','momente-karte-zurueck','← Alle Orte');zurueck.type='button';
    zurueck.onclick=()=>{const alt=karteOrt;karteOrt=null;karteZeichnen(false);const b=[...document.querySelectorAll('.momente-karte-liste button')].find((_,n)=>reise.orte[n].id===alt);if(b)b.focus({preventScroll:true});};
    panel.append(zurueck,el('h3','',o.unterkunft?'🏠 Unterkunft':o.name));
    if(o.ungefaehr)panel.append(el('p','momente-karte-tipp','Lage ungefähr – der Punkt ist geschätzt.'));
    if(o.unterkunft)return;   // Unterkünfte: nur Überschrift, keine Bilder
    folienAm(o.id).forEach(g=>{
      const kopf=el('h4','',g.status.title.replace(/\s*·\s*\d{1,2}\.\s+\S+\s+\d{4}$/,''));kopf.append(el('small','',date(g.status.publishedAt)));
      const reihe=el('div','momente-karte-folien');
      g.folien.forEach(n=>{
        const i=g.status.items[n],b=el('button');b.type='button';
        b.setAttribute('aria-label',g.status.title+', Bild '+(n+1)+' von '+g.status.items.length+(i.alt?': '+i.alt:''));
        if(i.type==='video'){
          const bild=el('canvas');bild.width=160;bild.height=160;bild.setAttribute('aria-hidden','true');
          b.append(bild,el('span','momente-karte-play','▶'));standbildAnfordern(bild,i.src);
        }else{const img=el('img');img.src=i.src;img.alt='';img.loading='lazy';b.append(img);}
        b.onclick=()=>open(g.statusNr,b,n);reihe.append(b);
      });
      panel.append(kopf,reihe);
    });
  }
  window.renderNature=renderNature;
})();
