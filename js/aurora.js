/* Fourward — hero aurora (homepage)
   A small WebGL shader draws three translucent ribbons in the four lane colours on a light sky,
   behind the hero copy. Without WebGL, after a lost context or on any error the CSS gradient on
   .aur-sky stays in place, so the hero never depends on this file.
   Reduced motion and ?static=1 draw one still frame. ?aurora=12 freezes it at that second. */
(function () {
  'use strict';
  var stage = document.querySelector('.aur-stage'), cv = document.getElementById('aurora');
  if (!stage || !cv) return;
  var calm = /[?&]static=1/.test(location.search) || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // The check opens into a tall card under the headline: when it scans or lands a score, bring the whole card into view.
  var vis = document.getElementById('vis');
  if (vis && 'MutationObserver' in window) {
    var keep = function () {
      if (vis.getAttribute('data-state') === 'idle') return;
      var r = vis.getBoundingClientRect(), top = 92, floor = window.innerHeight - 84;      // the nav above, the Talk bar below
      if (r.top >= top && r.bottom <= floor) return;
      window.scrollTo({ top: Math.max(0, window.pageYOffset + r.top - top), behavior: calm ? 'auto' : 'smooth' });
    };
    new MutationObserver(function () { setTimeout(keep, 80); }).observe(vis, { attributes: true, attributeFilter: ['data-state'] });
  }

  /* ---- tune here ---- */
  var COLORS = ['#FF7A2E', '#FF2E88', '#7B55FF', '#00BFA8'];   // orange, pink, violet, teal: left to right along the band
  var SKY = ['#FFFFFF', '#F7F5FF'];                            // top, bottom
  var SPEED = 1.4;                                             // 1 = slow drift
  var BUDGET = 380000;                                         // canvas pixels shaded per frame: about half resolution on a laptop, full on a phone
  var FPS = 30;

  // The sky starts at the very top of the page, behind the strip and the nav: tell CSS how tall they are.
  var root = document.documentElement;
  var head = function () { root.style.setProperty('--aur-head', Math.max(0, Math.round(stage.getBoundingClientRect().top + window.pageYOffset)) + 'px'); };
  head(); window.addEventListener('resize', head); window.addEventListener('load', head);

  var gl = null;
  try { gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); } catch (e) {}
  if (!gl) return;

  var VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = [
    'precision highp float;',
    'uniform vec2 uRes;uniform float uT,uK;uniform vec3 uP0,uP1,uP2,uP3,uSky0,uSky1;',
    'float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}',
    'float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}',
    'float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+vec2(13.7,7.1);a*=.5;}return s;}',
    'vec3 pal(float x){x=clamp(x,0.,1.);vec3 c=mix(uP0,uP1,smoothstep(0.,.36,x));c=mix(c,uP2,smoothstep(.32,.68,x));return mix(c,uP3,smoothstep(.64,1.,x));}',
    // One ribbon: a centre line that rises left to right and undulates, a crisp lower edge and long rays fading upward.
    // Returns the ribbon and its narrow core.
    // uK is 1 on wide screens and smaller on narrow ones, where the slope is gentler and the rays are wider.
    'vec2 sheet(vec2 uv,float t,float y0,float slope,float amp,float w,float seed){',
    '  float x=uv.x;',
    '  float c=y0+slope*mix(.55,1.,uK)*x+amp*sin(x*2.1+t*.42+seed)+amp*.5*sin(x*4.7-t*.3+seed*1.7)+.07*(fbm(vec2(x*1.5+seed*5.,t*.2))-.5);',
    '  float ww=w*(.6+.9*fbm(vec2(x*2.+seed*9.,t*.16+3.)));',
    '  float d=(uv.y-c)/ww;',
    '  float rays=vn(vec2(x*46.*mix(.4,1.,uK)+fbm(vec2(x*2.6+seed,t*.25))*9.+seed*20.,t*.35+seed));',
    '  rays=.5+.5*rays*rays;',
    '  float aa=1.6/(ww*uRes.y);',                                    // the line where the two sides meet, softened over a few pixels
    '  float a=mix(exp(-d*d*3.2),exp(-max(d,0.)*.5)*rays,smoothstep(-aa,aa,d));',
    '  float br=smoothstep(.15,.75,fbm(vec2(x*1.5-t*.14+seed*3.,1.3+seed)))*.8+.2;',
    '  return vec2(a*br,exp(-d*d*9.)*br);',
    '}',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/uRes;float t=uT;',
    '  vec3 col=mix(uSky1,uSky0,smoothstep(0.,.9,uv.y));',
    '  vec2 hz=sheet(uv,t*.7,.30,.26,.05,.30,4.);',
    '  col=mix(col,mix(pal(uv.x*.85+.06+.06*sin(t*.2)),vec3(1.),.45),clamp(hz.y*.5,0.,.4));',
    '  vec2 s1=sheet(uv,t,.30,.26,.07,.072,0.);',
    '  vec2 s2=sheet(uv,t*1.1+2.,.38,.20,.08,.055,1.9);',
    '  vec2 s3=sheet(uv,t*.85+5.,.22,.32,.06,.060,3.7);',
    '  col=mix(col,pal(uv.x*.9+.02+.06*sin(t*.2)),clamp(s1.x*1.35,0.,.97));',
    '  col=mix(col,pal(uv.x*.9+.2+.06*sin(t*.17+1.)),clamp(s2.x*1.1,0.,.92));',
    '  col=mix(col,pal(uv.x*.9-.16+.06*sin(t*.24+2.)),clamp(s3.x,0.,.9));',
    '  gl_FragColor=vec4(col,1.);',
    '}'
  ].join('\n');

  var rgb = function (h) { return [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255]; };
  var U = null;
  var compile = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  var init = function () {
    var v = compile(gl.VERTEX_SHADER, VS), f = compile(gl.FRAGMENT_SHADER, FS);
    if (!v || !f) return false;
    var pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    U = {}; ['uRes', 'uT', 'uK', 'uP0', 'uP1', 'uP2', 'uP3', 'uSky0', 'uSky1'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    COLORS.forEach(function (h, i) { gl.uniform3fv(U['uP' + i], rgb(h)); });
    gl.uniform3fv(U.uSky0, rgb(SKY[0])); gl.uniform3fv(U.uSky1, rgb(SKY[1]));
    cv.width = cv.height = 0;      // force the next draw to size the buffer
    return true;
  };
  if (!init()) return;

  var draw = function (t) {
    var cw = cv.clientWidth, ch = cv.clientHeight, k = Math.max(.5, Math.min(1, Math.sqrt(BUDGET / Math.max(1, cw * ch))));
    var w = Math.max(2, Math.round(cw * k)), h = Math.max(2, Math.round(ch * k));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
    gl.uniform2f(U.uRes, w, h);
    gl.uniform1f(U.uK, Math.max(0, Math.min(1, (w / h - 0.4) / 0.8)));
    gl.uniform1f(U.uT, t);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    cv.classList.add('is-on');
  };

  var frozen = /[?&]aurora=([\d.]+)/.exec(location.search);
  var still = !!frozen || calm;
  var stillT = frozen ? parseFloat(frozen[1]) : 8;
  var raf = 0, last = 0, t0 = performance.now(), seen = true;
  var tick = function (now) {
    raf = requestAnimationFrame(tick);
    if (now - last < 1000 / FPS - 2) return;
    last = now; draw(8 + (now - t0) / 1000 * SPEED);
  };
  var stop = function () { if (raf) cancelAnimationFrame(raf); raf = 0; };
  var start = function () {
    stop();
    if (still) { draw(stillT); return; }
    if (seen && !document.hidden) raf = requestAnimationFrame(tick);
  };

  // run only while the hero is on screen and the tab is in front
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; start(); }, { rootMargin: '80px' }).observe(stage);
  document.addEventListener('visibilitychange', start);
  if (still) {
    window.addEventListener('resize', function () { draw(stillT); });
    if ('ResizeObserver' in window) new ResizeObserver(function () { draw(stillT); }).observe(cv);
  }
  cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); stop(); cv.classList.remove('is-on'); });
  cv.addEventListener('webglcontextrestored', function () { if (init()) start(); });
  start();
})();
