/* Rewi reader: a painted cut-out rigged as a soft mesh and driven by the meadow's wind.
   Weights (rig.png): R hair (grows from scalp to tips), G lower legs, B back (breathing), A paper. */
window.RewindReader=function(canvas,imgSrc,rigSrc,getWind,mirror){
  var MIR=mirror?-1:1;   // when the picture is mirrored on screen, the wind pushes the hair the other way in image space
  var gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:true}); if(!gl) return null;
  var IW=1140,IH=590, GX=143,GY=74;
  var VS=['attribute vec2 aP;attribute vec4 aW;',
   'uniform vec2 uScale;uniform float uLeg,uLegD,uBreath,uPaper,uT;uniform vec2 uHair;',
   'varying vec2 vUV;',
   'vec2 rot(vec2 p,vec2 c,float a){p-=c;float s=sin(a),k=cos(a);return c+vec2(k*p.x-s*p.y,s*p.x+k*p.y);}',
   'void main(){ vec2 p=aP;',
   ' float side=smoothstep(930.0,980.0,p.x);',                                  // right-hand foot swings a little differently
   ' p=mix(p,rot(p,vec2(1035.0,485.0),uLeg+uLegD*side),aW.y);',                 // lower legs pivot at the knee
   ' p=mix(p,rot(p,vec2(205.0,465.0),uPaper),aW.w);',                           // paper bends from the hands
   ' p.y-=uBreath*aW.z*9.0;',                                                    // breathing lifts the back
   ' float fl=sin(uT*8.3+p.x*0.045+p.y*0.06)*0.6+sin(uT*13.1+p.y*0.09)*0.4;',
   ' p+=(uHair+vec2(fl*2.4,fl*1.5)*(0.5+length(uHair)*0.06))*aW.x;',             // hair: spring + flutter, scalp fixed
   ' vUV=aP/vec2('+IW+'.0,'+IH+'.0);',
   ' vec2 c=p/vec2('+IW+'.0,'+IH+'.0)*2.0-1.0; gl_Position=vec4(c.x,-c.y,0.0,1.0);}'].join('\n');
  var FS='precision mediump float;varying vec2 vUV;uniform sampler2D uTex;void main(){gl_FragColor=texture2D(uTex,vUV);}';
  function sh(t,s){var o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o}
  var pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr);
  var U={};['uScale','uLeg','uLegD','uBreath','uPaper','uT','uHair','uTex'].forEach(function(n){U[n]=gl.getUniformLocation(pr,n)});
  var ready=0,nIdx=0,running=false,raf=0,last=0,t=0;
  // physical state
  var hx=0,hv=0, lg=0,lv=0, pa=0,pv=0;
  var img=new Image(),rig=new Image();
  function size(){var d=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(canvas.clientWidth*d);canvas.height=Math.round(canvas.clientHeight*d);gl.viewport(0,0,canvas.width,canvas.height)}
  function setup(){
    var cv=document.createElement('canvas');cv.width=GX;cv.height=GY;var cx=cv.getContext('2d');cx.drawImage(rig,0,0,GX,GY);var wd=cx.getImageData(0,0,GX,GY).data;
    var pos=new Float32Array(GX*GY*2),w=new Float32Array(GX*GY*4);
    for(var j=0;j<GY;j++)for(var i=0;i<GX;i++){var k=j*GX+i;pos[k*2]=Math.min(IW,i*8);pos[k*2+1]=Math.min(IH,j*8);for(var c=0;c<4;c++)w[k*4+c]=wd[k*4+c]/255}
    var idx=new Uint16Array((GX-1)*(GY-1)*6),n=0;
    for(j=0;j<GY-1;j++)for(i=0;i<GX-1;i++){var a=j*GX+i;idx[n++]=a;idx[n++]=a+1;idx[n++]=a+GX;idx[n++]=a+1;idx[n++]=a+GX+1;idx[n++]=a+GX}
    nIdx=n;
    function attr(name,data,size){var b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);var l=gl.getAttribLocation(pr,name);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,size,gl.FLOAT,false,0,0)}
    attr('aP',pos,2);attr('aW',w,4);
    var ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);
    var tx=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tx);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    ready=1;size();for(var s=0;s<60;s++)sim(1/30);draw();try{canvas.dispatchEvent(new Event('rw-ready'))}catch(e){}
  }
  function sim(dt){t+=dt;
    var w=getWind?getWind():3; if(!(w>=0))w=3;
    // hair: damped spring (~1.7 Hz, ζ≈0.22) pushed by drag ∝ v²; root fixed, tips lag and overshoot
    var kh=Math.pow(2*Math.PI*1.7,2), ch=2*0.22*2*Math.PI*1.7, target=Math.min(60,2.4*w*w)+6;
    hv+=(-kh*(hx-target)-ch*hv)*dt; hx+=hv*dt;
    // legs: a relaxed kick — the muscles set a slowly wandering target, the shin follows as a heavier, well-damped pendulum (~1.1 Hz)
    var aim=0.19*Math.sin(t*2*Math.PI/2.9)+0.06*Math.sin(t*0.83+1.2)+0.03;
    var kl=Math.pow(2*Math.PI*1.1,2), cl=2*0.55*2*Math.PI*1.1;
    lv+=(-kl*(lg-aim)-cl*lv)*dt; lg+=lv*dt;
    // paper edge: light and springy, only gusts move it
    var kp=Math.pow(2*Math.PI*2.4,2), cp=2*0.3*2*Math.PI*2.4;
    pv+=(-kp*(pa+MIR*0.004*w*w)-cp*pv)*dt; pa+=pv*dt;
  }
  function draw(){if(!ready)return;gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    var br=0.5-0.5*Math.cos(t*2*Math.PI/4.3); br=br*br*(3-2*br);
    gl.uniform1f(U.uLeg,lg);gl.uniform1f(U.uLegD,0.11*Math.sin(t*2*Math.PI/2.9+1.6));gl.uniform1f(U.uBreath,br);gl.uniform1f(U.uPaper,pa);gl.uniform1f(U.uT,t);
    gl.uniform2f(U.uHair,MIR*hx*0.9,-hx*0.3);gl.drawElements(gl.TRIANGLES,nIdx,gl.UNSIGNED_SHORT,0)}
  function loop(ts){raf=requestAnimationFrame(loop);var dt=last?Math.min(0.05,(ts-last)/1000):0.016;last=ts;sim(dt);draw()}
  var got=0;function one(){if(++got===2)setup()}
  img.onload=one;rig.onload=one;img.src=imgSrc;rig.src=rigSrc;
  return {start:function(){if(running)return;running=true;last=0;raf=requestAnimationFrame(loop)},stop:function(){running=false;cancelAnimationFrame(raf)},resize:function(){if(ready){size();draw()}},step:function(s){for(var i=0;i<Math.round(s*30);i++)sim(1/30);draw()}};
};
