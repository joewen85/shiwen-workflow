(() => {
  const overrides = new Map();
  const controls = new WeakMap();
  let pendingStartOverride;
  const unknown = task => task?.estimatedDurationUnknown === true || task?.estimatedHours == null || Number(task.estimatedHours) <= 0;
  const visible = node => node && node.getClientRects().length > 0;
  function rowId(field) { return field.closest('[data-row]')?.dataset.row || ''; }
  function decorate(field) {
    if (controls.has(field)) return controls.get(field);
    const label = document.createElement('label');
    label.style.cssText = 'display:flex;align-items:center;gap:3px;font-size:11px;white-space:nowrap';
    label.title = '未知时长不按 0 分钟参与 AI 排程';
    const check = document.createElement('input');
    check.type = 'checkbox'; check.style.cssText = 'width:auto;height:auto;flex:none';
    check.setAttribute('aria-label', '时长不确定');
    label.append(check, document.createTextNode(field.id === 'tEstimate' ? '时长不确定' : '不确定'));
    field.after(label);
    const control = {
      check, field,
      sync(value, isUnknown) {
        check.checked = isUnknown; field.disabled = isUnknown;
        field.value = isUnknown ? '' : String(value ?? 60);
        field.placeholder = isUnknown ? '时长不确定' : '大于0的分钟数';
      },
    };
    check.addEventListener('change', () => {
      control.sync(check.checked ? null : 60, check.checked);
      const id = rowId(field);
      if (id) {
        overrides.set(id, { estimatedHours: check.checked ? null : 60, estimatedDurationUnknown: check.checked });
        taskWorking = taskWorking.map(task => task.id === id ? { ...task, ...overrides.get(id) } : task);
        taskDirty = true;
        const save = document.querySelector('#saveTaskChanges');
        if (save) save.disabled = false;
      }
      if (field.id === 'tEstimate' && typeof draft !== 'undefined' && draft) {
        draft.estimatedDurationUnknown = check.checked;
      }
    });
    field.addEventListener('input', () => {
      if (check.checked) return;
      const id = rowId(field);
      if (id) overrides.set(id, { estimatedHours: Number(field.value), estimatedDurationUnknown: false });
      field.setCustomValidity(Number.isFinite(Number(field.value)) && Number(field.value) > 0 ? '' : '请输入大于 0 的分钟数，或选择时长不确定');
    });
    controls.set(field, control);
    const id = rowId(field), task = id ? taskWorking.find(item => item.id === id) : null;
    control.sync(task?.estimatedHours ?? field.value, task ? unknown(task) : !field.value || Number(field.value) <= 0);
    return control;
  }
  function decorateAll() {
    document.querySelectorAll('#tEstimate,input[data-cell="estimatedHours"]').forEach(decorate);
  }
  let endControl;
  function decorateEndDate() {
    const end = document.querySelector('#tEnd');
    if (!end || endControl) return;
    const label = document.createElement('label'), check = document.createElement('input');
    check.type = 'checkbox'; check.style.width = 'auto';
    label.append(check, document.createTextNode(' 结束日期待定'));
    end.after(label);
    endControl = { end, check };
    check.addEventListener('change', () => { end.disabled = check.checked; if(check.checked) end.value = ''; });
  }
  const openBase = openTask;
  openTask = function durationAwareOpenTask(...args) {
    const source = (state.tasks || []).find(task => task.id === args[0]);
    const result = openBase(...args);
    decorateAll(); decorateEndDate();
    if (source && draft) {
      draft.start = source.start || ''; draft.end = source.end || '';
      draft.estimatedHours = source.estimatedHours;
      draft.estimatedDurationUnknown = unknown(source);
      document.querySelector('#tStart').value = draft.start;
      document.querySelector('#tEnd').value = draft.end;
    }
    const field = document.querySelector('#tEstimate');
    if (field && draft) controls.get(field)?.sync(draft.estimatedHours, unknown(draft));
    if (endControl && draft) {
      endControl.check.checked = Boolean(draft.fixedFlowEndPending || !draft.end);
      endControl.end.disabled = endControl.check.checked;
      if (endControl.check.checked) endControl.end.value = '';
    }
    return result;
  };
  const commitBase = commit;
  commit = function durationAwareCommit(tasks, text) {
    const editorOpen = visible(document.querySelector('#taskEditor'));
    const formControl = controls.get(document.querySelector('#tEstimate'));
    const pendingId = editorOpen && typeof draft !== 'undefined' ? draft?.id : '';
    const next = tasks.map(task => {
      let item = overrides.has(task.id) ? { ...task, ...overrides.get(task.id) } : task;
      if (pendingId && task.id === pendingId && formControl) {
        item = { ...item, estimatedHours: formControl.check.checked ? null : Number(formControl.field.value), estimatedDurationUnknown: formControl.check.checked };
        if (endControl?.check.checked) item = { ...item, ...(pendingStartOverride !== undefined ? { start: pendingStartOverride } : {}), end: '', fixedFlowEndPending: true };
        else if (endControl) item = { ...item, fixedFlowEndPending: false };
      }
      if (item.estimatedDurationUnknown === true || item.estimatedHours == null || (item.estimatedDurationUnknown !== false && Number(item.estimatedHours) === 0)) {
        return { ...item, estimatedHours: null, estimatedDurationUnknown: true };
      }
      return item;
    });
    return commitBase(next, text);
  };
  const cascadeBase = cascade;
  cascade = function undatedTaskCascade(tasks) {
    const dated = tasks.filter(task => task.start && task.end), ids = new Set(dated.map(task => task.id));
    const result = cascadeBase(dated.map(task => ({ ...task, dependencies: (task.dependencies || []).filter(dep => ids.has(dep.taskId)) })));
    const byId = new Map(result.map(task => [task.id, task]));
    return tasks.map(task => byId.has(task.id) ? { ...byId.get(task.id), dependencies: task.dependencies || [] } : task);
  };
  document.addEventListener('click', event => {
    const target = event.target.closest('#saveTask,#saveTaskChanges,#saveTaskCopy');
    if (!target) return;
    const fields = target.id === 'saveTaskChanges'
      ? [...document.querySelectorAll('input[data-cell="estimatedHours"]')]
      : [document.querySelector('#tEstimate')].filter(Boolean);
    for (const field of fields) {
      const control = controls.get(field);
      if (control && !control.check.checked && (!field.value.trim() || !Number.isFinite(Number(field.value)) || Number(field.value) <= 0)) {
        event.preventDefault(); event.stopImmediatePropagation();
        say('请输入大于 0 的分钟数，或选择时长不确定');
        field.focus(); return;
      }
    }
    if (target.id === 'saveTask' && endControl?.check.checked) {
      // 旧编辑器需要日期比较；仅临时提供校验值，提交时恢复为空，不写入假日期。
      const start = document.querySelector('#tStart');
      if (!start.value) { pendingStartOverride = ''; start.value = state.activity.start; }
      endControl.end.value = start.value;
      setTimeout(() => {
        if(endControl?.check.checked) endControl.end.value = '';
        if(pendingStartOverride !== undefined) start.value = pendingStartOverride;
        pendingStartOverride = undefined;
      }, 0);
    }
  }, true);
  window.addEventListener('message', event => {
    if (event.origin === location.origin && event.data?.type === 'activity-workbench-load') {
      overrides.clear(); queueMicrotask(decorateAll);
    }
  });
  const renderBase = render;
  render = function durationAwareRender(...args) { const result = renderBase(...args); decorateAll(); return result; };
  new MutationObserver(decorateAll).observe(document.body, { childList: true, subtree: true });
  decorateAll(); decorateEndDate();
})();
