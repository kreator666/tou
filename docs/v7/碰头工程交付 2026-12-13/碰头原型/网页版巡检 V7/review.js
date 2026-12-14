const fieldNames = {name:'姓名', org:'公司', role:'职位', contact:'联系方式', tags:'职能标签', bio:'简介'};
let reuseProfile = {};
let editingLayout;
let restoreLiveStage;

function randomPreset() {
  const keys=Object.keys(CARD_THEMES);
  return keys[Math.floor(Math.random()*keys.length)];
}

function previewLabel(dynamic, live = false) {
  const label = dynamic ? (live ? '动态名片' : '动态名片 · 静态预览') : '静态名片';
  return '<small class="motion-label">'+label+'</small>';
}

function updateMotionLabel(key) {
  const dynamic=Boolean(PRESETS[key]?.motion);
  const host=byId('theme-backdrop').firstElementChild;
  const live=host && !reduced.matches && mountedBackdrops.get(host)?.available;
  byId('motion-label').textContent=dynamic
    ? (live?'动态名片':'动态名片 · 静态预览')
    : '静态名片';
}

function pixelAvatar(name = '') {
  const seed = Array.from(name).reduce((hash,ch)=>(Math.imul(hash,31)+ch.codePointAt(0))>>>0,0);
  const pixels = ['00111100','01111110','01222210','01232310','00122100','01144110','01044010','00100100'];
  return '<div class="pixel-avatar" role="img" aria-label="像素头像" style="--hue:'+seed%360+'">'
    +pixels.flatMap(row=>Array.from(row,p=>'<i data-p="'+p+'"></i>')).join('')+'</div>';
}

function nameStep() {
  show(tutorialTitle(2,'填写姓名')+'<label>姓名 <input id="first-name" maxlength="30" value="'+esc(draft.name || '')+'"></label>'
    +'<div id="name-avatar" aria-live="polite"></div>'+button('使用微信昵称 · 演示','sample-name')+button('生成动态预览','name-preview','primary'));
  const input = byId('first-name');
  input.addEventListener('input', updateNameAvatar);
  updateNameAvatar();
  input.focus();
}

function updateNameAvatar() {
  draft.name = byId('first-name').value;
  const name = draft.name.trim();
  byId('name-avatar').innerHTML = name ? pixelAvatar(name) : '';
}

function draftPreview() {
  const preset = PRESETS[draft.preset];
  const canMove = preset.motion && !reduced.matches;
  return previewLabel(preset.motion, canMove)
    +'<div class="draft-card themed" style="--tone:'+esc(draft.color)+';--accent:'+preset.colors[2]+'">'+themeArt(draft.preset,true)
    +'<h3>'+esc(draft.name)+'</h3><p>公司 ▪▪▪</p><p>职位 ▪▪▪</p><p>联系方式 ▪▪▪</p></div>';
}

function assetsStep() {
  show(tutorialTitle(3,'预览动态名片')+draftPreview()+button('下一步，补充图片','asset-input','primary')+button('粘贴资料','paste-profile')+button('返回姓名','compose'));
}

function assetInput() {
  show(tutorialTitle(4,'上传代表作与头像')+'<p><label>头像 <input id="review-avatar" type="file" accept="image/*"></label></p>'
    +'<div id="review-avatar-preview">'+image(draft.avatar,'avatar','头像')+'</div>'
    +'<p><label>背面作品 <input id="review-art" type="file" accept="image/*"></label></p>'
    +'<div id="review-art-preview">'+image(draft.art,'upload-preview','作品预览')+'</div>'
    +button(draft.art || draft.avatar ? '继续选择名片' : '暂时跳过，继续选卡','review-style','primary')+button('返回预览','assets'));
}

function chooseStyle() {
  show(tutorialTitle(5,'选择名片')+draftPreview()+'<div class="review-options">'+Object.entries(names).map(([key,label]) =>
    '<button class="secondary" aria-pressed="'+(draft.preset===key)+'" data-act="pick-style" data-value="'+key+'">'+esc(label)+'</button>').join('')
    +'</div>'+button('开始排版教学','tutorial','primary')+button('返回图片','asset-input'));
}

sheet.addEventListener('change',async event=>{
  const input=event.target;
  const key={'review-avatar':'avatar','review-art':'art'}[input.id];
  if(!key||!input.files?.[0])return;
  const card=draft;
  try {
    const src=await readImage(input.files[0], key==='art');
    if(!dialog.open||!sheet.contains(input)||card!==draft)return;
    card[key]=src;
    if(key==='art')card.artType='代表作品';
    byId(input.id+'-preview').innerHTML=image(src,key==='avatar'?'avatar':'upload-preview','图片预览');
    sheet.querySelector('[data-act="review-style"]').textContent='继续选择名片';
  } catch { if(sheet.contains(input))toast('图片读取失败，请重新选择'); }
});

function frameSpan(frame) { return frame.span || 1; }

function renderIdentity(card) {
  if(!card.layout?.length)return identity(card);
  return '<div class="card-grid">'+card.layout.map(frame=>'<span style="grid-area:'+(frame.y+1)+' / '+(frame.x+1)+' / span 1 / span '+frameSpan(frame)+'" data-span="'+frameSpan(frame)+'">'
    +esc(card[frame.field]||fieldNames[frame.field]+' ▪▪▪')+'</span>').join('')+'</div>';
}

Object.assign(actions,{
  restart(){
    clearTimeout(exchangeTimer);
    clearTimeout(toastTimer);
    if(dialog.open)dialog.close();
    restoreLiveStage?.();
    model=newSession(); draft=undefined; editingLayout=undefined; reuseProfile={};
    uploadCard=uploadImage=uploadType=undefined;
    flipped=false; lockedUntil=0; taps=[];
    byId('theme-backdrop').replaceChildren();
    byId('toast').textContent=''; byId('login-result').textContent='';
    navigate('login');
  },
  'login-empty'(){ byId('login-result').textContent='';navigate('home'); },
  'login-existing'(){
    model.cards=Object.keys(names).map((preset,index)=>({id:index===0?'sample':'sample-'+preset,
      name:'陆景川',role:'产品设计师',org:'山间工作室',preset,color:PRESETS[preset].colors[1]}));
    model.active='sample';navigate('home');
  },
  'login-failure'(){byId('login-result').textContent='登录失败 · 演示。请选择账号重试。';},
  'sample-name'(){ byId('first-name').value='陆景川'; updateNameAvatar(); },
  'name-preview'(){
    const name=byId('first-name').value.trim();
    if(!name)return toast('请先输入姓名');
    draft.name=name;assetsStep();
  },
  assets:assetsStep,
  'asset-input':assetInput,
  'review-style':chooseStyle,
  'pick-style'(key){draft.preset=key;chooseStyle();},
  reuse(){
    const card=current();
    reuseProfile=Object.fromEntries([...Object.keys(fieldNames),'avatar'].map(key=>[key,card[key]]));
    startDraw();
  }
});

