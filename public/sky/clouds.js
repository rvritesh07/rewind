// Volumetric sky: ray-marched fBm clouds lit by the sun. Renders at reduced resolution, upscaled by CSS.
window.RewindSky=function(canvas,opts){
  opts=opts||{};
  var gl=canvas.getContext('webgl',{antialias:false,alpha:false,preserveDrawingBuffer:true});
  if(!gl) return null;
  var VS='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS=[
'precision highp float;',
'uniform vec2 R;uniform float T;uniform vec3 SUN;uniform vec3 SKY0;uniform vec3 SKY1;uniform vec3 SUNC;uniform vec3 AMB;uniform float COV;',
'float hash(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}',
'float noise(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.0-2.0*f);',
' return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),',
'            mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}',
'float fbm(vec3 p,int o){float a=0.5,s=0.0;for(int i=0;i<6;i++){if(i>=o)break;s+=a*noise(p);p=p*2.02+vec3(1.7,9.2,3.1);a*=0.5;}return s;}',
'float map(vec3 p,int o){',
' vec3 q=p-vec3(T*0.25,0.,T*0.05);',
' float h=(p.y-1.5)/2.2;',
' if(h<0.0||h>1.0) return 0.0;',
' float base=fbm(q*0.22,4);',
' float cov=smoothstep(COV,COV+0.2,base);',
' float top=0.2+cov*0.8;',
' float shape=cov*smoothstep(0.0,0.06,h)*(1.0-smoothstep(top*0.55,top,h));',
' float det=fbm(q*2.4+vec3(0.,-T*0.12,0.),o);',
' float d=shape-det*0.55+0.05;',
' d-= (1.0-d)*fbm(q*7.0,2)*0.18*float(o>3);',
' return clamp(d*3.4,0.0,1.0);',
'}',
'void main(){',
' vec2 uv=(gl_FragCoord.xy-0.5*R)/R.y;',
' vec3 rd=normalize(vec3(uv.x,uv.y+0.24,1.0));',
' vec3 sky=mix(SKY1,SKY0,pow(clamp(rd.y,0.,1.),0.55));',
' float sd=max(dot(rd,SUN),0.0);',
' sky+=SUNC*0.35*pow(sd,8.0)+SUNC*0.5*pow(sd,160.0);',
' vec3 sum=vec3(0.); float tr=1.0;',
' if(rd.y>0.03){',
'  float t0=1.5/rd.y; float t1=min(3.7/rd.y,t0+14.0);',
'  float dt=(t1-t0)/64.0; float t=t0+dt*hash(vec3(gl_FragCoord.xy,fract(T)));',
'  float ph=mix(0.9,1.8,pow(sd,6.0)); float OV=1.0-smoothstep(0.32,0.62,rd.y);',
'  for(int i=0;i<64;i++){',
'   if(tr<0.03||t>t1) break;',
'   vec3 p=rd*t;',
'   float d=map(p,5)*OV;',
'   if(d>0.005){',
'     float s1=map(p+SUN*0.18,3)+map(p+SUN*0.45,2)*0.8;',
'     float lt=exp(-s1*2.4)*0.7+exp(-s1*0.55)*0.3;',
'     float h=(p.y-1.5)/2.2;',
'     vec3 lin=AMB*(0.75+0.8*h)+SUNC*lt*ph*1.5;',
'     float a=1.0-exp(-d*dt*2.6);',
'     sum+=tr*a*lin; tr*=1.0-a;',
'   }',
'   t+=dt;',
'  }',
'  float far=smoothstep(0.03,0.22,rd.y);',
'  sum=mix(sky*(1.0-tr),sum,far);',
' }',
' vec3 col=sky*tr+sum;',
' col=mix(col,SKY1*1.05,(1.0-smoothstep(0.0,0.18,rd.y))*0.5);',
' gl_FragColor=vec4(col,1.0);',
'}'].join('\n');
  function sh(t,s){var o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o}
  var pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr);
  var b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  var loc=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  var U={};['R','T','SUN','SKY0','SKY1','SUNC','AMB','COV'].forEach(function(n){U[n]=gl.getUniformLocation(pr,n)});
  var MODES=window.RewindSkyModes={
   day:{sun:[0.45,0.5,0.75],sky0:[0.08,0.30,0.78],sky1:[0.58,0.76,0.95],sunc:[1.0,0.97,0.9],amb:[0.5,0.58,0.74],cov:0.5},
   sunset:{sun:[0.2,0.12,0.97],sky0:[0.22,0.25,0.52],sky1:[1.0,0.62,0.42],sunc:[1.0,0.62,0.35],amb:[0.42,0.36,0.52],cov:0.5},
   night:{sun:[-0.3,0.35,0.88],sky0:[0.02,0.04,0.11],sky1:[0.10,0.16,0.30],sunc:[0.3,0.36,0.5],amb:[0.07,0.09,0.16],cov:0.48}
  };
  var mode='day',scale=opts.scale||0.5,t=opts.t0||20,last=0,raf=0,running=false;
  function size(){var w=canvas.clientWidth,h=canvas.clientHeight;canvas.width=Math.max(2,Math.round(w*scale));canvas.height=Math.max(2,Math.round(h*scale));gl.viewport(0,0,canvas.width,canvas.height)}
  function n3(v){var l=Math.hypot(v[0],v[1],v[2]);return [v[0]/l,v[1]/l,v[2]/l]}
  function draw(){var m=MODES[mode];gl.uniform2f(U.R,canvas.width,canvas.height);gl.uniform1f(U.T,t);
    gl.uniform3fv(U.SUN,n3(m.sun));gl.uniform3fv(U.SKY0,m.sky0);gl.uniform3fv(U.SKY1,m.sky1);gl.uniform3fv(U.SUNC,m.sunc);gl.uniform3fv(U.AMB,m.amb);gl.uniform1f(U.COV,m.cov);
    gl.drawArrays(gl.TRIANGLES,0,3)}
  function loop(ts){raf=requestAnimationFrame(loop);if(ts-last<1000/24)return;var dt=last?Math.min(0.1,(ts-last)/1000):0;last=ts;t+=dt*(opts.speed||0.35);draw()}
  size();draw();
  return {setMode:function(m){mode=m;draw()},start:function(){if(running)return;running=true;last=0;raf=requestAnimationFrame(loop)},stop:function(){running=false;cancelAnimationFrame(raf)},resize:function(){size();draw()},draw:draw};
};
