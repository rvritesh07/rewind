/* Rewind meadow — grass driven by a small physics model, not a looping animation.
   Each blade is a cantilever anchored at the root: a damped spring (natural frequency 1.4–3.2 Hz from its
   length and stiffness, damping ratio ~0.18) pushed by aerodynamic drag ∝ wind speed².
   Wind = steady breeze + gust fronts that travel downwind across the field (advected noise) + small turbulence.
   Blades bend as a constant-curvature arc (more bend toward the tip), keep their length, lag behind gusts,
   overshoot and settle; a bent blade turns its lighter, sky-lit face up, which makes the visible wave (honami).
   Far rows are smaller, denser, hazier and move less on screen. */
window.RewindMeadow=function(canvas,opts){
  opts=opts||{};
  // fixed seed: the field is laid out the same way on every visit (no different grass after each refresh)
  var _s=1;function _rnd(){_s=(_s*16807)%2147483647;return (_s-1)/2147483646}
  var gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:true});
  /* no graphics chip (a speed-test robot, some old PCs): WebGL is drawn on the CPU, ~0.2 s a frame on a slow phone, so the
     grass is drawn once and stays still there */
  var soft=false;try{var dbg=gl&&gl.getExtension('WEBGL_debug_renderer_info');soft=/SwiftShader|llvmpipe|Software|Basic Render/i.test(dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'')}catch(e){}
  if(soft)document.documentElement.classList.add('rw-soft'); /* components/veil.css: no loading screen there either */
  if(!gl) return null;
  var VS=[
  'attribute vec2 aBase;attribute vec3 aGeo;attribute vec4 aBlade;attribute vec3 aCol;attribute float aTheta;',
  'uniform vec2 uRes;uniform float uT;uniform vec3 uHaze;uniform vec3 uLight;uniform float uDark;',
  'varying vec3 vCol;varying float vSide;varying float vS;varying float vSeed;',
  'void main(){',
  ' float s=aGeo.x, side=aGeo.y, depth=aGeo.z; float L=aBlade.x, w=aBlade.y, dir=aBlade.z, ph=aBlade.w;',
  ' vec2 p=aBase;',
  ' float sheen=0.0;',
  ' if(L>0.0){',
  '  float flut=sin(uT*(7.0+ph*3.0)+ph*20.0)*0.06*s*s*(0.4+abs(aTheta));',      // tip flutter in turbulence
  '  float th=(aTheta+flut)*dir;',
  '  float a=th*s; float k=abs(th)<1e-3?1.0:0.0;',
  '  float dx=mix((1.0-cos(a))/(th+1e-6), 0.5*th*s*s, k)*L;',
  '  float dy=mix(sin(a)/(th+1e-6), s, k)*L;',
  '  float seed=w<0.0?1.0:0.0; float aw=abs(w);',
  '  float wid=seed>0.5?(s<0.72?aw*0.32:aw*1.25*sin(clamp((s-0.72)/0.28,0.0,1.0)*3.1416)+aw*0.1):aw*pow(1.0-s,0.75);',
  '  vec2 n=normalize(vec2(cos(a),sin(a)));',                                   // blade normal across its width
  '  p+=vec2(dx,-dy)+vec2(n.x,n.y)*side*wid*0.5;',
  '  sheen=clamp(abs(aTheta)*1.15,0.0,1.0)*s;',
  ' }',
  ' vec3 c=aCol;',
  ' float ao=mix(0.42,1.0,smoothstep(0.0,0.55,s));',                           // roots sit in shadow
  ' c*=ao*mix(0.92,1.08,s);',
  ' c=mix(c,uLight,sheen*0.42);',                                               // bent blades show the bright face
  ' c=mix(c,uHaze,pow(1.0-depth,2.4)*0.4);',                                   // aerial perspective
  ' vCol=c*uDark; vSide=side; vS=s; vSeed=L>0.0&&w<0.0?1.0:0.0;',
  ' vec2 cl=p/uRes*2.0-1.0; gl_Position=vec4(cl.x,-cl.y,0.0,1.0);',
  '}'].join('\n');
  var FS=['precision mediump float;varying vec3 vCol;varying float vSide;varying float vS;varying float vSeed;uniform vec3 uSheen;',
  'void main(){vec3 c=vCol; float a=vSide;',
  ' c*=mix(0.74,1.12,smoothstep(-0.9,0.6,a));',                           // the leaf is folded: one half faces the sun
  ' c*=1.0-0.12*exp(-a*a*30.0)*(1.0-vSeed);',                              // midrib
  ' c+=uSheen*0.22*pow(max(0.0,a),5.0)*vS*(1.0-vSeed);',                   // waxy sheen along the lit edge
  ' c+=vec3(0.10,0.12,0.0)*vS*vS*(1.0-vSeed);',                            // light shining through the thin tips
  ' c=mix(c,vec3(0.78,0.70,0.48)*length(vCol)*1.1,vSeed*smoothstep(0.65,0.8,vS));',   // seed heads are straw coloured
  ' gl_FragColor=vec4(c,1.0);}'].join('\n');
  function sh(t,s){var o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o}
  var pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr);
  var A={},U={};['aBase','aGeo','aBlade','aCol','aTheta'].forEach(function(n){A[n]=gl.getAttribLocation(pr,n)});
  ['uRes','uT','uHaze','uLight','uDark','uSheen'].forEach(function(n){U[n]=gl.getUniformLocation(pr,n)});
  var PAL={
    day:{g:[[0.20,0.42,0.17],[0.27,0.50,0.20],[0.33,0.56,0.22],[0.24,0.46,0.21],[0.42,0.58,0.24],[0.55,0.58,0.30]],soil:[0.12,0.27,0.10],haze:[0.66,0.76,0.62],light:[0.86,0.93,0.74],dark:1.0},
    sunset:{g:[[0.30,0.36,0.14],[0.36,0.40,0.16],[0.42,0.44,0.18],[0.33,0.36,0.17],[0.52,0.46,0.20],[0.62,0.50,0.24]],soil:[0.18,0.20,0.09],haze:[0.86,0.60,0.48],light:[1.0,0.80,0.52],dark:1.0},
    night:{g:[[0.10,0.20,0.15],[0.12,0.23,0.17],[0.14,0.26,0.19],[0.11,0.21,0.17],[0.16,0.27,0.21],[0.18,0.27,0.22]],soil:[0.05,0.11,0.08],haze:[0.14,0.20,0.32],light:[0.46,0.58,0.72],dark:0.9}
  };
  var mode='day',W=0,H=0,dpr=1,N=0,nv=0;
  var bx,bz,th,om,kk,cc,gain,wx,wz,buf={},thetaArr,colArr,rnd=[];
  // ---- deterministic noise for the wind field ----
  function h2(x,y){var s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)}
  function vn(x,y){var ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);
    var a=h2(ix,iy),b=h2(ix+1,iy),c=h2(ix,iy+1),d=h2(ix+1,iy+1);return a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy}
  var profile=opts.profile||function(u){return 0.30-0.12*Math.sin(u*Math.PI*1.05+0.25)-0.045*Math.sin(u*6.1+1.3)};
  function crest(x){return H*profile(Math.max(0,Math.min(1,x/W)))}
  function build(){_s=opts.seed||20261118;
    var w=canvas.clientWidth,h=canvas.clientHeight;if(w<2||h<2)return;dpr=Math.min(3,window.devicePixelRatio||1); /* the screen's own sharpness: only the graphics chip draws the extra pixels, cheap */
    W=w;H=h;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);gl.viewport(0,0,canvas.width,canvas.height);
    var area=0;for(var x=0;x<W;x+=8)area+=(H-crest(x))*8;
    N=Math.round(Math.min(opts.max||14000,area/(opts.sparse||11)));if(N*27>65000*6)N=Math.floor(65000*6/27);
    var P=PAL[mode];
    var blades=[];
    for(var i=0;i<N;i++){
      var x=_rnd()*(W+60)-30, c=crest(Math.max(0,Math.min(W,x)));
      var r=Math.pow(_rnd(),1.5), y=c+r*(H-c)+4;                   // denser toward the crest (perspective)
      var depth=Math.min(1,(y-c)/Math.max(30,H-c)); if(opts.noGround)depth=0.85+0.15*depth;
      var sc=0.22+0.95*Math.pow(depth,1.15);                              // far blades are smaller
      var L=(18+62*_rnd()*_rnd()+20)*sc*(opts.blade||1);
      var pk=0,ps=1; if(opts.press){var pr=opts.press(x,y,W,H);if(pr&&pr.k>0){pk=pr.k;ps=pr.side;L*=1-0.35*pk;}}   // a body lying here pushes blades down and outward
      var stiff=0.7+_rnd()*0.6;
      var f=Math.min(3.2,Math.max(1.4,2.6*Math.sqrt(stiff)*Math.pow(60/(L/sc),0.5)));  // longer = lower natural freq
      var isSeed=!opts.noGround&&_rnd()<0.03; if(isSeed)L*=1.55;
      blades.push({x:x,y:y,d:depth,L:L,w:(isSeed?-1:1)*(1.6+2.2*_rnd())*sc*(opts.blade||1),k:Math.pow(2*Math.PI*f,2),
        c:2*0.18*2*Math.PI*f,g:(0.9+_rnd()*0.5)/(stiff),dir:(pk>0?ps:(_rnd()<0.88?1:-1))*(0.75+_rnd()*0.25),ph:_rnd(),
        col:_rnd()<0.1?5:((_rnd()*5)|0),rest:pk>0?(0.15+0.55*pk)*(0.85+_rnd()*0.3):(_rnd()-0.35)*0.35,shade:(0.85+_rnd()*0.3)*(opts.shade||1)});
    }
    blades.sort(function(a,b){return a.y-b.y});
    // world coordinates for the wind field (metres-ish): x spreads with depth, z along view
    bx=new Float32Array(N);bz=new Float32Array(N);th=new Float32Array(N);om=new Float32Array(N);kk=new Float32Array(N);cc=new Float32Array(N);gain=new Float32Array(N);
    var restA=new Float32Array(N);
    for(i=0;i<N;i++){var b=blades[i];var sc2=0.22+0.95*Math.pow(b.d,1.15);bx[i]=(b.x-W/2)/(sc2*90);bz[i]=(1-b.d)*14;kk[i]=b.k;cc[i]=b.c;gain[i]=b.g;th[i]=b.rest;restA[i]=b.rest;}
    rnd=restA;
    // geometry: ground strip + 7 triangles per blade (3 quads + tip)
    var SEG=[0,0.3,0.55,0.74,0.9,1.0];
    var groundV=Math.ceil(W/12+3)*6;
    nv=groundV+N*27;
    var base=new Float32Array(nv*2),geo=new Float32Array(nv*3),bl=new Float32Array(nv*4),col=new Float32Array(nv*3);thetaArr=new Float32Array(nv);
    var v=0;
    function put(px,py,s,side,depth,b,cr,cg,cb){base[v*2]=px;base[v*2+1]=py;geo[v*3]=s;geo[v*3+1]=side;geo[v*3+2]=depth;
      if(b){bl[v*4]=b.L;bl[v*4+1]=b.w;bl[v*4+2]=b.dir;bl[v*4+3]=b.ph}col[v*3]=cr;col[v*3+1]=cg;col[v*3+2]=cb;v++}
    var so=P.soil;
    if(!opts.noGround)for(var gx=-12;gx<W+12;gx+=12){var y0=crest(Math.max(0,Math.min(W,gx)))+3,y1=crest(Math.max(0,Math.min(W,gx+12)))+3;
      put(gx,y0,0,0,0,null,so[0],so[1],so[2]);put(gx+12,y1,0,0,0,null,so[0],so[1],so[2]);put(gx,H+4,0,0,1,null,so[0]*.7,so[1]*.7,so[2]*.7);
      put(gx+12,y1,0,0,0,null,so[0],so[1],so[2]);put(gx+12,H+4,0,0,1,null,so[0]*.7,so[1]*.7,so[2]*.7);put(gx,H+4,0,0,1,null,so[0]*.7,so[1]*.7,so[2]*.7);}
    while(v<groundV){put(0,0,0,0,0,null,0,0,0)}
    buf.bladeStart=groundV; buf.idx=[];
    for(i=0;i<N;i++){var b=blades[i],g=P.g[b.col],cr=g[0]*b.shade,cg=g[1]*b.shade,cb=g[2]*b.shade;
      for(var q=0;q<4;q++){var s0=SEG[q],s1=SEG[q+1];
        put(b.x,b.y,s0,-1,b.d,b,cr,cg,cb);put(b.x,b.y,s0,1,b.d,b,cr,cg,cb);put(b.x,b.y,s1,1,b.d,b,cr,cg,cb);
        put(b.x,b.y,s0,-1,b.d,b,cr,cg,cb);put(b.x,b.y,s1,1,b.d,b,cr,cg,cb);put(b.x,b.y,s1,-1,b.d,b,cr,cg,cb);}
      put(b.x,b.y,SEG[4],-1,b.d,b,cr,cg,cb);put(b.x,b.y,SEG[4],1,b.d,b,cr,cg,cb);put(b.x,b.y,1,0,b.d,b,cr,cg,cb);}
    colArr=col;
    function attr(name,data,size,dyn){var o=buf[name]||(buf[name]=gl.createBuffer());gl.bindBuffer(gl.ARRAY_BUFFER,o);gl.bufferData(gl.ARRAY_BUFFER,data,dyn?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);gl.enableVertexAttribArray(A[name]);gl.vertexAttribPointer(A[name],size,gl.FLOAT,false,0,0)}
    attr('aBase',base,2);attr('aGeo',geo,3);attr('aBlade',bl,4);attr('aCol',col,3);attr('aTheta',thetaArr,1,true);
    buf.mode=mode;gi=null;
  }
  // ---- wind ----
  var U0=opts.wind||3.2;              // breeze, m/s
  var GUST=opts.gust||1.0;
  function windAt(x,z,t){
    // gust fronts are advected downwind (+x, slightly toward the viewer) at roughly the mean wind speed
    var ax=x-t*U0*0.55, az=z+t*U0*0.12;
    var g=vn(ax*0.22,az*0.3)*0.62+vn(ax*0.55+7.1,az*0.7)*0.28+vn(ax*1.6,az*1.8+3.3)*0.10;
    g=Math.max(0,g-0.38)*1.9;         // gusts are intermittent: calm patches between them
    var lull=0.75+0.25*Math.sin(t*0.21)+0.15*Math.sin(t*0.53+1.7);   // the whole breeze rises and falls
    return U0*lull*(0.38+GUST*g*g*2.4);
  }
  var t=opts.t0||4,last=0,raf=0,running=false,spd=0,goal=0; /* spd: how fast time runs (0 = still, 1 = normal); it eases to goal, so the grass picks up and settles gently instead of starting and freezing at once */
  var GX=96,GZ=24,grid=new Float32Array(GX*GZ),gtb=new Float32Array(GX*GZ),gx0=0,gx1=1,gz1=14,gi=null;
  function prepGrid(){gx0=1e9;gx1=-1e9;for(var i=0;i<N;i++){if(bx[i]<gx0)gx0=bx[i];if(bx[i]>gx1)gx1=bx[i]}gx1+=1e-3;
    gi=new Uint16Array(N*2);for(i=0;i<N;i++){gi[i*2]=Math.min(GX-1,Math.round((bx[i]-gx0)/(gx1-gx0)*(GX-1)));gi[i*2+1]=Math.min(GZ-1,Math.round(bz[i]/gz1*(GZ-1)))}}
  function fillGrid(tt){for(var z=0;z<GZ;z++){var wz2=z/(GZ-1)*gz1;for(var x=0;x<GX;x++){var wx2=gx0+x/(GX-1)*(gx1-gx0),w=windAt(wx2,wz2,tt);grid[z*GX+x]=w;gtb[z*GX+x]=(vn(wx2*3.1+tt*2.3,wz2*2.7)-0.5)*0.9*w}}}
  function sim(dt){
    if(!gi||gi.length!==N*2)prepGrid();
    var n=N, steps=dt>0.022?2:1, h=dt/steps;
    for(var s=0;s<steps;s++){t+=h;fillGrid(t);
      for(var i=0;i<n;i++){
        var gidx=gi[i*2+1]*GX+gi[i*2], w=grid[gidx];
        // drag torque ∝ v², reduced as the blade bends away (projected area shrinks); turbulence on top
        var turb=gtb[gidx];
        var F=0.06*gain[i]*(w*w*0.55+turb*w*0.35)*Math.cos(th[i]*0.9);
        var k=kk[i]*(1+0.8*th[i]*th[i]);              // stiffening at large bends
        var acc=-k*(th[i]-rnd[i])-cc[i]*om[i]+F*kk[i];
        om[i]+=acc*h; th[i]+=om[i]*h;                  // semi-implicit Euler
        if(th[i]>1.25){th[i]=1.25;om[i]*=-0.2} if(th[i]<-0.6){th[i]=-0.6;om[i]*=-0.2}
      }}
    var a=thetaArr,st=buf.bladeStart;
    for(var i2=0;i2<n;i2++){var v=th[i2],o=st+i2*27;for(var j=0;j<27;j++)a[o+j]=v}
  }
  function draw(){var P=PAL[mode];if(buf.mode!==mode){build()}
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindBuffer(gl.ARRAY_BUFFER,buf.aTheta);gl.bufferSubData(gl.ARRAY_BUFFER,0,thetaArr);
    gl.uniform2f(U.uRes,W,H);gl.uniform1f(U.uT,t);gl.uniform3fv(U.uHaze,P.haze);gl.uniform3fv(U.uLight,P.light);gl.uniform3fv(U.uSheen,P.light);gl.uniform1f(U.uDark,P.dark);
    gl.drawArrays(gl.TRIANGLES,0,nv)}
  var gap=opts.gap||30,cost=0,slow=0,tired=soft; /* frame spacing; grows on a slow phone (below) */
  function loop(ts){raf=requestAnimationFrame(loop);if(last&&ts-last<gap)return; /* 30 frames a second (phones 24): grass in the wind looks the same, half the work */ if(last&&ts-last>120){if(++slow>=6){tired=true;spd=0;running=false;cancelAnimationFrame(raf);return}}else slow=0; /* frames keep coming late: this device can't keep up, the grass rests for good */
    var dt=last?Math.min(0.08,(ts-last)/1000):0.016;last=ts;
    spd+=(goal-spd)*Math.min(1,dt/(goal?0.45:0.3)); /* ~1 s to full motion, ~0.7 s to rest */
    if(!goal&&spd<0.02){spd=0;running=false;cancelAnimationFrame(raf);return}
    var c0=performance.now();sim(dt*spd);draw();
    /* keep each frame's work small, so the grass never holds up a tap or the rest of the page: a slower phone gets fewer
       frames a second (down to 15), a fast one goes back up */
    cost=cost*0.9+(performance.now()-c0)*0.1;if(cost>10&&gap<66)gap+=4;else if(cost<5&&gap>(opts.gap||30))gap-=2}
  build();for(var w0=0;w0<(opts.settle||90);w0++)sim(1/30);draw();       // settle into the breeze before first paint
  return {wind:function(xs){var sc2=0.7;return windAt((xs-W/2)/(sc2*90),6,t)},setMode:function(m){if(m!==mode){mode=m;build();sim(0);draw()}},start:function(){if(tired)return;goal=1;if(running)return;running=true;last=0;raf=requestAnimationFrame(loop)},
    stop:function(now){goal=0;if(now||document.hidden){spd=0;running=false;cancelAnimationFrame(raf)}},resize:function(){build();for(var i=0;i<30;i++)sim(1/30);draw()},step:function(s){for(var i=0;i<Math.round(s*30);i++)sim(1/30);draw()}};
};
