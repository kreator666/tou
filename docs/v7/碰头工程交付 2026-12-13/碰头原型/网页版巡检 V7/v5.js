const mountedBackdrops=new Map();
let backdropSyncQueued=false;

function themeArt(preset, live=false) {
  const markup=cardBackdrop(preset);
  return live?markup.replace('data-card-theme=','data-live-background data-card-theme='):markup;
}

function syncBackdrops() {
  backdropSyncQueued=false;
  for (const [host,renderer] of mountedBackdrops) {
    if (!host.isConnected) {
      renderer.dispose();
      mountedBackdrops.delete(host);
    }
  }
  for (const host of document.querySelectorAll('[data-live-background]')) {
    if(!mountedBackdrops.has(host)) {
      mountedBackdrops.set(host,attachCardBackground(host,host.dataset.cardTheme,()=>updateMotionLabel(byId('theme-backdrop').dataset.preset)));
    }
  }
  updateMotionLabel(byId('theme-backdrop').dataset.preset);
}

const backdropObserver=new MutationObserver(entries=>{
  if(backdropSyncQueued || !entries.some(entry=>[...entry.addedNodes,...entry.removedNodes].some(node=>
    node.nodeType===1 && (node.matches('[data-live-background]') || node.querySelector('[data-live-background]'))
  ))) return;
  backdropSyncQueued=true;
  queueMicrotask(syncBackdrops);
});
backdropObserver.observe(document.body,{childList:true,subtree:true});

function tutorialTitle(step,label) {
  return '<p class="step-counter">首次建卡 · '+step+' / 6</p>'+title(label);
}

function folderTile(label,detail,action,value,cover) {
  return '<button class="folder-tile" data-act="'+action+'" data-value="'+esc(value)+'">'
    +'<span class="folder-cards">'+cover+'<strong>'+esc(label)+'</strong></span>'
    +'<span class="folder-pocket"><small>'+esc(detail)+'</small><span>打开名片夹 ↗</span></span></button>';
}

function folderShelf(card) {
  const folders = [[0,'六款动态背景'],[3,'高透玻璃'],[4,'字符艺术']];
  return '<div class="folder-shelf">'
    +folders.map(([index,detail])=>{
      const [label,keys] = styles[index];
      return folderTile(label,detail,'box',index,themeArt(keys.split(' ')[0]));
    }).join('')
    +folderTile('油墨印刷','六款中文名片','static-folder','','')
    +'</div>'+(card ? '<section class="owned-card" aria-labelledby="saved-cards-title"><h3 id="saved-cards-title">已保存名片</h3>'
      +model.cards.map(item=>row(item.name,(item.id===model.active?'当前名片 · ':'')+names[item.preset],'preview',item.id)).join('')
      +'</section>' : '');
}

function pullCard(label,action,value,art) {
  return '<button class="pull-card" data-act="'+action+'" data-value="'+esc(value)+'">'
    +art+'<strong>'+esc(label)+'</strong><small>向上抽出 · 也可点按</small></button>';
}

// Keep the same action accessible by pointer, click, and keyboard.
sheet.addEventListener('pointerdown',event=>{
  const card = event.target.closest('.pull-card');
  if (!card || event.button!==0) return;
  const start = event.clientY;
  card.setPointerCapture(event.pointerId);
  card.onpointermove = move=>{
    card.style.translate = '0 '+Math.min(0,Math.max(-75,move.clientY-start))+'px';
  };
  const reset = ()=>{
    card.style.translate='';
    card.onpointermove=card.onpointerup=card.onpointercancel=null;
  };
  card.onpointercancel = reset;
  card.onpointerup = end=>{
    reset();
    if (start-end.clientY<44) return;
    card.addEventListener('click',click=>click.stopPropagation(),{once:true});
    actions[card.dataset.act](card.dataset.value);
  };
});

function memberTools() {
  return button('代表作','member-art')+button('个人标志','member-logo')+button('个人网站','member-web');
}

function requireMember(view) {
  if (model.member) return true;
  show(title('会员展示预览')+'<p>代表作、个人标志和个人网站是会员展示内容。</p>'
    +button('模拟开通并查看','member-enable','primary',view));
  return false;
}

function websiteUrl(value) {
  try {
    const url=new URL(value);
    return ['http:','https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

Object.assign(actions,{
  box(value) {
    const [label,keys] = styles[Number(value)];
    const presets = keys.split(' ').filter(Boolean);
    const saved = model.cards.filter(card=>presets.includes(card.preset));
    show(title(label)+'<p>选择一张名片，往上抽出查看。</p><div class="pull-tray">'
      +presets.map(key=>pullCard(names[key],'template-preview',key,themeArt(key))).join('')
      +'</div>'+(saved.length?'<details><summary>已保存名片</summary>'
        +saved.map(card=>row(card.name,names[card.preset],'preview',card.id)).join('')+'</details>':''));
  },
  'template-preview'(key) {
    show(title(names[key])+'<div class="theme-preview">'+themeArt(key,true)+'<strong>陆景川</strong></div>'
      +button('用这张模板建卡','draw','primary',key)+button('返回名片夹','box','secondary',styles.findIndex(([,keys])=>keys.split(' ').includes(key))));
  },
  'member-settings'() {
    show(title('作品与会员')+'<p>'+(model.member?'已开通 · 演示':'未开通 · 演示')+'</p>'
      +button('预览会员展示','member-art')+button('上传代表作','art')+button('配置个人网站','website-edit'));
  },
  'member-enable'(view) {
    model.member=true;
    actions[view]();
  },
  'member-art'() {
    if (!requireMember('member-art')) return;
    const card=current();
    show(title('代表作')+(card?.art?'<div class="work-reader" tabindex="0" aria-label="向下滚动查看长图">'+image(card.art,'work-long','代表作')+'</div>'
      : '<p>还没有发布代表作。</p>'+button('上传代表作','art','primary')));
  },
  'member-logo'() {
    if (!requireMember('member-logo')) return;
    const logo=image(model.brandLogo,'hero-logo','个人标志');
    show(title('个人标志')+(logo||'<p>还没有发布个人标志。</p>'+button('上传品牌标志','brand-logo','primary')));
  },
  'member-web'() {
    if (!requireMember('member-web')) return;
    const url=websiteUrl(model.website);
    show(title('个人网站')+(url?'<p>'+esc(new URL(url).hostname)+'</p><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">打开网站 ↗</a>'
      : '<p>还没有发布个人网站。</p>'+button('配置网址','website-edit','primary')));
  },
  'website-edit'() {
    show(title('配置个人网站')+'<label>网址 <input id="website-value" type="url" placeholder="https://example.com" value="'+esc(model.website)+'"></label>'
      +button('保存网址','website-save','primary'));
  },
  'website-save'() {
    const value=byId('website-value').value.trim();
    const url=websiteUrl(value);
    if(value&&!url) return toast('请输入完整的 HTTP 或 HTTPS 网址');
    model.website=url;
    dialog.close();
    toast(url?'网址已保存':'网址已清除');
  }
});

navigate('login');
byId('startup-error').hidden = true;
