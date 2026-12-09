// Avito cards helper library. Stored in figma.root pluginData 'AVLIB', loaded via eval.
var AV = {};
AV.C = { bg:'#F5F5F7', white:'#FFFFFF', sage:'#CED9B5', sageS:'#727D59', sageT:'#E6ECD9', ink:'#1A1A1A', body:'#3A3A3C', sec:'#585858', muted:'#8E8E93', line:'#E3E3E6', black:'#0D0D0D', sand:'#D9CAB5' };
AV.rgb = function(h){ return { r:parseInt(h.slice(1,3),16)/255, g:parseInt(h.slice(3,5),16)/255, b:parseInt(h.slice(5,7),16)/255 }; };
AV.paint = function(h,a){ return { type:'SOLID', color:AV.rgb(h), opacity:(a==null?1:a) }; };
AV.STY = ['Regular','Bold','Italic','Medium','Semi Bold','Light','Light Italic','Bold Italic','Extra Bold','Black'];
AV.init = async function(){
  await Promise.all(AV.STY.map(function(s){ return Promise.race([figma.loadFontAsync({family:'Inter',style:s}).catch(function(){}), new Promise(function(r){setTimeout(r,8000);})]); }));
};
AV.shadow = function(a,rad,y){ return {type:'DROP_SHADOW',visible:true,radius:rad||26,color:{r:0,g:0,b:0,a:a==null?0.08:a},offset:{x:0,y:y==null?8:y},spread:0,blendMode:'NORMAL',showShadowBehindNode:false}; };
AV.glassFx = function(strong){ return {type:'GLASS',visible:true,radius:strong?10:4,refraction:strong?1:0.8,depth:20,lightAngle:-45,lightIntensity:0.8,dispersion:strong?0.5:0.3,splay:0}; };
AV.frame = function(parent,o){
  o=o||{}; var f=figma.createFrame(); f.name=o.name||'Frame';
  if(parent) parent.appendChild(f);
  f.x=o.x||0; f.y=o.y||0; f.resize(o.w||100,o.h||100);
  f.fills = o.fill ? [AV.paint(o.fill,o.a)] : (o.fills||[]);
  if(o.r!=null) f.cornerRadius=o.r;
  f.clipsContent = !!o.clip;
  if(o.stroke){ f.strokes=[AV.paint(o.stroke,o.sa==null?1:o.sa)]; f.strokeWeight=o.sw||1; f.strokeAlign='INSIDE'; }
  if(o.fx) f.effects=o.fx;
  if(o.layout) AV.al(f,o.layout);
  return f;
};
// auto layout: {dir:'V'|'H', gap, pad:[t,r,b,l]|n, main:'MIN'|'CENTER'|'MAX'|'SPACE_BETWEEN', cross:'MIN'|'CENTER'|'MAX', hugW, hugH}
AV.al = function(f,l){
  f.layoutMode = l.dir==='H'?'HORIZONTAL':'VERTICAL';
  f.itemSpacing = l.gap||0;
  var p=l.pad==null?0:l.pad; if(typeof p==='number') p=[p,p,p,p]; if(p.length===2) p=[p[0],p[1],p[0],p[1]];
  f.paddingTop=p[0]; f.paddingRight=p[1]; f.paddingBottom=p[2]; f.paddingLeft=p[3];
  f.primaryAxisAlignItems = l.main||'MIN'; f.counterAxisAlignItems = l.cross||'MIN';
  try{ f.strokesIncludedInLayout=false; }catch(e){}
  if(l.dir==='H'){ f.primaryAxisSizingMode = l.hugW?'AUTO':'FIXED'; f.counterAxisSizingMode = l.hugH?'AUTO':'FIXED'; }
  else { f.primaryAxisSizingMode = l.hugH?'AUTO':'FIXED'; f.counterAxisSizingMode = l.hugW?'AUTO':'FIXED'; }
  return f;
};
// text with **bold** markup. o: t,x,y,w,size,st,color,a,lh,ls,align,name,bst(bold style),bcolor
AV.text = function(parent,o){
  var raw=o.t, plain='', ranges=[], re=/\*\*(.+?)\*\*/g, last=0, m;
  while((m=re.exec(raw))){ plain+=raw.slice(last,m.index); ranges.push([plain.length, plain.length+m[1].length]); plain+=m[1]; last=m.index+m[0].length; }
  plain+=raw.slice(last);
  var t=figma.createText(); if(parent) parent.appendChild(t);
  t.fontName={family:'Inter',style:o.st||'Regular'};
  t.characters=plain; t.fontSize=o.size||24;
  if(o.lh) t.lineHeight={unit:'PIXELS',value:o.lh};
  t.letterSpacing={unit:'PERCENT',value:o.ls==null?(o.size>=40?-2:-0.5):o.ls};
  t.fills=[AV.paint(o.color||AV.C.ink,o.a)];
  if(o.align) t.textAlignHorizontal=o.align;
  for(var i=0;i<ranges.length;i++){ t.setRangeFontName(ranges[i][0],ranges[i][1],{family:'Inter',style:o.bst||'Bold'}); if(o.bcolor) t.setRangeFills(ranges[i][0],ranges[i][1],[AV.paint(o.bcolor)]); }
  if(o.w){ t.textAutoResize='HEIGHT'; t.resize(o.w, t.height); } else t.textAutoResize='WIDTH_AND_HEIGHT';
  t.x=o.x||0; t.y=o.y||0; t.name=o.name||plain.slice(0,40);
  if(o.fill && parent && parent.layoutMode && parent.layoutMode!=='NONE'){ t.layoutSizingHorizontal='FILL'; }
  return t;
};
// image rect. o: hash,x,y,w,h,r,crop:[x,y,w,h] normalized, mode
AV.img = function(parent,o){
  var n=figma.createRectangle(); if(parent) parent.appendChild(n);
  n.x=o.x||0; n.y=o.y||0; n.resize(o.w,o.h); n.name=o.name||'Photo';
  var p={type:'IMAGE',imageHash:o.hash,scaleMode:o.crop?'CROP':(o.mode||'FILL')};
  if(o.crop) p.imageTransform=[[o.crop[2],0,o.crop[0]],[0,o.crop[3],o.crop[1]]];
  n.fills=[p];
  if(o.r!=null) n.cornerRadius=o.r;
  if(o.fx) n.effects=o.fx;
  if(o.stroke){ n.strokes=[AV.paint(o.stroke,o.sa==null?1:o.sa)]; n.strokeWeight=o.sw||1; n.strokeAlign='INSIDE'; }
  return n;
};
// cover-crop helper: compute crop for image (iw,ih) into box (w,h) with focus fx,fy (0..1) and zoom z>=1
AV.cover = function(iw,ih,w,h,fx,fy,z){
  z=z||1; var ir=iw/ih, br=w/h, cw, ch;
  if(ir>br){ ch=1; cw=br/ir; } else { cw=1; ch=ir/br; }
  cw/=z; ch/=z;
  var x=Math.min(Math.max((fx==null?0.5:fx)-cw/2,0),1-cw), y=Math.min(Math.max((fy==null?0.5:fy)-ch/2,0),1-ch);
  return [x,y,cw,ch];
};
AV.glass = function(parent,o){
  o=o||{}; var f=AV.frame(parent,{name:o.name||'Glass',x:o.x,y:o.y,w:o.w,h:o.h,r:o.r==null?28:o.r,layout:o.layout,clip:o.clip});
  f.fills=[AV.paint(o.tint||AV.C.white, o.a==null?0.18:o.a)];
  f.strokes=[AV.paint('#FFFFFF',o.sa==null?0.6:o.sa)]; f.strokeWeight=1.5; f.strokeAlign='INSIDE';
  f.effects=[AV.shadow(o.sh==null?0.10:o.sh,30,10), AV.glassFx(o.strong!==false)];
  return f;
};
AV.pill = function(parent,o){
  var f=AV.frame(parent,{name:o.name||('Pill / '+o.t),x:o.x,y:o.y,w:10,h:10,r:o.r==null?999:o.r,fill:o.fill===undefined?AV.C.sage:o.fill,a:o.a,stroke:o.stroke,sa:o.sa,
    layout:{dir:'H',gap:o.gap||10,pad:o.pad||[10,22],cross:'CENTER',main:'CENTER',hugW:true,hugH:true}});
  if(o.fx) f.effects=o.fx;
  if(o.icon) o.icon(f);
  AV.text(f,{t:o.t,size:o.size||22,st:o.st||'Semi Bold',color:o.color||AV.C.ink,ls:o.ls==null?-0.5:o.ls,lh:o.lh});
  return f;
};
// site-style sage plate: title bold + italic subtitle
AV.plate = function(parent,o){
  var f=AV.frame(parent,{name:o.name||'Plate',x:o.x,y:o.y,w:10,h:10,r:o.r==null?18:o.r,fill:o.fill||AV.C.sage,
    layout:{dir:'V',gap:o.gap==null?4:o.gap,pad:o.pad||[16,26,16,26],hugW:true,hugH:true}});
  AV.text(f,{t:o.t,size:o.size||28,st:'Bold',color:AV.C.ink,lh:Math.round((o.size||28)*1.2)});
  if(o.sub) AV.text(f,{t:o.sub,size:o.subSize||20,st:'Italic',color:o.subColor||AV.C.sec,lh:Math.round((o.subSize||20)*1.35)});
  return f;
};
// Instagram-style story progress bar on top of card
AV.progress = function(card,i,n,o){
  o=o||{}; var x0=o.x==null?48:o.x, x1=o.x1==null?1232:o.x1, y=o.y==null?28:o.y, gap=8, w=(x1-x0-gap*(n-1))/n;
  var g=AV.frame(card,{name:'Story Progress',x:x0,y:y,w:x1-x0,h:5});
  for(var k=0;k<n;k++){ var r=figma.createRectangle(); g.appendChild(r); r.x=k*(w+gap); r.y=0; r.resize(w,5); r.cornerRadius=3;
    r.fills=[AV.paint(o.dark?'#FFFFFF':AV.C.ink, k<i? (o.dark?0.95:0.85) : (k===i?(o.dark?0.95:0.85):(o.dark?0.35:0.14)))]; r.name='seg '+(k+1); }
  return g;
};
// story header: avatar with sage ring + name + meta
AV.header = function(card,o){
  o=o||{}; var f=AV.frame(card,{name:'Story Header',x:o.x==null?48:o.x,y:o.y==null?52:o.y,w:10,h:10,layout:{dir:'H',gap:14,cross:'CENTER',hugW:true,hugH:true}});
  var ring=AV.frame(f,{name:'Avatar Ring',w:60,h:60,r:30,fill:AV.C.sage}); ring.layoutMode='NONE';
  var inner=AV.frame(ring,{name:'Avatar Gap',x:3,y:3,w:54,h:54,r:27,fill:o.dark?AV.C.black:AV.C.bg});
  AV.img(ring,{hash:AV.H.avatar,x:6,y:6,w:48,h:48,r:24,crop:AV.H.avatarCrop,name:'Avatar'});
  var tx=AV.frame(f,{name:'Name',w:10,h:10,layout:{dir:'V',gap:0,hugW:true,hugH:true}});
  AV.text(tx,{t:'julierez',size:22,st:'Semi Bold',color:o.dark?'#FFFFFF':AV.C.ink,ls:-0.3});
  AV.text(tx,{t:o.meta||'маркетолог, SMM-стратег',size:18,st:'Regular',color:o.dark?'#FFFFFF':AV.C.muted,a:o.dark?0.75:1,ls:0});
  return f;
};
AV.sectionNode = async function(){
  var page=await figma.getNodeByIdAsync('2217:3793');
  var s=page.children.find(function(n){return n.type==='SECTION'&&n.name==='Avito — карточки 1280×960';});
  return s;
};
AV.COLS=5; AV.GAP=200; AV.PAD=160;
AV.card = async function(idx,name){
  var s=await AV.sectionNode();
  var nm='Avito / '+(idx<10?'0':'')+idx+' — '+name;
  var old=s.children.find(function(n){return n.name.indexOf('Avito / '+(idx<10?'0':'')+idx+' ')===0 && n.type==='FRAME';});
  var col=(idx-1)%AV.COLS, row=Math.floor((idx-1)/AV.COLS);
  if(old) old.remove();
  var c=AV.frame(s,{name:nm,x:AV.PAD+col*(1280+AV.GAP),y:AV.PAD+row*(960+AV.GAP+80),w:1280,h:960,fill:AV.C.bg,clip:true});
  return c;
};
AV.H = {};
