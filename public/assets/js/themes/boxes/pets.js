// The hidden visitors of the "boxes" theme: a tabby cat, a T-rex and a ghost, drawn in code instead of image files.
//
// Every frame is a small scene (SCENE_WIDTH x SCENE_HEIGHT pixels, `d` holds a colour or null per pixel) that a
// pure function of the time paints from rectangles; line() then adds the black outline. The animals look to the
// right and stand at x = FEET on the bottom edge. visitors.js loads this file only when one of them shows up.

export const SCENE_WIDTH=84;
export const SCENE_HEIGHT=33;
export const FEET=39; // the middle of the animal, the axis for looking left
const W=SCENE_WIDTH,H=SCENE_HEIGHT,K='#000000';

class Buf{
 constructor(){this.d=new Array(W*H).fill(null)}
 p(x,y,c){x=Math.round(x);y=Math.round(y);if(x>=0&&x<W&&y>=0&&y<H)this.d[y*W+x]=c}
 r(x,y,w,h,c){for(let j=0;j<h;j++)for(let i=0;i<w;i++)this.p(x+i,y+j,c)}
 // picture made of characters, '.' = empty
 s(x,y,rows,m){rows.forEach((l,j)=>[...l].forEach((ch,i)=>ch!=='.'&&this.p(x+i,y+j,m[ch])))}
 line(){const o=this.d.slice();for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(o[y*W+x])continue;
  if((x&&o[y*W+x-1])||(x<W-1&&o[y*W+x+1])||(y&&o[(y-1)*W+x])||(y<H-1&&o[(y+1)*W+x]))this.d[y*W+x]=K}return this}
 over(b,dx=0,dy=0){b.d.forEach((c,i)=>c&&this.p(i%W+dx,(i/W|0)+dy,c));return this}
}
const X=FEET-9; // left edge of the animal's body
const cl=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), step=(t,hz,n=2)=>Math.floor(t*hz)%n;

/* ---------- Cat ---------- */
const C={a:'#999999',d:'#555555',w:'#ffffff',n:'#ff9999',k:K,g:'#99cc33'};
const HEAD=['a.....a.','aa...aa.','aaaaaaaa','adadadaa','aagkagka','aagkagka','aawwnwww','.awwwww.'];
const HEADSHUT=['a.....a.','aa...aa.','aaaaaaaa','adadadaa','aaaaaaaa','aakkakka','aawwnwww','.awwwww.'];
const catHead=(b,x,y,shut)=>b.s(x,y,shut?HEADSHUT:HEAD,C);
function catWalk(t,o={}){const b=new Buf(),f=o.still?0:step(t,8,4),y=o.y||0,L=[[0,0],[1,-1],[0,0],[-1,0]];
 const leg=(x,i)=>{const[dx,dy]=o.jump?[i<2?-2:2,-1]:L[(f+i*2)%4];b.r(X+x+dx,26+y,2,5+dy,i%2?C.d:C.a);b.r(X+x+dx,30+dy+y,2,1,C.w)};
 leg(13,1);leg(2,3);
 b.r(X+1,20+y,15,7,C.a);b.r(X,21+y,1,5,C.a);b.r(X+4,26+y,9,1,C.w);
 for(const x of[4,7,10])b.r(X+x,20+y,1,3,C.d);
 leg(11,0);leg(0,2);
 const s=o.jump?0:[0,1,1,0][step(t,4,4)];b.s(X-5,13+y,s?['.aa...','aa....','a.....','aa....','.aa...','..aaaa','...aaa']:['aa....','.aa...','..a...','..aa..','..aa..','..aaaa','...aaa'],C);
 catHead(b,X+13,13+y+(f%2&&!o.still?1:0));return b.line()}
function catSit(t,o={}){const b=new Buf();
 const s=step(t,2);b.s(X-5,27,s?['aa......','aaa.....','.aaaaaaa','..aaaaaa']:['........','aa......','aaaaaaaa','.aaaaaaa'],C);
 b.r(X+2,24,10,7,C.a);b.r(X+3,20,9,5,C.a);b.r(X+5,17,7,4,C.a);b.r(X+10,20,2,8,C.w);
 for(const y of[20,22])b.r(X+3,y+1,3,1,C.d);b.r(X+2,25,3,1,C.d);
 b.r(X+9,27,2,4,C.a);b.r(X+9,30,3,1,C.w);
 catHead(b,X+6+(o.hx||0),10+(o.hy||0),o.shut);
 if(!o.paw){b.r(X+12,25,2,6,C.a);b.r(X+12,30,3,1,C.w)}
 b.line();
 if(o.paw){const q=new Buf(),[px,py]=o.paw;q.r(X+11,21,3,2,C.a);const n=5;for(let i=0;i<=n;i++)q.r(X+12+(px-12)*i/n,21+(py-21)*i/n,2,2,C.a);q.r(X+px,py,2,2,C.w);b.over(q.line())}
 return b}
const zed=(b,x,y,big,m)=>{const n=big?5:3;for(let i=0;i<n;i++){b.p(x+i,y,K);b.p(x+i,y+n-1,K);b.p(m?x+i:x+n-1-i,y+i,K)}};

const cat={speed:30,walk:t=>catWalk(t),actions:[
 {name:'Putzt sich',seconds:4.8,frame(t){if(t<.5)return catSit(t);
  const c=(t*1.1)%2;return c<1?catSit(t,{shut:1,paw:[14,17+step(t,7)],hy:step(t,7)}):catSit(t,{shut:1,paw:[12+step(t,5)*2,12+step(t,5)*3]})}},
 {name:'Streckt sich',seconds:3.6,frame(t){if(t<.4||t>3.2)return catWalk(0,{still:1});
  const b=new Buf(),e=t>.7&&t<2.9?1:0,z=e?step(t,9):0;
  b.r(X+2,24,2,7,C.d);b.r(X+2,30,2,1,C.w);
  b.r(X,17,7,8,C.a);b.r(X+5,19,5,6,C.a);b.r(X+9,21,4,6,C.a);b.r(X+12,23,4,5,C.a);
  for(const[x,y]of[[2,17],[5,17],[8,19],[11,21]])b.r(X+x,y,1,3,C.d);
  b.r(X,24,2,7,C.a);b.r(X,30,2,1,C.w);
  b.r(X+13,28,12+e*2,2,C.a);b.r(X+23+e*2,28,3,2,C.w);
  b.s(X-2-z,8,['aa.','aa.','.aa','.aa','.aa','.aa','.aa','.aa','.aa','.aaa'],C);
  catHead(b,X+14,20,e);return b.line()}},
 {name:'Macht ein Nickerchen',seconds:5.5,frame(t,m){if(t<.5)return catSit(t,{shut:1});
  const b=new Buf(),u=step(t,1.2);b.r(X+1,24-u,15,7+u,C.a);b.r(X+3,22-u,11,2,C.a);b.r(X,26,1,4,C.a);
  for(const x of[4,7,10])b.r(X+x,22-u,1,4,C.d);
  b.s(X+13,22,['a.....a.','aa...aa.','aaaaaaaa','adadadaa','aaaaaaaa','aakkakka','aawwnwww','.awwwww.'],C);b.line();
  const q=new Buf();q.r(X+1,29,9,2,C.a);q.r(X+9,29,3,2,C.d);b.over(q.line());
  for(let i=0;i<2;i++){const v=((t+i*1.1)%2.2)/2.2;if(t>1)zed(b,X+22+v*7,19-v*15,v>.4,m)}return b}},
 {name:'Jagt den Laserpunkt',seconds:4.6,frame(t){let b;const dot=(x,y)=>{b.r(x,y,2,2,'#ff0000');b.p(x+2,y,'#ff6666')};
  if(t<2.1){b=catWalk(0,{still:1,y:0});const c=new Buf();const w=t>1?step(t,10):0;c.over(b,w,0);b=c;dot(X+37+Math.round(Math.sin(t*5)*3),29);return b}
  if(t<2.9){const v=(t-2.1)/.8;const j=catWalk(0,{jump:1,y:-Math.round(Math.sin(v*Math.PI)*9)});b=new Buf();b.over(j,Math.round(v*20),0);dot(X+37,29);return b}
  b=new Buf();b.over(catWalk(0,{still:1}),20,0);const u=t-2.9;if(u<.5)dot(X+37,29);else dot(X+37-cl((u-.5)*2)*30,29-Math.round(Math.sin(cl((u-.5)*2)*Math.PI)*26));return b},shift:20},
 {name:'Schubst ein Glas hinunter',seconds:5.2,frame(t){
  const k=[1.2,2.1,3].filter(a=>t>a).length,q=t>3?t-3:0,gx=X+19+[0,2,4,8][k]+cl(q*3)*4;
  const near=[1.2,2.1,3].some(a=>Math.abs(t-a)<.22),b=catSit(t,{paw:t>.8&&t<3.5?(near?[17+[0,2,4,5][k],25]:[14,22]):null,shut:t>4.2});
  const g=new Buf(),gy=24+Math.round(q>.25?(q-.25)**2*90:0);g.r(gx,gy,5,7,'#ccffff');g.r(gx,gy+3,5,4,'#3399ff');g.r(gx+1,gy+1,1,4,'#ffffff');g.line();
  if(gy<H)b.over(g);return b}},
]};

/* ---------- Dino ---------- */
const D={a:'#66cc33',d:'#336600',l:'#ccff99',w:'#ffffff',k:K,r:'#cc3333'};
function dino(t,o={}){const b=new Buf(),x=X+(o.x||0),y=o.y||0,f=o.walk?step(t,6,4):0,q=o.leg||0,h=o.hy||0,hx=o.hx||0;
 const A=o.walk?[[0,0],[1,-2],[2,0],[1,0]][f]:[0,-q],B=o.walk?[[2,0],[1,0],[0,0],[1,-2]][f]:[0,0];
 b.r(x+12+B[0],25+y,4,5+B[1],D.d);b.r(x+12+B[0],29+y+B[1],6,2,D.d);                                             // far leg
 const s=o.walk?step(t,3):(o.tail||0);                                                                             // tail
 b.r(x+1,20+y,6,6,D.a);b.r(x-3,20+y-s,5,4,D.a);b.r(x-6,19+y-s,4,3,D.a);b.r(x-9,18+y-s*2,4,2,D.a);
 b.r(x+4,17+y,12,10,D.a);b.r(x+6,15+y,9,3,D.a);b.r(x+13,18+y,3,8,D.l);b.r(x+12,24+y,3,3,D.l);                      // body, belly
 b.r(x+9+hx/2,11+y+h/2,6,7,D.a);                                                                                  // neck
 b.r(x+5+A[0],24+y,5,5+A[1],D.a);b.r(x+5+A[0],28+y+A[1],7,3,D.a);b.r(x+10+A[0],30+y+A[1],1,1,D.l);b.r(x+12+A[0],30+y+A[1],1,1,D.l); // near leg
 for(const[i,j]of[[-4,18-s],[0,18-s],[3,17],[5,15]])b.r(x+i,j+y,2,2,D.d);                                         // spikes
 const X2=x+9+hx,Y=5+y+h,m=o.mouth||0;
 b.r(X2+1,Y,8,1,D.a);b.r(X2,Y+1,14,6,D.a);b.r(X2,Y+7,6,2+m,D.a);
 if(m)b.r(X2+5,Y+7,7,m,D.r);b.r(X2+5,Y+7+m,8,2,D.a);b.r(X2+6,Y+8+m,7,1,D.l);
 for(const i of m?[6,8,10,12]:[8,11])b.p(X2+i,Y+7,D.w);
 b.r(X2-1,Y+2,1,2,D.d);b.r(X2,Y-1,2,2,D.d);b.r(X2-1,Y+5,1,2,D.d);
 b.line();
 if(o.shut)b.r(X2+4,Y+3,3,1,K);else{b.r(X2+4,Y+2,3,3,D.w);b.r(X2+5+(o.look||0),Y+2+(o.up?0:1),2,2,K)}
 b.p(X2+12,Y+2,D.d);
 const[ax,ay]=o.arm||[0,0],a=new Buf();a.r(x+15,19+y,3+ax,2,D.a);a.r(x+17+ax,19+y+ay,1,2,D.a);a.p(x+18+ax,19+y+ay,D.l);b.over(a.line());
 return b}
const shake=(b,dx)=>new Buf().over(b,dx,0);
const dust=(b,x,v)=>{for(let i=0;i<4;i++){const s=i%2?1:-1;if(v<1)b.r(x+s*(3+v*(5+i*2)),30-v*(2+i),2-(v>.6),2-(v>.6),'#996633')}};
const rex={speed:24,walk:t=>dino(t,{walk:1}),actions:[
 {name:'Brüllt',seconds:3.8,frame(t){if(t<.8)return dino(t,{hx:-2,hy:1,shut:1});if(t>3)return dino(t);
  const w=step(t,14),b=shake(dino(t,{mouth:4,hx:1,hy:-1,arm:[1,-w],tail:1,shut:0}),w);
  for(let i=0;i<3;i++){const v=((t*1.6+i/3)%1),x=X+27+v*16,h=2+v*7;for(let j=-h;j<=h;j++)b.p(x-Math.abs(j)*.35,13+j,K)}return b}},
 {name:'Stampft auf',seconds:4,frame(t){const c=(t-.3)/.9,i=Math.floor(c),v=c-i;if(c<0||i>2)return dino(t,{shut:t>3.2});
  const up=v<.55?Math.round(Math.sin(v/.55*Math.PI/2)*6):0,b=dino(t,{leg:up,y:v>.55&&v<.7?1:0,arm:[0,up?-1:0],mouth:v>.55?1:0});const e=shake(b,v>.55&&v<.8?step(t,20):0);if(v>.55)dust(e,X+9,(v-.55)/.45);return e}},
 {name:'Zu kurze Arme',seconds:5.2,frame(t){const r=t>.8&&t<3.9,w=r?step(t,6):0;
  const b=dino(t,{hy:r?3:0,hx:r?2:0,arm:r?[2,w]:[0,t>4?2:0],shut:t>4.1,look:0,mouth:t>4.1?1:0});const q=new Buf(),x=X+29+(r&&t>2.6?Math.round(cl((t-2.6)*2)*4):t>=3.9?4:0);
  q.s(x,25,['.rrr.','rwrrr','rrrrr','rrwwr','.rrr.','.....'],{r:'#cc3333',w:'#ffffff'});q.line();return b.over(q,0,1)}},
 {name:'Sieht einen Meteor',seconds:4.8,frame(t){const v=(t-.5)/1.5,m=dino(t,t<2?{up:1,look:v>.5?0:-1,hy:-1}:t<4?{hy:6,hx:-1,shut:1,arm:[0,-2],tail:step(t,12)}:{up:1});
  const b=new Buf();if(v>0&&v<1){const x=v*70,y=1+v*10;for(let i=1;i<11;i++)b.p(x-i*1.3,y-i*.25,i<4?'#ffffff':i<7?'#ff9900':'#ff3300');b.r(x,y,3,3,'#663300');b.r(x+1,y,1,1,'#ff9900')}
  b.over(m);return t>2&&t<2.4?shake(b,step(t,20)):b}},
 {name:'Legt ein Easter Egg',seconds:6.2,frame(t){const mv=cl((t-1.4)/.8)*20;
  const b=dino(t,t<1.2?{y:t>.4?2:0,shut:1}:t<2.2?{walk:1,x:mv}:{x:20,shut:step(t,.8)&&t>5});
  if(t>1.1){const g=new Buf(),w=t>2.6&&t<4?[0,1,0,-1][step(t,10,4)]:0,x=X+1+w,o=t>4.2;
   if(o){const u=t>4.6?0:2;g.s(x+1,18+u,['.aaaa.','awkawk','akkakk','aaaaaa','.allla','.aaaa.'],D)}
   g.s(x,22,o?['........','........','w.ww.w.w','wwwwwwww','wgwwwwgw','wwwgwwww','wwwwwwww','.wwwwww.','..wwww..']:['..www...','.wwwww..','wwwgwww.','wwwwwwww','wgwwwwgw','wwwgwwww','wwwwwwww','.wwwwww.','..wwww..'],{w:'#ffffff',g:'#66cccc'});b.over(g.line())}
  return b},shift:20},
]};

/**
 * speed: scene pixels per second; walk(t): walking frame; actions: five things the animal may do.
 * An action ends `shift` pixels further to the right than it began.
 */
export const PETS={katze:cat,dino:rex};

/* ---------- Ghost ---------- */
const GLYPHS={B:['##.','#.#','##.','#.#','##.'],U:['#.#','#.#','#.#','#.#','###'],H:['#.#','#.#','###','#.#','#.#'],'!':['#','#','#','.','#']};
// Letters in a small box. m: the scene is shown mirrored, so the letters are written the other way round
function write(b,x,y,text,m){const cols=[];for(const c of text){for(let i=0;i<GLYPHS[c][0].length;i++)cols.push(GLYPHS[c].map(r=>r[i]==='#'));cols.push([])}
 cols.pop();b.r(x-3,y-3,cols.length*2+6,16,K);b.r(x-2,y-2,cols.length*2+4,14,'#ffffff');cols.forEach((col,i)=>col.forEach((on,j)=>on&&b.r(x+(m?cols.length-1-i:i)*2,y+j*2,2,2,K)))}

/**
 * A ghost under a bed sheet, on its way to the right.
 * @param {number} t seconds
 * @param {{ act?: string|null, mirrored?: boolean }} [state] act: 'buh' (arms up, shouts) or 'katze' (whose paws are these?)
 */
export function ghostFrame(t,{act=null,mirrored=false}={}){const b=new Buf(),buh=act==='buh',c=FEET-6;
 if(act==='katze'){const s=step(t,5);b.s(c-19,13+s,['aa....','.aa...','..a...','..aa..','..aaaa','...aaa'],C);for(const[x,f]of[[-7,0],[-2,1],[3,0],[7,1]]){const l=(s+f)%2;b.r(c+x,24,2,5+l,C.a);b.r(c+x,28+l,2,1,C.w)}b.line()}
 const g=new Buf(),sway=buh?0:2.5+Math.sin(t*5);
 for(let y=0;y<20;y++){const h=y<1?4:y<2?6:y<4?8:y<14?9:10,d=Math.round((y/19)**2*sway);g.r(c-h-d,4+y,h*2,1,'#ffffff')}
 const d=Math.round(sway);for(let i=0;i<20;i++){const n=[1,2,3,3,2,1,0][(i+step(t,7,7))%7];if(n)g.r(c-10-d+i,24,1,n,'#ffffff')}
 for(const[x,y]of buh?[[-6,17],[5,17]]:[[-6,16],[-1,18],[5,20]])g.r(c+x-d,y,1,24-y,'#cccccc');
 if(buh){const w=step(t,9);g.r(c-13,9-w,4,5,'#ffffff');g.r(c-10,12,3,5,'#ffffff');g.r(c+9,9-w,4,5,'#ffffff');g.r(c+7,12,3,5,'#ffffff')}
 else{const w=step(t,3);g.r(c+6,17+w,7,3,'#ffffff')}
 g.line();
 const e=buh?-1:1;g.r(c-4+e,9,3,4+(buh?1:0),K);g.r(c+3+e,9,3,4+(buh?1:0),K);if(buh)g.r(c-1,16,3,4,K);
 b.over(g);if(buh)write(b,c+18,7,'BUH!',mirrored);return b}
export const GHOST_ACTS=['buh','katze','looping'];
