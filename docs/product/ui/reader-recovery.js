/* Reader recovery, 2026-12-11. Prototype only.
 * Reuses historical page/panel stepping and ID position lookup, and the current
 * snapshot SVG renderer. Never writes a rendered adaptation into a release.
 */
const readerRecoveryKey='narrapanel-reader-regression-v1';
const readerSessionKey='narrapanel-reader-session-v1';
let readerRecoveryStore;
try{readerRecoveryStore=JSON.parse(localStorage.getItem(readerRecoveryKey)||'null')}catch{}
let readerRecoveryPrevious=null,readerRecoverySource='regression';
const recoveryPanelSVGBase=publicationPanelSVG;
// The accepted 520px workbench composes multiple internal images horizontally.
// Explicit saved compositions always win; legacy layouts are adapted in memory.
publicationPanelSVG=function(panel,index){
 const data=releasePanel(panel);if(data.composition)return recoveryPanelSVGBase(panel,index);
 const cells=data.cells||[],horizontal=data.imageLayout!=='vertical';
 const adapted={...data,composition:{regions:cells.map((c,i)=>({image:c.id,shape:'rect',x:horizontal?100*i/cells.length:0,y:horizontal?0:100*i/cells.length,w:horizontal?100/cells.length:100,h:horizontal?100:100/cells.length})),borderColor:'#776197'}};
 return recoveryPanelSVGBase({id:panel.id,data:adapted},index);
};
findReaderPosition=function(view,progress){
 if(!view.length)return {page:0,panel:0};
 const pi=view.findIndex(p=>p.id===progress?.pageId),ci=pi<0?-1:view[pi].panels.findIndex(p=>p.id===progress?.panelId);
 if(pi>=0&&ci>=0)return {page:pi,panel:ci};
 const page=progress?.page,panel=progress?.panel;
 return Number.isInteger(page)&&page>=0&&page<view.length&&Number.isInteger(panel)&&panel>=0&&panel<view[page].panels.length?{page,panel}:{page:0,panel:0};
};
function readerProgressId(r){return readerRecoveryPrevious!==null&&readerRecoverySource.startsWith('history')?readerRecoverySource+':localhost5500:'+r.id:r.progressKey||r.id}
readerSave=function(){
 const r=releases[readerState.release],view=releaseView(),p=view[readerState.page],c=p?.panels[readerState.panel];if(!r||!p||!c)return false;
 readerProgress[readerProgressId(r)]={pageId:p.id,panelId:c.id,page:readerState.page,panel:readerState.panel,image:0,mode:readerState.mode,direction:readerState.direction};
 try{localStorage.setItem(readerProgressKey,JSON.stringify(readerProgress));return true}catch{return false}
};
readerPosition=function(i){const r=releases[i],v=readReleasePages(r);return v.length?findReaderPosition(v,readerProgress[readerProgressId(r)]):{page:0,panel:0}};
readerMode=function(mode){readerState.mode=({continuous:'webtoon',panel:'guided'})[mode]||mode;readerState.image=0;readerState.zoom=false;renderPublishedReader()};
// Restored from the historical readerStep: pages for Page, complete panels for Guided.
readerStep=function(delta){
 const v=releaseView(),s=readerState;if(!v.length)return;
 if(s.mode==='page'||s.mode==='webtoon'){
  const next=Math.max(0,Math.min(v.length-1,s.page+delta));
  return readerSet(next,next===s.page?s.panel:0,{scroll:true});
 }
 let pi=s.page,ci=s.panel+delta;
 if(ci<0&&pi>0){pi--;ci=v[pi].panels.length-1}
 else if(ci>=v[pi].panels.length&&pi<v.length-1){pi++;ci=0}
 else ci=Math.max(0,Math.min(v[pi].panels.length-1,ci));
 readerSet(pi,ci,{scroll:true});
};
function recoveryRememberSession(){
 const r=releases[readerState.release];let source='legacy';
 if(readerRecoveryPrevious!==null)source=readerRecoverySource;else if(publicationReaderPrevious!==null)source='publication';
 try{sessionStorage.setItem(readerSessionKey,JSON.stringify({source,id:r.id}))}catch{}
}
readRelease=function(i){
 const r=releases[i],v=readReleasePages(r);if(!r||!v.length||!v[0].panels.length){appNotice('此版本没有可阅读的分镜页');return}
 if(modal.open)discardDialog();const prior=readerProgress[readerProgressId(r)]||{};
 readerState={release:i,...readerPosition(i),image:0,mode:({continuous:'webtoon',panel:'guided'})[prior.mode]||prior.mode||'webtoon',direction:prior.direction||'LTR',grid:true,zoom:false};
 recoveryRememberSession();renderPublishedReader();
};
switchPublishedRelease=function(i){readerSave();readRelease(i)};
function recoveryPanelLinks(v){return '<label>页内画格 <select aria-label="页内画格定位" onchange="readerSet(readerState.page,+this.value,{scroll:true})">'+v[readerState.page].panels.map((p,i)=>'<option value="'+i+'" '+(i===readerState.panel?'selected':'')+'>画格 '+(i+1)+'</option>').join('')+'</select></label>'}
function recoveryWebtoonPanel(p,pi,ci){return '<article class="recovery-webtoon-panel" id="release-panel-'+pi+'-'+ci+'" data-reader-page="'+pi+'" data-reader-panel="'+ci+'">'+publicationPanelSVG(p,ci)+'</article>'}
function recoverySyncPosition(v){
 by('readerPosition').textContent=readerPositionText(v);
 const selector=by('publishedReader').querySelector('[aria-label="页内画格定位"]');
 selector.innerHTML=v[readerState.page].panels.map((p,i)=>'<option value="'+i+'" '+(i===readerState.panel?'selected':'')+'>画格 '+(i+1)+'</option>').join('');
 by('readerGrid')?.querySelectorAll('[data-reader-page]').forEach(el=>{let active=+el.dataset.readerPage===readerState.page;el.classList.toggle('selected',active);el.setAttribute('aria-pressed',String(active))});
}
function recoveryBindWebtoon(current,v){
 // The historical scroll anchor/nearest-panel algorithm, now matching real panels.
 readerScrollReady=false;
 const target=by('release-panel-'+readerState.page+'-'+readerState.panel);
 if(target)current.scrollTop+=target.getBoundingClientRect().top-current.getBoundingClientRect().top;
 const restored=current.scrollTop;
 current.onscroll=()=>{
  if(!readerScrollReady||Math.abs(current.scrollTop-restored)<1)return;
  const anchor=current.getBoundingClientRect().top+Math.min(100,current.clientHeight*.25);let nearest=null,distance=Infinity;
  current.querySelectorAll('.recovery-webtoon-panel').forEach(el=>{const b=el.getBoundingClientRect(),d=b.top<=anchor&&b.bottom>=anchor?0:Math.min(Math.abs(b.top-anchor),Math.abs(b.bottom-anchor));if(d<distance){distance=d;nearest=el}});
  if(!nearest)return;const pi=+nearest.dataset.readerPage,ci=+nearest.dataset.readerPanel;
  if(pi===readerState.page&&ci===readerState.panel)return;
  Object.assign(readerState,{page:pi,panel:ci});readerSave();recoverySyncPosition(v);
 };
 requestAnimationFrame(()=>{readerScrollReady=true});
}
// Shared actual reader for both legacy and prototypeDemo entry points.
renderPublishedReader=function(){
 const r=releases[readerState.release],v=releaseView();if(!r||!v.length)return;
 const s=readerState;s.page=Math.max(0,Math.min(v.length-1,s.page));s.panel=Math.max(0,Math.min(v[s.page].panels.length-1,s.panel));
 const p=v[s.page],saved=readerSave();let host=by('publishedReader');
 if(!host){host=document.createElement('section');host.id='publishedReader';host.className='reader-full';host.setAttribute('aria-label','已发布漫画阅读');document.body.append(host)}
 document.body.style.overflow='hidden';document.documentElement.style.overflow='hidden';
 const content=s.mode==='webtoon'?'<div class="reader-current publication-webtoon" id="readerCurrent">'+v.map((page,pi)=>'<section class="publication-reader-sheet" data-page-id="'+esc(page.id)+'"><h2>'+esc(page.title)+'</h2>'+page.panels.map((panel,ci)=>recoveryWebtoonPanel(panel,pi,ci)).join('')+'</section>').join('')+'<div class="recovery-scroll-tail"></div></div>':'<div class="publication-fit-canvas">'+(s.mode==='guided'?'<svg class="publication-page-art" viewBox="0 0 620 520" aria-label="当前完整画格">'+publicationPanelSVG(p.panels[s.panel],s.panel)+'</svg>':publicationPageSVG(p))+'</div>';
 host.innerHTML='<div class="reader-top"><button onclick="closePublishedReader()" aria-label="退出阅读">✕ 返回</button><strong>'+esc(readerRecoveryPrevious!==null&&readerRecoverySource==='history'?'第01章《狂人日记》':r.chapter||r.cover?.title||'已发布漫画')+' · '+esc(r.id)+(readerRecoveryPrevious!==null&&readerRecoverySource==='history'?'（localhost 历史原始发布）':r.recoveryFixture?'（回归测试，非历史发布）':r.prototypeDemo?'（原型演示版本）':'（已存发布快照）')+'</strong><label>版本 <select aria-label="阅读版本" onchange="switchPublishedRelease(+this.value)">'+releases.map((x,i)=>'<option value="'+i+'" '+(i===s.release?'selected':'')+'>'+esc(x.id)+'</option>').join('')+'</select></label>'+[['page','📖 Page'],['webtoon','📜 Webtoon'],['guided','🎬 Guided']].map(([key,label])=>'<button aria-pressed="'+(s.mode===key)+'" onclick="readerMode(\''+key+'\')">'+label+'</button>').join('')+'<button aria-label="切换阅读方向" onclick="readerDirection()">'+s.direction+'</button><span id="readerPosition" class="reader-position" role="status">'+readerPositionText(v)+'</span>'+recoveryPanelLinks(v)+'<button aria-label="分镜页网格" aria-expanded="'+s.grid+'" onclick="readerToggleGrid()">▦ 分镜页网格</button></div><div class="reader-stage publication-reader-stage" id="readerStage">'+content+'</div>'+(s.grid?publicationReaderGrid(v):'')+'<div class="reader-bottom"><button onclick="readerStep(-1)">'+(s.mode==='guided'?'上一格':'上一页')+'</button><span>'+(saved?'阅读位置已保存':'位置保存失败')+' · AIGC · '+esc(r.id)+(saved?'':' <button onclick="renderPublishedReader()">重试保存</button>')+'</span><button onclick="readerStep(1)">'+(s.mode==='guided'?'下一格':'下一页')+'</button></div>';
 publicationReaderObserver?.disconnect();publicationReaderObserver=new ResizeObserver(recoveryFitReader);publicationReaderObserver.observe(by('readerStage'));recoveryFitReader();
 if(s.mode==='webtoon')recoveryBindWebtoon(by('readerCurrent'),v);else{bindReaderGestures(by('readerStage'));if(s.mode==='guided')by('readerStage').onclick=readerStageClick}
};
function recoveryFitReader(){
 const stage=by('readerStage'),canvas=stage?.querySelector('.publication-fit-canvas');if(!canvas)return;
 const height=readerState.mode==='guided'?520:releaseView()[readerState.page].panels.length*520;
 const scale=Math.max(.01,Math.min((stage.clientWidth-16)/620,(stage.clientHeight-16)/height));
 Object.assign(canvas.style,{width:'620px',height:height+'px',transform:'translate(-50%,-50%) scale('+scale+')'});
}
const recoveryCloseBase=closePublishedReader;
closePublishedReader=function(){
 readerSave();publicationReaderObserver?.disconnect();guidedResizeObserver?.disconnect();
 try{sessionStorage.removeItem(readerSessionKey)}catch{}
 const regression=readerRecoveryPrevious!==null;
 if(regression){releases=readerRecoveryPrevious;readerRecoveryPrevious=null}
 recoveryCloseBase();
 if(regression)readerAcceptance()
};
function recoveryFengboDraft(){
 const groups=[[0,1],[2],[3,4],[5]],titles=['土场与晚饭','七斤归来','饭桌上的坏消息','恐慌与余波'];
 return {pages:[{id:'F-01',title:'第07章《风波》 · F-01 历史样本',panels:groups.map((g,i)=>({id:'F-panel-'+(i+1),data:{title:titles[i],cells:g.map(j=>structuredClone(fengboImages[j])),imageLayout:'horizontal'}}))}],cover:{title:'风波 · 历史交互样本',subtitle:'历史样本，非当前正式规划成果',enabled:true},settings:structuredClone(config),aigc:true,coverSaved:true};
}
function recoveryEnsure(){
 if(readerRecoveryStore?.draft&&Array.isArray(readerRecoveryStore.releases)){readerRecoveryStore.releases.forEach(publicationFreeze);return;}
 readerRecoveryStore={draft:recoveryFengboDraft(),releases:[]};recoveryCommit();
}
function recoveryCommit(){try{localStorage.setItem(readerRecoveryKey,JSON.stringify(readerRecoveryStore));return true}catch{appNotice('回归样本保存失败；现有发布数据未修改');return false}}
function recoveryPublishDraft(draft,id,chapter){
 const r=publicationSnapshot(draft,id);Object.assign(r,{recoveryFixture:true,prototypeDemo:false,progressKey:'regression:'+id,chapter,source:'2026-12-11 回归测试版本；非原始历史 R1/R2'});
 return publicationFreeze(r);
}
function recoveryCreateTests(){
 recoveryEnsure();if(readerRecoveryStore.releases.some(r=>r.id==='REGRESSION-A'))return readerAcceptance();
 // Use the existing explicit publication check and snapshot builder, in a temporary
 // isolated store. No DEMO or workbench snapshot is replaced or migrated.
 const project=appProject(),prior=project.prototypePublication;
 const draft=structuredClone(publicationStore().draft);draft.coverSaved=true;draft.aigc=true;
 const temporary={draft,releases:[],status:'回归发布'};project.prototypePublication=temporary;
 let errors;try{errors=publicationChecks()}finally{project.prototypePublication=prior}
 if(errors.length)return appNotice('回归发布检查未通过：'+errors.map(x=>x.reason).join('；'));
 const one=recoveryPublishDraft(draft,'REGRESSION-A','第01章《狂人日记》 · 两页回归');
 const next=structuredClone(draft);next.cover.subtitle='第二次显式回归发布';
 // Visible content difference, only in the isolated publication draft.
 next.pages[1].panels[0].data.cells[0].bubbles=[{text:'回归版本 B · 独立快照',x:8,y:8,w:80,h:18,style:'旁白',size:28}];
 const two=recoveryPublishDraft(next,'REGRESSION-B','第01章《狂人日记》 · 两页回归');
 const priorReleases=readerRecoveryStore.releases;readerRecoveryStore.releases=[...priorReleases,...(priorReleases.some(r=>r.id==='F01-RESTORED')?[]:[recoveryPublishDraft(readerRecoveryStore.draft,'F01-RESTORED','第07章《风波》 · 历史结构恢复')]),one,two];
 if(!recoveryCommit()){readerRecoveryStore.releases=priorReleases;return}readerAcceptance();
}
function recoveryRead(i){
 recoveryEnsure();if(!readerRecoveryStore.releases[i])return;
 if(readerRecoveryPrevious===null)readerRecoveryPrevious=releases;
 readerRecoverySource='regression';releases=readerRecoveryStore.releases;by('readerAcceptance')?.remove();readRelease(i);
}
function recoveryPreview(){
 recoveryEnsure();dlg('F-01 历史整页预览', '<p>一页四格六图，分组 2 / 1 / 2 / 1。保留原有文字；不计入当前正式分镜规划。</p><div style="max-width:620px;margin:auto">'+publicationPageSVG(readerRecoveryStore.draft.pages[0])+'</div>');
}
function recoveryEditText(){
 recoveryEnsure();const c=readerRecoveryStore.draft.pages[0].panels[0].data.cells[0];
 dlg('历史副本 · 文字层',field('旁白','recoveryText',c.bubbles[0].text)+'<p>只修改历史样本草稿；已发布回归版本与正式工作台不变。</p>'+appButton('保存历史草稿','recoverySaveText()')+appButton('取消','discardDialog()'));
}
function recoverySaveText(){const c=readerRecoveryStore.draft.pages[0].panels[0].data.cells[0],old=c.bubbles[0].text;c.bubbles[0].text=by('recoveryText').value;if(!recoveryCommit()){c.bubbles[0].text=old;return}discardDialog();recoveryPreview()}
function recoveryPublishFengbo(){
 recoveryEnsure();let n=1,id;do{id='F01-TEST-'+n++}while(readerRecoveryStore.releases.some(r=>r.id===id));
 const r=recoveryPublishDraft(readerRecoveryStore.draft,id,'第07章《风波》 · 历史草稿再发布');readerRecoveryStore.releases.push(r);
 if(!recoveryCommit()){readerRecoveryStore.releases.pop();return}readerAcceptance();
}

let readerHistory=null,readerHistoryError='';
const readerHistoryReady=fetch('reader-history-snapshots.json').then(r=>{if(!r.ok)throw Error('历史快照文件加载失败');return r.json()}).then(data=>{
 readerHistory=data;readerHistory.releases.forEach(publicationFreeze);(readerHistory.fengboReleases||[]).forEach(publicationFreeze);
 for(const r of data.releases){const key='history:localhost5500:'+r.id;if(!readerProgress[key]&&data.originalProgress?.[r.id])readerProgress[key]=structuredClone(data.originalProgress[r.id])}
 if(by('readerAcceptance'))readerAcceptance();return data;
}).catch(e=>{readerHistoryError=e.message;if(by('readerAcceptance'))readerAcceptance();return null});
function recoveryReadHistory(i){
 if(!readerHistory?.releases[i])return appNotice(readerHistoryError||'历史快照加载中，请稍后重试');
 if(readerRecoveryPrevious===null)readerRecoveryPrevious=releases;
 readerRecoverySource='history';releases=readerHistory.releases;by('readerAcceptance')?.remove();readRelease(i);
}
function recoveryReadFengboHistory(i){
 if(!readerHistory?.fengboReleases?.[i])return appNotice('历史F-01快照尚未加载');
 if(readerRecoveryPrevious===null)readerRecoveryPrevious=releases;
 readerRecoverySource='historyFengbo';releases=readerHistory.fengboReleases;by('readerAcceptance')?.remove();readRelease(i);
}
function recoveryLegacyReleases(){try{return JSON.parse(localStorage.getItem(storageKey)||'{}').releases||[]}catch{return []}}
function recoveryReadLegacy(i){
 const saved=recoveryLegacyReleases();if(!saved[i])return;
 if(readerRecoveryPrevious===null)readerRecoveryPrevious=releases;
 readerRecoverySource='legacySaved';releases=saved;by('readerAcceptance')?.remove();readRelease(i);
}
function recoveryDownloadBackup(){
 const text=localStorage.getItem('narrapanel-reader-repair-backup-2026-12-11');if(!text)return appNotice('此浏览器没有本轮修复前备份');
 const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='narrapanel-before-reader-repair-2026-12-11.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function readerAcceptance(){
 recoveryEnsure();by('readerAcceptance')?.remove();const host=document.createElement('section');host.id='readerAcceptance';
 host.innerHTML='<header><h1>阅读器恢复 · 人工验收入口</h1><button onclick="document.getElementById(\'readerAcceptance\').remove()">返回正式原型</button></header><p>所有阅读按钮调用正式原型同一个 readRelease / renderPublishedReader。历史样本、两页测试、原有 DEMO 与正式规划分开保存。</p><p><b>历史快照已找回：</b>来源 localhost:5500 的独立浏览器存储，R1 / R2 发布于 2026-12-06。原样导出并保留来源、时间及原阅读记录；与 127.0.0.1 中重建的 F-01 R1、DEMO 版本分开。</p><h2>真实历史 R1 / R2 · 两页八格</h2>'+ (readerHistory?readerHistory.releases.map((r,i)=>'<article><b>'+esc(r.id)+' · '+esc(r.date)+'</b><p>T-01 / T-02；R1 首格文字“测试对白”，R2 首格文字“发布后修改”，底图亦不同。</p>'+appButton('阅读历史 '+r.id,'recoveryReadHistory('+i+')')+'</article>').join(''):'<p>'+esc(readerHistoryError||'正在加载原样导出的历史快照…')+'</p>')+'<h2>A · F-01 历史交互样本</h2>'+ (readerHistory?.fengboReleases?readerHistory.fengboReleases.map((r,i)=>'<p>'+esc(r.id)+' · '+esc(r.date)+' · localhost F-01 历史快照 '+appButton('阅读历史风波 '+r.id,'recoveryReadFengboHistory('+i+')')+'</p>').join(''):'')+'<p>第07章《风波》：1 页 / 4 格 / 6 图（2 / 1 / 2 / 1）。恢复素材、分组、横向多图布局与文字层，不作为正式 UI 规划参考。</p>'+appButton('历史整页预览','recoveryPreview()')+appButton('编辑历史副本文字','recoveryEditText()')+appButton('显式发布历史草稿为新测试版','recoveryPublishFengbo()')+'<h2>B / C · 两页与两个独立发布版本</h2>'+(!readerRecoveryStore.releases.some(r=>r.id==='REGRESSION-A')?appButton('检查并建立明确标识的回归版本','recoveryCreateTests()','primary'):'')+'<div class="recovery-cards">'+readerRecoveryStore.releases.map((r,i)=>'<article><h3>'+esc(r.id)+'</h3><p>'+esc(r.chapter)+' · '+r.pages.length+' 页 / '+r.pages.reduce((n,p)=>n+p.panels.length,0)+' 格</p><p>'+esc(r.source)+'</p>'+appButton('阅读 '+r.id,'recoveryRead('+i+')')+'</article>').join('')+'</div><h2>现存旧发布快照（不冒充原始历史版本）</h2>'+recoveryLegacyReleases().map((r,i)=>appButton('阅读现存旧快照 '+r.id,'recoveryReadLegacy('+i+')')).join('')+appButton('下载修复前浏览器备份','recoveryDownloadBackup()')+'<h2>验收步骤与预期</h2><ol><li>真实历史 R1 / R2：分别进入首格核对“测试对白”与“发布后修改”；让 R1 停在 T-02 第3格、R2 停在 T-01 第2格，往返切版、退出重入和刷新应各自恢复。此组来源为 localhost 的原始发布，不是下面的回归新版本。</li><li>F01-RESTORED：Page 完整显示四格六图；Webtoon 四格依次滚动；Guided 四步，内部图同格呈现。文字与整页预览一致。</li><li>REGRESSION-A：页缩略图只列 T-01 / T-02；页内下拉定位第3格；三模式往返保持页格。Page 前后按页，Guided 第4格跨到下一页第1格；首尾停留。</li><li>Webtoon 手动滚动，状态跟随实际画格；切 Guided 应聚焦该格。切回 Webtoon 精确恢复，不能跳页首。</li><li>A 停在 T-02 第3格，B 停在 T-01 第2格；切版、退出重入、刷新均恢复各自位置。B 的 T-02 第1格有独立文字标记。</li><li>LTR 右键前进、左键后退；RTL 相反。底部上一/下一始终表达语义前后；上下键、PageUp/Down 与其一致。键盘 1/2/3 切模式。</li><li>编辑历史草稿后，已发布 F01-RESTORED 不变；再次显式发布创建新 ID。正式发布与导出页面中的 DEMO 仍使用相同实际阅读器。</li></ol><p>现有快照与本机数据已备份。仅待本轮人工验收；不表示 OpenSpec 验收或归档。</p>';
 document.body.append(host);
}
const recoveryStyle=document.createElement('style');recoveryStyle.textContent=`
#readerAcceptance{position:fixed;inset:0;z-index:35;overflow:auto;background:#f7f4fb;color:#33263e;padding:24px max(18px,calc((100vw - 1120px)/2));font:15px/1.7 system-ui}#readerAcceptance header{display:flex;gap:18px;align-items:center;flex-wrap:wrap}#readerAcceptance button{margin:5px;padding:9px;background:#6950bf;color:white}.recovery-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px}.recovery-cards article{background:white;border:1px solid #ded4e8;border-radius:12px;padding:16px}#readerAcceptanceLink{position:fixed;bottom:12px;left:12px;z-index:26;background:#61489c;color:white;padding:10px;border-radius:9px}.reader-full{z-index:50}.reader-full .reader-top{flex-wrap:wrap;flex-shrink:0}.reader-full .reader-top label{display:flex;align-items:center;gap:5px}.reader-full .reader-top select{max-width:165px}.reader-full .recovery-webtoon-panel{display:block;width:100%;aspect-ratio:620/520;overflow:hidden}.recovery-webtoon-panel>svg{display:block;width:100%;height:100%}.reader-full .recovery-scroll-tail{height:calc(100% - 80px);min-height:420px}.reader-full .publication-webtoon{scroll-behavior:auto;overflow-anchor:none;width:100%;height:100%}.reader-full .publication-reader-sheet{margin-bottom:24px}.reader-full .reader-stage{min-height:80px}.reader-full .publication-page-grid{flex-shrink:0;max-height:185px}.reader-full .reader-bottom{flex-shrink:0}@media(max-width:700px){.reader-full .publication-page-grid{max-height:120px}.reader-full .publication-page-grid button{height:100px}.reader-full .publication-page-thumb{height:65px}.reader-full .reader-top strong{font-size:12px}.reader-full .reader-top button{padding:5px}.reader-full .reader-top select{max-width:125px}}
`;document.body.append(recoveryStyle);
const acceptanceButton=document.createElement('button');acceptanceButton.id='readerAcceptanceLink';acceptanceButton.textContent='阅读器验收';acceptanceButton.onclick=readerAcceptance;document.body.append(acceptanceButton);
// A refresh resumes the same real entry point, using per-release saved progress.
try{const session=JSON.parse(sessionStorage.getItem(readerSessionKey)||'null');if(session){if(session.source==='historyFengbo'){readerHistoryReady.then(data=>{const i=data?.fengboReleases?.findIndex(r=>r.id===session.id);if(i>=0)recoveryReadFengboHistory(i)})}else if(session.source==='history'){readerHistoryReady.then(data=>{const i=data?.releases.findIndex(r=>r.id===session.id);if(i>=0)recoveryReadHistory(i)})}else if(session.source==='regression'){recoveryEnsure();const i=readerRecoveryStore.releases.findIndex(r=>r.id===session.id);if(i>=0)recoveryRead(i)}else if(session.source==='legacySaved'){const i=recoveryLegacyReleases().findIndex(r=>r.id===session.id);if(i>=0)recoveryReadLegacy(i)}else if(session.source==='publication'){const i=publicationStore()?.releases.findIndex(r=>r.id===session.id);if(i>=0)publicationRead(i)}else{const i=releases.findIndex(r=>r.id===session.id);if(i>=0)readRelease(i)}}else if(location.hash==='#reader-acceptance')readerAcceptance()}catch{}

window.addEventListener('hashchange',()=>{if(location.hash==='#reader-acceptance'&&!by('publishedReader'))readerAcceptance()});
