const staticTemplates = ['大字主导式','不对称构成式','模块几何式','留白极简式','文字编辑式','经典居中式'];
const staticFields = [
  ['zh','中文姓名','陆景川'], ['en','英文姓名','Jingchuan Lu'],
  ['ja','日文姓名','りく けいせん'], ['ko','韩文姓名','루징촨'],
  ['wechat','微信','jingchuan_demo'], ['email','邮箱','jingchuan@example.com'],
  ['phone','电话','010-5555-0100'], ['address','地址','示例市设计路 18 号'],
  ['qr','微信二维码',''], ['web','网址','https://example.com'], ['logo','品牌标志（LOGO）','']
];

function staticCards() {
  return model.staticCards ??= staticTemplates.map(() => ({
    orientation:'portrait',
    visible:['zh','en','email'],
    values:Object.fromEntries(staticFields.map(([key,,value])=>[key,value]))
  }));
}

function renderStaticCard(card, template) {
  const field = key => {
    if (!card.visible.includes(key)) return '';
    if (key === 'logo') return image(model.brandLogo,'static-logo','品牌标志')
      || '<span class="demo-logo" role="img" aria-label="示例品牌标志">景川<span>设计事务所</span></span>';
    if (key === 'qr') return '<span class="static-qr">微信二维码<br>演示占位</span>';
    const label = staticFields.find(([id])=>id===key)[1];
    const value = esc(card.values[key]);
    if (!value) return '';
    if (key === 'zh') return '<h3>'+value+'</h3>';
    return '<span>'+(['en','ja','ko'].includes(key) ? '' : label+' · ')+value+'</span>';
  };
  return '<article class="fixed-card fixed-'+template+' '+card.orientation+'">'
    +'<div class="fixed-brand">'+field('logo')+'</div>'
    +'<div class="fixed-identity">'+['zh','en','ja','ko'].map(field).join('')+'</div>'
    +'<div class="fixed-contact">'+['wechat','email','phone','address','web','qr'].map(field).join('')+'</div></article>';
}

let fixedDraft;
let fixedIndex;

function staticFolder() {
  show(title('选择名片')+'<p>油墨印刷 · 中文名片与品牌</p><div class="fixed-grid pull-tray">'
    +staticCards().map((card,i)=>pullCard(staticTemplates[i],'static-preview',i,renderStaticCard(card,i))).join('')
    +'</div>');
}

function editStaticCard() {
  show(title('编辑'+staticTemplates[fixedIndex])
    +'<div id="fixed-preview">'+renderStaticCard(fixedDraft,fixedIndex)+'</div>'
    +'<label>名片方向 <select id="fixed-orientation"><option value="portrait">竖版</option><option value="landscape">横版</option></select></label>'
    +'<fieldset class="fixed-fields"><legend>显示内容</legend>'
    +staticFields.map(([key,label])=>'<div class="fixed-field"><label><input type="checkbox" data-fixed-toggle="'+key+'"'
      +(fixedDraft.visible.includes(key)?' checked':'')+'> '+label+'</label>'
      +(['logo','qr'].includes(key)?'':'<input type="text" aria-label="'+label+'内容" maxlength="100" data-fixed-value="'+key+'" value="'+esc(fixedDraft.values[key])+'">')
      +'</div>').join('')+'</fieldset>'
    +'<p>'+ (model.brandLogo ? '品牌标志来自「我的」。' : '当前使用示例标志。「我的 → 品牌标志」上传后会替换。')+'</p>'
    +button('保存修改','save-static','primary')+button('取消','static-preview','secondary',fixedIndex));
  byId('fixed-orientation').value = fixedDraft.orientation;
}

sheet.addEventListener('input', event => {
  const input = event.target;
  const field = input.dataset.fixedValue;
  const toggle = input.dataset.fixedToggle;
  if (!field && !toggle && input.id !== 'fixed-orientation') return;
  if (field) fixedDraft.values[field] = input.value;
  if (toggle) fixedDraft.visible = input.checked
    ? [...fixedDraft.visible,toggle] : fixedDraft.visible.filter(key=>key!==toggle);
  if (input.id === 'fixed-orientation') fixedDraft.orientation = input.value;
  byId('fixed-preview').innerHTML = renderStaticCard(fixedDraft,fixedIndex);
});

Object.assign(actions,{
  'static-folder':staticFolder,
  'static-preview'(value) {
    fixedDraft = undefined;
    const index = Number(value);
    show(title(staticTemplates[index])+renderStaticCard(staticCards()[index],index)
      +button('编辑此名片','edit-static','primary',index)+button('返回选卡','static-folder'));
  },
  'edit-static'(value) {
    fixedIndex = Number(value);
    const card = staticCards()[fixedIndex];
    fixedDraft = {...card,values:{...card.values},visible:[...card.visible]};
    editStaticCard();
  },
  'save-static'() {
    staticCards()[fixedIndex] = fixedDraft;
    actions['static-preview'](fixedIndex);
  },
  'brand-logo'() {
    show(title('品牌标志')+image(model.brandLogo,'static-logo','当前标志')
      +'<label>选择标志图片 <input id="brand-file" type="file" accept="image/png,image/jpeg,image/webp"></label><p id="brand-status" role="status"></p>');
    const input = byId('brand-file');
    input.addEventListener('change',()=>{
      const file = input.files[0];
      if (!file) return;
      const status = byId('brand-status');
      if (!['image/png','image/jpeg','image/webp'].includes(file.type)) {
        status.textContent = '请选择 PNG、JPEG 或 WebP 图片。';
        return;
      }
      const reader = new FileReader();
      reader.onload = ()=>{
        if (!input.isConnected || input.files[0] !== file) return;
        model.brandLogo = reader.result;
        actions['brand-logo']();
        byId('brand-status').textContent = '已保存品牌标志。';
      };
      reader.onerror = ()=>{ status.textContent = '读取失败，请重新选择。'; };
      reader.readAsDataURL(file);
    });
  }
});
