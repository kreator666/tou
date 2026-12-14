const storeKey = 'pengtou-v7';
const identityFields = {name:'姓名',role:'身份或职位',org:'公司',bio:'简介',phone:'电话',wechat:'微信',email:'邮箱'};
const workshopTemplates = ['简约理性','几何科技','经典居中'];
let receivedShare;
let identityReturn;
let work;
let shareFields;
let drag;
let selectedBlock;
let practice;
let checkout;
let firstCard = false;
let assetTarget;
let returnToEditor = false;
const newV7State = () => ({profile:{},cards:[],active:null,designs:[],templates:[],received:[],tutorial:{},member:false,appearance:'system',assets:[],orders:[]});
let state = newV7State();
try { Object.assign(state, JSON.parse(localStorage.getItem(storeKey) || '{}')); } catch {}
function persist() {
  try { localStorage.setItem(storeKey, JSON.stringify(state)); return true; }
  catch { toast('本次改动保留在会话中，设备存储不可写或空间不足。'); return false; }
}
function syncCards() { model.cards = state.cards; model.active = state.active; model.member = state.member; }
const uid = () => crypto.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
const fieldsMarkup = values => Object.entries(values).filter(([,value]) => value).map(([key,value]) =>
  '<p><strong>'+esc(identityFields[key] || key)+'</strong> '+esc(value)+'</p>').join('');
function list(items, action, empty) {
  return items.map(item => row(item.name || item.fields?.name || '名片', '', action, item.id)).join('') || '<p>'+empty+'</p>';
}
function identityForm(returnTo) {
  identityReturn = returnTo;
  show(title('填写个人身份')
    +'<label>粘贴一段自我介绍、简历摘要或联系方式<textarea id="v7-paste" rows="4"></textarea></label>'
    +button('识别并填入','v7-extract')+'<p id="v7-recognition" role="status"></p>'
    +Object.entries(identityFields).map(([key,label]) => '<label>'+label+'<input data-profile="'+key+'" value="'+esc(state.profile[key])+'"></label>').join('')
    +'<div id="v7-pixel"></div>'+button('保存到我的信息资产','v7-save-profile','primary'));
  sheet.querySelector('[data-profile="name"]').addEventListener('input',refreshPixel);
  refreshPixel();
}
function refreshPixel() {
  const name=sheet.querySelector('[data-profile="name"]').value.trim();
  byId('v7-pixel').innerHTML=name?pixelAvatar(name):'';
}
function identify(raw) {
  const values = {};
  for (const [key,label] of Object.entries(identityFields)) {
    const aliases = key === 'role' ? '身份或职位|职位|身份' : label;
    const match = raw.match(new RegExp('(?:^|[\\n，；])\\s*(?:'+aliases+')[：:]\\s*([^\\n，；]+)'));
    if (match) values[key] = match[1].trim();
  }
  values.name ||= raw.match(/(?:我叫|我是)\s*([\u4e00-\u9fff]{2,6})(?=[，。；\s]|$)/)?.[1];
  values.email ||= raw.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0];
  values.phone ||= raw.match(/(?:^|\D)(1[3-9]\d{9})(?!\d)/)?.[1];
  return values;
}
function beginCard(template) {
  selectedBlock = undefined;
  practice=undefined;
  work = {kind:'dynamic', color:'#16D9B5', preset:template?.preset || 'flow',
    layoutPreset:template?.layoutPreset || 'oversized', layoutMode:template?.layoutMode, showPrefixes:template?.showPrefixes, items:template?.items ? structuredClone(template.items) : [], side:'front'};
  show(title('① 选择主色')+'<label>主色<input id="v7-color" type="color" value="'+esc(work.color)+'"></label>'
    +'<div id="v7-tone" class="v7-tone">名片预览</div>'+button('继续排版','v7-compose','primary'));
  const update = () => { work.color = byId('v7-color').value; byId('v7-tone').style.background = work.color; };
  byId('v7-color').addEventListener('input',update);
  update();
}
function layoutItems(key, items) {
  const order = layoutPresets[key][1];
  const visible = [...order, ...Object.keys(identityFields).filter(field => !order.includes(field))];
  const fields = visible.map((field,index) => {
    const old = items.find(item => item.field === field);
    return {...old,id:field,field,x:10+index%2*40,y:10+Math.floor(index/2)*20,
      size:old?.size || (field === 'name' ? 22 : 14), hidden:old?.hidden ?? !order.includes(field)};
  });
  return fields.concat(items.filter(item => !item.field));
}
function itemText(item) { return item.text ?? work.fields?.[item.field] ?? ''; }
const isGrid = card => card.kind==='static' || card.layoutMode==='grid';
function gridSpan(item) {
  return [1,2,4].includes(item.span)?item.span:1;
}
function gridWidth(card,item) {
  return isGrid(card)?Math.min(22+(gridSpan(item)-1)*25,97-item.x):97-item.x;
}
function canPlace(items,item,x,y,span=gridSpan(item)) {
  return x+25*(span-1)<=80 && !items.some(other=>other!==item && !other.hidden && other.y===y
    && x<other.x+25*gridSpan(other) && other.x<x+25*span);
}
function gridCells(card) {
  return '<div class="v7-grid-cells">'+Array.from({length:20},(_,index)=>{
    const col=index%4,row=Math.floor(index/4),x=5+col*25,y=10+row*17;
    const item=card.items.find(entry=>!entry.hidden && entry.y===y && x>=entry.x && x<entry.x+25*gridSpan(entry));
    const state=item?(item.id===selectedBlock?'selected':'occupied'):'empty';
    const status=item?'，'+(identityFields[item.field]||'文本')+'占用':'，空闲';
    return '<button type="button" class="v7-grid-'+state+'" data-act="v7-grid-cell" data-value="'+index
      +'" aria-label="第 '+(row+1)+' 行，第 '+(col+1)+' 列'+status+'"></button>';
  }).join('')+'</div>';
}
function cardFace(card, mode='view') {
  const editor=mode==='edit';
  const portrait=card.kind!=='static' && !model.landscape;
  return '<div '+(mode!=='view'?'id="v7-canvas" ':'')+(editor?'data-editor ':'')+'class="v7-face '+(portrait?'v7-portrait':'v7-landscape')
    +(isGrid(card)?' v7-grid-layout':'')+(editor && isGrid(card)?' v7-fixed-grid':'')+(card.kind==='static'?' v7-print':'')+'" style="--card-color:'+esc(card.color)+'">'
    +(card.kind!=='static'?surfaceMarkup(card.surface,card.surfaceStrength??card.surfaceOpacity??50,card.surfaceColor,card.surfaceOpacity):'')
    +(editor && isGrid(card)?gridCells(card):'')
    +(card.kind!=='static' && !card.hideAvatar?'<div class="v7-face-avatar v7-avatar-'+avatarPosition(card.avatarPosition)+'"'+(editor?' data-v7-avatar':'')+avatarOffset(card)+'>'+(image(card.avatar,'avatar','头像') || pixelAvatar(cardFields(card).name || ''))+'</div>':'')
    +card.items.filter(item=>!item.hidden).map(item=>{
      const text=item.text ?? card.fields?.[item.field] ?? '';
      const label=card.showPrefixes && item.field && text ? identityFields[item.field]+'：'+text : text;
      return '<span class="v7-block'+(editor && item.id===selectedBlock?' v7-selected':'')+'"'
        +(mode!=='view'?' data-block="'+esc(item.id)+'"':'')
        +' style="--block-x:'+item.x+'%;--block-width:'+gridWidth(card,item)+'%;left:'+item.x+'%;top:'+item.y+'%;font-size:'+item.size+'px">'+esc(label)+'</span>';
    }).join('')+'</div>';
}
const avatarPositions={tr:'右上',tl:'左上',br:'右下',bl:'左下'};
function avatarPosition(key) { return Object.hasOwn(avatarPositions,key)?key:'tr'; }
function avatarOffset(card) {
  if(!Number.isFinite(card.avatarX)||!Number.isFinite(card.avatarY))return '';
  return ' style="left:'+card.avatarX+'%;top:'+card.avatarY+'%;right:auto;bottom:auto"';
}
function optionList(values, selected) {
  return Object.entries(values).map(([key,label])=>'<option value="'+esc(key)+'"'+(key===selected?' selected':'')+'>'+esc(label)+'</option>').join('');
}
function appearanceControls(card) {
  return '<details class="v7-appearance"><summary>头像与表面</summary>'
    +'<label><input id="v7-avatar-visible" type="checkbox" '+(!card.hideAvatar?'checked':'')+'>显示头像</label>'
    +'<label>头像位置<select id="v7-avatar-position">'+optionList(avatarPositions,avatarPosition(card.avatarPosition))+'</select></label>'
    +'<label>动态背景<select id="v7-theme">'+optionList(Object.fromEntries(Object.entries(CARD_THEMES).map(([key,value])=>[key,value.name])),card.preset==="goldenTide"?"sinkingTide":card.preset)+'</select></label>'
    +'<label>表面风格<select id="v7-surface-style">'+optionList(surfaceStyles,card.surface||'motion')+'</select></label>'
    +'<label>表面强度 <output id="v7-surface-value">'+(card.surfaceStrength??card.surfaceOpacity??50)+'%</output><input id="v7-surface-opacity" type="range" min="0" max="100" value="'+(card.surfaceStrength??card.surfaceOpacity??50)+'"></label>'
    +'</details>';
}
function canvas() { return cardFace(work,'edit'); }
function drawCanvas() { byId('v7-canvas').outerHTML = canvas(); }
function editorV7() {
  const isStatic = work.kind === 'static';
  const grid=isGrid(work);
  const guide = grid ? '网格磁吸排版' : '自由排版';
  const help = Boolean(practice) && !isStatic;
  show(title(help ? guide+'教学' : isStatic ? '磁吸编辑器' : '动态名片工作台')
     +(!isStatic && !help ? '<div class="v7-mode">'+button('自由排版','v7-mode',grid?'secondary':'primary','free')+button('网格排版','v7-mode',grid?'primary':'secondary','grid')+'</div>' : '')
    +(help ? '<p>'+guide+'。'+(grid?'勾选文字上卡。拖动卡上的标签吸附到网格，也可选中标签后轻点目标位置。':'拖一项资料上卡，新增文本框并调整字号。')+'</p>'+button('跳过教学','v7-guide-done')+button('完成教学','v7-guide-done') : '')
    +(isStatic ? '<p>成品参考尺寸 85 × 54 mm（宽 × 高）。虚线为原型可印区，生产出血以供应商规格为准。</p>' : '')
    +'<label>排版<select id="v7-layout">'+Object.entries(layoutPresets).map(([key,[label]]) =>
      '<option value="'+key+'"'+(key===work.layoutPreset?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'
    +(work.undo ? button('撤销重排','v7-undo') : '')
    +(isStatic?canvas():displayStage(work,'edit'))
    +(!isStatic && !help?appearanceControls(work):'')
    +(grid?'<small>着色格已占用，高亮格为当前选中项。</small>':'')
    +'<p id="v7-editor-status" role="status"></p>'
    + '<label class="v7-prefix"><input id="v7-prefix" type="checkbox" '+(work.showPrefixes?'checked':'')+'>显示字段前缀（如「微信：」）</label>'
    +(grid ? compactGridControls() : '<div class="v7-items">'+work.items.map(item => '<div class="row" data-item="'+esc(item.id)+'">'
      +'<label><input type="checkbox" data-edit="visible" '+(item.hidden?'':'checked')+'>上卡 · '+esc(identityFields[item.field] || '自定义文本')+'</label>'
      +'<button draggable="true" data-source="'+esc(item.id)+'">拖到画布</button>'
      +'<label>文字<input maxlength="200" data-edit="text" value="'+esc(itemText(item))+'"></label>'
      +'<label>字号<input type="number" min="10" max="40" data-edit="size" value="'+item.size+'"></label></div>').join('')+'</div>')
    +button('新增文本框','v7-add-text')+(!help?button('另存为模板','v7-save-template'):'')
    +(!isStatic && !help ? button('上传作品','v7-editor-upload','secondary','image')+button('上传视频','v7-editor-upload','secondary','video') : '')
    +(isStatic?button('联系设计师处理','v7-workshop-option','secondary','designer'):'')
    +(!help?button(isStatic?'预览实体效果':'预览动态名片','v7-preview','primary'):''));
  byId('v7-theme')?.addEventListener('change',event=>{
    work.preset=event.target.value;
    byId('v7-canvas').parentElement.outerHTML=displayStage(work,'edit');
    syncBackdrops();
  });
  for(const [id,field] of Object.entries({'v7-avatar-position':'avatarPosition','v7-surface-style':'surface','v7-surface-opacity':'surfaceStrength','v7-avatar-visible':'hideAvatar'})){
    byId(id)?.addEventListener('input',event=>{
      const control=event.target;
      if(field==='avatarPosition'){delete work.avatarX;delete work.avatarY;}
      work[field]=control.type==='checkbox'?!control.checked:control.type==='range'?Number(control.value):control.value;
      byId('v7-surface-value').value=(work.surfaceStrength??work.surfaceOpacity??50)+'%';
      drawCanvas();
    });
  }
  byId('v7-span')?.addEventListener('change',event=>{
    const item=work.items.find(entry=>entry.id===selectedBlock);
    const span=Number(event.target.value);
    if(!canPlace(work.items,item,item.x,item.y,span)){
      event.target.value=gridSpan(item);
      byId('v7-editor-status').textContent='空间不足，请先把文字移到空位。';return;
    }
    item.span=span;drawCanvas();
  });
  byId('v7-prefix').addEventListener('change',event=>{work.showPrefixes=event.target.checked;drawCanvas();});
  byId('v7-layout').addEventListener('change',event => {
    const key = event.target.value;
    if (work.items.some(item=>item.moved) && !confirm('切换母版会重排手动位置。继续切换？')) {
      event.target.value = work.layoutPreset; return;
    }
    work.undo = {layoutPreset:work.layoutPreset, items:structuredClone(work.items)};
    work.items = layoutItems(key,work.items);
    work.layoutPreset = key;
    if(grid) snapItems(work);
    editorV7();
  });
}
function compactGridControls() {
  const selected=work.items.find(item=>item.id===selectedBlock);
  return '<div class="v7-field-chips">'+work.items.map(item=>
    '<label data-item="'+esc(item.id)+'"><input type="checkbox" data-edit="visible" '+(item.hidden?'':'checked')+'>'+esc(identityFields[item.field] || '文本')+'</label>').join('')
    +'</div>'+(selected?'<div class="v7-inline" data-item="'+esc(selected.id)+'"><label>文字<input maxlength="200" data-edit="text" value="'+esc(itemText(selected))+'"></label>'
      +'<label>字号<input type="number" min="10" max="40" data-edit="size" value="'+selected.size+'"></label>'
      +'<label>占格<select id="v7-span">'+[1,2,4].map(n=>'<option '+(gridSpan(selected)===n?'selected ':'')+'value="'+n+'">'+n+' 格</option>').join('')+'</select></label></div>':'');
}
function snapPoint(x,y) {
  return {x:5+25*Math.max(0,Math.min(3,Math.round((x-5)/25))),y:10+17*Math.max(0,Math.min(4,Math.round((y-10)/17)))};
}
function snapItems(card) {
  const places=Array.from({length:20},(_,index)=>({x:5+index%4*25,y:10+Math.floor(index/4)*17}));
  const placed=[];
  for(const item of card.items.filter(item=>!item.hidden)){
    const candidates=places.filter(point=>canPlace(placed,item,point.x,point.y));
    const point=candidates.sort((a,b)=>Math.hypot(a.x-item.x,a.y-item.y)-Math.hypot(b.x-item.x,b.y-item.y))[0];
    if(!point){item.hidden=true;continue;}
    Object.assign(item,point);
    placed.push(item);
  }
}
function gridPoint(event) {
  const area=byId('v7-canvas').getBoundingClientRect();
  const x=(event.clientX-area.left)*100/area.width;
  const y=(event.clientY-area.top)*100/area.height;
  return isGrid(work)?snapPoint(x,y):{x:Math.max(0,Math.min(95,x)),y:Math.max(0,Math.min(95,y))};
}
function place(item,event) {
  placeAt(item,gridPoint(event));
}
function placeAt(item,point) {
  if(isGrid(work) && !canPlace(work.items,item,point.x,point.y)){
    editorV7();
    byId('v7-editor-status').textContent='这个网格已占用，试试旁边的位置。';
    return;
  }
  Object.assign(item,point,{hidden:false,moved:true});
  selectedBlock=item.id;
  editorV7();
  byId('v7-editor-status').textContent=isGrid(work)?'已吸附到网格':'已更新位置';
}
sheet.addEventListener('dragstart',event => {
  const id = event.target.closest('[data-source]')?.dataset.source;
  if (id) event.dataTransfer.setData('text/plain',id);
});
sheet.addEventListener('dragover',event => { if(event.target.closest('#v7-canvas')) event.preventDefault(); });
sheet.addEventListener('drop',event => {
  if (!event.target.closest('#v7-canvas')) return;
  event.preventDefault();
  const item=work.items.find(item=>item.id===event.dataTransfer.getData('text/plain'));
  if(item) place(item,event);
});
sheet.addEventListener('pointerdown',event => {
  const avatar=event.target.closest('[data-v7-avatar]');
  if(avatar && byId('v7-layout')){
    avatar.setPointerCapture(event.pointerId);
    drag={avatar,pointer:event.pointerId,x:event.clientX,y:event.clientY};
    return;
  }
  const id=event.target.dataset.block;
  if (id && byId('v7-layout')) {
    event.target.setPointerCapture(event.pointerId);
    drag = {id,pointer:event.pointerId,x:event.clientX,y:event.clientY};
  }
});
sheet.addEventListener('pointerup',event => {
  if(drag?.pointer!==event.pointerId) return;
  if(drag.avatar){
    if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>4) moveAvatar(event);
    drag=undefined;
    return;
  }
  const item=work.items.find(item=>item.id===drag.id);
  const moved=Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>4;
  drag=undefined;
  if(item && moved) { dragClick = true; setTimeout(()=>{dragClick=false;},0); place(item,event); }
});
function moveAvatar(event) {
  const area=byId('v7-canvas').getBoundingClientRect();
  const x=Math.max(0,Math.min(area.width-drag.avatar.offsetWidth,event.clientX-area.left-drag.avatar.offsetWidth/2));
  const y=Math.max(0,Math.min(area.height-drag.avatar.offsetHeight,event.clientY-area.top-drag.avatar.offsetHeight/2));
  work.avatarX=x/area.width*100;
  work.avatarY=y/area.height*100;
  Object.assign(drag.avatar.style,{left:work.avatarX+'%',top:work.avatarY+'%',right:'auto',bottom:'auto'});
}
let dragClick=false;
sheet.addEventListener('pointermove',event=>{
  if(drag?.pointer!==event.pointerId || !byId('v7-layout')) return;
  if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<4)return;
  if(drag.avatar){moveAvatar(event);return;}
  const {x,y}=gridPoint(event);
  event.target.style.setProperty('--block-x',x+'%');
  event.target.style.left=x+'%';
  event.target.style.top=y+'%';
  event.target.classList.add('v7-dragging');
});
sheet.addEventListener('click',event=>{
  if(dragClick || !work || !isGrid(work) || !byId('v7-layout') || !event.target.closest('#v7-canvas') || event.target.closest('[data-act="v7-grid-cell"]'))return;
  const id=event.target.dataset.block;
  if(id){selectedBlock=id;editorV7();return;}
  const selected=work.items.find(item=>item.id===selectedBlock);
  if(selected)place(selected,event);
});
sheet.addEventListener('pointercancel',()=>{if(drag && byId('v7-layout'))drawCanvas();drag=undefined;});
sheet.addEventListener('input',event => {
  const source=event.target;
  const item=work?.items.find(item=>item.id===source.closest('[data-item]')?.dataset.item);
  if(!item) return;
  if(source.dataset.edit==='visible') {item.hidden=!source.checked;if(isGrid(work))snapItems(work);}
  if(source.dataset.edit==='text') item.text=source.value;
  if(source.dataset.edit==='size') item.size=Math.min(40,Math.max(10,Number(source.value)||14));
  drawCanvas();
});
function cardFields(card) {
  return Object.fromEntries(Object.keys(identityFields).map(key => {
    const item=card.items?.find(entry=>entry.field===key);
    return [key,item?.text ?? card.fields?.[key] ?? card[key] ?? ''];
  }).filter(([,value])=>value));
}
function cardTiles(cards, action, empty) {
  if (!cards.length) return '<p>'+empty+'</p>';
  return '<div class="v7-card-shelf">'+cards.map(card=>
    '<button class="v7-card-tile" data-act="'+action+'" data-value="'+esc(card.id)+'">'
    +'<span class="v7-tile-art">'+(card.kind==='dynamic'?themeArt(card.preset):'')+'</span>'
    +'<strong>'+esc(card.name || '未命名名片')+'</strong>'
    +(card.id && card.id===state.active?' <small>当前使用</small>':'')+'</button>').join('')+'</div>';
}
function displayStage(card, mode) {
  return '<div class="v7-preview">'+(card.kind==='static'?'':themeArt(card.preset,true))+cardFace(card,mode)+'</div>';
}
function cardDetail(card) {
  if (!card) return;
  show(title('名片详情')+displayStage(card)
    +fieldsMarkup(cardFields(card))+button('编辑','v7-edit','primary',card.id)+button('分享','v7-share','secondary',card.id)
    +button('设为当前名片','activate','secondary',card.id));
}
function showShare(card) {
  const fields=cardFields(card);
  const selected=Object.fromEntries(Object.entries(fields).filter(([key])=>shareFields.has(key)));
  show(title('分享范围')+button('共享全部名片信息','v7-all','secondary',card.id)
    +button('自选共享项','v7-custom','secondary',card.id)
    +Object.entries(fields).map(([key,value])=>'<label><input type="checkbox" data-share="'+key+'" '+(shareFields.has(key)?'checked':'')+'>'+esc(identityFields[key])+' · '+esc(value)+'</label>').join('')
    +'<h3>接收方预览</h3><div id="v7-share-preview">'+fieldsMarkup(selected)+'</div>'
    +button('生成分享链接','v7-link','primary',card.id));
  sheet.querySelectorAll('[data-share]').forEach(input=>input.addEventListener('change',()=>{
    if(input.checked) shareFields.add(input.dataset.share); else shareFields.delete(input.dataset.share);
    byId('v7-share-preview').innerHTML=fieldsMarkup(Object.fromEntries(Object.entries(fields).filter(([key])=>shareFields.has(key))));
  }));
}
function receive(data) {
  receivedShare=data;
  const saved=state.received.some(item=>item.id===data.id);
  show(title('收到的名片')+fieldsMarkup(data.fields)+button(saved?'已保存 · 前往名片夹':'保存到名片夹',
    saved?'tab':'v7-receive','primary',saved?'library':'')+button('下载联系人 .vcf','v7-vcard')+'<p id="v7-download-note" role="status">下载后，从浏览器下载列表打开文件，再按系统提示导入。</p>');
}
const baseCardIdentity=renderIdentity;
renderIdentity=card=>{
  if(!card.items) return baseCardIdentity(card);
  return cardFace(card);
};
const baseRenderV7=renderBase;
render=function () {
  if (tab==='home' || tab==='login') return baseRenderV7();
  if(tab==='library') byId(tab).innerHTML=title('名片夹')+button('新建名片','v7-new','primary')
    +'<h3>我的名片</h3>'+cardTiles(state.cards,'v7-detail','暂无名片')
    +'<h3>动态模板</h3>'+Object.keys(CARD_THEMES).map(key=>row(names[key],'预览或使用','v7-dynamic',key)).join('')
    +'<h3>我的模板</h3>'+list(state.templates,'v7-template','暂无自存模板')
    +'<h3>收到的名片</h3>'+button('打开收到的 URL','v7-open-url')+list(state.received,'v7-open-received','暂无收到的名片');
  if(tab==='workshop') byId(tab).innerHTML=title('名片工坊')
    +'<div class="v7-card-shelf">'
    +button('联系设计师','v7-workshop-option','v7-card-tile','designer')
    +button('使用名片设计 Skill','v7-workshop-option','v7-card-tile','skill')+'</div>'
    +'<h3>名片系列</h3>'+cardTiles(workshopTemplates.map((name,id)=>({name,id})),'v7-static','暂无系列')
    +'<h3>已保存的设计</h3>'+cardTiles(state.designs.filter(item=>item.status!=='realized'),'v7-edit-static','暂无保存的设计')
    +'<h3>已落地的设计</h3>'+cardTiles(state.designs.filter(item=>item.status==='realized'),'v7-edit-static','暂无已落地的设计');
  if(tab==='profile') byId(tab).innerHTML=title('我的')+row('我的订单','查看订单列表','order-list')
    +row('我的信息资产','维护身份、作品与视频','v7-assets')+row('设置','缓存、导出及外观','v7-settings')
    +row('帮助','操作说明与常见问题','v7-help')
    +'<p><a href="名片工作台/名片工作台_v7.html">打开动态名片工作台 V7 ↗</a></p>';
};
function download(name, data) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url; link.download=name; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function setAppearance(value) {
  state.appearance=value;
  document.documentElement.dataset.appearance=value;
}
function workshopStart(index) {
  practice=undefined;
  const layoutPreset=['minimal','modular','centered'][index];
  work={kind:'static',name:workshopTemplates[index],layoutPreset,color:'#F6F6EE',fields:{...state.profile},
    items:layoutItems(layoutPreset,[])};
  snapItems(work);
  state.profile.name ? editorV7() : identityForm('static');
}
function updateItemsCheckbox() {
  for(const item of work.items.filter(item=>!item.hidden)) {
    const block=byId('v7-canvas').querySelector('[data-block="'+item.id+'"]');
    if(work.kind==='static' && (block.offsetLeft<8 || block.offsetTop<8
      || block.offsetLeft+block.offsetWidth>byId('v7-canvas').clientWidth-8
      || block.offsetTop+block.offsetHeight>byId('v7-canvas').clientHeight-8)) block.classList.add('v7-overflow');
  }
}
Object.assign(actions,{
  'v7-first'(){firstCard=true;state.profile.name ? beginCard() : identityForm('onboarding');},
  'v7-restart'(){
    show(title('重新开始交互检查')+'<p>选择要检查的路径。仅在清空时删除本机 V7 原型数据。</p>'
      +button('从零建立第一张名片','v7-first')+button('打开收到的 URL','v7-open-url')
      +button('清空本机测试数据','v7-reset'));
  },
  'v7-reset'(){
    if(!confirm('清空本机 V7 的资料、名片、模板和收卡记录？'))return;
    state=newV7State();work=undefined;receivedShare=undefined;assetTarget=undefined;returnToEditor=false;
    history.replaceState(null,'',location.href.split('#')[0]);
    syncCards();setAppearance(state.appearance);persist();navigate('home');actions['v7-first']();
  },
  'login-empty'(){navigate('home'); if(!state.profile.name) identityForm('onboarding');},
  'login-existing'(){navigate('home');},
  'v7-extract'(){
    const values=Object.entries(identify(byId('v7-paste').value)).filter(([,value])=>value);
    const status=byId('v7-recognition');
    if(!values.length) {status.textContent='未识别到字段，原文已保留，可手动填写。';return;}
    const inputs=values.map(([key,value])=>[sheet.querySelector('[data-profile="'+key+'"]'),value]);
    if(inputs.some(([input,value])=>input.value.trim() && input.value.trim()!==value)
      && !confirm('覆盖本次识别到且与表单不同的字段？')) return;
    for(const [input,value] of inputs) input.value=value;
    refreshPixel();
    status.textContent='已填入候选资料，可继续修改后保存。';
  },
  'v7-save-profile'(){
    const next=Object.fromEntries([...sheet.querySelectorAll('[data-profile]')].map(input=>[input.dataset.profile,input.value.trim()]));
    if(!next.name) {toast('请填写姓名');return;}
    state.profile=next;
    persist();
    if(identityReturn==='static'){work.fields={...next};editorV7();return;}
    if(identityReturn==='compose'){actions['v7-compose']();return;}
    if(identityReturn==='assets'){actions['v7-assets']();return;}
    show(title('两种排版方式')
      +row('自由排版','在练习画布上拖动文字','v7-practice','free')
      +row('磁吸规整排版','在练习画布上试用网格','v7-practice','grid')
      +button(firstCard?'开始建立第一张名片':'继续建立第一张名片','v7-start-first')+button('稍后建卡','tab','home'));
  },
  'v7-start-first'(){beginCard();},
  'v7-new'(){beginCard();},
  'v7-compose'(){
    if(!state.profile.name){identityForm('compose');return;}
    work.fields={...state.profile};
    if(!work.items.length) work.items=layoutItems(work.layoutPreset,[]);
    editorV7();
  },
  'v7-grid-cell'(index){
    const item=work.items.find(entry=>entry.id===selectedBlock && !entry.hidden);
    if(!item){byId('v7-editor-status').textContent='先点选卡面上的文字，再选择格子。';return;}
    placeAt(item,{x:5+Number(index)%4*25,y:10+Math.floor(Number(index)/4)*17});
  },
  'v7-mode'(mode){work.layoutMode=mode;work.guide=false;if(isGrid(work))snapItems(work);editorV7();},
  'v7-practice'(mode){
    practice=mode;
    selectedBlock=undefined;
    work={kind:'dynamic',preset:'flow',color:'#16D9B5',layoutPreset:'oversized',layoutMode:mode,
      fields:{name:state.profile.name || '林岚蓝',role:state.profile.role || '设计师'},items:layoutItems('oversized',[])};
    if(isGrid(work))snapItems(work);
    editorV7();
  },
  'v7-guide-done'(){
    practice=undefined;
    work=undefined;
    show(title('排版教学')+button('自由排版','v7-practice','secondary','free')
      +button('网格排版','v7-practice','secondary','grid')+button('开始建卡','v7-start-first','primary'));
  },
  'v7-add-text'(){work.items.push({id:uid(),text:'新文本',size:14,x:20,y:65});selectedBlock=work.items.at(-1).id;if(isGrid(work))snapItems(work);editorV7();},
  'v7-detail'(id){cardDetail(id?state.cards.find(card=>card.id===id):current());},
  layout(id){actions['v7-edit'](id || current()?.id);},
  'v7-edit'(id){
    practice=undefined;
    const card=state.cards.find(card=>card.id===id);
    if(!card) return;
    work=structuredClone(card);
    selectedBlock=undefined;
    editorV7();
  },
  'v7-preview'(){
    const isStatic=work.kind==='static';
    show(title(isStatic?'实体效果预览':'③ 动态名片预览')+displayStage(work,'preview')
      +'<p id="v7-preflight" role="status"></p>'
      +button('返回排版','v7-return')+button(isStatic?'保存工坊设计':'保存名片','v7-save','primary')
      +(isStatic?button('准备下单','v7-order-start'):''));
    updateItemsCheckbox();
    if(sheet.querySelector('.v7-overflow')) byId('v7-preflight').textContent='红框文字超出原型可印区，请返回编辑修正。';
  },
  'v7-return'(){editorV7();},
  'v7-save'(){
    const isStatic=work.kind==='static';
    if(sheet.querySelector('.v7-overflow')){toast('请先修正超界内容');return;}
    const id=work.id || uid();
    const {undo,guide,...data}=work;
    const next={...structuredClone(data),id,name:isStatic?work.name:cardFields(work).name || '未命名名片'};
    const entries=isStatic?state.designs:state.cards;
    const index=entries.findIndex(entry=>entry.id===id);
    if(index<0)entries.push(next); else entries[index]=next;
    if(!isStatic){state.active=id;flipped=false;}
    syncCards();
    dialog.close();navigate('home');
    if(persist())toast(isStatic?'工坊设计已保存':'已保存到我的名片');
  },
  'v7-dynamic'(key){
    show(title(names[key])+'<div class="theme-preview">'+themeArt(key,true)+'</div>'
      +button('使用模板','v7-use-dynamic','primary',key));
  },
  'v7-use-dynamic'(key){beginCard({preset:key});},
  'v7-order-start'(){
    if(work?.kind!=='static' || sheet.querySelector('.v7-overflow')){toast('请先通过实体设计预检');return;}
    if(checkout?.source!==work)checkout={source:work,design:work.name,address:{},material:'磨砂',quantity:10};
    actions['v7-order-config']();
  },
  'v7-order-config'(){
    show(title('确认制作规格')+'<p>'+esc(checkout.design)+' · 85 × 54 mm · 模拟订单</p>'
      +'<label>材质<select id="v7-order-material">'+optionList({'磨砂':'磨砂','高透':'高透'},checkout.material)+'</select></label>'
      +'<label>数量<input id="v7-order-quantity" type="number" min="1" max="9999" value="'+checkout.quantity+'"></label>'
      +button('返回实体预览','v7-preview')+button('填写收货地址','v7-order-spec-save','primary'));
  },
  'v7-order-spec-save'(){
    const quantity=Number(byId('v7-order-quantity').value);
    if(!Number.isInteger(quantity)||quantity<1||quantity>9999){toast('请输入 1–9999 的整数数量');return;}
    checkout.quantity=quantity;
    checkout.material=byId('v7-order-material').value;
    actions['v7-order-address']();
  },
  'v7-order-address'(){
    show(title('填写收货地址')+'<p>'+esc(checkout.design)+' · 模拟订单</p>'
      +Object.entries({name:'收件人',phone:'联系电话',address:'省市区、街道及门牌'}).map(([key,label])=>
        '<label>'+label+'<input data-address="'+key+'" value="'+esc(checkout.address[key])+'"></label>').join('')
      +button('返回制作规格','v7-order-config')+button('确认订单','v7-order-review','primary'));
  },
  'v7-order-review'(){
    checkout.address=Object.fromEntries([...sheet.querySelectorAll('[data-address]')].map(input=>[input.dataset.address,input.value.trim()]));
    const {name,phone,address}=checkout.address;
    if(!name || !phone || !address){toast('请填完整收件人、联系电话和详细地址');return;}
    show(title('确认订单')+'<p>'+esc(checkout.design)+' · '+esc(checkout.material)+' · '+checkout.quantity+' 张</p><p>'+esc(name)+' · '+esc(phone)+'</p><p>'+esc(address)+'</p>'
      +'<p>本次仅走查支付流程。</p>'+button('修改地址','v7-order-address')
      +button('模拟付款','v7-order-pay','primary')+button('模拟付款失败','v7-order-fail'));
  },
  'v7-order-fail'(){toast('模拟付款失败，收货信息已保留，可重试。');},
  'v7-order-pay'(){
    if(!checkout)return;
    const order={id:uid(),name:checkout.design,address:checkout.address,material:checkout.material,quantity:checkout.quantity};
    state.orders.push(order);
    checkout=undefined;
    persist();
    show(title('模拟付款成功')+button('查看订单','v7-order-detail','primary',order.id)+button('返回工坊','tab','secondary','workshop'));
  },
  'order-list'(){show(title('我的订单')+list(state.orders,'v7-order-detail','暂无订单'));},
  'v7-order-detail'(id){
    const order=state.orders.find(item=>item.id===id);
    if(!order)return;
    show(title('订单详情')+'<p>'+esc(order.name)+' · 模拟已付款</p>'+(order.quantity?'<p>'+esc(order.material)+' · '+order.quantity+' 张</p>':'')+'<p>收件人 '+esc(order.address.name)+'</p>'
      +'<p>'+esc(order.address.phone)+'</p><p>'+esc(order.address.address)+'</p>'+button('返回订单','order-list'));
  },
  'v7-workshop-option'(key){
    const designer=key==='designer';
    const back=work?.kind==='static'?button('返回编辑','v7-return'):button('返回工坊','tab','secondary','workshop');
    if(!designer && !state.member){
      show(title('会员名片设计 Skill')+'<p>会员可使用名片设计 Skill。</p>'+button('模拟开通会员','v7-skill-member','primary')+back);
      return;
    }
    show(title(designer?'联系设计师':'使用名片设计 Skill')
      +'<p>'+(designer?'可请设计师协助排版或处理预检问题。联系服务待接入。':'可选择已有资料进入辅助设计。实际生成服务待接入。')+'</p>'
      +(!designer?button('选模板开始设计','tab','primary','workshop'):'')+back);
  },
  'v7-skill-member'(){state.member=true;syncCards();persist();actions['v7-workshop-option']('skill');},
  'v7-static'(index){
    show(title(workshopTemplates[index])+'<p>静态制造模板预览 · 提案</p>'+button('使用这个模板','v7-use-static','primary',index));
  },
  'v7-use-static'(index){workshopStart(Number(index));},
  'v7-edit-static'(id){practice=undefined;work=structuredClone(state.designs.find(item=>item.id===id));editorV7();},
  'v7-save-template'(){
    const name=prompt('模板名称',work.name || layoutPresets[work.layoutPreset][0]);
    if(!name?.trim())return;
    const items=work.items.map(({text,...item})=>item);
    state.templates.push({id:uid(),name:name.trim(),kind:work.kind,preset:work.preset,layoutPreset:work.layoutPreset,layoutMode:work.layoutMode,showPrefixes:work.showPrefixes,items});
    if(persist())toast('已保存到我的模板');
  },
  'v7-template'(id){
    const template=state.templates.find(item=>item.id===id);
    show(title(template.name)+'<p>'+esc(layoutPresets[template.layoutPreset][0])+'</p>'
      +button('应用模板','v7-use-template','primary',id));
  },
  'v7-use-template'(id){
    const template=state.templates.find(item=>item.id===id);
    if(template.kind==='dynamic'){beginCard(template);return;}
    work={...structuredClone(template),id:undefined,color:'#F6F6EE',fields:{...state.profile}};
    snapItems(work);
    state.profile.name ? editorV7() : identityForm('static');
  },
  activate(id){state.active=id;syncCards();dialog.close();navigate('home');persist();},
  share(){actions['v7-share'](current()?.id);},
  'v7-share'(id){const card=state.cards.find(item=>item.id===id);if(card){shareFields=new Set(['name','role']);showShare(card);}},
  'v7-all'(id){const card=state.cards.find(item=>item.id===id);shareFields=new Set(Object.keys(cardFields(card)));showShare(card);},
  'v7-custom'(id){actions['v7-share'](id);},
  'v7-link'(id){
    const card=state.cards.find(item=>item.id===id);
    const fields=Object.fromEntries(Object.entries(cardFields(card)).filter(([key])=>shareFields.has(key)));
    if(!Object.keys(fields).length){toast('至少选择一项共享信息');return;}
    const data={id:uid(),fields};
    const url=new URL(location.href);
    url.hash='share='+encodeURIComponent(JSON.stringify(data));
    show(title('分享名片')+'<p>链接只包含所选字段的快照。使用本地文件运行时，可在本机打开接收页。二维码、NFC、撤销及发布后同步待接入。</p>'
      +'<label>分享链接<input readonly id="v7-link" value="'+esc(url.href)+'"></label>'
      +'<a href="'+esc(url.href)+'" target="_blank" rel="noopener">打开接收页</a>'
      +button('复制链接','v7-copy')+button('在原型中预览接收','v7-receive-preview'));
    receivedShare=data;
  },
  async 'v7-copy'(){
    try {await navigator.clipboard.writeText(byId('v7-link').value);toast('链接已复制');}
    catch {byId('v7-link').select();toast('请手动复制已选中的链接');}
  },
  'v7-open-url'(){
    show(title('打开收到的 URL')+'<label>名片分享链接<input id="v7-incoming-url" type="url"></label>'
      +'<p id="v7-link-error" role="status"></p>'+button('打开名片','v7-read-url','primary')
      +button('填入示例链接','v7-example-url'));
  },
  'v7-example-url'(){
    const url=new URL(location.href);
    url.hash='share='+encodeURIComponent(JSON.stringify({id:'v7-sample-contact',fields:{name:'林岚蓝',role:'产品设计师'}}));
    byId('v7-incoming-url').value=url.href;
  },
  'v7-read-url'(){
    try { receive(parseShare(new URL(byId('v7-incoming-url').value.trim()).hash)); }
    catch {byId('v7-link-error').textContent='无法识别这条名片分享链接，请核对后重试。';}
  },
  'v7-vcard'(){
    const fields=receivedShare.fields;
    const slash=String.fromCharCode(92);
    const newline=String.fromCharCode(10);
    const carriage=String.fromCharCode(13);
    const escapeVCard=value=>String(value).replaceAll(slash,slash+slash)
      .replaceAll(carriage+newline,newline).replaceAll(carriage,newline)
      .replaceAll(newline,slash+'n').replaceAll(',',slash+',').replaceAll(';',slash+';');
    const name=escapeVCard(fields.name || '碰头联系人');
    const properties={phone:'TEL',email:'EMAIL',org:'ORG',role:'TITLE',bio:'NOTE'};
    const lines=['BEGIN:VCARD','VERSION:3.0','FN:'+name,'N:'+name+';;;;'];
    for(const [key,property] of Object.entries(properties))if(fields[key])lines.push(property+':'+escapeVCard(fields[key]));
    if(fields.wechat)lines.push('X-WECHAT:'+escapeVCard(fields.wechat));
    lines.push('END:VCARD','');
    const url=URL.createObjectURL(new Blob([lines.join(carriage+newline)],{type:'text/vcard;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;link.download='碰头联系人.vcf';link.click();
    byId('v7-download-note').textContent='已请求下载「碰头联系人.vcf」。请从浏览器下载列表打开，再按系统提示导入。';
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  },
  'v7-receive-preview'(){receive(receivedShare);},
  'v7-receive'(){
    if(!state.profile.name){show(title('模拟登录')+'<p>登录后继续保存这张名片。</p>'+button('登录并继续','v7-receive-login','primary'));return;}
    actions['v7-receive-login']();
  },
  'v7-receive-login'(){
    if(!state.received.some(item=>item.id===receivedShare.id))state.received.push(receivedShare);
    const saved=persist();
    show(title(saved?'已保存到收到的名片':'已保存到当前会话')+button('立即打开','v7-open-received','primary',receivedShare.id)
      +button('前往名片夹','tab','secondary','library')+button('下载联系人 .vcf','v7-vcard')+'<p id="v7-download-note" role="status"></p>');
  },
  'v7-open-received'(id){const item=state.received.find(entry=>entry.id===id);if(item)receive(item);},
  'v7-assets'(){
    returnToEditor=false;assetTarget=undefined;
    show(title('我的信息资产')+fieldsMarkup(state.profile)+button('编辑个人身份','v7-profile-edit')
      +state.assets.map(asset=>'<p>'+esc(asset.name)+' · '+esc(asset.kind)+'</p>').join('')
      +button('上传作品','v7-upload','secondary','image')+button('上传视频','v7-upload','secondary','video'));
  },
  'v7-profile-edit'(){identityForm('assets');},
  'v7-editor-upload'(kind){returnToEditor=true;assetTarget=undefined;actions['v7-upload'](kind);},
  art(value){assetTarget=value || current()?.id;actions['v7-upload']('image');},
  'v7-upload'(kind){
    if(!state.member){
      show(title('会员可上传作品和视频')+button('模拟开通会员','v7-member','primary',kind));return;
    }
    show(title(kind==='video'?'上传视频':'上传作品')+'<p>作品封面建议 4:3 横版，长边 1600 px 起。文字和主体放在中央，避免缩略图裁切。</p>'+'<label>选择文件<input type="file" id="v7-file" accept="'+kind+'/*"></label>'
      +'<p id="v7-upload-status" role="status"></p>'+button('返回','v7-upload-back'));
    byId('v7-file').addEventListener('change',async event=>{
      const input=event.target,file=input.files[0],target=assetTarget;
      if(!file)return;
      const status=byId('v7-upload-status');
      if(!file.type.startsWith(kind+'/')){status.textContent='请选择对应类型的文件';return;}
      input.disabled=true;status.textContent='正在读取文件…';
      try {
        const data=kind==='image'?await readImage(file,true):await new Promise((resolve,reject)=>{
          if(file.size>2*1024*1024){reject(new Error('原型视频上限为 2 MB'));return;}
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result); reader.onerror=()=>reject(new Error('文件读取失败'));
          reader.readAsDataURL(file);
        });
        if(!sheet.contains(input)||!dialog.open)return;
        state.assets.push({name:file.name,kind,data});
        const card=state.cards.find(item=>item.id===target);
        if(card && kind==='image'){card.art=data;card.artType='代表作品';}
        if(returnToEditor && work && kind==='image'){work.art=data;work.artType='代表作品';}
        status.textContent=persist()?'文件已保存':'文件已加入本次会话';
      } catch(error){status.textContent=error.message || '文件读取失败，可重新选择';}
      finally{input.disabled=false;}
    });
  },
  'v7-upload-back'(){
    const id=assetTarget;assetTarget=undefined;
    if(returnToEditor){returnToEditor=false;editorV7();}
    else if(id)cardDetail(state.cards.find(item=>item.id===id));
    else actions['v7-assets']();
  },
  'v7-member'(kind){state.member=true;syncCards();persist();actions['v7-upload'](kind);},
  'v7-settings'(){
    show(title('设置')+row('缓存','查看及清理','v7-cache')
      +row('导出我的信息资产','下载 JSON','v7-export')
      +'<label>外观<select id="v7-appearance">'+[['system','跟随系统'],['light','浅色'],['dark','深色']].map(([key,label])=>
        '<option value="'+key+'"'+(key===state.appearance?' selected':'')+'>'+label+'</option>').join('')+'</select></label>');
    byId('v7-appearance').addEventListener('change',event=>{setAppearance(event.target.value);persist();});
  },
  'v7-cache'(){show(title('缓存')+'<p>当前临时识别原文和编辑草稿保存在会话内。</p>'+button('清理临时草稿','v7-clear-cache'));},
  'v7-clear-cache'(){work=undefined;draft=undefined;receivedShare=undefined;toast('临时草稿已清理');},
  'v7-export'(){download('碰头-我的信息资产.json',{profile:state.profile,assets:state.assets});},
  'v7-help'(){show(title('帮助')+button('自由排版教学','v7-practice','secondary','free')+button('网格排版教学','v7-practice','secondary','grid')+'<p>到名片夹新建动态名片，到工坊选择实体静态模板。收到的分享名片归入名片夹。作品与视频使用模拟会员权限。</p>');}
});
setAppearance(state.appearance);
syncCards();
navigate('home');
function parseShare(hash) {
  if(!hash.startsWith('#share=')) throw new Error('Invalid share link');
  const data=JSON.parse(decodeURIComponent(hash.slice(7)));
  const fields=Object.fromEntries(Object.keys(identityFields).filter(key=>typeof data.fields?.[key]==='string').map(key=>[key,data.fields[key]]));
  if(typeof data.id!=='string' || !Object.keys(fields).length) throw new Error('Invalid share fields');
  return {id:data.id,fields};
}
if(location.hash.startsWith('#share=')){
  try { receive(parseShare(location.hash)); }
  catch { show(title('分享链接无法打开')+'<p>请向分享者获取新的链接。</p>'); }
} else if(!state.profile.name) actions['v7-first']();
