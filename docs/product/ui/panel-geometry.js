/* Shared geometry calculations for the local Web prototype. No model calls. */
(function(global){
  const positive=n=>Number.isFinite(Number(n))&&Number(n)>0;
  function fitImage(iw,ih,rw,rh,mode='contain',positionX=.5,positionY=.5){
    if(![iw,ih,rw,rh].every(positive))return null;
    const scale=(mode==='cover'?Math.max:Math.min)(rw/iw,rh/ih);
    const width=iw*scale,height=ih*scale;
    const px=Number.isFinite(Number(positionX))?Math.max(0,Math.min(1,Number(positionX))):.5;
    const py=Number.isFinite(Number(positionY))?Math.max(0,Math.min(1,Number(positionY))):.5;
    return {scale,width,height,x:(rw-width)*px,y:(rh-height)*py,
      visibleFraction:mode==='cover'?rw*rh/(width*height):1,
      occupiedFraction:mode==='contain'?width*height/(rw*rh):1,mode};
  }
  function layout(images,type='single',options={}){
    const ratios=images.map(i=>positive(i.width)&&positive(i.height)?i.width/i.height:positive(i.targetRatio)?Number(i.targetRatio):1);
    const gap=Math.max(0,Number(options.gap)||0),pad=Math.max(0,Number(options.padding)||0);
    let width=Number(options.width)||1000,height,boxes=[];
    if(type==='freeform'){
      // Keep authored regions and image assignments, including empty regions.
      const regions=options.regions||[];
      const proposals=regions.flatMap(r=>{
        const image=images.find(i=>i.id===r.image);
        const ratio=image&&positive(image.width)&&positive(image.height)?image.width/image.height:
          image&&positive(image.targetRatio)?Number(image.targetRatio):null;
        return ratio&&positive(r.w)&&positive(r.h)?[{aspect:ratio*r.h/r.w,weight:r.w*r.h}]:[];
      });
      const total=proposals.reduce((sum,p)=>sum+p.weight,0);
      const proposedAspect=total?Math.exp(proposals.reduce((sum,p)=>sum+p.weight*Math.log(p.aspect),0)/total):null;
      height=proposedAspect?width/proposedAspect:Number(options.height)||width/(Number(options.aspect)||620/520);
      boxes=regions.map(r=>({x:r.x/100*width,y:r.y/100*height,w:r.w/100*width,h:r.h/100*height}));
    }else if(type==='horizontal'&&ratios.length>1){
      const h=Number(options.commonHeight)||600;let x=pad;
      boxes=ratios.map(r=>{const b={x,y:pad,w:h*r,h};x+=b.w+gap;return b});
      width=x-gap+pad;height=h+pad*2;
    }else if(type==='vertical'&&ratios.length>1){
      const w=Number(options.commonWidth)||1000;let y=pad;
      boxes=ratios.map(r=>{const b={x:pad,y,w,h:w/r};y+=b.h+gap;return b});
      width=w+pad*2;height=y-gap+pad;
    }else if(type==='single'||ratios.length===1){
      const w=width-pad*2;boxes=[{x:pad,y:pad,w,h:w/ratios[0]}];height=boxes[0].h+pad*2;
    }
    return {width,height,aspect:width/height,type,regions:boxes.map((b,index)=>({
      x:b.x/width*100,y:b.y/height*100,w:b.w/width*100,h:b.h/height*100,
      image:type==='freeform'?(options.regions?.[index]?.image??null):(images[index]?.id??null),shape:options.regions?.[index]?.shape||'rect'
    }))};
  }
  global.NarrapanelPanelGeometry={fitImage,layout};
})(window);
