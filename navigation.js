(() => {
'use strict';
if(window.__usInternalHistoryInstalled)return;
window.__usInternalHistoryInstalled=true;

let applyingHistory=false;
let historyReady=false;
let layerScanQueued=false;
let currentEntryIndex=0;
const layerStates=new Map();
// Layer name -> the history entry index that represents it. Back closes only
// the layers whose own entry lies beyond the destination entry, so a deeper
// stack (Noi section -> Calendar -> form) unwinds one level at a time.
const layerEntries=new Map();

const originalGo=typeof window.go==='function'?window.go:null;

function activePage(){
  return document.querySelector('.page.active')?.id||'home';
}
function currentState(){
  return history.state&&history.state.__usNav?history.state:null;
}
function entryIndex(state=currentState()){
  return Number.isInteger(state?.entryIndex)&&state.entryIndex>=0?state.entryIndex:0;
}
function sameLayerState(name){
  const state=currentState();
  return Boolean(state&&state.kind==='layer'&&state.layer===name);
}
function pushPage(page){
  currentEntryIndex=entryIndex()+1;
  history.pushState({__usNav:1,kind:'page',page,entryIndex:currentEntryIndex},'',location.href);
}
function replaceLayer(name){
  currentEntryIndex=entryIndex();
  history.replaceState({__usNav:1,kind:'layer',layer:name,page:activePage(),entryIndex:currentEntryIndex},'',location.href);
  layerEntries.set(name,currentEntryIndex);
}
function pushLayer(name){
  currentEntryIndex=entryIndex()+1;
  history.pushState({__usNav:1,kind:'layer',layer:name,page:activePage(),entryIndex:currentEntryIndex},'',location.href);
  layerEntries.set(name,currentEntryIndex);
}

if(originalGo){
  window.go=function(id,options={}){
    const current=activePage();
    if(!applyingHistory&&historyReady&&id&&id!==current){
      pushPage(id);
    }
    return originalGo(id,options);
  };
}

const layers=[
  {
    // "La nostra settimana" is a view of the Noi calendar: Back returns to the
    // month before it leaves Noi. First in the list, so anything opened over
    // the week (a sheet, a section) is closed before it.
    name:'noi-week',
    find:()=>document.getElementById('usNoiV2WeekBack'),
    open:el=>Boolean(el&&!el.hidden&&document.getElementById('bond')?.classList.contains('active')),
    close:()=>window.USNoiV2?.closeWeek?.()
  },
  {
    // L'Anno di Noi (pizzico, 1.7.0): Back returns to the month before it leaves Noi.
    name:'noi-year',
    find:()=>document.getElementById('bond'),
    open:el=>Boolean(el?.classList.contains('active')&&window.USNoiV2?.isYear?.()),
    close:()=>window.USNoiV2?.closeYear?.()
  },
  {
    // Il giorno (25/11/2026): the day tapped in Noi, over the calendar.
    name:'noi-day',
    find:()=>document.getElementById('usNoiDay'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.USNoiV2?.closeDay?.()
  },
  {
    // M9D — a Noi section open in place (Missioni, Eventi): its bar is shown.
    // Low in the list: an Eventi editor or an idea opened from it sits above.
    name:'noi-section',
    find:()=>document.getElementById('noiSectionBar'),
    open:el=>Boolean(el&&!el.hidden),
    close:()=>window.closeNoiSection?.()
  },
  {
    // Come stai: back closes the sheet.
    name:'status',
    find:()=>document.getElementById('usStatusSheet'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsMemberStatus?.close?.()
  },
  {
    // Come stai che conta (27/11/2026): back closes the other person's sheet.
    name:'statusPerson',
    find:()=>document.getElementById('usStatusPerson'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsMemberStatus?.closePerson?.()
  },
  {
    // Il vostro angolo (redesign definitivo, D3): back closes the sheet.
    name:'angolo',
    find:()=>document.getElementById('usAngolo'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsAngolo?.close?.()
  },
  {
    name:'distance',
    find:()=>document.getElementById('usDistanceSheet'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsDistance?.close?.()
  },
  {
    // Lavagna: back closes the board, over Noi.
    name:'lavagna',
    find:()=>document.getElementById('usLavagna'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsLavagna?.close?.()
  },
  {
    // Its colours (controllo del 14/12/2026): Back closes them first, then the
    // board, as Escape does.
    name:'lavagna-colors',
    find:()=>document.getElementById('usLavagnaColors'),
    open:el=>Boolean(el&&!el.hidden&&document.getElementById('usLavagna')?.classList.contains('open')),
    close:()=>document.querySelector('#usLavagnaColors [data-lav-wheel-close]')?.click()
  },
  {
    // Note condivise: back goes from a note to the list, then out.
    name:'notes',
    find:()=>document.getElementById('usNotesSheet'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsCoupleNotes?.back?.()
  },
  {
    // Noi, Fase B: the post-it in front (over Noi or the lavagna) is above both: listed after them.
    name:'postit',
    find:()=>document.getElementById('usPostitFocus'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsCoupleNotes?.back?.()
  },
  {
    // La lente di Ricordi (27/11/2026): back goes from a result to the list, then out.
    name:'ricordi-cerca',
    find:()=>document.getElementById('usRicordiCerca'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsRicordiCerca?.back?.()
  },
  {
    // US vi ricorda (25/11/2026): the sheet of the characters' line.
    name:'bacheca',
    find:()=>document.getElementById('usBachecaSheet'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsBacheca?.closeSheet?.()
  },
  {
    name:'battuta',
    find:()=>document.getElementById('usBattuta'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsRicorda?.close?.()
  },
  {
    name:'year-recap',
    find:()=>document.getElementById('usRecapSheet'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsYearRecap?.close?.()
  },
  {
    name:'countdown',
    find:()=>document.getElementById('usCountdownSheet'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.USCountdown?.close?.()
  },
  {
    name:'today',
    find:()=>document.getElementById('today'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.closeToday?.()
  },
  {
    name:'think-arrival',
    find:()=>document.getElementById('thinkArrival'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.closeThinkArrival?.()
  },
  {
    name:'events',
    find:()=>document.getElementById('usEventsOverlay'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.closeEvents?.()
  },
  {
    name:'left-for-you',
    find:()=>document.getElementById('leftForYouOverlay'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsLeftForYou?.close?.()
  },
  {
    // The sender composer opens on its own when nothing is waiting, so it is
    // a layer of its own: Back closes it instead of changing the page below.
    name:'left-for-you-composer',
    find:()=>document.getElementById('leftForYouComposerOverlay'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsLeftForYou?.closeComposer?.()
  },
  {
    name:'left-for-you-camera',
    find:()=>document.getElementById('leftForYouCameraOverlay'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsLeftForYou?.closeCamera?.()
  },
  {
    name:'event-form',
    find:()=>document.getElementById('usEventForm'),
    open:el=>Boolean(el&&!el.hidden),
    close:()=>window.cancelEventEdit?.()
  },
  {
    name:'quiz-subview',
    find:()=>document.getElementById('quiz'),
    // Only while Gioca is the visible page: a round left open behind another
    // tab must not swallow the native Back of the page the user is looking at.
    open:el=>Boolean(el?.classList.contains('active')&&window.USGameV2?.isOpen()),
    close:()=>window.USGameV2?.close()
  },
  {
    name:'noi-idea-detail',
    find:()=>document.getElementById('noiIdeaDetail'),
    open:el=>Boolean(el&&!el.hidden),
    close:()=>window.closeNoiIdeaDetail?.()
  },
  {
    name:'settings-modal',
    find:()=>document.getElementById('usSettingsOverlay'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.closeUsSettingsModal?.()
  },
  {
    name:'widget-hub',
    find:()=>document.getElementById('usWidgetHub'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.closeUsWidgetHub?.()
  },
  {
    // Gesti (1.7.0): the year chapter of Ricordi; a Ricordo opens over it.
    name:'ricordi-chapter',
    find:()=>document.getElementById('ricordiChapterOverlay'),
    open:el=>el?.classList.contains('show'),
    close:()=>window.closeRicordiChapter?.()
  },
  {
    name:'moment-compose',
    find:()=>document.getElementById('usMomentComposeOverlay'),
    open:el=>el?.classList.contains('show'),
    close:()=>document.getElementById('usMomentComposeClose')?.click()
  },
  {
    name:'moment-album',
    find:()=>document.getElementById('usAlbumOverlay'),
    open:el=>el?.classList.contains('show'),
    close:()=>document.getElementById('usAlbumClose')?.click()
  },
  {
    name:'moment-lightbox',
    find:()=>document.getElementById('usAlbumLightbox'),
    open:el=>el?.classList.contains('show'),
    close:()=>document.getElementById('usAlbumLightboxClose')?.click()
  },
  {
    name:'moment-viewer',
    find:()=>document.getElementById('momentViewer'),
    open:el=>el?.classList.contains('show'),
    close:()=>window.closeMomentViewer?.()
  },
  {
    // Gesti (1.7.0): «Dove» of a Ricordo, over the album or the new Ricordo.
    name:'ricordi-place',
    find:()=>document.getElementById('ricordiPlaceOverlay'),
    open:el=>el?.classList.contains('show'),
    close:()=>document.querySelector('#ricordiPlaceOverlay .us-modal-close[data-place-close]')?.click()
  },
  {
    name:'story',
    find:()=>document.querySelector('.us-story-viewer'),
    open:el=>el?.classList.contains('open'),
    close:()=>document.querySelector('.us-story-viewer.open .us-story-close')?.click()
  },
  {
    name:'profile-preview',
    find:()=>document.querySelector('.us-profile-preview'),
    open:el=>el?.classList.contains('open'),
    close:()=>document.querySelector('.us-profile-preview.open .us-profile-preview-close')?.click()
  },
  {
    name:'camera',
    find:()=>document.querySelector('.us-camera-viewer'),
    open:el=>el?.classList.contains('open'),
    close:()=>{
      const root=document.querySelector('.us-camera-viewer.open');
      const close=root?.querySelector('[aria-label*="Chiudi"],[aria-label*="Annulla"],.us-camera-top .us-camera-icon-btn');
      close?.click();
    }
  },
  {
    name:'conservati',
    find:()=>document.getElementById('conservatiOverlay'),
    open:el=>el?.classList.contains('show'),
    close:()=>window.closeConservati?.()
  },
  {
    name:'calendar-detail',
    find:()=>document.getElementById('usCalendarDetailSheet'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.closeCalendarDetailSheet?.()
  },
  {
    name:'calendar-form',
    find:()=>document.getElementById('usCalendarFormSheet'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.closeCalendarFormSheet?.()
  },
  {
    // Gesti (1.7.0): the phone calendar, its first sheet («Più tardi») and its settings.
    name:'phone-cal-intro',
    find:()=>document.getElementById('usPhoneCalIntro'),
    open:el=>el?.classList.contains('open'),
    close:()=>document.querySelector('#usPhoneCalIntro [data-phone-cal-intro="later"]')?.click()
  },
  {
    name:'phone-cal',
    find:()=>document.getElementById('usPhoneCalSheet'),
    open:el=>el?.classList.contains('open'),
    close:()=>document.querySelector('#usPhoneCalSheet .us-modal-close[data-phone-cal-close]')?.click()
  },
  {
    // US V3 — Personalizza Oggi: the gallery, then the full preview above it.
    name:'oggi-look',
    find:()=>document.getElementById('usLookSheet'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.USOggiLook?.closeGallery?.()
  },
  {
    name:'oggi-look-detail',
    find:()=>document.getElementById('usLookDetail'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.USOggiLook?.back?.()
  },
  {
    // Il vostro mese (27/11/2026): back goes from a card to the fan, the share, the pack, then out.
    name:'mese',
    find:()=>document.getElementById('usMese'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsMese?.back?.()
  },
  {
    // Sintonia: the reward window and the level moment sit above everything.
    // Back does what their own button does (Chiudi keeps the reward).
    name:'progression-unlock',
    find:()=>document.getElementById('usProgressionUnlock'),
    open:el=>el?.getAttribute('aria-hidden')==='false',
    close:()=>window.USProgression?.closeUnlock?.()
  },
  {
    name:'level-moment',
    find:()=>document.querySelector('.us-level-moment'),
    open:el=>Boolean(el?.isConnected),
    close:()=>window.USProgression?.closeLevelMoment?.()
  },
  {
    // L'intro (1.7.0, controllo del 14/12/2026): Back does what Escape does
    // (it ends the intro) instead of leaving US with the intro still to do.
    // Below the avatar editor, which the intro opens over itself.
    name:'intro',
    find:()=>document.getElementById('usIntro'),
    open:el=>Boolean(el&&window.UsIntro?.isOpen?.()),
    close:()=>window.UsIntro?.stop?.()
  },
  {
    // Play Us (1.7.0, controllo del 14/12/2026): full screen over Gioca. Back
    // does what its X does (a game in progress waits behind «Rientra»), never
    // the page under it or leaving US with Play Us still on top.
    name:'play-us',
    find:()=>document.getElementById('usPlayUs'),
    open:el=>Boolean(el&&!el.hidden),
    close:()=>window.UsPlayUs?.close?.()
  },
  {
    // Trovami (1.7.0), over the page: Back closes it, never US.
    name:'trovami',
    find:()=>document.getElementById('usToccatevi'),
    open:el=>Boolean(el&&!el.hidden),
    close:()=>window.UsTrovami?.close?.()
  },
  {
    // The avatar editor (1.7.0), above the angolo and the profile it opens from.
    name:'avatar-editor',
    find:()=>document.getElementById('usAvatarEditor'),
    open:el=>Boolean(el?.isConnected),
    close:()=>window.UsAvatarEditor?.close?.()
  },
  {
    // Lo stemma delle feste: Back does what «Lo teniamo» does.
    name:'feste-unlock',
    find:()=>document.getElementById('usFesteUnlock'),
    open:el=>el?.getAttribute('aria-hidden')==='false',
    close:()=>window.UsFeste?.close?.()
  },
  {
    // US Plus (02/12/2026): the sheet or the Settings screen, over everything.
    name:'plus',
    find:()=>document.getElementById('usPlusSheet'),
    open:el=>el?.classList.contains('open'),
    close:()=>window.UsPlus?.closeSheet?.()
  },
  {
    // La Conferma of ui-foundation (controllo del 14/12/2026), above every
    // surface it can be asked from: Back is «Annulla», never the sheet under it.
    name:'confirm',
    find:()=>document.querySelector('.us-confirm.open'),
    open:el=>Boolean(el?.isConnected),
    close:()=>document.querySelector('.us-confirm.open [data-us-confirm="cancel"]')?.click()
  }
];

function scanLayers({initialize=false}={}){
  const opened=[];
  const closed=[];
  for(const layer of layers){
    const el=layer.find();
    const open=Boolean(el&&layer.open(el));
    const previous=layerStates.get(layer.name);

    if(initialize||previous===undefined){
      layerStates.set(layer.name,open);
      if(open&&!applyingHistory&&historyReady&&!sameLayerState(layer.name)){
        pushLayer(layer.name);
      }
      continue;
    }

    if(open===previous)continue;
    layerStates.set(layer.name,open);
    if(!open)layerEntries.delete(layer.name);

    if(applyingHistory||!historyReady)continue;
    (open?opened:closed).push(layer.name);
  }

  // A close button / swipe consumed a layer. Consume its matching browser
  // history entry too, so the next system Back continues naturally.
  let consumed=closed.some(name=>sameLayerState(name));
  for(const name of opened){
    if(sameLayerState(name))continue;
    // One surface handed over to the next in the same task (Lasciato per te
    // with nothing waiting opens the composer): reuse the entry. A back()
    // racing a push would land on the old entry and close the new surface.
    if(consumed){replaceLayer(name);consumed=false;continue;}
    pushLayer(name);
  }
  if(consumed)history.back();
}

function queueLayerScan(){
  if(layerScanQueued)return;
  layerScanQueued=true;
  queueMicrotask(()=>{
    layerScanQueued=false;
    scanLayers();
  });
}

function closeLayersAbove(targetIndex,targetName=null){
  // Close top-most visual layers first. During popstate, observers are muted.
  // A layer whose own history entry is at or below the destination was open
  // there too: it stays exactly as the user left it.
  [...layers].reverse().forEach(layer=>{
    const el=layer.find();
    if(!el||!layer.open(el)||layer.name===targetName)return;
    const at=layerEntries.get(layer.name);
    if(at!==undefined&&at<=targetIndex)return;
    try{layer.close();}catch(_e){}
    // Multi-step layers (ricordi-cerca, notes, mese) may stay open after stepping back internally:
    // only drop their history entry when they actually closed.
    const stillOpen=Boolean(layer.find()&&layer.open(layer.find()));
    if(!stillOpen)layerEntries.delete(layer.name);
    else layerEntries.set(layer.name,targetIndex);
  });
}

function topOpenLayer(){
  return [...layers].reverse().find(layer=>{
    const el=layer.find();
    return Boolean(el&&layer.open(el));
  })||null;
}

function closeTopLayer(){
  const layer=topOpenLayer();
  if(!layer)return false;
  try{layer.close();return true;}catch(_e){return false;}
}

// Gesti (1.7.0): a surface dragged down closes exactly as Back would, and
// only when it is the top layer. Anything else (another layer above it, a
// surface navigation does not know) is refused: the surface springs back.
function closeSurface(el){
  const layer=topOpenLayer();
  const top=layer?.find();
  if(!el||!top)return false;
  if(top!==el&&!el.contains?.(top)&&!top.contains?.(el))return false;
  return handleNativeBack();
}

// La creazione dell'account (controllo del 14/12/2026): on the sign-in and
// first-run screens Back is the «Indietro» of the step on screen (sign-up,
// e-mail check, password, Google terms, Voi, Crea, Entra), as the button
// does; from the first step it leaves US, never a page hidden under them.
const AUTH_BACK=['usGoogleTermsCancel','usVerifyBack','usSignupBack','usForgotBack','mc3BackCreate','mc3BackJoin','mc3BackMe'];
function authOnScreen(){
  const overlay=document.getElementById('authOverlay');
  return Boolean(overlay&&!overlay.classList.contains('hidden'));
}
function authStepBack(){
  for(const id of AUTH_BACK){
    const button=document.getElementById(id);
    if(button&&!button.hidden&&!button.disabled&&button.getClientRects?.().length){button.click();return true;}
  }
  return false;
}

function handleNativeBack(){
  const state=currentState();
  const layer=topOpenLayer();

  if(layer){
    if(state?.kind==='layer'&&state.layer===layer.name&&entryIndex(state)>0){
      history.back();
      return true;
    }
    return closeTopLayer();
  }

  if(authOnScreen())return authStepBack();

  if(state?.kind==='page'&&state.page&&state.page!=='home'){
    if(entryIndex(state)>0){
      history.back();
      return true;
    }
    if(originalGo){
      originalGo('home',{history:false});
      return true;
    }
  }

  return false;
}

function applyHistoryState(state){
  applyingHistory=true;

  const targetPage=state?.page||'home';
  const targetLayer=state?.kind==='layer'?state.layer:null;

  closeLayersAbove(entryIndex(state),targetLayer);

  if(originalGo&&targetPage&&activePage()!==targetPage){
    // Back from a sub-page (Settings over Noi) slides it away as the mockup's
    // pop(); the history is not touched because applyingHistory is still on.
    if(window.UsDueColori?.isSubPage?.(activePage(),targetPage)&&typeof window.go==='function')window.go(targetPage,{history:false});
    else originalGo(targetPage,{history:false});
  }

  // If a state refers to an already-open underlying layer, leave it untouched.
  // We intentionally don't reopen layers that the user explicitly closed.
  setTimeout(()=>{
    for(const layer of layers){
      const el=layer.find();
      layerStates.set(layer.name,Boolean(el&&layer.open(el)));
    }
    applyingHistory=false;
  },0);
}

window.addEventListener('popstate',event=>{
  const state=event.state;
  if(!state?.__usNav)return;
  currentEntryIndex=entryIndex(state);
  applyHistoryState(state);
});

function installHistory(){
  const page=activePage();
  const existing=currentState();
  if(!existing){
    history.replaceState({...(history.state||{}),__usNav:1,kind:'page',page,entryIndex:0},'',location.href);
  }else if(!existing.page){
    history.replaceState({...existing,page,entryIndex:entryIndex(existing)},'',location.href);
  }

  currentEntryIndex=entryIndex();

  historyReady=true;
  scanLayers({initialize:true});

  const observer=new MutationObserver(queueLayerScan);
  observer.observe(document.body,{
    subtree:true,
    childList:true,
    attributes:true,
    attributeFilter:['class','hidden','aria-hidden']
  });

  console.info('[US Navigation] Android/browser Back collegato alla history interna');
}

function installNativeBackButton(){
  window.UsPlatform?.listenForNativeBackButton?.(()=>{
    if(handleNativeBack())return;
    void window.UsPlatform?.exitNativeApp?.();
  });
}

window.UsNavigation=Object.freeze({handleNativeBack,closeSurface,hasOpenLayer:()=>Boolean(topOpenLayer())});

if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded',installHistory,{once:true});
}else{
  installHistory();
}
installNativeBackButton();
})();
