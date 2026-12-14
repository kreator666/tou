// Content layout presets own placement. Action handlers only update the draft.
const layoutPresets = {
  oversized: ['大字主导式', ['name', 'role', 'org']],
  asymmetric: ['不对称构成式', ['name', 'org', 'role']],
  modular: ['模块几何式', ['org', 'name', 'role']],
  minimal: ['留白极简式', ['name', 'role']],
  editorial: ['文字编辑式', ['role', 'name', 'org']],
  centered: ['经典居中式', ['name', 'org', 'role']]
};
const sizePresets = {small: '小', medium: '中', large: '大'};

function renderPresetContent(card) {
  const key = Object.hasOwn(layoutPresets, card.layoutPreset) ? card.layoutPreset : 'oversized';
  const size = Object.hasOwn(sizePresets, card.nameSize) ? card.nameSize : 'medium';
  return '<div class="v6-content layout-'+key+' size-'+size+'">'
    +layoutPresets[key][1].map(field => '<p class="field-'+field+'">'+esc(card[field] || (field === 'name' ? '待署名' : ''))+'</p>').join('')
    +(card.extraLine ? '<p>'+esc(card.extraLine)+'</p>' : '')
    +image(card.logo, 'v6-logo', '名片 LOGO')+'</div>';
}

const renderLegacyIdentity = renderIdentity;
renderIdentity = card => card.layoutPreset ? renderPresetContent(card) : renderLegacyIdentity(card);

function updateLayoutPreview() {
  byId('v6-preview').innerHTML = renderPresetContent(editingLayout.card);
  byId('v6-preview').classList.toggle('horizontal', byId('v6-horizontal').checked);
}

function startLayout(tutorial, cardId) {
  const source = tutorial ? draft : cardId ? model.cards.find(card => card.id === cardId) : current();
  if (!source) return;
  editingLayout = {card: {...source, layoutPreset: source.layoutPreset || 'oversized'}, tutorial};
  const card = editingLayout.card;
  const options = (values, selected) => Object.entries(values).map(([key, label]) =>
    '<option value="'+key+'"'+(key === selected ? ' selected' : '')+'>'+label+'</option>').join('');
  show((tutorial ? tutorialTitle(6, '排版与保存') : title('编辑名片排版'))
    +'<label>内容排版母版<select id="v6-layout">'+options(Object.fromEntries(Object.entries(layoutPresets).map(([key,[label]]) => [key,label])), card.layoutPreset)+'</select></label>'
    +'<label>姓名尺寸<select id="v6-size">'+options(sizePresets, card.nameSize || 'medium')+'</select></label>'
    +'<label>补充一行文字<input id="v6-line" maxlength="36" value="'+esc(card.extraLine)+'"></label>'
    +'<label>添加或替换 LOGO<input id="v6-logo" type="file" accept="image/*"></label>'
    +button('移除 LOGO','remove-logo')
    +'<label><input id="v6-horizontal" type="checkbox">横版预览</label>'
    +'<p id="v6-layout-status" role="status"></p><div id="v6-preview"></div>'
    +button('取消','cancel-v6-layout')+button('保存排版','save-v6-layout','primary'));
  for (const [id, field] of Object.entries({'v6-layout':'layoutPreset','v6-size':'nameSize','v6-line':'extraLine'})) {
    byId(id).addEventListener('input', event => {
      card[field] = event.target.value;
      updateLayoutPreview();
    });
  }
  byId('v6-horizontal').checked = model.landscape;
  byId('v6-horizontal').addEventListener('change', updateLayoutPreview);
  byId('v6-logo').addEventListener('change', async event => {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    const save = sheet.querySelector('[data-act="save-v6-layout"]');
    const status = byId('v6-layout-status');
    save.disabled = true;
    input.disabled = true;
    status.textContent = '正在读取 LOGO…';
    try {
      const logo = await readImage(file);
      if (!dialog.open || !input.isConnected) return;
      card.logo = logo;
      updateLayoutPreview();
      status.textContent = 'LOGO 已加入预览。';
    } catch {
      status.textContent = '无法读取图片，请重新选择。';
    } finally {
      save.disabled = false;
      input.disabled = false;
    }
  });
  updateLayoutPreview();
}

const renderBase = render;
render = function () {
  renderBase();
  if (tab === 'workshop') byId(tab).innerHTML = title('名片工坊')
    +'<p>选择模板，填写资料并预览排版。</p>'
    +(current() ? button('沿用当前名片资料','reuse','primary') : '')
    +button('从空白开始','draw')
    +Object.keys(CARD_THEMES).map(key => row(names[key],'预览模板','template-preview',key)).join('')
    +services.slice(1).map((name,index) => row(name,'服务尚未接入','service',index+1)).join('');
  if (tab === 'library') byId(tab).insertAdjacentHTML('beforeend','<h3>收到的名片</h3><p>联系人保存尚未接入。本地模拟交换只写入演示记录。</p>');
};

Object.assign(actions, {
  'new-card'() { navigate('workshop'); },
  'unavailable'() { show(title('功能尚未接入')); },
  share() {
    show(title('分享名片')+'<p>公开身份页与公开链接尚未接入。</p>');
  },
  layout(id) { startLayout(false,id); },
  tutorial() { startLayout(true); },
  'remove-logo'() {
    if (byId('v6-logo').disabled) return;
    editingLayout.card.logo = '';
    byId('v6-logo').value = '';
    byId('v6-layout-status').textContent = 'LOGO 已从当前预览移除。';
    updateLayoutPreview();
  },
  'cancel-v6-layout'() {
    const {tutorial} = editingLayout;
    editingLayout = undefined;
    if (tutorial) chooseStyle();
    else dialog.close();
  },
  'save-v6-layout'() {
    const {card,tutorial} = editingLayout;
    if (tutorial) {
      draft = card;
      actions['save-card']();
      if (dialog.open) return;
    } else {
      const target = model.cards.find(item => item.id === card.id);
      if (!target) return toast('找不到要保存的名片');
      Object.assign(target, card);
      dialog.close();
      render();
    }
    editingLayout = undefined;
    toast('排版已保存到本次原型会话');
  },
  'paste-profile'() {
    show(title('粘贴资料')+'<p>本页只在浏览器内按字段标题提取候选资料。</p>'
      +'<label>个人介绍<textarea id="v6-paste" rows="6" placeholder="姓名：张三">'+esc(draft.pastedText)+'</textarea></label>'
      +'<p id="v6-paste-status" role="status"></p><div id="v6-candidates"></div>'
      +button('提取候选字段','extract-v6')+button('返回预览','return-v6-preview'));
    byId('v6-paste').addEventListener('input', event => {
      draft.pastedText = event.target.value;
      byId('v6-candidates').replaceChildren();
      byId('v6-paste-status').textContent = '';
    });
  },
  'extract-v6'() {
    const fields = {name:'姓名',org:'公司',role:'职位',contact:'联系方式',bio:'简介'};
    const entries = Object.entries(fields).flatMap(([key,label]) => {
      const match = draft.pastedText?.match(new RegExp('^\\s*'+label+'[：:]([^\\n]+)','m'));
      return match?.[1].trim() ? [[key,label,match[1].trim()]] : [];
    });
    byId('v6-paste-status').textContent = entries.length ? '请核对候选字段。清空任意字段即可跳过。' : '未提取到字段，原文已保留。可以返回手动填写。';
    byId('v6-candidates').innerHTML = entries.map(([key,label,value]) =>
      '<label>'+label+'<input data-candidate="'+key+'" value="'+esc(value)+'"></label>').join('')
      +(entries.length ? button('确认写入','confirm-v6') : '');
  },
  'confirm-v6'() {
    for (const field of sheet.querySelectorAll('[data-candidate]')) {
      if (field.value.trim()) draft[field.dataset.candidate] = field.value.trim();
    }
    assetsStep();
    toast('已应用确认的资料');
  },
  'return-v6-preview': assetsStep
});
