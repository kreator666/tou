const PRESETS = {
  sinkingTide: {mode:11, colors:["#10243C","#496D98","#ADC6DA"], motion:true, speed:1.24, direction:"diagonal"},
  glass: {mode:3, colors:["#101B30","#86B7EA","#D7F3FF"], blur:4, noise:0.02, motion:false, speed:0, direction:"diagonal"},
  ascii: {mode:4, colors:["#10130F","#9DE2A2","#D3F8CD"], blur:0, noise:0, motion:false, speed:0, direction:"horizontal"},
  mountain: {mode:5, colors:["#C6DDFC","#184C77","#84FAFA"], motion:true, speed: 1.30, direction:"horizontal"},
  sunset: {mode:6, colors:["#B8E0FF","#FF621F","#FFCD80"], motion:true, speed: 1.45, direction:"horizontal"},
  tide: {mode:7, colors:["#024F7F","#2CB5FF","#FFF8C0"], motion:true, speed: 1.50, direction:"diagonal"},
  blueArc: {mode:8, colors:["#050713","#002FA7","#37C6FF"], motion:true, speed:1.35, direction:"horizontal"},
  coralGlow: {mode:9, colors:["#255A81","#F28464","#4CFFEB"], motion:true, speed:1.25, direction:"diagonal"},
  redCurrent: {mode:10, colors:["#175775","#C51F28","#48DDDB"], motion:true, speed:1.30, direction:"diagonal"},
  flow: {
    mode: 0,
    colors: ["#07182E", "#087BCB", "#6B75C9"],
    blur: 23,
    noise: 0.04,
    motion: true,
    speed: 1.45,
    travel:.42, sweep:.35, flowContrast:.78,
    direction: "diagonal"
  },
  spectrum: {
    mode: 1,
    colors: ["#0B0A1A", "#9364CB", "#3D5AFE"],
    blur: 12,
    noise: 0.06,
    motion: true,
    speed: 1.48,
    direction: "horizontal"
  },
  plasma: {
    mode: 2,
    colors: ["#0A0612", "#8A2BE2", "#00E0B8"],
    blur: 26,
    noise: 0.05,
    motion: true,
    speed: 0.97,
    direction: "diagonal"
  }
};

Object.defineProperty(PRESETS,"goldenTide",{value:PRESETS.sinkingTide});

const DIRS = {
  horizontal: [1, 0],
  diagonal: [0.7071, 0.7071],
  vertical: [0, 1]
};

/* ---------------- BackgroundRenderer ---------------- */
function createCardRenderer(canvas, holder){
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false });

  if(!gl) throw new Error("WebGL unavailable");
  const VERT = `
    attribute vec2 aPos;
    void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
  `;

  const FRAG = `
    precision highp float;
    uniform vec2  uRes;
    uniform float uTime;
    uniform vec3  uC0, uC1, uC2;
    uniform vec2  uDir;
    uniform float uMode;
    uniform vec2 uFlowMotion;
    uniform float uFlowContrast, uFlowAccent;
    float noise(vec2 p);
    float fbm(vec2 p){
      float value=0., amplitude=.5;
      for(int i=0;i<4;i++){
        value+=amplitude*noise(p);
        p=p*2.03+vec2(11.3,7.7);
        amplitude*=.5;
      }
      return value;
    }

    vec3 flow(vec2 uv, float t){
      float phase = mod(t, 12.) * (6.28318530718 / 12.);
      vec2 across = vec2(-uDir.y,uDir.x);
      vec2 p=uv-.5;
      vec2 orbit=vec2(cos(phase),sin(phase));
      vec2 warp=vec2(fbm(p*2.3+orbit*.72),fbm(p*2.3-orbit*.62+vec2(3.1,7.7)))-.5;
      vec2 q=p+warp*.58;
      // A traveling wave keeps moving through the loop boundary.
      float along=dot(q,uDir);
      float travel=uFlowMotion.x*sin(phase-3.7*along);
      vec2 blueCenter=uDir*(travel+.16)+across*(.13+.09*sin(phase));
      vec2 lightCenter=uDir*(travel-.20)-across*(.14+.10*sin(phase));
      vec2 a=q-blueCenter, b=q-lightCenter;
      float blue=exp(-3.8*pow(dot(a,uDir),2.)-1.65*pow(dot(a,across),2.));
      float violet=exp(-3.15*pow(dot(b,uDir),2.)-2.3*pow(dot(b,across),2.));
      float sweep=uFlowMotion.y*sin(phase-5.*along+.65*dot(q,across));
      float share=clamp(blue/(blue+violet)+sweep,.03,.97);
      share=mix(share,smoothstep(.19,.81,share),uFlowContrast);
      float energy=clamp(.48+.43*max(blue,violet),.48,.91);
      energy*=1.-uFlowContrast*.18*(1.-abs(share*2.-1.));
      vec3 col=mix(uC0,mix(uC2,uC1,share),energy);
      float glint=exp(-pow((share-.59)/.17,2.));
      glint*=.55+.45*sin(phase-4.*along+2.*dot(q,across));
      return mix(col+uC1*pow(blue,3.)*.12,vec3(99./255.,1.,1.),glint*uFlowAccent);
    }

    vec3 spectrum(vec2 p, float t){
      float phase=mod(t,8.0)/8.0;
      float approach=smoothstep(.02,.43,phase);
      float sweep=smoothstep(.40,.67,phase);
      float leave=smoothstep(.71,.92,phase);
      float x=dot(p,uDir);
      float y=dot(p,vec2(-uDir.y,uDir.x));
      // Advance the illuminated band diagonally upward, then clear the frame.
      float axis=y+.46*x+.037*sin(x*4.+sweep*2.);
      float front=-1.38+.48*approach+2.29*sweep+.80*leave;
      float distance=front-axis;
      float breadth=.63+2.15*sweep;
      float behind=smoothstep(-.10,.04,distance);
      float tail=1.-smoothstep(breadth*.60,breadth-.48*leave,distance);
      float exit=1.-leave;
      float colorPosition=clamp(distance/(1.05+.58*sweep),0.,1.);
      vec3 warm=vec3(1.,.68,.22);
      vec3 middle=mix(vec3(.98,.26,.39),uC1,.38);
      vec3 cool=mix(uC2,vec3(.10,.63,.94),.42);
      vec3 light=mix(warm,middle,smoothstep(.015,.43,colorPosition));
      light=mix(light,cool,smoothstep(.27,.94,colorPosition));
      float rim=exp(-abs(distance)*40.);
      return mix(uC0,light,behind*tail*exit*.82)+warm*rim*exit*.25;
    }

    vec3 plasma(vec2 uv, float t){
      float cycle=floor(t/7.);
      float phase=mod(t,7.);
      float parity=mod(cycle,2.);
      vec2 p=mix(uv,1.-uv,parity);
      vec3 incoming=mix(uC1,uC2,parity);
      vec3 previous=mix(uC2,uC1,parity);
      vec3 base=mix(uC0,previous,.64*(1.-smoothstep(0.,1.55,phase)));
      float travel=smoothstep(0.,4.4,phase);
      vec2 field=(uv-.5)*2.;
      float waveTime=t*3.14159265/7.;
      float wave=(sin(field.x*2.+waveTime)+sin(field.y*2.4-waveTime)
        +sin((field.x+field.y)*1.7+waveTime)+sin(length(field)*3.-waveTime))*.25;
      float ridge=smoothstep(-.5,.62,wave);
      base=mix(base,incoming,ridge*.16*smoothstep(0.,.65,phase));
      float arc=p.x*.66+p.y*.34-travel+.12*sin(p.y*2.8)*sin(travel*3.14159);
      float pulse=smoothstep(0.,.65,phase)*(1.-smoothstep(4.32,4.88,phase));
      vec3 col=mix(base,incoming,exp(-abs(arc)*19.)*pulse*.76);
      float fromEdge=1.-(.66*p.x+.34*p.y);
      float wash=smoothstep(4.4,5.45,phase);
      float fill=(1.-smoothstep(wash*1.27-.23,wash*1.27,fromEdge))*smoothstep(4.4,4.68,phase);
      return mix(col,mix(uC0,incoming,.64),fill);
    }

    float hash(vec2 p){
      return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
    }

    float noise(vec2 p){
      vec2 i=floor(p), f=fract(p);
      f=f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                 mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }

    vec3 mountain(vec2 uv,float t){
      vec3 col=mix(uC1,uC0,smoothstep(.18,1.,uv.y));
      col+=uC2*.23*exp(-5.*length((uv-vec2(.72,.57))*vec2(1.,2.)));
      for(int i=0;i<3;i++){
        float j=float(i);
        float x=uv.x*(2.4+j*.95)+j*2.51+sin(t*(.56+j*.22)+j)*(.12+j*.06);
        float ridge=.47-j*.085+.20*noise(vec2(x,2.+j))+.047*noise(vec2(x*3.4,8.+j));
        vec3 ink=mix(uC1,uC0,.34+j*.23);
        col=mix(col,ink,1.-smoothstep(ridge-.017,ridge+.004,uv.y));
        col+=uC2*.10*exp(-30.*abs(uv.y-ridge-.009))*noise(vec2(uv.x*3.+sin(t)*.12,j));
      }
      // Keep the entire animation in one luminance range for the selected text tone.
      float light=step(.55,dot(uC0,vec3(.2126,.7152,.0722)));
      return mix(col*.34,mix(col,vec3(1.),.59),light);
    }

    vec3 sunset(vec2 uv,float t,float aspect){
      float phase=mod(t,18.);
      float dusk=smoothstep(7.,13.,phase)*(1.-smoothstep(15.,18.,phase));
      float reveal=smoothstep(1.,7.,phase)*(1.-smoothstep(14.,18.,phase));
      vec2 q=(uv-vec2(.61,.58-.12*dusk))*vec2(aspect,1.);
      float halo=exp(-dot(q,q)/.055);
      float sun=1.-smoothstep(.036,.069,length(q));
      vec3 morning=mix(uC0*.53,uC0,.52+.28*uv.y);
      vec3 sky=mix(morning,mix(morning,uC1,.77),dusk*(.92-.55*uv.y));
      sky=mix(sky,uC2,halo*(.09+.30*reveal)+sun*.64);
      float cloudShape=uv.y-(.58-.37*reveal)
        +.095*noise(vec2(uv.x*4.+reveal,2.))
        +.07*noise(uv*vec2(5.,11.)+vec2(reveal,0.));
      float cloud=1.-smoothstep(-.07,.065,abs(cloudShape)-.145);
      vec3 cloudColor=mix(uC0*.83,mix(uC1,uC2,.24),dusk*.77);
      cloudColor=mix(cloudColor,uC2,halo*reveal*.27);
      return mix(sky,cloudColor,cloud*.97);
    }

    vec3 tide(vec2 uv,float t){
      float sandMask=smoothstep(.28,.98,uv.y+.13*(.5-uv.x));
      vec3 shallows=mix(uC1,vec3(.30,.976,.92),.55);
      vec3 col=mix(mix(uC0,shallows,.64),uC2,sandMask);
      for(int i=0;i<2;i++){
        float j=float(i);
        float x=uv.x-.5;
        float shoulder=x*x*.19+.12*x;
        float phase=fract(t*.096+j*.18+.05*x);
        float advance=(.18*smoothstep(.04,.42,phase)+.82*smoothstep(.41,.63,phase))
          *(1.-smoothstep(.65,1.,phase));
        float ridge=.40-.11*j+(.77-.04*j)*advance+shoulder+.025*sin(4.5*x+t*.34+j);
        float offset=uv.y-ridge;
        float wet=1.-smoothstep(-.045,.032,offset);
        float depth=smoothstep(-.64,-.02,offset);
        vec3 water=mix(uC0,mix(uC1,shallows,j*.53),depth);
        col=mix(col,water,wet*(.70+.17*j));
        float crest=exp(-pow(offset/(.032-.012*j),2.));
        float foam=smoothstep(.26,.62,phase)*(1.-smoothstep(.67,.90,phase));
        col=mix(col,vec3(1.,.96,.96),crest*foam*(.26+.18*j));
      }
      return col;
    }

    vec3 blueArc(vec2 uv,float t){
      float phase=mod(t,9.)/9.;
      float travel=smoothstep(0.,.44,phase);
      float hit=smoothstep(.432,.485,phase);
      float fill=smoothstep(.465,.77,phase);
      float clear=smoothstep(.88,1.,phase);
      float head=mix(-.12,1.025,travel);
      float curve=.48+.14*uv.x+.24*uv.x*uv.x+.037*sin(uv.x*3.14159);
      float offset=uv.y-curve;
      float trail=smoothstep(head-.68,head-.16,uv.x)*(1.-smoothstep(head-.025,head+.025,uv.x));
      vec3 warm=mix(vec3(1.,.42,.07),vec3(1.,.79,.29),trail);
      float amber=trail*(.76*exp(-abs(offset)*115.)+.24*exp(-abs(offset)*26.));
      float reach=1.04-fill*2.45;
      float diagonal=uv.x-.39*abs(offset)-.13*(1.-uv.y);
      float body=smoothstep(reach-.24,reach+.035,diagonal)*hit;
      float arc=smoothstep(.435,.57,phase)*exp(-abs(offset)*28.)
        *smoothstep(reach-.21,reach+.035,uv.x);
      vec3 sky=mix(uC2,vec3(125./255.,218./255.,1.),smoothstep(.69,.87,phase));
      vec3 blue=mix(uC1,sky,smoothstep(.52,.83,phase));
      vec3 col=mix(uC0,blue,max(body,arc*.82)*(1.-clear));
      return mix(col,warm,amber*(1.-hit));
    }

    vec3 chromaticField(vec2 uv,float t,float redVariant){
      // Move through three compositions and ease back into the first.
      float phase=mod(t,12.)*.25;
      float stepIndex=floor(phase);
      float blend=smoothstep(0.,1.,fract(phase));
      float gather=sin(blend*3.14159265);
      vec3 weights=stepIndex<.5?vec3(1.-blend,blend,0.)
        :stepIndex<1.5?vec3(0.,1.-blend,blend):vec3(blend,0.,1.-blend);
      vec2 warmCenter=vec2(
        dot(weights,mix(vec3(-.05,.08,.02),vec3(.04,.10,1.04),redVariant)),
        dot(weights,mix(vec3(.59,.63,.91),vec3(.74,.92,.62),redVariant)));
      vec2 coolCenter=vec2(
        dot(weights,mix(vec3(.82,.68,.70),vec3(.83,.62,.48),redVariant)),
        dot(weights,mix(vec3(.18,.51,.83),vec3(.14,.56,.36),redVariant)));
      vec2 meeting=mix(warmCenter,coolCenter,.53);
      warmCenter=mix(warmCenter,meeting,gather*.31);
      coolCenter=mix(coolCenter,meeting,gather*.43);
      vec2 q=uv+.042*vec2(sin(uv.y*4.+phase*2.094395),cos(uv.x*4.-phase*2.094395));
      vec2 warmDelta=(q-warmCenter)*vec2(1.16,.81+.18*weights.z);
      vec2 coolDelta=(q-coolCenter)*vec2(1.,1.18-.22*weights.z);
      float warm=exp(-dot(warmDelta,warmDelta)*(2.8+1.7*gather));
      float cool=exp(-dot(coolDelta,coolDelta)*(3.2+2.8*gather-1.6*weights.z));

      vec3 warmInk=mix(uC1,mix(vec3(1.,.63,.42),vec3(.99,.43,.55),redVariant),
        .42*weights.y+.25*weights.z);
      vec3 coolInk=mix(uC2,mix(vec3(.10,.66,.88),vec3(.66,.98,.94),redVariant),
        .48*weights.z);
      vec3 body=mix(uC0,warmInk,warm*.90);
      body=mix(body,coolInk,cool*(.79+.12*weights.z));
      float overlap=smoothstep(.16,.66,warm*cool)*gather;
      vec3 newColor=mix(vec3(.67,.53,.79),vec3(.92,.39,.58),redVariant);
      newColor=mix(newColor,vec3(.50,.76,.87),weights.z*.76);
      return mix(body,newColor,overlap*.63);
    }

    vec3 sinkingTide(vec2 uv,float t){
      vec3 col=mix(uC0,mix(uC0,uC1,.45),smoothstep(.04,1.03,uv.y+.17*uv.x));
      for(int i=0;i<2;i++){
        float layer=float(i);
        float x=uv.x;
        float center=.50+.11*sin(t*.46+layer*.75);
        float fold=smoothstep(center-.18,center+.15,x);
        float phase=fract(t*(.103+layer*.014)+layer*.32-.035*x);
        float descent=smoothstep(.08,.90,phase);
        float crest=1.02-.22*layer-.87*descent+.27*(fold-.5)
          +.045*sin(x*6.+layer*1.5+t*.48);
        float offset=uv.y-crest;
        float life=smoothstep(.01,.22,phase)*(1.-smoothstep(.73,1.,phase));
        float width=mix(.082,.189,descent)+layer*.024;
        float body=exp(-pow((offset+.064)/width,2.));
        vec3 water=mix(uC1,mix(uC1,uC2,.39),smoothstep(-width,0.,offset));
        col=mix(col,water,body*life*(.77-layer*.19));
        float patch=noise(vec2(x*15.+t*.38,layer*3.7));
        float edge=exp(-pow(offset/(.004+.008*patch),2.));
        float halo=exp(-pow((offset+.011)/.035,2.));
        float fleck=smoothstep(.60,.98,hash(floor(gl_FragCoord.xy)+layer*17.));
        float gleam=smoothstep(.44,.82,patch);
        vec3 foam=mix(uC2,vec3(.93,.87,.77),gleam*.42);
        col=mix(col,foam,life*(edge*(.08+.22*gleam)*(.45+.55*fleck)+halo*.09*gleam));
      }
      return col;
    }

    void main(){
      vec2 uvN = gl_FragCoord.xy / uRes;
      vec3 col;
      if(uMode < 0.5) col = flow(uvN, uTime);
      else if(uMode < 1.5) col = spectrum((uvN-.5)*1.65, uTime);
      else if(uMode < 2.5) col = plasma(uvN, uTime);
      else if(uMode < 5.5) col = mountain(uvN, uTime);
      else if(uMode < 6.5) col = sunset(uvN, uTime, uRes.x/uRes.y);
      else if(uMode < 7.5) col = tide(uvN, uTime);
      else if(uMode < 8.5) col = blueArc(uvN, uTime);
      else if(uMode < 10.5) col = chromaticField(uvN, uTime, step(9.5,uMode));
      else col = sinkingTide(uvN, uTime);
      col += (hash(gl_FragCoord.xy)-.5)*(uMode < .5 || (uMode > 1.5 && uMode < 2.5) ? 0. : (uMode > 6.5 ? .007 : .022));

      /* 底部压暗，保住文字对比 */
      float grad = smoothstep(0.0, 0.62, 1.0 - uvN.y);
      if(uMode < 4.5 || (uMode > 5.5 && uMode < 6.5) || uMode > 7.5) col *= 1.0 - 0.37 * grad * grad;

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `;

  function compile(type, src){
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if(!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  const prog = gl.createProgram();
  const vertex=compile(gl.VERTEX_SHADER,VERT), fragment=compile(gl.FRAGMENT_SHADER,FRAG);
  gl.attachShader(prog,vertex);
  gl.attachShader(prog,fragment);
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const U = {
    res: gl.getUniformLocation(prog, "uRes"),
    time: gl.getUniformLocation(prog, "uTime"),
    c0: gl.getUniformLocation(prog, "uC0"),
    c1: gl.getUniformLocation(prog, "uC1"),
    c2: gl.getUniformLocation(prog, "uC2"),
    dir: gl.getUniformLocation(prog, "uDir"),
    mode: gl.getUniformLocation(prog, "uMode"),
    flowMotion: gl.getUniformLocation(prog, "uFlowMotion"),
    flowContrast: gl.getUniformLocation(prog, "uFlowContrast"),
    flowAccent: gl.getUniformLocation(prog, "uFlowAccent")
  };

  function hex(h){
    const n = parseInt(h.replace("#", ""), 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }

  let t = 0;
  let settings;

  function resize(){
    const scale = Math.min(0.9, 570 / Math.max(holder.clientWidth, holder.clientHeight, 1));
    canvas.width = Math.max(32, Math.round(holder.clientWidth * scale));
    canvas.height = Math.max(32, Math.round(holder.clientHeight * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.res, canvas.width, canvas.height);
  }

  function apply(cfg){
    settings=cfg;
    const [a, b, c] = cfg.colors.map(hex);
    gl.uniform3fv(U.c0, a);
    gl.uniform3fv(U.c1, b);
    gl.uniform3fv(U.c2, c);
    gl.uniform1f(U.mode, cfg.mode);
    gl.uniform2f(U.flowMotion, cfg.travel ?? .32, cfg.sweep ?? .22);
    gl.uniform1f(U.flowContrast, cfg.flowContrast ?? 0);
    gl.uniform1f(U.flowAccent, cfg.flowAccent ?? 0);
    const d = DIRS[cfg.direction] || DIRS.diagonal;
    gl.uniform2f(U.dir, d[0], d[1]);
  }

  return {
    resize,
    apply,
    tick(dt){
      if(settings?.motion) t += dt * settings.speed;
      gl.uniform1f(U.time, t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    seek(time){ t = time; },
    reset(){ t = 0; },
    dispose(){ gl.deleteBuffer(buf); gl.deleteProgram(prog); }
  };
  }

const CARD_THEMES = {
  flow:{name:'流体渐变',caption:'宽幅色场缓慢漂移',fallback:'radial-gradient(ellipse at 32% 42%,#087bcb,transparent 65%),linear-gradient(155deg,#273d9d,#07182e)'},
  spectrum:{name:'光谱构成',caption:'斜向上慢入、快铺满卡、快退',fallback:'conic-gradient(from 262deg at 24% 52%,#10112a,#4644bb 10%,#a976d3 15%,#163194 22%,#111123 39%)'},
  plasma:{name:'等离子',caption:'曲线触边，颜色铺开后换角',fallback:'radial-gradient(ellipse at 51% 46%,#6a49a9,transparent 25%),linear-gradient(105deg,#0a0612 37%,#30114e 49%,#09594e 53%,#0a0612 62%)'},
  mountain:{name:'远山',caption:'三层山脊和横向雾带慢移',fallback:'linear-gradient(165deg,#183252 28%,#678395 47%,#354e69 48%,#354e69 63%,#203c56 64%,#142c4a)'},
  sunset:{name:'日照弥散',caption:'云层让出太阳，环境光渐入晚霞',fallback:'radial-gradient(ellipse at 60% 50%,#ffcd80,transparent 55%),linear-gradient(150deg,#57788f,#a85039,#33394f)'},
  sinkingTide:{name:'潮汐下沉',caption:'两道蓝灰浪带错相下沉，细浪花沿折弯消散',fallback:'radial-gradient(ellipse at 64% 34%,#adc6da,transparent 55%),linear-gradient(160deg,#496d98,#10243c)'},
  tide:{name:'潮汐晕染',caption:'两层浪沿浅沙岸推进',fallback:'linear-gradient(160deg,#fff8c0,#4df9eb 38%,#2cb5ff 67%,#024f7f)'},
  blueArc:{name:'蓝弧',caption:'暖光滑至边框，转蓝铺满再渐浅',fallback:'linear-gradient(158deg,#050713 53%,#37c6ff 63%,#002fa7 68%)'},
  coralGlow:{name:'珊瑚流光',caption:'珊瑚橙与亮青聚散，交汇时浮出淡紫',fallback:'radial-gradient(ellipse at 78% 75%,#4cffeb,transparent 58%),linear-gradient(110deg,#f28464,#255a81)'},
  redCurrent:{name:'绯青流',caption:'绯红换边，青光聚拢后化开',fallback:'radial-gradient(ellipse at 65% 55%,#48dddb,transparent 53%),linear-gradient(130deg,#c51f28,#175775 72%)'}
};

function cardBackdrop(key){
  if(key==="goldenTide") key="sinkingTide";
  const theme = Object.prototype.hasOwnProperty.call(CARD_THEMES,key) && CARD_THEMES[key];
  return theme ? '<span class="shared-backdrop" data-card-theme="'+key+'" style="--theme-background:'+theme.fallback+'" aria-hidden="true"></span>' : '';
}

const cardMotionPreference = matchMedia('(prefers-reduced-motion: reduce)');

let cardGrainImage;
function applyReferenceFinish(host, key, settings) {
  if(key!=='flow' && key!=='plasma') return;
  if(!cardGrainImage){
    const tile=document.createElement('canvas');
    tile.width=tile.height=128;
    const context=tile.getContext('2d');
    const pixels=context.createImageData(128,128);
    for(let i=0;i<pixels.data.length;i+=4){
      const value=Math.floor(Math.random()*256);
      pixels.data.set([value,value,value,255],i);
    }
    context.putImageData(pixels,0,0);
    cardGrainImage='url('+tile.toDataURL()+')';
  }
  host.classList.add('reference-finish');
  host.style.setProperty('--card-background-blur',settings.blur+'px');
  host.style.setProperty('--card-grain-opacity',settings.noise);
  host.style.setProperty('--card-grain-image',cardGrainImage);
}

function attachCardBackground(host,key,onAvailability = ()=>{}){
  host.style.setProperty('--theme-background',CARD_THEMES[key].fallback);
  const canvas=document.createElement('canvas');
  host.append(canvas);
  let engine, raf=0, previous=0, paused=false, visible=true, disposed=false;
  let settings={...PRESETS[key],colors:[...PRESETS[key].colors]};
  applyReferenceFinish(host,key,settings);
  const draw=()=>{ if(engine){ engine.resize(); engine.apply(settings); engine.tick(0); } };
  const loop=time=>{
    raf=0;
    if(!shouldAnimate()) { previous=0; return; }
    engine.tick(previous?Math.min((time-previous)/1000,.05):0);
    previous=time;
    raf=requestAnimationFrame(loop);
  };
  function shouldAnimate(){
    return engine && !disposed && visible && !document.hidden && !paused && !cardMotionPreference.matches;
  }
  function sync(){
    if(shouldAnimate()){
      if(!raf) raf=requestAnimationFrame(loop);
    }else{
      cancelAnimationFrame(raf);
      raf=0;
      previous=0;
    }
  }
  const start=()=>{
    if(disposed)return;
    try {
      engine=createCardRenderer(canvas,host);
      canvas.hidden=false;
      draw();
    } catch {
      engine=undefined;
      canvas.hidden=true;
    }
    sync();
    onAvailability();
  };
  const lost=event=>{event.preventDefault(); engine=undefined; canvas.hidden=true; sync(); onAvailability();};
  canvas.addEventListener('webglcontextlost',lost);
  canvas.addEventListener('webglcontextrestored',start);
  const resize=new ResizeObserver(draw);
  resize.observe(host);
  const viewport=new IntersectionObserver(entries=>{ visible=entries[0].isIntersecting; sync(); });
  viewport.observe(host);
  cardMotionPreference.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  start();
  return {
    seek(time){ if(engine){engine.seek(time);engine.tick(0);} },
    apply(next){settings={...settings,...next};applyReferenceFinish(host,key,settings);if(engine){engine.apply(settings);engine.tick(0);}},
    pause(value){paused=value;sync();},
    reset(){if(engine){engine.reset();engine.tick(0);}},
    get available(){return Boolean(engine);},
    dispose(){
      disposed=true;
      sync();
      resize.disconnect();
      viewport.disconnect();
      document.removeEventListener('visibilitychange',sync);
      cardMotionPreference.removeEventListener('change',sync);
      engine?.dispose();
      canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    }
  };
}
