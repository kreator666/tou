const surfaceStyles = {motion:'原始动态背景',frosted:'动态磨砂'};
function surfaceQuads(depth=0, seed=0) {
  return '<span class="v7-quad">'+[0,1,2,3].map(index=>{
    const branch=depth<2 && (index*2+seed+depth)%4<2;
    return branch?'<i>'+surfaceQuads(depth+1,seed+index+1)+'</i>':'<i data-leaf></i>';
  }).join('')+'</span>';
}
function surfaceMarkup(style='motion', opacity=50, color, tintOpacity=25) {
  const safeStyle=Object.hasOwn(surfaceStyles,style)?style:'motion';
  const alpha=Math.max(0,Math.min(100,Number(opacity)||0))/100;
  const tintAlpha=Math.max(0,Math.min(100,Number(tintOpacity)||0))/100;
  const tint=/^#[0-9a-f]{6}$/i.test(color)?color:'transparent';
  return '<div class="v7-surface" aria-hidden="true" data-style="'+safeStyle+'" style="--surface-opacity:'+alpha+';--surface-tint-opacity:'+tintAlpha+';--surface-color:'+tint+'">'
    +(['lines','circles'].includes(safeStyle)?surfaceQuads():'')+'</div>';
}
