const shelf = document.querySelector('#shelf');
const cards = new Map();
const settingsByTheme = new Map();
const colors = [0,1,2].map(index=>document.querySelector('#color-'+index));
const speed = document.querySelector('#speed');
const speedReadout = document.querySelector('#speed-readout');
const surface = document.querySelector('#surface');
const opacity = document.querySelector('#opacity');
const mountainPreset = document.querySelector('#mountain-preset');
const darkMountain = ['#142c4a','#537994','#d6a984'];
let selected = 'flow';
const visibleThemes = new Set();
surface.innerHTML=Object.entries(surfaceStyles).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('');

function defaultSettings(key) {
  const dark = key==='mountain' && mountainPreset.value==='dark';
  return {
    colors:[...(dark?darkMountain:PRESETS[key].colors)],
    speed:dark?1.20:PRESETS[key].speed,
    surface:'motion',
    opacity:50
  };
}

function cardMarkup(key, horizontal) {
  return '<div><span class="pair-label">'+(horizontal?'横版':'竖版')+'</span>'
    +'<div class="card'+(horizontal?' horizontal':'')+'">'+cardBackdrop(key)
    +'<small class="card-copy">碰头 / 数字名片</small><div class="card-copy"><strong class="preview-name">陆景川</strong><small>设计事务所</small></div></div></div>';
}

for (const [key,theme] of Object.entries(CARD_THEMES)) {
  const section = document.createElement('section');
  section.className = 'sample '+key;
  section.innerHTML = '<button class="tile" aria-pressed="false"><strong>'+theme.name+'</strong><small>'+theme.caption
    +'</small><div class="pair">'+cardMarkup(key,false)+cardMarkup(key,true)+'</div></button>';
  shelf.append(section);
  const button = section.querySelector('button');
  const engines = [];
  button.dataset.themeKey=key;
  button.addEventListener('click',()=>selectTheme(key));
  cards.set(key,{engines,button});
  settingsByTheme.set(key,defaultSettings(key));
}

function tone(hex) {
  const n = parseInt(hex.slice(1),16);
  return (.2126*(n>>16)+.7152*(n>>8&255)+.0722*(n&255))/255;
}

function renderSettings(key) {
  const settings = settingsByTheme.get(key);
  const {engines,button} = cards.get(key);
  for (const engine of engines) engine.apply(settings);
  for (const card of button.querySelectorAll('.card')) {
    card.querySelector('.v7-surface')?.remove();
    card.insertAdjacentHTML('beforeend',surfaceMarkup(settings.surface,settings.opacity));
    if(key==='mountain') {
      const light = tone(settings.colors[0])>=.55;
      card.style.setProperty('--mountain-ink',light?'#0a1728':'#fff');
      card.style.setProperty('--mountain-legibility','transparent');
      const [base,main,glow] = settings.colors;
      card.querySelector('.shared-backdrop').style.setProperty('--theme-background',
        'linear-gradient('+ (light?'#ffffff96,#ffffff96':'#000a,#000a') +'),linear-gradient(163deg,'+base+' 30%,'+glow+' 50%,'+main+' 51%,'+base+')');
    }
  }
}

function mountTheme(button,key) {
  return [...button.querySelectorAll('.shared-backdrop')].map(host=>attachCardBackground(host,key));
}

function syncVisibleThemes() {
  // Keep two contexts free for the browser and cap the number of mounted pairs.
  const activeKeys=new Set([...visibleThemes].slice(0,7));
  for(const [key,entry] of cards){
    if(!activeKeys.has(key) && entry.engines.length){
      for(const engine of entry.engines) engine.dispose();
      entry.engines=[];
    }
  }
  const paused=document.querySelector('#motion').getAttribute('aria-pressed')==='true';
  for(const key of activeKeys){
    const entry=cards.get(key);
    if(entry.engines.length) continue;
    entry.engines=mountTheme(entry.button,key);
    for(const engine of entry.engines){
      engine.pause(paused);
      if(paused) engine.seek(Number(document.querySelector('#phase').value));
    }
    renderSettings(key);
  }
}

function selectTheme(key) {
  selected = key;
  document.querySelector('#editing').textContent = '调整'+CARD_THEMES[key].name;
  document.querySelector('#mountain-options').hidden = key!=='mountain';
  for (const [id,{button}] of cards) button.setAttribute('aria-pressed',String(id===key));
  const settings = settingsByTheme.get(key);
  colors.forEach((input,index)=>{input.value=settings.colors[index];});
  speed.value=settings.speed;
  speedReadout.value=settings.speed.toFixed(2);
  surface.value=settings.surface;
  opacity.value=settings.opacity;
}

function updateSelected() {
  const settings = {colors:colors.map(input=>input.value),speed:Number(speed.value),
    surface:surface.value,opacity:Number(opacity.value)};
  speedReadout.value=settings.speed.toFixed(2);
  settingsByTheme.set(selected,settings);
  renderSettings(selected);
}

for (const control of [...colors,speed,surface,opacity]) control.addEventListener('input',updateSelected);
function resetSelected() {
  settingsByTheme.set(selected,defaultSettings(selected));
  renderSettings(selected);
  for (const engine of cards.get(selected).engines) engine.reset();
  selectTheme(selected);
}
mountainPreset.addEventListener('change',resetSelected);
document.querySelector('#reset').addEventListener('click',resetSelected);
document.querySelector('#sample-name').addEventListener('input',event=>{
  for (const name of shelf.querySelectorAll('.preview-name')) name.textContent = event.target.value.trim() || '姓名';
});
document.querySelector('#motion').addEventListener('click',event=>{
  const paused = event.currentTarget.getAttribute('aria-pressed') !== 'true';
  event.currentTarget.setAttribute('aria-pressed',String(paused));
  event.currentTarget.textContent = paused ? '继续动效' : '暂停动效';
  shelf.classList.toggle('paused',paused);
  for (const {engines} of cards.values()) for (const engine of engines) engine.pause(paused);
});
document.querySelector('#phase').addEventListener('input',event=>{
  const motion = document.querySelector('#motion');
  if(motion.getAttribute('aria-pressed')==='false') motion.click();
  for (const {engines} of cards.values()) for (const engine of engines) engine.seek(Number(event.target.value));
});
for (const key of cards.keys()) renderSettings(key);
selectTheme(selected);

const themeObserver=new IntersectionObserver(entries=>{
  for(const entry of entries){
    const key=entry.target.dataset.themeKey;
    if(entry.isIntersecting) visibleThemes.add(key);
    else visibleThemes.delete(key);
  }
  syncVisibleThemes();
});
for(const {button} of cards.values()) themeObserver.observe(button);

document.querySelector('#export-settings').addEventListener('click',()=>{
  const backgrounds={}, surfaces={};
  for(const [key,settings] of settingsByTheme){
    const {surface,opacity,...background}=settings;
    backgrounds[key]={...PRESETS[key],...background};
    surfaces[key]={style:surface,strength:opacity};
  }
  const file=new Blob([JSON.stringify({backgrounds,surfaces},null,2)+'\n'],{type:'application/json'});
  const url=URL.createObjectURL(file);
  const link=document.createElement('a');
  link.href=url;
  link.download='碰头-V7-动态名片参数.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
});
