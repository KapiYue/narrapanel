/* Web prototype panel geometry and project image settings. Local data only.
 * Future generation adapter contract:
 * POST /image-generations with panelGenerationRequest(i,j), including projectId,
 * panelId, imageId, work-level template/style/character/quality/negative,
 * existing scene fields and targetAspectRatio. The response must contain
 * requestId, model, requestedRatio, resourceId, file, pixelWidth, pixelHeight.
 * Store the original file immutably; only attach metadata after image decoding
 * confirms its actual dimensions. No endpoint is called by this prototype.
 */
(function(){
const G=window.NarrapanelPanelGeometry, legacy={width:620,height:520};
const imageMeta=new Map();
const sizingUndoKey='narrapanel-sizing-undo-v1';let sizingUndo={};try{sizingUndo=JSON.parse(localStorage.getItem(sizingUndoKey)||'{}')}catch{}
function geometry(layout){return layout?.geometry||legacy}
function dims(i){return geometry(layoutGet(i))}
function meta(c){return c?(imageMeta.get(c.image)||(c.imageMeta?.resourceId===c.image?c.imageMeta:null)):null}
function load(c){if(!c?.image)return Promise.resolve(null);if(imageMeta.has(c.image)){c.imageMeta=imageMeta.get(c.image);return Promise.resolve(c.imageMeta)}return new Promise(resolve=>{const img=new Image();img.onload=()=>{const m={resourceId:c.image,width:img.naturalWidth,height:img.naturalHeight,aspect:img.naturalWidth/img.naturalHeight,source:c.image.startsWith('assets/madman-panels/')?'mock-file':'local-file'};imageMeta.set(c.image,m);c.imageMeta=m;resolve(m)};img.onerror=()=>resolve(null);img.src=c.image})}
function seededLayout(i,layout){
  if(appProject()?.id!=='nahan'||shoutChapter!==2||i>7||!layout||layout.userAdjusted)return false;
  const preset=layoutPresets[i]?.[1];
  return !!preset&&layout.regions.length===preset.length&&layout.regions.every((r,j)=>
    r.x===preset[j][0]&&r.y===preset[j][1]&&r.w===preset[j][2]&&r.h===preset[j][3]&&
    r.shape===preset[j][4]&&r.image===(pages[i].cells[j]?.id||null)&&!r.fit&&!r.imageScale);
}
function defaultGeometry(i,old){
  const cells=pages[i].cells,regions=old.regions,filled=regions.filter(r=>r.image!=null),images=cells.map(c=>({id:c.id,...meta(c)}));
  if(images.some(image=>!image.width||!image.height))return null;
  let type='freeform';
  if(filled.length===1)type='single';
  else if(regions.length===filled.length&&regions.every(r=>r.w===100)&&regions.every((r,j)=>j===0||r.y>=regions[j-1].y+regions[j-1].h-1))type='vertical';
  else if(regions.length===filled.length&&regions.every(r=>r.h===100)&&regions.every((r,j)=>j===0||r.x>=regions[j-1].x+regions[j-1].w-1))type='horizontal';
  if(type==='freeform'&&filled.length===2&&regions.length===2){
    const occupied=Array.from({length:20},(_,y)=>Array.from({length:20},(_,x)=>regions.some(r=>x*5+2.5>=r.x&&x*5+2.5<r.x+r.w&&y*5+2.5>=r.y&&y*5+2.5<r.y+r.h)?1:0).reduce((a,b)=>a+b,0)).reduce((a,b)=>a+b,0)/400;
    if(occupied<.9){
      const result=structuredClone(old),base=images.find(v=>v.id===result.regions[0].image),overlay=images.find(v=>v.id===result.regions[1].image);
      const frameAspect=base.width/base.height,overlayRegion=result.regions[1];
      result.regions[0]={...result.regions[0],x:0,y:0,w:100,h:100};
      overlayRegion.h=Math.min(100,frameAspect*overlayRegion.w/(overlay.width/overlay.height));
      overlayRegion.y=Math.max(0,100-overlayRegion.h);
      return {...result,layoutType:'freeform',geometry:{width:1000,height:1000/frameAspect},defaultGeometryVersion:2};
    }
  }
  const calculated=G.layout(images,type,{width:1000,commonWidth:1000,commonHeight:700,gap:16,padding:12,regions,height:1000*geometry(old).height/geometry(old).width});
  return {...structuredClone(old),name:type==='single'?'单图':old.name,layoutType:type,regions:type==='freeform'?structuredClone(regions):calculated.regions,geometry:{width:calculated.width,height:calculated.height},defaultGeometryVersion:2};
}
function applyDefaultGeometry(){
  const next={...layoutSaved};let changed=false;
  pages.forEach((_,i)=>{const old=layoutGet(i);if(!seededLayout(i,old))return;const calculated=defaultGeometry(i,old);if(!calculated)return;next[layoutId(i)]=calculated;changed=true});
  if(!changed)return;
  try{localStorage.setItem(layoutKey,JSON.stringify(next));layoutSaved=next}catch{appNotice('默认画格尺寸无法保存，请检查浏览器存储空间')}
}
// Bubble sizes are authored at the 349px reference thumbnail width. Convert
// once into the region's 800x1424 design canvas; every viewer then scales it.
function bubbleMultiplier(d,r){
 const ratio=d.width/d.height, panelScale=ratio<.55?450/d.height:Math.min(349/d.width,300/d.height);
 const regionWidth=d.width*r.w/100*panelScale,regionHeight=d.height*r.h/100*panelScale;
 const imageScale=Math.min(regionWidth/800,regionHeight/1424);
 return imageScale>0?Math.min(100,1/imageScale):1;
}
function fitVars(r,d){return '--region-fit:'+(r.fit||'contain')+';--region-text-scale:' + ((r.fit||'contain')==='cover'?'max':'min') + '(calc(100cqw / 800px),calc(100cqh / 1424px));--region-position:'+(100*(r.cropX??.5))+'% '+(100*(r.cropY??.5))+'%;--bubble-font-multiplier:'+(d?bubbleMultiplier(d,r).toFixed(5):1)+';'}
function panelRegionControls(i,layout,d){return '<fieldset class="panel-region-controls"><legend>内部图片区域 · 画格百分比</legend>'+layout.regions.map((r,j)=>'<div class="panel-region-row"><strong>区域 '+(j+1)+'</strong>'+['x','y','w','h'].map((key,k)=>'<label>'+['左','上','宽','高'][k]+' % <input id="panel-region-'+j+'-'+key+'" type="number" min="0" max="100" step="0.1" value="'+r[key].toFixed(1)+'"></label>').join('')+'</div>').join('')+'<p>区域比例由宽、高及完整画格比例共同决定；拖动画格也可在布局设计器调整。</p>'+buttons('保存区域位置与尺寸','panelRegionsSave('+i+')')+'</fieldset>'}
function panelStyle(i){const d=dims(i);return 'style="--panel-aspect:'+d.width+'/'+d.height+';--panel-ratio:'+(d.width/d.height)+'"'}
const listCard=fengboListCard;
fengboListCard=function(p,i){const tall=dims(i).width/dims(i).height<.55;return listCard(p,i).replace('<div class="fengbo-list-preview">','<div class="fengbo-list-preview'+(tall?' panel-tall-preview':'')+'" role="button" tabindex="0" aria-label="'+'放大查看'+'完整漫画画格 '+(i+1)+' 和文字" title="'+''+'点击放大查看完整画格与文字" onclick="preview('+i+')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();preview('+i+')}" '+panelStyle(i)+'>').replace('<div class="panel-card-actions">','<div class="panel-card-actions">'+buttons('图片与尺寸','panelSizingOpen('+i+')'))};
const compose=fengboEditorComposition;
fengboEditorComposition=function(i,cells,override){const layout=override||layoutGet(i)||layoutDefault(i),d=geometry(layout);let html=compose(i,cells,override).replace('fengbo-editor-composition" style="','fengbo-editor-composition" style="--panel-aspect:'+d.width+'/'+d.height+';');let regionIndex=0;html=html.replace(/class="layout-region-content" style="/g,()=> 'class="layout-region-content" style="'+fitVars(layout.regions[regionIndex++],d));return html};
const layoutRegionOld=layoutRegionHTML;
layoutRegionHTML=function(r,j,interactive){return layoutRegionOld(r,j,interactive).replace('class="layout-region-content" style="','class="layout-region-content" style="'+fitVars(r,geometry(layoutDraft)))};
const layoutPanelOld=layoutPanel;
layoutPanel=function(i){const html=layoutPanelOld(i);if(!html)return html;const d=dims(i);return html.replace('class="layout-preview" style="','class="layout-preview fengbo-panel-composition" style="--panel-aspect:'+d.width+'/'+d.height+';')};
const layoutRenderOld=layoutRender;
layoutRender=function(){layoutRenderOld();const d=geometry(layoutDraft);const canvas=by('layoutCanvas');if(canvas){canvas.style.width='min(100%,620px)';canvas.style.height='auto';canvas.style.setProperty('--panel-aspect',d.width+'/'+d.height);canvas.style.aspectRatio=d.width+'/'+d.height}};
const layoutApplyOld=layoutApply;
layoutApply=function(k){const d=structuredClone(geometry(layoutDraft));layoutApplyOld(k);layoutDraft.geometry=d;layoutRender()};
const layoutOpenOld=layoutOpen;
layoutOpen=function(i){layoutOpenOld(i);layoutRender()};
const composeTextOld=fengboComposeTextEditor;
fengboComposeTextEditor=function(){composeTextOld();if(!editor)return;const layout=layoutGet(editor.index)||layoutDefault(editor.index),d=geometry(layout),paper=modal.querySelector('.editor-paper');if(paper){paper.style.width=d.width+'px';paper.style.height=d.height+'px';paper.querySelectorAll('.layout-region-content').forEach((el,j)=>el.style.setProperty('--bubble-font-multiplier',bubbleMultiplier(d,layout.regions[j]||{w:100,h:100}).toFixed(5)))}};
const renderEditorOld=renderEditor;
renderEditor=function(){const result=renderEditorOld();if(editor){const d=dims(editor.index),stage=modal.querySelector('.fengbo-slot-stage');if(stage)stage.style.setProperty('--panel-aspect',d.width+'/'+d.height)}return result};
const previewOld=storyboardPreview;
storyboardPreview=function(mode){previewOld(mode);modal.querySelectorAll('.storyboard-page-panel').forEach((el,k)=>{const d=dims(k);el.style.aspectRatio=d.width+'/'+d.height;el.querySelector('.fengbo-panel-composition,.layout-preview')?.style.setProperty('--panel-aspect',d.width+'/'+d.height)})};
const unifiedPreviewOld=unifiedPreview;
unifiedPreview=function(id,mode){unifiedPreviewOld(id,mode);const sheet=unifiedSheets().find(s=>s.id===id),panels=modal.querySelectorAll('.storyboard-page-panel');panels.forEach((el,k)=>{const i=panels.length===pages.length?k:sheet?.items?.[k]?.i;if(i==null)return;const d=dims(i);el.style.setProperty('--panel-aspect',d.width+'/'+d.height);el.style.setProperty('--preview-panel-ratio',d.width/d.height);el.querySelector('.fengbo-panel-composition,.layout-preview')?.style.setProperty('--panel-aspect',d.width+'/'+d.height)})};
function projectConfig(){const p=appProject();return p.imageGenerationConfig||(p.imageGenerationConfig={model:'未接入',template:'统一画风；保持人物视觉一致；遵守既有剧情与场景描述。',style:'原作分镜画风',character:'保持人物视觉一致',quality:'清晰完整构图',negative:'',defaults:{}})}
window.panelConfigOpen=function(){const c=projectConfig();dlg('作品级统一生图配置','<p>此配置只用于后续请求；现有图片和历史记录保持原样。当前尚未接入真实生图接口。</p>'+['model','template','style','character','quality','negative'].map((key,j)=>'<label>'+['计划使用的模型标识（未接入）','统一提示词模板','统一画风','人物一致性','画质要求','通用负面提示'][j]+'<textarea id="panel-config-'+key+'">'+esc(c[key]||'')+'</textarea></label>').join('')+buttons('保存作品配置','panelConfigSave()')+buttons('关闭','discardDialog()'))};
window.panelConfigSave=function(){const c=projectConfig(),before=structuredClone(c);for(const key of ['model','template','style','character','quality','negative'])c[key]=by('panel-config-'+key).value;if(!appPersist()){Object.assign(c,before);return}discardDialog();appNotice('作品级配置已保存；后续生成使用，现有图片未改变')};
function context(i){const p=pages[i],refs=p.flowRefs||{};return {story:p.story||p.plot||p.flowSource?.excerpt||'',scene:p.scene||'',event:p.event||null,shot:p.shot||'',textPlan:p.flowTextPlan||'',people:(refs.people||[...new Set(p.cells.map(c=>looks[c.look]?.owner).filter(Number.isInteger))]).map(k=>people[k]).filter(Boolean).map(v=>({name:v.name,description:v.desc||v.bio||''})),looks:(refs.looks||[...new Set(p.cells.map(c=>c.look).filter(Number.isInteger))]).map(k=>looks[k]).filter(Boolean).map(v=>({name:v.name,description:v.desc||v.intro||''})),assets:(refs.assets||[...new Set(p.cells.map(c=>c.asset).filter(Number.isInteger))]).map(k=>assets[k]).filter(Boolean).map(v=>({name:v.name,description:v.desc||v.bio||''})),images:p.cells.map(c=>({id:c.id,description:c.desc||'',targetRatio:c.targetRatio||null}))}}
function targetAspect(i,c){const authored=c.targetRatio?.split(':').map(Number);if(authored?.length===2&&authored.every(v=>v>0))return {value:authored[0]/authored[1],source:'user'};const layout=layoutGet(i)||layoutDefault(i),r=layout.regions.find(v=>v.image===c.id),d=geometry(layout);return {value:r?.w&&r?.h?d.width*r.w/(d.height*r.h):d.width/d.height,source:'layout'}}
window.panelGenerationRequest=function(i,j){const c=pages[i].cells[j],config=projectConfig(),scene=context(i),target=targetAspect(i,c);return {projectId:appProject().id,panelId:pages[i].id,imageId:c.id,model:config.model,template:config.template,style:config.style,character:config.character,quality:config.quality,negative:config.negative,scene,targetAspectRatio:target.value,targetRatioSource:target.source}};
window.panelSizingOpen=async function(i){const p=pages[i],layout=layoutGet(i)||layoutDefault(i),d=geometry(layout);await Promise.all(p.cells.map(load));const rows=p.cells.map((c,j)=>{const m=meta(c),r=layout.regions.find(x=>x.image===c.id),rw=(r?.w||100)/100*d.width,rh=(r?.h||100)/100*d.height,fit=m?G.fitImage(m.width,m.height,rw,rh,r?.fit||'contain',r?.cropX??.5,r?.cropY??.5):null;return '<tr><td>图片 '+(j+1)+'</td><td>'+(m?m.width+'×'+m.height+' · '+m.aspect.toFixed(3):'未读取')+'</td><td>'+rw.toFixed(1)+'×'+rh.toFixed(1)+'</td><td>'+(fit?fit.width.toFixed(1)+'×'+fit.height.toFixed(1):'—')+'</td></tr>'}).join('');dlg('图片与尺寸 · '+esc(p.title),'<p>画格 '+d.width.toFixed(1)+'×'+d.height.toFixed(1)+' · '+layout.name+'。现有图片为 Mock 素材；当前没有真实生图接口。表内区域及绘制尺寸均为画格逻辑单位，页面显示会等比缩放。</p><table><thead><tr><th>区域</th><th>原图</th><th>目标区域</th><th>实际绘制</th></tr></thead><tbody>'+rows+'</tbody></table>'+p.cells.map((c,j)=>{const r=layout.regions.find(x=>x.image===c.id)||{};return '<label>图片 '+(j+1)+' 适配 <select id="panel-fit-'+j+'"><option value="contain" '+(r.fit!=='cover'?'selected':'')+'>完整显示</option><option value="cover" '+(r.fit==='cover'?'selected':'')+'>明确裁切</option></select></label><label>裁切水平位置 % <input id="panel-crop-x-'+j+'" type="number" min="0" max="100" value="'+Math.round((r.cropX??.5)*100)+'"></label><label>裁切垂直位置 % <input id="panel-crop-y-'+j+'" type="number" min="0" max="100" value="'+Math.round((r.cropY??.5)*100)+'"></label>'}).join('')+buttons('保存图片适配','panelFitSave('+i+')')+p.cells.map((c,j)=>'<label>图片 '+(j+1)+' 目标生成比例 <input id="panel-target-'+j+'" value="'+esc(c.targetRatio||'')+'" placeholder="自动 '+targetAspect(i,c).value.toFixed(3)+':1；可填 3:4"></label>').join('')+buttons('保存目标比例','panelTargetSave('+i+')')+panelRegionControls(i,layout,d)+'<label>布局类型 <select id="panel-layout-type">'+[['single','单图'],['horizontal','横向并排'],['vertical','纵向上下'],['freeform','保留不规则布局']].filter(([v])=>v!=='single'||p.cells.length===1).map(([v,t])=>'<option value="'+v+'" '+((layout.layoutType||(/纵向/.test(layout.name)?'vertical':/横向/.test(layout.name)?'horizontal':'freeform'))===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label><label>完整画格宽高比 <input id="panel-ratio" value="'+(d.width/d.height).toFixed(3)+'" inputmode="decimal"></label><p>按图片比例计算需要主动点击，现有布局不会自动更改。</p>'+buttons('预览按图片比例计算','panelSizingApply('+i+')')+buttons('保存画格比例','panelSizingRatio('+i+')')+(sizingUndo[layoutId(i)]?buttons('恢复调整前布局','panelSizingUndo('+i+')'):'')+buttons('编辑场景与构图','discardDialog();unifiedPlanEditor('+i+')')+buttons('作品级生图配置','panelConfigOpen()')+buttons('查看请求参数','panelRequestPreview('+i+')')+buttons('重新生成','panelNoModel()')+buttons('关闭','discardDialog()'))};
window.panelTargetSave=function(i){const p=pages[i],old=p.cells.map(c=>c.targetRatio);for(let j=0;j<p.cells.length;j++){const value=by('panel-target-'+j).value.trim();if(value){const match=value.match(/^([0-9]+(?:\.[0-9]+)?):([0-9]+(?:\.[0-9]+)?)$/);if(!match||Number(match[1])<=0||Number(match[2])<=0)return appNotice('请输入正数宽:高，例如 3:4')}p.cells[j].targetRatio=value||null}try{if(typeof nahanSaveCurrentChapter==='function')nahanSaveCurrentChapter();appNotice('目标比例已保存；仅影响后续生成请求')}catch(e){p.cells.forEach((c,j)=>c.targetRatio=old[j]);appNotice('保存失败，请重试')}};
window.panelFitSave=function(i){const layout=structuredClone(layoutGet(i)||layoutDefault(i));for(let j=0;j<pages[i].cells.length;j++){const c=pages[i].cells[j],r=layout.regions.find(x=>x.image===c.id);if(!r)continue;const x=Number(by('panel-crop-x-'+j).value),y=Number(by('panel-crop-y-'+j).value);if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>100||y<0||y>100)return appNotice('裁切位置须在 0–100% 之间');r.fit=by('panel-fit-'+j).value;r.cropX=x/100;r.cropY=y/100}if(save(i,layout))panelSizingOpen(i)};
window.panelRegionsSave=function(i){const layout=structuredClone(layoutGet(i)||layoutDefault(i));for(let j=0;j<layout.regions.length;j++){const r=layout.regions[j];for(const key of ['x','y','w','h']){const value=Number(by('panel-region-'+j+'-'+key).value);if(!Number.isFinite(value)||value<0||value>100||(['w','h'].includes(key)&&value<1))return appNotice('区域坐标须在 0–100%，宽高至少 1%');r[key]=value}if(r.x+r.w>100.01||r.y+r.h>100.01)return appNotice('区域不能超出画格边界')}if(save(i,layout))panelSizingOpen(i)};
window.panelRequestPreview=function(i){dlg('生图请求参数预览 · '+esc(pages[i].title),'<p>仅展示本地拟定参数。当前没有模型接口，不会发送请求或创建生成记录。</p><pre style="white-space:pre-wrap;max-height:50vh;overflow:auto">'+esc(JSON.stringify(pages[i].cells.map((c,j)=>panelGenerationRequest(i,j)),null,2))+'</pre>'+buttons('返回图片与尺寸','panelSizingOpen('+i+')'))};
window.panelNoModel=function(){appNotice('当前 Web 原型尚未接入真实生图接口，未发起生成，也未创建生成记录。')};
function save(i,layout){layout.userAdjusted=true;const next={...layoutSaved,[layoutId(i)]:layout};try{localStorage.setItem(layoutKey,JSON.stringify(next));layoutSaved=next;refresh();return true}catch{appNotice('尺寸保存失败，请重试');return false}}
const originalLayoutSave=layoutSave;
layoutSave=function(){layoutDraft.userAdjusted=true;return originalLayoutSave()};
window.panelSizingRatio=function(i){const ratio=Number(by('panel-ratio').value);if(!Number.isFinite(ratio)||ratio<.15||ratio>8)return appNotice('请输入 0.15 到 8 之间的宽高比');const old=layoutGet(i)||layoutDefault(i),d=geometry(old),next={...structuredClone(old),geometry:{width:d.width,height:d.width/ratio}};if(save(i,next))panelSizingOpen(i)};
let pendingSizing=null;
window.panelSizingApply=async function(i){
 const p=pages[i],kind=by('panel-layout-type').value,old=layoutGet(i)||layoutDefault(i);
 await Promise.all(p.cells.map(load));
 if(!p.cells.length)return appNotice('当前画格没有内部图片，无法按图片比例计算');
 const images=p.cells.map(c=>({id:c.id,width:meta(c)?.width,height:meta(c)?.height,targetRatio:c.targetRatio?Number(c.targetRatio.split(':')[0])/Number(c.targetRatio.split(':')[1]):1}));
 const recommended=kind==='freeform'?defaultGeometry(i,old):null;
 const result=recommended?{...recommended.geometry,aspect:recommended.geometry.width/recommended.geometry.height,regions:recommended.regions}:G.layout(images,kind,{width:1000,commonWidth:1000,commonHeight:700,gap:16,padding:12,regions:old.regions,height:1000*geometry(old).height/geometry(old).width});
 const next={...structuredClone(old),name:{single:'单图',horizontal:'横向并排',vertical:'纵向上下',freeform:'自由构图'}[kind],layoutType:kind,regions:result.regions,geometry:{width:result.width,height:result.height}};
 pendingSizing={index:i,layout:next};
 dlg('尺寸计算预览 · '+esc(p.title),'<p>当前 '+geometry(old).width.toFixed(1)+'×'+geometry(old).height.toFixed(1)+'；建议 '+result.width.toFixed(1)+'×'+result.height.toFixed(1)+'（宽高比 '+result.aspect.toFixed(3)+'）。</p><p>下方是按各张原图尺寸与排列类型计算的目标区域。确认后才改动工作区；已发布版本不变。</p><ul>'+result.regions.map((r,j)=>'<li>'+(result.regions[j].image==null?'空区域 '+(j+1):'图片 '+(p.cells.findIndex(c=>c.id===result.regions[j].image)+1))+'：区域 '+(r.w*result.width/100).toFixed(1)+'×'+(r.h*result.height/100).toFixed(1)+' · 位置 '+r.x.toFixed(1)+'%, '+r.y.toFixed(1)+'%</li>').join('')+'</ul>'+(old.regions.length!==next.regions.length?'<p role="alert">新布局的区域数量将从 '+old.regions.length+' 改为 '+next.regions.length+'，请检查空区域是否仍需保留。</p>':'')+buttons('应用计算结果','panelSizingConfirm()')+buttons('返回尺寸设置','panelSizingOpen('+i+')'));
};
window.panelSizingConfirm=function(){if(!pendingSizing)return;const {index,layout}=pendingSizing,previous=structuredClone(layoutGet(index)||layoutDefault(index));pendingSizing=null;if(save(index,layout)){sizingUndo[layoutId(index)]=previous;try{localStorage.setItem(sizingUndoKey,JSON.stringify(sizingUndo))}catch{}panelSizingOpen(index)}};
window.panelSizingUndo=function(i){const key=layoutId(i),previous=sizingUndo[key];if(!previous)return;if(save(i,previous)){delete sizingUndo[key];try{localStorage.setItem(sizingUndoKey,JSON.stringify(sizingUndo))}catch{}panelSizingOpen(i)}};
const draft=projectDraftPages;
function snapshotLayout(panel){const key=(appProject()?.id||'project')+':2:'+(panel.id||panel.title);const oldKey=(appProject()?.id||'project')+':'+(panel.id||panel.title);const saved=layoutSaved[key]||layoutSaved[oldKey];if(saved)return structuredClone(saved);const count=panel.cells?.length||1;return {name:'横向拼接',regions:panel.cells.map((c,j)=>({x:100*j/count,y:0,w:100/count,h:100,shape:'rect',image:c.id}))}}
projectDraftPages=function(){const result=draft();for(const page of result)for(const panel of page.panels){panel.data.composition=snapshotLayout(panel.data);panel.data.composition.geometry=structuredClone(geometry(panel.data.composition));for(const c of panel.data.cells){const m=meta(c);if(m)c.imageMeta=structuredClone(m)}for(const r of panel.data.composition.regions){const c=panel.data.cells.find(v=>v.id===r.image),m=meta(c);if(!m)continue;const d=panel.data.composition.geometry,w=r.w*d.width/100,h=r.h*d.height/100;r.imageMeta=structuredClone(m);r.draw=G.fitImage(m.width,m.height,w,h,r.fit||'contain',r.cropX??.5,r.cropY??.5)}}return result};
const oldSVG=publicationPanelSVG;
publicationPanelSVG=function(panel,index){const data=releasePanel(panel),composition=data.composition;if(!composition)return oldSVG(panel,index,null).replaceAll('fill="#eee"','fill="#211D29"');const d=geometry(composition),regions=composition.regions||[],cells=data.cells||[];return '<svg viewBox="0 0 '+d.width+' '+d.height+'" width="100%" height="100%" data-panel-id="'+esc(panel.id||data.id||index)+'" role="img" aria-label="画格 '+(index+1)+'"><rect width="100%" height="100%" fill="#211D29"/>'+regions.map(r=>{const c=cells.find(v=>v.id===r.image),x=r.x*d.width/100,y=r.y*d.height/100,w=r.w*d.width/100,h=r.h*d.height/100,m=meta(c),fit=m?G.fitImage(m.width,m.height,w,h,r.fit||'contain',r.cropX??.5,r.cropY??.5):null;return '<svg x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" style="clip-path:'+layoutClip(r.shape)+'"><rect width="100%" height="100%" fill="#211D29"/>'+(c?.image?'<image href="'+esc(c.image)+'" x="'+(fit?.x||0)+'" y="'+(fit?.y||0)+'" width="'+(fit?.width||w)+'" height="'+(fit?.height||h)+'" preserveAspectRatio="xMidYMid meet"/>':'')+(c?.bubbles?.length?'<svg width="'+w+'" height="'+h+'" viewBox="0 0 800 1424" preserveAspectRatio="xMidYMid '+((r.fit||'contain')==='cover'?'slice':'meet')+'"><foreignObject width="800" height="1424"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:800px;height:1424px;--bubble-font-multiplier:'+bubbleMultiplier(d,r).toFixed(5)+'">'+c.bubbles.map((b,j)=>shapeMarkup(b,0,j,false)).join('')+'</div></foreignObject></svg>':'')+'</svg>'}).join('')+'</svg>'};
guidedFocusSteps=function(view){return view.flatMap((page,pi)=>page.panels.map((panel,ci)=>({page:pi,panel:ci,image:0}))) };
const legacyGrid=readerGrid;
readerGrid=function(){const html=legacyGrid(),view=releaseView();let result=html;view.forEach((page,pi)=>page.panels.forEach((panel,ci)=>{const data=releasePanel(panel);if(!data.composition)return;const number=String(readerUnitNumber(pi,ci)).padStart(2,'0'),button='aria-label="跳到漫画单元 '+number+'"',start=result.indexOf(button),thumbStart=result.indexOf('<span class="grid-page-preview"',start),thumbEnd=result.indexOf('</span>',thumbStart);if(start<0||thumbStart<0||thumbEnd<0)return;result=result.slice(0,thumbStart)+'<span class="grid-page-preview complete-panel-thumb">'+publicationPanelSVG(panel,readerUnitNumber(pi,ci)-1)+'</span>'+result.slice(thumbEnd+7)}));return result};
chapterReaderWebtoonPanel=function(panel,pi,ci){const source=releasePanel(panel),r=releases[readerState.release],page=releaseView()[pi];let display=panel;const target=projectReaderPrevious&&appProject()?.id==='nahan'&&r?.id==='R1'&&pi===0&&ci===0&&!source.composition;if(target){display={id:panel.id,data:{...source,imageLayout:resolvePanelLayout(r,page,panel)}}}const d=source.composition?.geometry||legacy;let art=publicationPanelSVG(display,readerUnitNumber(pi,ci)-1);if(target)art=art.replaceAll('stroke="#776197"','stroke="transparent"');return '<article class="chapterReader-webtoon-panel released-panel" id="release-panel-'+pi+'-'+ci+'" data-reader-page="'+pi+'" data-reader-panel="'+ci+'" style="aspect-ratio:'+d.width+'/'+d.height+';--reader-panel-aspect:'+d.width/d.height+'">'+art+'</article>'};
const oldGuided=guidedPageGeometry;
guidedPageGeometry=function(release,page){const g=oldGuided(release,page);let top=0,width=0;g.panels.forEach(entry=>{const d=releasePanel(entry.panel).composition?.geometry;if(d){entry.width=d.width;entry.height=d.height}entry.top=top;top+=entry.height+12;width=Math.max(width,entry.width)});g.width=width;g.height=top?top-12:0;g.panels.forEach(entry=>entry.left=(width-entry.width)/2);return g};
const reader=renderPublishedReader;
function syncR1WebtoonBoundaries(){const host=by('publishedReader'),view=releaseView();if(!host?.classList.contains('r1-webtoon-fit')||!view.length)return;const buttons=host.querySelectorAll('.reader-bottom > button');buttons[0].disabled=readerState.page===0&&readerState.panel===0;buttons[buttons.length-1].disabled=readerState.page===view.length-1&&readerState.panel===view[view.length-1].panels.length-1}
const syncReaderPosition=chapterReaderSyncPosition;
chapterReaderSyncPosition=function(view){syncReaderPosition(view);syncR1WebtoonBoundaries()};
renderPublishedReader=function(){reader();const host=by('publishedReader'),isR1Webtoon=!!projectReaderPrevious&&appProject()?.id==='nahan'&&releases[readerState.release]?.id==='R1'&&readerState.mode==='webtoon';host?.classList.toggle('r1-webtoon-fit',isR1Webtoon);syncR1WebtoonBoundaries();const view=releaseView(),source=view?.[readerState.page]?.panels?.[readerState.panel],d=source&&releasePanel(source).composition?.geometry;if(!d)return;const fit=by('readerStage')?.querySelector('.reader-page-fit');if(fit)fitReaderPage(by('readerStage'));by('readerCurrent')?.querySelectorAll('.released-panel').forEach(el=>{const key=el.id.match(/release-panel-(\d+)-(\d+)/),panel=key&&releaseView()?.[+key[1]]?.panels?.[+key[2]],size=panel&&releasePanel(panel).composition?.geometry;if(size)el.style.aspectRatio=size.width+'/'+size.height})};
Promise.all(pages.flatMap(p=>p.cells.map(load))).then(()=>{
  // Preserve existing layouts until explicitly edited.
  if(appProject()?.id==='nahan'&&shoutChapter===2){
    const mock='assets/madman-panels/mock-square-candidate-5.jpg',cell=pages[4]?.cells?.[0];
    if(cell){cell.versions=cell.versions||[];if(cell.image!==mock&&!cell.versions.includes(mock))cell.versions.push(mock)}
    if(typeof nahanSaveCurrentChapter==='function')try{nahanSaveCurrentChapter()}catch{}
  }
  if(document.querySelector('#pages'))refresh();
  if(by('publishedReader'))renderPublishedReader();
});
})();
