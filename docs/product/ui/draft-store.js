/* 原型专用：同一浏览器同源存储，非云端或跨设备同步。 */
(function (root) {
  const prefix = 'narrapanel-continuity-v1:';
  const clone = value => JSON.parse(JSON.stringify(value));
  function create(storage) {
    function read(id) {
      const raw = storage.getItem(prefix + id);
      return raw === null ? null : JSON.parse(raw);
    }
    function list() {
      const items = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key && key.startsWith(prefix)) items.push(JSON.parse(storage.getItem(key)));
      }
      return items;
    }
    let fault = null;
    function injectFailure(kind) { fault = kind; }
    function write({id, name, source, baseVersion, actor, startCreation = false}) {
      const current = read(id);
      if (actor === 'App' && current?.status === 'creating') return {ok:false, reason:'readonly', current};
      if ((current?.version || 0) !== baseVersion) return {ok:false, reason:'conflict', current};
      if (startCreation && actor !== 'Web') return {ok:false, reason:'readonly', current};
      const next = {id, name, source, version:baseVersion + 1, status:current?.status === 'creating' || startCreation ? 'creating' : 'draft', updatedAt:new Date().toISOString(), updatedBy:actor};
      let wrote = false;
      try {
        if (fault) { const kind = fault; fault = null; throw new DOMException(kind === 'quota' ? '存储空间不足' : kind === 'unavailable' ? '本地存储不可用' : '模拟保存异常', kind === 'quota' ? 'QuotaExceededError' : 'SecurityError'); }
        storage.setItem(prefix + id, JSON.stringify(next));
        wrote = true;
        const actual = read(id);
        if (JSON.stringify(actual) !== JSON.stringify(next)) throw Error('保存后读取内容不一致');
        return {ok:true, snapshot:clone(actual)};
      } catch (error) {
        if (wrote) { try { if (current) storage.setItem(prefix + id, JSON.stringify(current)); else storage.removeItem(prefix + id); } catch { return {ok:false,reason:'storage',message:'回读失败且无法恢复先前快照，请保留输入'}; } }
        return {ok:false, reason:'storage', message:error.message || '存储不可用'};
      }
    }
    async function save(request) {
      if (!root.navigator?.locks) return {ok:false, reason:'storage', message:'浏览器不支持安全的本机并发控制'};
      try { return await root.navigator.locks.request(prefix + request.id, () => write(request)); }
      catch (error) { return {ok:false, reason:'storage', message:error.message || '存储不可用'}; }
    }
    return {read,list,save,injectFailure};
  }
  root.NarrapanelDraftStore = {create, prefix};
})(typeof window === 'undefined' ? globalThis : window);
