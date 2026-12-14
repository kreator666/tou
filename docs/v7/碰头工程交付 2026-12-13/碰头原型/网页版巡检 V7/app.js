const byId = id => document.getElementById(id);
const dialog = byId('dialog');
const sheet = byId('sheet');
const colors = ['#3264cc','#873ec1','#127f67','#ba4a36','#a05e1a','#3a4144'];
const styles = [
  ['动态名片','flow spectrum plasma mountain sunset tide','#087bcb'], ['理性主义','','#ddb35b'],
  ['多巴胺运动','','#fc6ca1'], ['高透玻璃','glass','#86b7ea'], ['字符艺术','ascii','#649d72'],
  ['像素风','','#ae85d7'], ['黑白半调','','#828582'], ['预留','','#ced1c6'], ['AI 作品','','#becbb7']
];
const names = {...Object.fromEntries(Object.entries(CARD_THEMES).map(([key,theme])=>[key,theme.name])),glass:'高透玻璃',ascii:'字符艺术',goldenTide:CARD_THEMES.sinkingTide.name};
const services = ['数字名片服务','AI 生成式艺术服务','人工定制设计服务','实体 NFC 卡服务'];
const newSession = () => ({cards:[],active:null,landscape:false,exchanges:[]});
let model = newSession();
let tab = 'home', flipped = false, lockedUntil = 0, taps = [];
let toastTimer, exchangeTimer;
let draft, previewMode, uploadCard, uploadImage, uploadType;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const current = () => model.cards.find(card => card.id === model.active);
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const image = (src, cls, alt) => /^data:image\/(png|jpeg|webp);base64,/.test(src || '') ? '<img class="'+cls+'" src="'+esc(src)+'" alt="'+alt+'">' : '';
const button = (label, action, cls = 'secondary', value = '') => '<button class="'+cls+'" data-act="'+action+'" data-value="'+esc(value)+'">'+esc(label)+'</button>';
const row = (label, detail, action, value = '') => '<button class="row" data-act="'+action+'" data-value="'+esc(value)+'"><strong>'+esc(label)+'</strong><small>'+esc(detail)+'</small></button>';

function toast(message) {
  const notice = byId('toast');
  (dialog.open ? dialog : document.body).append(notice);
  notice.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { byId('toast').textContent = ''; }, 2600);
}
function show(html) {
  sheet.innerHTML = html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  byId('toast').textContent = '';
}
function title(text) { return '<h2>'+esc(text)+'</h2>'; }
function avatar(card) { return image(card.avatar,'avatar','头像') || '<span class="avatar">'+esc(card.name?.[0] || '＋')+'</span>'; }
function identity(card) {
  const tags = (card.tags || '').split(/[/、，,]/).map(tag => tag.trim()).filter(Boolean);
  return '<div class="identity"><h1>'+esc(card.name)+'</h1><p>'+esc(card.role)+'</p><p>'+esc(card.org)+'</p><div class="tags">'+tags.map(tag => '<span>'+esc(tag)+'</span>').join('')+'</div></div>';
}
function backContent(card) {
  return '<small>碰头 / 名片背面</small>' + (card.art
    ? image(card.art,'art',esc(card.artType))+'<p>'+esc(card.artType)+'</p>'
    : '<div><h2>放一件能代表你的作品</h2><p>作品、个人标志或形象照都可以。</p></div>')
    +button(card.art ? '更换背面内容' : '了解如何上传','art','secondary',card.id);
}

function renderCard(card = current()) {
  byId('empty').hidden = Boolean(card);
  byId('live').hidden = !card;
  if (!card) return;
  byId('front').innerHTML = card.items ? renderIdentity(card) : '<small class="card-signature">碰头 / DIGITAL ID</small>'+avatar(card)+renderIdentity(card);
  const backdrop = byId('theme-backdrop');
  const previous = backdrop.firstElementChild?.dataset.cardTheme;
  if(previous!==card.preset) backdrop.innerHTML=themeArt(card.preset,true);
  backdrop.dataset.preset=card.preset;
  backdrop.parentElement.dataset.static=card.preset;
  updateMotionLabel(card.preset);
  byId('member-tools').innerHTML = memberTools();
  byId('back').innerHTML = backContent(card);
  byId('front').inert = flipped;
  byId('back').inert = !flipped;
  byId('scene').classList.toggle('landscape', model.landscape);
  byId('rotor').classList.toggle('flipped', flipped);
  byId('rotor').style.setProperty('--accent', card.color);
  byId('orient').textContent = model.landscape ? '转为竖版' : '转为横版';
  byId('flip').textContent = flipped ? '查看正面' : '查看背面';
  byId('ascii').hidden = card.preset !== 'ascii';
  if (card.preset === 'ascii') {
    const symbols = ' .:-=+*#%@';
    byId('ascii').textContent = Array.from({length:34},(_,y) => Array.from({length:90},(_,x) =>
      symbols[Math.max(0,9-Math.floor(Math.abs(y-12-Math.sin(x/10)*8))) ]).join('')).join('\n');
  }
}
reduced.addEventListener('change',()=>updateMotionLabel(byId('theme-backdrop').dataset.preset));

function navigate(next) {
  tab = next;
  document.querySelector('nav').hidden = tab === 'login';
  document.querySelectorAll('.page').forEach(page => { page.hidden = page.id !== tab; });
  document.querySelectorAll('nav button').forEach(btn => btn.setAttribute('aria-current', String(btn.dataset.tab === tab)));
  byId('main').scrollTop = 0;
  render();
}
function render() {
  const card = current();
  if (tab === 'home') { renderCard(); return; }
  if (tab === 'library') {
    byId(tab).innerHTML = title('名片夹')+folderShelf(card);
  }
  if (tab === 'profile') byId(tab).innerHTML = title('我的')+row('品牌标志','上传供静态模板共用的标志','brand-logo')+(card ? row(card.name,'个人资料与身份','edit') : row('个人账户','创建名片后添加个人身份','draw'))
    +row('我的名片资产',model.cards.length+' 张名片','tab','library')
    +row('个人网站','配置名片上的访问入口','website-edit')+row('作品与会员','管理展示内容','member-settings')+row('上传背面作品','作品、个人标志或形象照','art',card?.id)
    +row('我的生成作品','暂无已接入的生成服务','unavailable')+row('我的订单','查看订单状态','order-list')
    +row('交换记录',model.exchanges.length+' 次原型演示','history')+row('设置与帮助','名片翻面和作品上传','help')
    +'<p><a href="名片工作台/名片工作台_v5.html">打开动态名片工作台 ↗</a></p>';
}
function toggleFlip() {
  if (!current() || performance.now() < lockedUntil) return;
  lockedUntil = performance.now() + (reduced.matches ? 0 : 570);
  taps = [];
  flipped = !flipped;
  renderCard();
}
byId('scene').addEventListener('click', event => {
  if (event.target.closest('button') || performance.now() < lockedUntil) return;
  const now = performance.now();
  taps = taps.filter(time => now-time < 680);
  taps.push(now);
  if (taps.length === 3) toggleFlip();
});

function startDraw(preset) {
  draft = {...reuseProfile,color:colors[0],preset:PRESETS[preset]?preset:randomPreset()};
  reuseProfile = {};
  show(tutorialTitle(1,'抽卡与选色')+'<div class="draft" id="tone-card"><small>碰头 / NAME CARD</small><h3>待署名</h3></div><p>选一个你喜欢的主色</p><div class="swatches">'+colors.map((color,i) =>
    '<button class="swatch" style="--tone:'+color+'" aria-label="'+['蓝','紫','绿','红','橙','灰'][i]+'" aria-pressed="'+(i===0)+'" data-act="color" data-value="'+color+'"></button>').join('')
    +'<input type="color" aria-label="自定义主色" id="custom-color" value="'+colors[0]+'"></div>'+button('继续填写身份','compose','primary'));
  setTone(draft.color);
}
function setTone(color) {
  draft.color = color;
  byId('tone-card').style.background = 'linear-gradient(145deg,'+color+'30,#f7faef)';
  sheet.querySelectorAll('.swatch').forEach(btn => btn.setAttribute('aria-pressed',String(btn.dataset.value === color)));
  byId('custom-color').value = color;
}
function editor(card) {
  if (!card) return;
  draft = {...card};
  const slot = (key,label,tag='span') => '<'+tag+' role="textbox" aria-label="'+label+'" contenteditable="plaintext-only" data-field="'+key+'" data-placeholder="'+label+'">'+esc(draft[key])+'</'+tag+'>';
  show(title(draft.id ? '更新身份' : '给名片署名')
    +'<label for="bio-paste">资料粘贴框</label><textarea id="bio-paste" maxlength="1200" placeholder="粘贴一段自我介绍，例如：我叫陆景川，在山间工作室做产品设计。"></textarea>'
    +button('规则提取 · 演示','extract')+button('使用微信头像和昵称 · 演示','wechat')
    +'<div class="draft" style="border-color:'+esc(draft.color)+'"><small>点按名片文字可直接编辑</small><div id="draft-avatar">'+avatar(draft)+'</div><label>更换头像 <input type="file" id="avatar-file" accept="image/*"></label>'
    +slot('name','姓名','h3')+slot('role','主身份')+slot('org','组织或品牌')+slot('tags','职能标签，用 / 分隔')+slot('bio','个人简介')+'</div>'
    +button(draft.id ? '保存身份' : '生成我的名片','save-card','primary'));
  byId('bio-paste').value = draft.bio || '';
}
function fill(key,value) {
  draft[key] = value;
  sheet.querySelector('[data-field="'+key+'"]').textContent = value;
}
async function readImage(file, longWork = false) {
  const bitmap = await createImageBitmap(file);
  const scale = longWork
    ? Math.min(1, 1200 / bitmap.width, 12000 / bitmap.height, Math.sqrt(12000000 / (bitmap.width * bitmap.height)))
    : Math.min(1, 850 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(bitmap.width * scale));
  canvas.height = Math.max(1,Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/webp',.8);
}
sheet.addEventListener('input', event => {
  if (event.target.id === 'custom-color') setTone(event.target.value);
  if (event.target.dataset.field) draft[event.target.dataset.field] = event.target.textContent.trim().slice(0,1200);
});
sheet.addEventListener('change', async event => {
  const field = event.target;
  if (field.id === 'art-type') { uploadType = field.value; return; }
  if (!['avatar-file','art-file'].includes(field.id) || !field.files?.[0]) return;
  try {
    const result = await readImage(field.files[0], field.id === 'art-file');
    if (!dialog.open || !sheet.contains(field)) return;
    if (field.id === 'avatar-file') {
      draft.avatar = result;
      byId('draft-avatar').innerHTML = avatar(draft);
    } else {
      uploadImage = result;
      byId('art-preview').innerHTML = image(result,'upload-preview','作品预览');
    }
  } catch { toast('图片无法读取，请试试 JPG 或 PNG'); }
});
function upload(card) {
  if (!card) { show(title('先创建一张名片')+button('抽出空白名片','draw','primary')); return; }
  uploadCard = card;
  uploadImage = card.art;
  uploadType = card.artType || '代表作品';
  show(title('让名片背面展示你的作品')+'<p>在名片主体连续点三次，或点「查看背面」，就能看到这里上传的图片。</p><label>展示类型 <select id="art-type">'
    +['代表作品','个人标志','形象照片'].map(type => '<option'+(type===uploadType?' selected':'')+'>'+type+'</option>').join('')
    +'</select></label><p><label>选择图片 <input id="art-file" type="file" accept="image/*"></label></p><div id="art-preview">'+image(uploadImage,'upload-preview','作品预览')+'</div>'+button('保存到名片背面','save-art','primary'));
}
function showPreview(card, back) {
  previewMode = back;
  show(title(card.name)+(back?'':previewLabel(PRESETS[card.preset].motion,!reduced.matches))+'<div class="mini-card" style="--preview:'+esc(card.color)+'">'+(back ? backContent(card) : themeArt(card.preset,true)+avatar(card)+renderIdentity(card))+'</div>'
    +button(back ? '查看正面' : '查看背面','preview-flip','secondary',card.id)
    +(PRESETS[card.preset].motion ? button('打开实时动态预览','live-preview','secondary',card.id) : '')
    +button('编辑身份','edit','secondary',card.id)
    +button('编辑排版','layout','secondary',card.id)
    +button(card.id===model.active?'查看当前名片':'设为当前名片','activate','primary',card.id));
}
function exchange(status) {
  const statusLabels = {start:'发起交换',waiting:'等待交换',success:'交换成功',fail:'交换失败'};
  show(title(statusLabels[status])+'<p>原型状态演示 · 交换方式待确认</p>'
    +(status==='start' ? button('开始演示','waiting','primary')
    : status==='waiting' ? button('模拟成功','success','primary')+button('模拟失败','fail')
    : button('查看交换记录','history')+(status==='fail'?button('重试','waiting'):'')));
  clearTimeout(exchangeTimer);
  if (status==='waiting') exchangeTimer=setTimeout(() => recordExchange('fail'),30000);
}
function recordExchange(status) {
  model.exchanges.unshift({status,time:new Date().toLocaleString('zh-CN')});
  exchange(status);
}
dialog.addEventListener('close',()=>clearTimeout(exchangeTimer));

const actions = {
  draw:startDraw, color:setTone, compose:()=>nameStep(),
  orient(){ model.landscape=!model.landscape; render(); },
  flip:toggleFlip,
  edit(value){ editor(model.cards.find(card=>card.id===value) || current()); },
  extract(){
    const bio=byId('bio-paste').value.trim();
    if (!bio) return toast('先粘贴一段自我介绍');
    fill('bio',bio);
    const name=bio.match(/(?:我叫|我是|姓名[：:])\s*([^，。！？、\s]{2,8})[，。！？、\s]/);
    const role=bio.match(/(?:从事|负责|做|主身份[：:])\s*([^，。！？\n]{2,25})/);
    const org=bio.match(/(?:就职于|在|组织[：:])\s*([^，。！？\n]{2,24}?)(?:做|从事|负责|[，。！？\n]|$)/);
    if(name) fill('name',name[1]);
    if(role) fill('role',role[1]);
    if(org) fill('org',org[1]);
    toast('已填入简介和可识别的信息，请核对');
  },
  wechat(){
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 120;
    const context = canvas.getContext('2d');
    context.fillStyle = '#d1dbbe';
    context.fillRect(0,0,120,120);
    context.fillStyle = '#293e33';
    context.font = '52px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('林',60,62);
    draft.avatar = canvas.toDataURL('image/png');
    fill('name','陆景川');
    byId('draft-avatar').innerHTML = avatar(draft);
    toast('已填入微信演示头像和昵称');
  },
  'save-card'(){
    if(!draft.name?.trim()) return toast('请在名片上填写姓名');
    const {pastedText, ...cardFields} = draft;
    const card={...cardFields,id:draft.id||(crypto.randomUUID?.() || Date.now().toString(36))};
    if(draft.id) model.cards=model.cards.map(item=>item.id===card.id?card:item);
    else { model.cards.push(card); model.active=card.id; flipped=false; }
    dialog.close(); navigate(draft.id?tab:'home');
  },
  art(value){ upload(model.cards.find(card=>card.id===value) || current()); },
  'save-art'(){
    if(!uploadImage) return toast('请先选择图片');
    Object.assign(uploadCard,{art:uploadImage,artType:uploadType});
    dialog.close(); render(); toast('已保存到名片背面');
  },
  box(value){
    const [label,keys]=styles[Number(value)];
    const cards=model.cards.filter(card=>keys.split(' ').includes(card.preset));
    show(title(label)+(cards.length ? cards.map(card=>row(card.name,(card.id===model.active?'当前使用 · ':'已收藏 · ')+names[card.preset],'preview',card.id)).join('') : '<p>这个盒子还没有名片。</p>')
      +keys.split(' ').filter(Boolean).map(key=>button('以 '+names[key]+' 创建','new-preset','secondary',key)).join(''));
  },
  'new-preset'(value){ editor({preset:value,color:PRESETS[value].colors[1]}); },
  preview(value){ showPreview(model.cards.find(card=>card.id===value),false); },
  'preview-flip'(value){ showPreview(model.cards.find(card=>card.id===value),!previewMode); },
  'live-preview'(value){
    const card=model.cards.find(item=>item.id===value);
    show(title('实时预览 · '+names[card.preset])+'<div id="preview-stage" class="preview-stage"></div>'+button('设为当前名片','activate','primary',value));
    const stage=byId('preview-stage');
    const scene=byId('scene');
    const marker=document.createComment('名片原位置');
    scene.before(marker);
    stage.append(byId('motion-label'),scene);
    flipped=false;
    renderCard(card);
    restoreLiveStage=()=>{
      marker.replaceWith(byId('motion-label'),scene);
      restoreLiveStage=undefined;
      flipped=false;
    };
    const tick=()=>{
      if(!marker.isConnected)return;
      if(!stage.isConnected || !dialog.open){
        restoreLiveStage();
        render();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  },
  activate(value){
    model.active=value; flipped=false; dialog.close(); navigate('home');
  },
  exchange:()=>exchange('start'), waiting:()=>exchange('waiting'),
  success:()=>recordExchange('success'), fail:()=>recordExchange('fail'),
  history(){
    clearTimeout(exchangeTimer);
    show(title('交换记录')+(model.exchanges.map(item=>'<div class="row">'+(item.status==='success'?'交换成功':'交换失败')+'<br><small>'+esc(item.time)+'</small></div>').join('')||'<p>暂无交换记录。</p>'));
  },
  service(value){ show(title(services[Number(value)])+'<p>服务详情、价格、支付与交付方式待确认。</p>'); },
  'order-list'(){ show(title('我的订单')+'<p>暂无订单。</p><small>订单列表预留待付款、处理中、已完成状态。</small>'); },
  tab(value){ dialog.close(); navigate(value); },
  help(){ show(title('设置与帮助')+'<p>在名片主体连续点三次即可翻面。也可以使用名片下方的「查看背面」。从「我的」或名片背面上传图片。</p>'); }
};
document.addEventListener('click',event=>{
  const btn=event.target.closest('button[data-act],button[data-tab]');
  if(!btn) return;
  if(btn.dataset.tab) navigate(btn.dataset.tab);
  else actions[btn.dataset.act]?.(btn.dataset.value);
});
