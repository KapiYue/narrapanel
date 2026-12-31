/* Isolated recycle-bin demonstration; never reads or writes project stores. */
(function(root){
  const KEY='narrapanel-web-trash-demo-v1', DAYS=7;
  const sample=(id,name)=>({id,name,description:'专用于回收站状态验证的原型演示数据',chapters:[{id:'chapter-1',title:'演示章节',source:'这是独立的原型演示原文。',plot:[{id:'beat-1',text:'人物来到场景。'}],materials:[{id:'person-1',type:'人物',name:'演示人物'},{id:'scene-1',type:'场景',name:'演示场景'}],storyboardPages:[{id:'page-1',panels:[{id:'panel-1',image:{type:'svg',data:'<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="lavender"/></svg>'},textLayers:[{id:'text-1',text:'演示对白'}],materialRefs:['person-1','scene-1']}]}]}],publishedVersions:[{id:'R1',chapterIds:['chapter-1'],snapshot:{text:'演示发布内容',imageRef:'panel-1',textLayer:'演示对白'}}]});
  function create(storage){
    function read(){const raw=storage.getItem(KEY);if(raw===null){const initial={schema:1,retentionDays:DAYS,projects:[sample('demo-1','回收站功能演示作品'),sample('demo-2','回收站隔离演示作品')],trash:[]};storage.setItem(KEY,JSON.stringify(initial));return initial}const state=JSON.parse(raw);if(state.schema!==1||!Array.isArray(state.projects)||!Array.isArray(state.trash))throw Error('演示数据格式无效');return state}
    function change(fn){const state=read();fn(state);storage.setItem(KEY,JSON.stringify(state));return state}
    function move(id,now=Date.now()){return change(s=>{const i=s.projects.findIndex(p=>p.id===id);if(i<0)throw Error('作品已不可用');s.trash.push({project:s.projects.splice(i,1)[0],deletedAt:now,retentionDays:DAYS})})}
    function restore(id){return change(s=>{const i=s.trash.findIndex(e=>e.project.id===id);if(i<0||s.projects.some(p=>p.id===id))throw Error('作品状态已改变');s.projects.push(s.trash.splice(i,1)[0].project)})}
    function purge(id){return change(s=>{const i=s.trash.findIndex(e=>e.project.id===id);if(i<0)throw Error('作品状态已改变');s.trash.splice(i,1)})}
    return {read,move,restore,purge};
  }
  const api={create,KEY,DAYS};if(typeof module==='object'&&module.exports)module.exports=api;root.NarrapanelTrashDemo=api;
})(typeof globalThis==='object'?globalThis:this);
