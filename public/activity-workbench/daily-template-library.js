(() => {
  'use strict';

  // 日常专属增量功能。活动专属进入后立即退出，保持原有界面、数据和行为不变。
  const dailyPageParams = new URLSearchParams(location.search);
  if (
    typeof workspaceMode === 'undefined' ||
    workspaceMode !== 'daily' ||
    dailyPageParams.get('enableFixedFlow') === '1'
  ) return;

  const ACTIVITY_TEMPLATE_KEY = 'activity-html-templates';
  const DAILY_TEMPLATE_KEY = 'daily-html-templates';
  const ACTIVITY_TEMPLATE_PREFIX = 'activity-readonly:';
  const ACTIVITY_PROJECT_TEMPLATE_PREFIX = 'activity-project-readonly:';

  const clone = value => {
    try {
      return structuredClone(value);
    } catch {
      return JSON.parse(JSON.stringify(value));
    }
  };

  const readTemplateList = key => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
    } catch {
      return [];
    }
  };

  const cleanTemplateForStorage = template => {
    const value = clone(template);
    delete value.__templateOrigin;
    delete value.__sourceTemplateId;
    return value;
  };

  const dailyTemplate = template => ({
    ...clone(template),
    __templateOrigin: 'daily',
  });

  const activityTemplate = (template, index) => {
    const sourceId = String(template.id || `template-${index + 1}`);
    return {
      ...clone(template),
      id: ACTIVITY_TEMPLATE_PREFIX + encodeURIComponent(sourceId),
      __sourceTemplateId: sourceId,
      __templateOrigin: 'activity',
    };
  };

  let activityTemplateSource = readTemplateList(ACTIVITY_TEMPLATE_KEY);
  let activityProjectTemplateSource = [];

  const activityProjectTemplates = (project, index) => {
    const name = String(project?.name || '').trim();
    const sourceTasks = Array.isArray(project?.tasks) ? project.tasks : [];
    const orderedTasks = sourceTasks
      .filter(task => task && typeof task === 'object')
      .map(task => clone(task))
      .sort((left, right) => (Number(left.sortOrder) || 999999) - (Number(right.sortOrder) || 999999) || String(left.id || '').localeCompare(String(right.id || ''), 'zh-CN', { numeric: true }));
    const makeTemplate = (tasks, category = '') => {
      const taskIds = new Set(tasks.map(task => String(task.id || '')).filter(Boolean));
      const starts = tasks.map(task => String(task.start || '')).filter(Boolean).sort();
      const base = starts[0] || state.activity.start;
      return {
      id: ACTIVITY_PROJECT_TEMPLATE_PREFIX + encodeURIComponent(name || `project-${index + 1}`) + (category ? '::' + encodeURIComponent(category) : ''),
      kind: 'department',
      name: category ? `类别：${category}` : '完整模板',
      department: name,
      sourceSubItems: category ? [category] : null,
      tasks: tasks.map(task => ({
        sourceId: String(task.id || ''),
        offset: task.start ? diff(base, task.start) : 0,
        duration: dur(task),
        subItem: task.subItem || '未分类',
        platform: task.platform || '全平台',
        title: task.title || task.workContent || '未命名任务',
        workContent: task.workContent || '',
        orgDepartment: task.orgDepartment || '',
        owner: task.owner || '待分配',
        owners: Array.isArray(task.owners) ? [...task.owners] : undefined,
        estimatedHours: task.estimatedHours ?? null,
        estimatedDurationUnknown: task.estimatedDurationUnknown === true || task.estimatedHours == null,
        priority: task.priority || '中',
        notes: task.notes || '',
        dependencies: (Array.isArray(task.dependencies) ? task.dependencies : []).filter(dependency => taskIds.has(String(dependency?.taskId || ''))),
      })),
      __sourceTemplateId: name,
      __templateOrigin: 'activity',
      };
    };
    const categories = [...new Set(orderedTasks.map(task => String(task.subItem || '未分类').trim() || '未分类'))];
    return [
      makeTemplate(orderedTasks),
      ...categories.map(category => makeTemplate(orderedTasks.filter(task => (String(task.subItem || '未分类').trim() || '未分类') === category), category)),
    ];
  };

  const activityTemplateCopies = () => [
    ...activityTemplateSource.map(activityTemplate),
    ...activityProjectTemplateSource.flatMap(activityProjectTemplates).filter(template => template.department && template.tasks.length),
  ];
  const isActivityTemplate = template => template?.__templateOrigin === 'activity';
  const isDailyTemplate = template => !isActivityTemplate(template);
  const findTemplate = id => templates.find(template => String(template.id) === String(id));

  function mergeActivityTemplateLibrary() {
    const own = templates.filter(isDailyTemplate).map(dailyTemplate);
    templates = [...own, ...activityTemplateCopies()];
  }

  // 日常模板从此独立保存；原活动模板仅读取，不写回、不删除、不覆盖。
  templates = [
    ...readTemplateList(DAILY_TEMPLATE_KEY).map(dailyTemplate),
    ...activityTemplateCopies(),
  ];

  persistTemplates = function persistDailyTemplates() {
    const own = templates.filter(isDailyTemplate).map(cleanTemplateForStorage);
    localStorage.setItem(DAILY_TEMPLATE_KEY, JSON.stringify(own));
  };

  const panelProject = panel => panel.querySelector('.panel-title')?.textContent.trim() || '';
  const panelSelection = panel => {
    if (panel.dataset.categorySelectionMode === 'all') return null;
    try {
      const value = JSON.parse(panel.dataset.categorySelection || '[]');
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  };

  const panelTasks = panel => {
    const project = panelProject(panel);
    const selection = panelSelection(panel);
    return taskWorking.filter(task => task.department === project && (
      selection === null || selection.includes(task.subItem || '未分类')
    ));
  };

  function saveDailyCheckedTemplate(panel, select) {
    const project = panelProject(panel);
    const selection = panelSelection(panel);
    const rows = panelTasks(panel);
    const tools = panel.querySelector('.dept-template-tools');
    const name = String(tools?.querySelector('.dept-template-name')?.value || '').trim();
    if (!rows.length) {
      say('当前勾选范围没有任务，不能保存模板');
      return;
    }
    if (!name) {
      say('请先填写模板名称');
      return;
    }

    const base = rows.map(task => task.start).sort()[0];
    const ids = new Set(rows.map(task => task.id));
    const savedRows = rows.map(task => ({
      sourceId: task.id,
      offset: diff(base, task.start),
      duration: dur(task),
      subItem: task.subItem || '未分类',
      platform: task.platform,
      title: task.title,
      workContent: task.workContent || '',
      orgDepartment: task.orgDepartment || '',
      owner: task.owner,
      owners: Array.isArray(task.owners) ? [...task.owners] : undefined,
      estimatedHours: task.estimatedHours ?? null,
      estimatedDurationUnknown: task.estimatedDurationUnknown === true || task.estimatedHours == null,
      priority: task.priority,
      notes: task.notes || '',
      dependencies: (task.dependencies || []).filter(dependency => ids.has(dependency.taskId)),
    }));

    const selected = findTemplate(select?.value || '');
    const existing = selected && isDailyTemplate(selected) && selected.kind === 'department' && selected.department === project
      ? selected
      : null;
    const sourceSubItems = selection === null ? null : [...selection];
    if (existing) {
      Object.assign(existing, { name, sourceSubItems, tasks: savedRows, __templateOrigin: 'daily' });
    } else {
      templates.push({
        id: `daily-dept-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'department',
        name,
        department: project,
        sourceSubItems,
        tasks: savedRows,
        __templateOrigin: 'daily',
      });
    }
    persistTemplates();
    mergeActivityTemplateLibrary();
    renderCompare();
    bindDynamic();
    say((existing ? '已更新日常模板「' : '已保存为日常模板「') + name + '」· ' + rows.length + ' 项');
  }

  // 日常调用模板时同步保留活动专属近期已有的字段：多负责人及“时长不确定”。
  applyDepartmentTemplate = function applyTemplateInDaily(project, templateId, targetCategory = '') {
    const template = findTemplate(templateId);
    if (!template || template.kind !== 'department') {
      say('请先选择模板');
      return;
    }
    if (targetCategory) ensureSubitem(project, targetCategory);
    const prefix = META[project]?.prefix || 'RW';
    const projectRows = taskWorking.filter(task => task.department === project);
    let sequence = Math.max(0, ...projectRows.map(task => Number(String(task.id || '').split('-').at(-1)) || 0));
    let sortOrder = Math.max(0, ...projectRows.map(task => Number(task.sortOrder) || 0));
    const idMap = {};
    template.tasks.forEach(task => {
      idMap[task.sourceId] = prefix + '-' + String(++sequence).padStart(3, '0');
    });
    const rows = template.tasks.map(task => {
      const start = add(state.activity.start, task.offset || 0);
      const subItem = ensureSubitem(project, targetCategory || task.subItem || '未分类');
      const owners = Array.isArray(task.owners)
        ? [...new Set(task.owners.map(value => String(value || '').trim()).filter(Boolean))]
        : String(task.owner || '').split(/[、,，;；|/]+/).map(value => value.trim()).filter(Boolean);
      const unknown = task.estimatedDurationUnknown === true || task.estimatedHours == null;
      return {
        id: idMap[task.sourceId],
        department: project,
        subItem,
        platform: task.platform || '全平台',
        title: task.title,
        workContent: task.workContent || '',
        orgDepartment: task.orgDepartment || '',
        owner: owners.join('、') || task.owner || '待分配',
        owners,
        estimatedHours: unknown ? null : Number(task.estimatedHours),
        estimatedDurationUnknown: unknown,
        status: '未开始',
        start,
        end: add(start, Math.max(1, task.duration || 1) - 1),
        progress: 0,
        priority: task.priority || '中',
        locked: false,
        notes: task.notes || '',
        sortOrder: ++sortOrder,
        dependencies: (task.dependencies || [])
          .filter(dependency => idMap[dependency.taskId])
          .map(dependency => ({ ...dependency, taskId: idMap[dependency.taskId] })),
      };
    });
    taskWorking.push(...rows);
    persistSubitems();
    markTaskDirty();
    renderCompare();
    bindDynamic();
    say((isActivityTemplate(template) ? '活动专属模板' : '日常模板') + '已复制到「' + project + (targetCategory ? ' / ' + targetCategory : '') + '」草稿，请点击保存修改');
  };

  function templateLabel(template) {
    const origin = isActivityTemplate(template) ? '活动专属·只读' : '日常专属';
    const count = Array.isArray(template.tasks) ? ` · ${template.tasks.length}项` : '';
    return `[${origin}] ${template.department || '未分类'}｜${template.name || '未命名模板'}${count}`;
  }

  function decorateTemplateOptions(select) {
    if (!select) return;
    [...select.options].forEach(option => {
      if (!option.value) return;
      const template = findTemplate(option.value);
      if (template) option.textContent = templateLabel(template);
    });
  }

  function decorateDailyTemplateControls() {
    decorateTemplateOptions(document.querySelector('#taskTemplateSelect'));
    document.querySelectorAll('#compare .panel').forEach(panel => {
      const tools = panel.querySelector('.dept-template-tools');
      const select = tools?.querySelector('select:not(.scoped-copy-target)');
      if (!tools || !select) return;
      decorateTemplateOptions(select);

      let source = tools.querySelector('.daily-template-source');
      if (!source) {
        source = document.createElement('span');
        source.className = 'daily-template-source';
        tools.insertBefore(source, select.nextSibling);
      }
      const refreshSource = () => {
        const selected = findTemplate(select.value);
        const activity = isActivityTemplate(selected);
        source.textContent = selected ? (activity ? '活动模板只读' : '日常模板') : '模板来源';
        source.classList.toggle('activity-source', activity);
        tools.querySelector('.delete-dept-template').title = activity ? '活动专属模板为只读，不能在日常专属删除' : '删除选中的日常模板';
      };
      if (!select.dataset.dailyLibraryBound) {
        select.dataset.dailyLibraryBound = '1';
        select.addEventListener('change', refreshSource);
      }
      refreshSource();

      const saveButton = tools.querySelector('.save-dept-template');
      const deleteButton = tools.querySelector('.delete-dept-template');
      saveButton.onclick = () => saveDailyCheckedTemplate(panel, select);
      deleteButton.onclick = () => {
        const selected = findTemplate(select.value);
        if (!selected) {
          say('请选择要删除的模板');
          return;
        }
        if (isActivityTemplate(selected)) {
          say('活动专属模板为只读；请到活动专属中管理');
          return;
        }
        if (!confirm('确认删除日常模板「' + selected.name + '」？')) return;
        templates = templates.filter(template => template.id !== selected.id);
        persistTemplates();
        mergeActivityTemplateLibrary();
        renderCompare();
        bindDynamic();
        say('已删除日常模板「' + selected.name + '」');
      };
    });
  }

  const style = document.createElement('style');
  style.id = 'daily-activity-template-library-style';
  style.textContent = `
    body.daily-workspace .daily-template-source{display:inline-flex;align-items:center;height:24px;border:1px solid #26746a;border-radius:999px;background:#10342f;color:#69e2d0;padding:0 7px;font-size:9px;font-weight:800;white-space:nowrap}
    body.daily-workspace .daily-template-source.activity-source{border-color:#8b6b28;background:#3a2d12;color:#ffd474}
  `;
  document.head.append(style);

  const renderTaskTemplateOptionsBase = renderTaskTemplateOptions;
  renderTaskTemplateOptions = function renderDailyTaskTemplateOptions(...args) {
    mergeActivityTemplateLibrary();
    const result = renderTaskTemplateOptionsBase(...args);
    decorateTemplateOptions(document.querySelector('#taskTemplateSelect'));
    return result;
  };

  const renderCompareBase = renderCompare;
  renderCompare = function renderDailyTemplatePanels(...args) {
    mergeActivityTemplateLibrary();
    const result = renderCompareBase(...args);
    decorateDailyTemplateControls();
    return result;
  };

  window.addEventListener('storage', event => {
    if (event.key !== ACTIVITY_TEMPLATE_KEY) return;
    activityTemplateSource = readTemplateList(ACTIVITY_TEMPLATE_KEY);
    mergeActivityTemplateLibrary();
    renderTaskTemplateOptions();
    renderCompare();
    bindDynamic();
  });

  window.addEventListener('message', event => {
    if (event.origin !== window.location.origin || event.data?.type !== 'activity-workbench-load') return;
    setTimeout(() => {
      activityProjectTemplateSource = Array.isArray(referenceData.activityProjectTemplates)
        ? referenceData.activityProjectTemplates.map(project => clone(project))
        : [];
      mergeActivityTemplateLibrary();
      renderTaskTemplateOptions();
      renderCompare();
      bindDynamic();
    }, 80);
  });

  mergeActivityTemplateLibrary();
  renderTaskTemplateOptions();
  renderCompare();
  bindDynamic();
})();
