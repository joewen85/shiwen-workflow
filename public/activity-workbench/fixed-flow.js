(() => {
  const fixedFlowParams = new URLSearchParams(window.location.search);
  if (typeof workspaceMode === 'undefined' || workspaceMode !== 'daily' || fixedFlowParams.get('enableFixedFlow') !== '1') return;

  const FF_DEFAULT_TEMPLATES = [
    {
      id: 'fftpl-new-product',
      name: '新品上线',
      project: '所有项目',
      brand: '所有品牌',
      platform: '所有平台',
      steps: [
        { key: '1', title: '确认新品方向', dependsOn: [] },
        { key: '2', title: '整理并确认产品资料', dependsOn: ['1'] },
        { key: '3-A', title: '提交拍摄需求', dependsOn: ['2'] },
        { key: '3-B', title: '准备包装与配件', dependsOn: ['2'] },
        { key: '3-C', title: '准备商品文案', dependsOn: ['2'] },
        { key: '4', title: '汇总结果并确认下一步', dependsOn: ['3-A', '3-B', '3-C'] },
      ],
    },
    {
      id: 'fftpl-platform-campaign',
      name: '平台活动上线',
      project: '所有项目',
      brand: '所有品牌',
      platform: '天猫',
      steps: [
        { key: '1', title: '确认活动规则', dependsOn: [] },
        { key: '2', title: '整理报名资料', dependsOn: ['1'] },
        { key: '3-A', title: '准备活动素材', dependsOn: ['2'] },
        { key: '3-B', title: '核对商品价格', dependsOn: ['2'] },
        { key: '4', title: '活动上线检查', dependsOn: ['3-A', '3-B'] },
      ],
    },
    {
      id: 'fftpl-detail-page',
      name: '商品详情页改版',
      project: '所有项目',
      brand: '所有品牌',
      platform: '所有平台',
      steps: [
        { key: '1', title: '确认改版需求', dependsOn: [] },
        { key: '2', title: '整理商品文案', dependsOn: ['1'] },
        { key: '3', title: '完成视觉设计', dependsOn: ['2'] },
        { key: '4', title: '审核并修改', dependsOn: ['3'] },
        { key: '5', title: '发布并检查', dependsOn: ['4'] },
      ],
    },
    {
      id: 'fftpl-service-review',
      name: '月度客服复盘',
      project: '所有项目',
      brand: '所有品牌',
      platform: '所有平台',
      steps: [
        { key: '1', title: '收集客服数据', dependsOn: [] },
        { key: '2', title: '分类客户问题', dependsOn: ['1'] },
        { key: '3', title: '分析问题原因', dependsOn: ['2'] },
        { key: '4', title: '制定改进方案', dependsOn: ['3'] },
        { key: '5', title: '复盘并归档', dependsOn: ['4'] },
      ],
    },
    {
      id: 'fftpl-shop-promotion',
      name: '店铺大促准备',
      project: '所有项目',
      brand: '所有品牌',
      platform: '天猫',
      steps: [
        { key: '1', title: '确认促销目标', dependsOn: [] },
        { key: '2-A', title: '完成活动报名', dependsOn: ['1'] },
        { key: '2-B', title: '准备商品资料', dependsOn: ['1'] },
        { key: '2-C', title: '准备视觉素材', dependsOn: ['1'] },
        { key: '2-D', title: '准备客服话术', dependsOn: ['1'] },
        { key: '3', title: '上线前总检查', dependsOn: ['2-A', '2-B', '2-C', '2-D'] },
      ],
    },
    {
      id: 'fftpl-photo',
      name: '新品拍摄',
      project: '所有项目',
      brand: '所有品牌',
      platform: '小红书',
      steps: [
        { key: '1', title: '确认拍摄清单', dependsOn: [] },
        { key: '2-A', title: '准备样品和道具', dependsOn: ['1'] },
        { key: '2-B', title: '确认拍摄场景', dependsOn: ['1'] },
        { key: '3', title: '执行商品拍摄', dependsOn: ['2-A', '2-B'] },
        { key: '4', title: '完成修图交付', dependsOn: ['3'] },
        { key: '5', title: '验收并归档', dependsOn: ['4'] },
      ],
    },
    {
      id: 'fftpl-stock-alert',
      name: '库存预警处理',
      project: '所有项目',
      brand: '所有品牌',
      platform: '所有平台',
      steps: [
        { key: '1', title: '确认库存预警', dependsOn: [] },
        { key: '2', title: '核实库存数据', dependsOn: ['1'] },
        { key: '3-A', title: '安排补货', dependsOn: ['2'] },
        { key: '3-B', title: '安排调拨', dependsOn: ['2'] },
        { key: '4', title: '关闭预警', dependsOn: ['3-A', '3-B'] },
      ],
    },
    {
      id: 'fftpl-brand-visual',
      name: '品牌视觉更新',
      project: '所有项目',
      brand: '所有品牌',
      platform: '所有平台',
      steps: [
        { key: '1', title: '确认更新方向', dependsOn: [] },
        { key: '2-A', title: '更新视觉素材', dependsOn: ['1'] },
        { key: '2-B', title: '更新品牌文案', dependsOn: ['1'] },
        { key: '3', title: '审核更新内容', dependsOn: ['2-A', '2-B'] },
        { key: '4', title: '替换并检查', dependsOn: ['3'] },
      ],
    },
    {
      id: 'fftpl-campaign-review',
      name: '活动结束复盘',
      project: '所有项目',
      brand: '所有品牌',
      platform: '所有平台',
      steps: [
        { key: '1', title: '汇总活动数据', dependsOn: [] },
        { key: '2', title: '整理活动问题', dependsOn: ['1'] },
        { key: '3', title: '沉淀经验结论', dependsOn: ['2'] },
        { key: '4', title: '制定改进动作', dependsOn: ['3'] },
        { key: '5', title: '完成资料归档', dependsOn: ['4'] },
      ],
    },
  ];

  const requestedFixedFlowView = fixedFlowParams.get('fixedFlowView');
  const ffUi = {
    view: ['flows', 'templates'].includes(requestedFixedFlowView) ? requestedFixedFlowView : 'flows',
    expandedFlowId: '',
    editor: null,
    flowQuery: '',
    flowStatus: '',
    flowOwner: '',
    templateProject: '',
    templateBrand: '',
    templatePlatform: '',
    templateQuery: '',
    expandedWorkFlows: new Set(),
  };

  const ffClone = value => structuredClone(value);
  const ffEsc = value => typeof esc === 'function'
    ? esc(value)
    : String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]);
  const ffUid = prefix => prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  const ffToday = () => typeof currentLocalDate === 'function'
    ? currentLocalDate()
    : new Date().toISOString().slice(0, 10);

  function ffNormalizeSteps(steps) {
    const source = Array.isArray(steps) ? steps : [];
    const normalized = source
      .map((step, index) => ({
        uid: String(step?.uid || 'step-' + String(step?.key || index + 1)),
        key: String(step?.key || index + 1),
        title: String(step?.title || '新任务').trim() || '新任务',
        branchParentUid: String(step?.branchParentUid || ''),
        dependsOn: Array.isArray(step?.dependsOn) ? step.dependsOn.map(String) : [],
      }))
      .filter(step => step.key);
    const keys = new Set(normalized.map(step => step.key));
    return normalized.map(step => ({
      ...step,
      dependsOn: [...new Set(step.dependsOn.filter(key => key !== step.key && keys.has(key)))],
    }));
  }

  function ffEnsureState() {
    let seeded = false;
    if (!Array.isArray(state.fixedFlowTemplates)) state.fixedFlowTemplates = [];
    if (!state.fixedFlowTemplatesInitialized) {
      state.fixedFlowTemplates = ffClone(FF_DEFAULT_TEMPLATES);
      state.fixedFlowTemplatesInitialized = true;
      seeded = true;
    }
    state.fixedFlowTemplates = state.fixedFlowTemplates.map(template => ({
      id: String(template.id || ffUid('fftpl')),
      name: String(template.name || '未命名骨架'),
      project: String(template.project || '所有项目'),
      brand: String(template.brand || '所有品牌'),
      platform: String(template.platform || '所有平台'),
      steps: ffNormalizeSteps(template.steps),
    }));
    if (!Array.isArray(state.fixedFlows)) state.fixedFlows = [];
    state.fixedFlows = state.fixedFlows
      .map(flow => ({
        ...flow,
        id: String(flow.id || ffUid('ff')),
        name: String(flow.name || '未命名固定流程'),
        taskIds: Array.isArray(flow.taskIds) ? flow.taskIds.map(String) : [],
        steps: ffNormalizeSteps(flow.steps),
      }))
      .filter(flow => flow.id);
    return seeded;
  }

  function ffReferenceOptions(kind, current, allLabel = '') {
    const values = typeof referenceValues === 'function'
      ? referenceValues(kind, current)
      : [];
    const unique = [...new Set([current, ...values].map(value => String(value || '').trim()).filter(Boolean))];
    return (allLabel ? '<option value="">' + ffEsc(allLabel) + '</option>' : '') +
      unique.map(value => '<option value="' + ffEsc(value) + '"' + (value === current ? ' selected' : '') + '>' + ffEsc(value) + '</option>').join('');
  }

  function ffStages(steps) {
    const list = ffNormalizeSteps(steps);
    const byKey = new Map(list.map(step => [step.key, step]));
    const memo = new Map();
    const visiting = new Set();
    const depth = key => {
      if (memo.has(key)) return memo.get(key);
      if (visiting.has(key)) return 0;
      visiting.add(key);
      const step = byKey.get(key);
      const value = !step?.dependsOn?.length ? 0 : Math.max(...step.dependsOn.map(depth)) + 1;
      visiting.delete(key);
      memo.set(key, value);
      return value;
    };
    const groups = new Map();
    list.forEach(step => {
      const level = depth(step.key);
      if (!groups.has(level)) groups.set(level, []);
      groups.get(level).push(step);
    });
    return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([, rows]) => rows);
  }

  function ffRelabelSteps(steps) {
    const list = ffNormalizeSteps(steps);
    const byKey = new Map(list.map(step => [step.key, step]));
    const byUid = new Map(list.map(step => [step.uid, step]));
    const rootKey = key => {
      const seen = new Set();
      let step = byKey.get(key);
      while (step?.branchParentUid && byUid.has(step.branchParentUid) && !seen.has(step.uid)) {
        seen.add(step.uid);
        step = byUid.get(step.branchParentUid);
      }
      return step?.key;
    };
    const roots = list.filter(step => !step.branchParentUid || !byUid.has(step.branchParentUid));
    const groups = ffStages(roots.map(step => ({
      ...step,
      dependsOn: [...new Set(step.dependsOn.map(rootKey).filter(key => key && key !== step.key))],
    })));
    const map = new Map();
    groups.forEach((group, stageIndex) => {
      group.forEach((step, itemIndex) => {
        map.set(step.key, group.length === 1
          ? String(stageIndex + 1)
          : String(stageIndex + 1) + '-' + String.fromCharCode(65 + itemIndex));
      });
    });
    const label = step => {
      if (map.has(step.key)) return map.get(step.key);
      const parent = byUid.get(step.branchParentUid);
      if (!parent) return step.key;
      const siblings = list.filter(item => item.branchParentUid === parent.uid);
      const index = siblings.findIndex(item => item.uid === step.uid);
      const parentLabel = label(parent);
      const suffix = parentLabel.includes('-') ? String(index + 1) : String.fromCharCode(65 + index);
      const value = parentLabel + '-' + suffix;
      map.set(step.key, value);
      return value;
    };
    list.forEach(label);
    return ffStages(list).flat().map(step => ({
      ...step,
      key: map.get(step.key),
      dependsOn: step.dependsOn.map(key => map.get(key)).filter(Boolean),
    }));
  }

  function ffTasksForFlow(flow, tasks = taskWorking) {
    if (!flow.id) return [];
    return tasks.filter(task => task.fixedFlowId === flow.id);
  }

  function ffFlowStatus(tasks) {
    if (!tasks.length) return { label: '无任务', className: 'pending', progress: 0 };
    const completed = tasks.filter(task => task.status === '已完成' || Number(task.progress) >= 100).length;
    const progress = Math.round(tasks.reduce((sum, task) => sum + (Number(task.progress) || 0), 0) / tasks.length);
    if (completed === tasks.length) return { label: '已完成', className: 'done', progress: 100 };
    if (tasks.some(task => task.status === '进行中' || Number(task.progress) > 0)) return { label: '进行中', className: '', progress };
    return { label: '未进行', className: 'pending', progress };
  }

  function ffFlowSummary(flow) {
    const tasks = ffTasksForFlow(flow);
    const status = ffFlowStatus(tasks);
    const starts = tasks.map(task => task.start).filter(Boolean).sort();
    const ends = tasks.map(task => task.end).filter(Boolean).sort();
    const owners = [...new Set(tasks.flatMap(task => Array.isArray(task.owners) ? task.owners : String(task.owner || '').split(/[、,，;；|/]+/)).filter(Boolean))];
    return {
      tasks,
      status,
      project: flow.project || tasks[0]?.department || '-',
      brand: flow.brand || tasks[0]?.subItem || '-',
      platform: flow.platform || tasks[0]?.platform || '-',
      owner: flow.owner || owners.join('、') || '待分配',
      start: tasks.some(task => !task.start) ? '待定' : (starts[0] || flow.start || '待定'),
      end: tasks.some(task => !task.end) ? '待定' : (ends.at(-1) || flow.end || '待定'),
      minutes: tasks.reduce((sum, task) => sum + (Number(task.estimatedHours) || 0), 0),
      durationUnknown: tasks.some(ffDurationUnknown),
      completed: tasks.filter(task => task.status === '已完成' || Number(task.progress) >= 100).length,
    };
  }

  function ffBindHeaderNewTask() {
    const button = document.querySelector('#newTask');
    if (!button || button.dataset.fixedFlowHeaderBound === '1') return;
    const originalHandler = button.onclick;
    button.dataset.fixedFlowHeaderBound = '1';
    button.onclick = event => {
      if (ffUi.view === 'flows') {
        event?.preventDefault();
        return ffOpenFlowEditor();
      }
      if (ffUi.view === 'templates') {
        event?.preventDefault();
        return ffOpenTemplateEditor();
      }
      return originalHandler?.call(button, event);
    };
  }

  function ffShowEditorDialog() {
    const dialog = document.querySelector('#fixedFlowDialog');
    if (!dialog) {
      say('固定流程编辑器加载失败，请刷新页面后重试');
      return false;
    }
    try {
      if (!dialog.open) dialog.showModal();
      return true;
    } catch (error) {
      console.error('打开固定流程编辑器失败:', error);
      say('固定流程编辑器打开失败，请刷新页面后重试');
      return false;
    }
  }

  function ffMount() {
    ffBindHeaderNewTask();
    if (document.querySelector('#fixedFlowNav')) return;
    const firstSection = document.querySelector('#productSchedule') || document.querySelector('#allTasksGantt');
    if (!firstSection) return;
    const nav = document.createElement('section');
    nav.id = 'fixedFlowNav';
    nav.className = 'card fixed-flow-nav';
    nav.innerHTML =
      '<div class="fixed-flow-nav-main">' +
        '<button class="btn active" type="button" data-fixed-flow-view="flows">固定流程任务</button>' +
        '<button class="btn" type="button" data-fixed-flow-view="templates">骨架管理</button>' +
      '</div>' +
      '<span class="fixed-flow-nav-note">固定流程任务与工作登记共用同一份任务数据</span>';
    const workspace = document.createElement('section');
    workspace.id = 'fixedFlowWorkspace';
    workspace.className = 'card fixed-flow-workspace';
    workspace.hidden = true;
    workspace.innerHTML =
      '<div class="fixed-flow-view" data-fixed-flow-panel="flows"></div>' +
      '<div class="fixed-flow-view" data-fixed-flow-panel="templates" hidden></div>';
    firstSection.before(nav);
    nav.after(workspace);
    document.body.insertAdjacentHTML('beforeend',
      '<dialog id="fixedFlowDialog" class="fixed-flow-dialog">' +
        '<div class="modal-head"><div><h3 id="fixedFlowDialogTitle">新建固定流程</h3><p id="fixedFlowDialogNote">先搭建骨架，再填写每条任务信息</p></div><button class="close" type="button" data-fixed-flow-close title="关闭">×</button></div>' +
        '<div class="form" id="fixedFlowEditorBody"></div>' +
        '<div class="modal-foot" id="fixedFlowEditorFoot"></div>' +
      '</dialog>');
    nav.addEventListener('click', event => {
      const button = event.target.closest('[data-fixed-flow-view]');
      if (button) ffSwitchView(button.dataset.fixedFlowView);
    });
    workspace.addEventListener('click', ffWorkspaceClick);
    workspace.addEventListener('input', ffWorkspaceInput);
    workspace.addEventListener('change', ffWorkspaceInput);
    const dialog = document.querySelector('#fixedFlowDialog');
    dialog.addEventListener('click', ffEditorClick);
    dialog.addEventListener('input', ffEditorInput);
    dialog.addEventListener('change', ffEditorInput);
  }

  function ffSwitchView(view) {
    ffUi.view = view;
    ffBindHeaderNewTask();
    const headerNewTask = document.querySelector('#newTask');
    if (headerNewTask) {
      headerNewTask.textContent = view === 'flows'
        ? '＋ 新建固定流程'
        : view === 'templates' ? '＋ 新建骨架' : '＋ 新建任务';
    }
    const workspace = document.querySelector('#fixedFlowWorkspace');
    const workSections = [
      document.querySelector('#productSchedule'),
      document.querySelector('#allTasksGantt'),
      document.querySelector('#departmentCompare'),
      document.querySelector('main.shell > .bottom'),
    ].filter(Boolean);
    const isWork = view === 'work';
    workSections.forEach(section => { section.hidden = !isWork; });
    workspace.hidden = isWork;
    document.querySelectorAll('[data-fixed-flow-view]').forEach(button => {
      button.classList.toggle('active', button.dataset.fixedFlowView === view);
    });
    document.querySelectorAll('[data-fixed-flow-panel]').forEach(panel => {
      panel.hidden = panel.dataset.fixedFlowPanel !== view;
    });
    if (isWork) queueMicrotask(ffDecorateWorkRegistration);
    if (view === 'flows') ffRenderFlowList();
    if (view === 'templates') ffRenderTemplateLibrary();
  }

  function ffRenderFlowList() {
    const panel = document.querySelector('[data-fixed-flow-panel="flows"]');
    if (!panel) return;
    const flows = state.fixedFlows || [];
    const owners = [...new Set(flows.map(flow => ffFlowSummary(flow).owner).filter(Boolean))];
    const visible = flows.filter(flow => {
      const summary = ffFlowSummary(flow);
      const query = ffUi.flowQuery.trim().toLowerCase();
      return (!query || [flow.name, flow.batch, summary.project, summary.brand, summary.platform, summary.owner].join(' ').toLowerCase().includes(query)) &&
        (!ffUi.flowStatus || summary.status.label === ffUi.flowStatus) &&
        (!ffUi.flowOwner || summary.owner.includes(ffUi.flowOwner));
    });
    panel.innerHTML =
      '<div class="fixed-flow-view-head"><div><h2>固定流程任务</h2><p>每个流程只显示一行，展开后查看和编辑所有关联任务</p></div>' +
        '<button class="btn primary" type="button" data-fixed-flow-new>＋ 新建固定流程</button></div>' +
      '<div class="fixed-flow-filters">' +
        '<input type="search" placeholder="搜索流程名称、批次或任务" value="' + ffEsc(ffUi.flowQuery) + '" data-fixed-flow-filter="flowQuery">' +
        '<select data-fixed-flow-filter="flowStatus"><option value="">状态：全部</option>' +
          ['未进行', '进行中', '已完成'].map(value => '<option' + (ffUi.flowStatus === value ? ' selected' : '') + '>' + value + '</option>').join('') +
        '</select>' +
        '<select data-fixed-flow-filter="flowOwner"><option value="">负责人：所有负责人</option>' +
          owners.map(value => '<option' + (ffUi.flowOwner === value ? ' selected' : '') + '>' + ffEsc(value) + '</option>').join('') +
        '</select>' +
        '<select data-fixed-flow-adjust><option value="">流程任务变化 / 骨架调度</option><option value="change">更改当前流程骨架</option><option value="order">调整任务顺序</option><option value="branch">调整分支与汇合</option></select>' +
      '</div>' +
      (visible.length
        ? '<div class="fixed-flow-table-wrap"><table class="fixed-flow-table"><thead><tr><th>项目名称</th><th>品牌</th><th>平台</th><th>部门</th><th>委派人</th><th>流程名称</th><th>固定流程</th><th>负责人</th><th>启动日期</th><th>计划完成</th><th>预计总时长</th><th>进度</th><th>状态</th><th>优先级</th><th>展开</th></tr></thead><tbody>' +
          visible.map(flow => ffFlowRowMarkup(flow)).join('') +
          '</tbody></table></div>'
        : '<div class="fixed-flow-empty">当前没有固定流程。点击“新建固定流程”直接搭建或调用骨架。</div>');
  }

  function ffFlowRowMarkup(flow) {
    const summary = ffFlowSummary(flow);
    const expanded = ffUi.expandedFlowId === flow.id;
    const departments = [...new Set(summary.tasks.map(task => task.orgDepartment || '未分配部门'))];
    return '<tr>' +
      '<td>' + ffEsc(summary.project) + '</td>' +
      '<td>' + ffEsc(summary.brand) + '</td>' +
      '<td>' + ffEsc(summary.platform) + '</td>' +
      '<td>' + ffEsc(departments.length > 1 ? '多部门' : departments[0] || '-') + '</td>' +
      '<td>' + ffEsc(flow.delegator || '-') + '</td>' +
      '<td><span class="fixed-flow-name">' + ffEsc(flow.name) + '<small>批次 ' + ffEsc(flow.batch || '-') + '</small></span></td>' +
      '<td><span class="fixed-flow-tag">固定流程</span></td>' +
      '<td>' + ffEsc(summary.owner) + '</td>' +
      '<td>' + ffEsc(summary.start) + '</td>' +
      '<td>' + ffEsc(summary.end) + '</td>' +
      '<td>' + (summary.durationUnknown ? '时长不确定' : summary.minutes + '分钟') + '</td>' +
      '<td>' + summary.status.progress + '%</td>' +
      '<td><span class="fixed-flow-state ' + summary.status.className + '">' + summary.status.label + '</span></td>' +
      '<td>' + ffEsc(flow.priority || '低') + '</td>' +
      '<td><button class="fixed-flow-expand" type="button" data-fixed-flow-expand="' + ffEsc(flow.id) + '" aria-expanded="' + expanded + '">' + (expanded ? '⌃' : '⌄') + '</button></td>' +
      '</tr>' +
      '<tr class="fixed-flow-detail-row"' + (expanded ? '' : ' hidden') + '><td colspan="15"><div class="fixed-flow-detail">' +
        '<div class="fixed-flow-detail-toolbar"><span>当前流程骨架是独立副本，修改不会影响骨架管理中的模板。</span><div class="fixed-flow-actions">' +
          '<button class="btn" type="button" data-fixed-flow-change="' + ffEsc(flow.id) + '">更改骨架</button>' +
          '<button class="btn danger" type="button" data-fixed-flow-delete="' + ffEsc(flow.id) + '">删除固定流程</button>' +
        '</div></div>' +
        ffFlowTaskTable(summary.tasks) +
      '</div></td></tr>';
  }

  function ffStepTag(key, className = 'fixed-flow-step-tag') {
    const label = String(key || '-');
    const branch = label.match(/^(\d+)-([A-Z]+)(?:-|$)/i);
    if (!branch) return '<span class="' + className + '">' + ffEsc(label) + '</span>';
    const family = branch[1] + '-' + branch[2].toUpperCase();
    const index = [...branch[2].toUpperCase()].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0) - 1;
    const hues = [214, 270, 185, 145, 36, 330];
    const colorIndex = (Number(branch[1]) - 1) * 26 + index;
    const hue = colorIndex >= 0 && colorIndex < hues.length ? hues[colorIndex] : (214 + colorIndex * 137.508) % 360;
    const depth = Math.max(0, label.split('-').length - 2);
    const shade = Math.min(depth, 4);
    return '<span class="' + className + ' fixed-flow-step-family" data-ff-step-family="' + ffEsc(family) + '" data-ff-step-depth="' + depth +
      '" style="--ff-step-bg:hsl(' + hue + ' 42% ' + (24 + shade * 5) + '%);--ff-step-fg:hsl(' + hue + ' 85% ' + (82 + shade * 3) +
      '%);--ff-step-border:hsl(' + hue + ' 48% ' + (40 + shade * 5) + '%)">' + ffEsc(label) + '</span>';
  }

  function ffFlowTaskTable(tasks) {
    if (!tasks.length) return '<div class="fixed-flow-empty">关联任务已全部删除。</div>';
    const ordered = [...tasks].sort((a, b) => String(a.fixedFlowStep || '').localeCompare(String(b.fixedFlowStep || ''), 'zh-CN', { numeric: true }));
    return '<div class="fixed-flow-table-wrap"><table class="fixed-flow-task-table"><thead><tr><th>步骤</th><th>任务名称</th><th>工作内容</th><th>项目</th><th>品牌</th><th>平台</th><th>部门</th><th>负责人</th><th>日期</th><th>预计时间</th><th>进度</th><th>状态</th><th>操作</th></tr></thead><tbody>' +
      ordered.map(task => '<tr>' +
        '<td>' + ffStepTag(task.fixedFlowStep) + '</td>' +
        '<td>' + ffEsc(task.title || '-') + '</td>' +
        '<td>' + ffEsc(task.workContent || '-') + '</td>' +
        '<td>' + ffEsc(task.department || '-') + '</td>' +
        '<td>' + ffEsc(task.subItem || '-') + '</td>' +
        '<td>' + ffEsc(task.platform || '-') + '</td>' +
        '<td>' + ffEsc(task.orgDepartment || '-') + '</td>' +
        '<td>' + ffEsc(task.owner || '待分配') + '</td>' +
        '<td>' + ffEsc(task.start || '待定') + ' — ' + ffEsc(task.end || '待定') + '</td>' +
        '<td>' + (ffDurationUnknown(task) ? '时长不确定' : Number(task.estimatedHours) + '分钟') + '</td>' +
        '<td>' + (Number(task.progress) || 0) + '%</td>' +
        '<td><span class="fixed-flow-state ' + ((task.status === '已完成' || Number(task.progress) >= 100) ? 'done' : task.status === '进行中' ? '' : 'pending') + '">' + ffEsc(task.status || '未进行') + '</span></td>' +
        '<td><span class="fixed-flow-actions"><button class="fixed-flow-icon" type="button" data-fixed-flow-edit-task="' + ffEsc(task.id) + '" title="编辑任务">✎</button><button class="fixed-flow-icon danger" type="button" data-fixed-flow-delete-task="' + ffEsc(task.id) + '" title="删除任务">⌫</button></span></td>' +
      '</tr>').join('') +
      '</tbody></table></div>';
  }

  function ffRenderTemplateLibrary() {
    const panel = document.querySelector('[data-fixed-flow-panel="templates"]');
    if (!panel) return;
    const templates = state.fixedFlowTemplates || [];
    const projects = [...new Set(templates.map(template => template.project).filter(Boolean))];
    const brands = [...new Set(templates.map(template => template.brand).filter(Boolean))];
    const platforms = [...new Set(templates.map(template => template.platform).filter(Boolean))];
    const visible = templates.filter(template => {
      const query = ffUi.templateQuery.trim().toLowerCase();
      return (!ffUi.templateProject || template.project === ffUi.templateProject || template.project === '所有项目') &&
        (!ffUi.templateBrand || template.brand === ffUi.templateBrand || template.brand === '所有品牌') &&
        (!ffUi.templatePlatform || template.platform === ffUi.templatePlatform || template.platform === '所有平台') &&
        (!query || [template.name, template.project, template.brand, template.platform, ...template.steps.map(step => step.title)].join(' ').toLowerCase().includes(query));
    });
    panel.innerHTML =
      '<div class="fixed-flow-view-head"><div><h2>骨架管理</h2><p>骨架只保存任务顺序、分支和汇合；已生成的固定流程不会跟随模板变化</p></div>' +
        '<button class="btn primary" type="button" data-fixed-flow-new-template>＋ 新建骨架</button></div>' +
      '<div class="fixed-flow-filters">' +
        '<select data-fixed-flow-filter="templateProject"><option value="">所有项目</option>' + projects.map(value => '<option value="' + ffEsc(value) + '"' + (ffUi.templateProject === value ? ' selected' : '') + '>' + ffEsc(value) + '</option>').join('') + '</select>' +
        '<select data-fixed-flow-filter="templateBrand"><option value="">所有品牌</option>' + brands.map(value => '<option value="' + ffEsc(value) + '"' + (ffUi.templateBrand === value ? ' selected' : '') + '>' + ffEsc(value) + '</option>').join('') + '</select>' +
        '<select data-fixed-flow-filter="templatePlatform"><option value="">所有平台</option>' + platforms.map(value => '<option value="' + ffEsc(value) + '"' + (ffUi.templatePlatform === value ? ' selected' : '') + '>' + ffEsc(value) + '</option>').join('') + '</select>' +
        '<input type="search" placeholder="搜索骨架名称" value="' + ffEsc(ffUi.templateQuery) + '" data-fixed-flow-filter="templateQuery">' +
      '</div>' +
      (visible.length
        ? '<div class="fixed-flow-cards">' + visible.map(template => {
            const stages = ffStages(template.steps);
            const branchCount = stages.reduce((sum, stage) => sum + Math.max(0, stage.length - 1), 0);
            const mergeCount = template.steps.filter(step => step.dependsOn.length > 1).length;
            return '<article class="fixed-flow-template-card">' +
              '<div class="fixed-flow-template-card-head"><h3>' + ffEsc(template.name) + '</h3><span class="fixed-flow-tag">骨架标签</span></div>' +
              '<div class="fixed-flow-template-meta"><span class="fixed-flow-step-tag">' + template.steps.length + '步</span><span class="fixed-flow-step-tag">' + branchCount + '个分支</span>' + (mergeCount ? '<span class="fixed-flow-step-tag">' + mergeCount + '个汇合</span>' : '') + '</div>' +
              '<span class="fixed-flow-template-path">' + ffEsc(stages.map(stage => stage.map(step => step.title).join(' / ')).join(' → ')) + '</span>' +
              '<div class="fixed-flow-template-actions"><button class="btn primary" type="button" data-fixed-flow-call-template="' + ffEsc(template.id) + '">调用骨架</button><button class="btn" type="button" data-fixed-flow-edit-template="' + ffEsc(template.id) + '">修改骨架</button><button class="fixed-flow-icon danger" type="button" data-fixed-flow-delete-template="' + ffEsc(template.id) + '" title="删除骨架">⌫</button></div>' +
            '</article>';
          }).join('') + '</div>'
        : '<div class="fixed-flow-empty">没有匹配的骨架。</div>');
  }

  function ffWorkspaceInput(event) {
    const filter = event.target.closest('[data-fixed-flow-filter]');
    if (filter) {
      ffUi[filter.dataset.fixedFlowFilter] = filter.value;
      if (ffUi.view === 'flows') ffRenderFlowList();
      if (ffUi.view === 'templates') ffRenderTemplateLibrary();
      return;
    }
    const adjust = event.target.closest('[data-fixed-flow-adjust]');
    if (adjust && adjust.value) {
      const flow = (state.fixedFlows || []).find(item => item.id === ffUi.expandedFlowId);
      if (!flow) {
        say('请先展开要调整的固定流程，再选择骨架调度');
      } else {
        ffOpenFlowEditor(flow.id);
      }
      adjust.value = '';
    }
  }

  function ffWorkspaceClick(event) {
    const newFlow = event.target.closest('[data-fixed-flow-new]');
    if (newFlow) return ffOpenFlowEditor();
    const newTemplate = event.target.closest('[data-fixed-flow-new-template]');
    if (newTemplate) return ffOpenTemplateEditor();
    const expand = event.target.closest('[data-fixed-flow-expand]');
    if (expand) {
      ffUi.expandedFlowId = ffUi.expandedFlowId === expand.dataset.fixedFlowExpand ? '' : expand.dataset.fixedFlowExpand;
      return ffRenderFlowList();
    }
    const change = event.target.closest('[data-fixed-flow-change]');
    if (change) return ffOpenFlowEditor(change.dataset.fixedFlowChange);
    const deleteFlow = event.target.closest('[data-fixed-flow-delete]');
    if (deleteFlow) return ffDeleteFlow(deleteFlow.dataset.fixedFlowDelete);
    const editTask = event.target.closest('[data-fixed-flow-edit-task]');
    if (editTask) return ffOpenExistingTask(editTask.dataset.fixedFlowEditTask);
    const deleteTask = event.target.closest('[data-fixed-flow-delete-task]');
    if (deleteTask) return ffDeleteSingleTask(deleteTask.dataset.fixedFlowDeleteTask);
    const callTemplate = event.target.closest('[data-fixed-flow-call-template]');
    if (callTemplate) return ffOpenFlowEditor('', callTemplate.dataset.fixedFlowCallTemplate);
    const editTemplate = event.target.closest('[data-fixed-flow-edit-template]');
    if (editTemplate) return ffOpenTemplateEditor(editTemplate.dataset.fixedFlowEditTemplate);
    const deleteTemplate = event.target.closest('[data-fixed-flow-delete-template]');
    if (deleteTemplate) return ffDeleteTemplate(deleteTemplate.dataset.fixedFlowDeleteTemplate);
  }

  function ffDurationUnknown(task) {
    return task.estimatedDurationUnknown === true || task.estimatedHours == null || Number(task.estimatedHours) <= 0;
  }

  function ffDefaultDetail(step, defaults = {}, existing = null) {
    const source = existing || {};
    return {
      uid: step.uid,
      project: String(source.department || defaults.project || referenceValues('projects')[0] || DEPTS[0] || ''),
      brand: String(source.subItem || defaults.brand || referenceValues('brands')[0] || '未分类'),
      platform: String(source.platform || defaults.platform || referenceValues('platforms')[0] || '全平台'),
      orgDepartment: String(source.orgDepartment || defaults.orgDepartment || referenceValues('departments')[0] || ''),
      owner: String(source.owner || defaults.owner || referenceValues('users')[0] || '待分配'),
      title: String(source.title || step.title || '新任务'),
      skeletonTitle: String(step.title || '新任务'),
      workContent: String(source.workContent || ''),
      minutes: Math.max(0, Number(source.estimatedHours ?? 60) || 0),
      durationUnknown: existing ? ffDurationUnknown(source) : false,
      endPending: source.fixedFlowEndPending === true || (existing && !source.end),
      dateMode: source.fixedFlowDateMode || (source.locked ? 'fixed' : 'auto'),
      start: existing ? String(source.start || '') : String(defaults.baseDate || ffToday()),
      end: existing ? String(source.end || '') : String(defaults.baseDate || ffToday()),
      priority: String(source.priority || defaults.priority || '低'),
    };
  }

  function ffMakeDetails(steps, defaults = {}, existingTasks = []) {
    const byStep = new Map(existingTasks.map(task => [String(task.fixedFlowStep || ''), task]));
    return Object.fromEntries(steps.map(step => [
      step.uid,
      ffDefaultDetail(step, defaults, byStep.get(step.key)),
    ]));
  }

  function ffDraftFromTemplate(template, mode = 'flow') {
    const steps = ffNormalizeSteps(template?.steps || FF_DEFAULT_TEMPLATES[0].steps);
    const project = template?.project === '所有项目' ? '' : String(template?.project || '');
    const brand = template?.brand === '所有品牌' ? '' : String(template?.brand || '');
    const platform = template?.platform === '所有平台' ? '' : String(template?.platform || '');
    const draft = {
      mode,
      instanceId: '',
      templateId: String(template?.id || ''),
      name: String(template?.name || (mode === 'template' ? '新骨架' : '新固定流程')),
      project,
      brand,
      platform,
      delegator: referenceValues('users')[0] || '',
      baseDate: ffToday(),
      priority: '低',
      steps,
      details: {},
      stage: mode === 'template' ? 'structure' : 'structure',
    };
    draft.details = ffMakeDetails(steps, draft);
    return draft;
  }

  function ffOpenFlowEditor(instanceId = '', templateId = '') {
    if (taskDirty) {
      say('请先保存工作登记中尚未保存的修改');
      return;
    }
    ffEnsureState();
    const instance = (state.fixedFlows || []).find(flow => flow.id === instanceId);
    const template = (state.fixedFlowTemplates || []).find(item => item.id === templateId) ||
      (state.fixedFlowTemplates || [])[0] || FF_DEFAULT_TEMPLATES[0];
    if (instance) {
      const steps = ffNormalizeSteps(instance.steps);
      ffUi.editor = {
        mode: 'flow',
        instanceId: instance.id,
        templateId: String(instance.templateId || ''),
        name: String(instance.name || '未命名固定流程'),
        project: String(instance.project || ''),
        brand: String(instance.brand || ''),
        platform: String(instance.platform || ''),
        delegator: String(instance.delegator || ''),
        baseDate: String(instance.baseDate || instance.start || ffToday()),
        priority: String(instance.priority || '低'),
        steps,
        details: ffMakeDetails(steps, instance, ffTasksForFlow(instance)),
        stage: 'structure',
      };
    } else {
      ffUi.editor = ffDraftFromTemplate(template, 'flow');
      if (!templateId) ffUi.editor.templateId = '';
    }
    ffRenderEditor();
    ffShowEditorDialog();
  }

  function ffOpenTemplateEditor(templateId = '') {
    ffEnsureState();
    const template = (state.fixedFlowTemplates || []).find(item => item.id === templateId);
    ffUi.editor = template
      ? { ...ffDraftFromTemplate(template, 'template'), templateId: template.id, name: template.name }
      : ffDraftFromTemplate({ name: '新骨架', steps: FF_DEFAULT_TEMPLATES[0].steps }, 'template');
    ffRenderEditor();
    ffShowEditorDialog();
  }

  function ffRenderEditor() {
    const draft = ffUi.editor;
    if (!draft) return;
    const title = document.querySelector('#fixedFlowDialogTitle');
    const note = document.querySelector('#fixedFlowDialogNote');
    if (title) title.textContent = draft.mode === 'template'
      ? (draft.templateId ? '修改骨架' : '新建骨架')
      : (draft.instanceId ? '更改固定流程' : '新建固定流程');
    if (note) note.textContent = draft.mode === 'template'
      ? '只保存任务顺序、横向分支和汇合关系'
      : (draft.stage === 'structure' ? '可直接输入骨架，也可调用已有骨架' : '每条任务独立填写，与工作登记字段一致');
    if (draft.stage === 'tasks') ffRenderTaskEditor();
    else ffRenderStructureEditor();
  }

  function ffBasicFieldsMarkup(draft) {
    if (draft.mode === 'template') {
      return '<div class="fixed-flow-basic-grid">' +
        '<div class="field"><label>骨架名称</label><input data-ff-draft="name" value="' + ffEsc(draft.name) + '"></div>' +
        '<div class="field"><label>适用项目</label><select data-ff-draft="project"><option value="">所有项目</option>' + ffReferenceOptions('projects', draft.project) + '</select></div>' +
        '<div class="field"><label>适用品牌</label><select data-ff-draft="brand"><option value="">所有品牌</option>' + ffReferenceOptions('brands', draft.brand) + '</select></div>' +
        '<div class="field"><label>适用平台</label><select data-ff-draft="platform"><option value="">所有平台</option>' + ffReferenceOptions('platforms', draft.platform) + '</select></div>' +
      '</div>';
    }
    return '<div class="fixed-flow-basic-grid">' +
      '<div class="field"><label>流程名称</label><input data-ff-draft="name" value="' + ffEsc(draft.name) + '"></div>' +
      '<div class="field"><label>默认项目</label><select data-ff-draft="project">' + ffReferenceOptions('projects', draft.project) + '</select></div>' +
      '<div class="field"><label>默认品牌</label><select data-ff-draft="brand">' + ffReferenceOptions('brands', draft.brand) + '</select></div>' +
      '<div class="field"><label>默认平台</label><select data-ff-draft="platform">' + ffReferenceOptions('platforms', draft.platform) + '</select></div>' +
      '<div class="field"><label>委派人</label><select data-ff-draft="delegator">' + ffReferenceOptions('users', draft.delegator) + '</select></div>' +
      '<div class="field"><label>流程基准日期</label><input type="date" data-ff-draft="baseDate" value="' + ffEsc(draft.baseDate) + '"></div>' +
      '<div class="field"><label>优先级</label><select data-ff-draft="priority">' + ['高','中','低'].map(value => '<option' + (draft.priority === value ? ' selected' : '') + '>' + value + '</option>').join('') + '</select></div>' +
    '</div>';
  }

  // Presentation-only lane allocation. Never reorder or rewrite the saved graph.
  function ffBranchLaneLayout(steps) {
    const list = ffNormalizeSteps(steps);
    const byUid = new Map(list.map(step => [step.uid, step]));
    const byKey = new Map(list.map(step => [step.key, step]));
    const parents = new Map(list.map(step => {
      const explicit = byUid.has(step.branchParentUid) && step.branchParentUid !== step.uid ? step.branchParentUid : '';
      const predecessor = step.dependsOn.length === 1 ? byKey.get(step.dependsOn[0]) : null;
      const inferred = predecessor && step.key.startsWith(predecessor.key + '-') ? predecessor.uid : '';
      return [step.uid, explicit || inferred];
    }));
    const children = new Map();
    list.forEach(step => {
      const parent = parents.get(step.uid);
      if (!parent) return;
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(step);
    });
    const grouped = rows => {
      const rowIds = new Set(rows.map(step => step.uid));
      return ffStages(rows.map(step => ({
        ...step,
        dependsOn: [...new Set(step.dependsOn.map(key => {
          let predecessor = byKey.get(key);
          const seen = new Set();
          while (predecessor && !rowIds.has(predecessor.uid) && !seen.has(predecessor.uid)) {
            seen.add(predecessor.uid);
            predecessor = byUid.get(parents.get(predecessor.uid));
          }
          return predecessor && predecessor.uid !== step.uid ? predecessor.key : '';
        }).filter(Boolean))],
      })));
    };
    const widths = new Map();
    const measuring = new Set();
    const width = step => {
      if (widths.has(step.uid)) return widths.get(step.uid);
      if (measuring.has(step.uid)) return 1;
      measuring.add(step.uid);
      const groups = grouped(children.get(step.uid) || []);
      const value = Math.max(1, ...groups.map(group => group.reduce((sum, child) => sum + width(child), 0)));
      measuring.delete(step.uid);
      widths.set(step.uid, value);
      return value;
    };
    const roots = list.filter(step => !parents.get(step.uid));
    const rootGroups = grouped(roots);
    const columns = Math.max(1, ...rootGroups.map(group => group.reduce((sum, step) => sum + width(step), 0)));
    const positions = new Map();
    const placeGroups = (groups, column, span) => {
      groups.forEach(group => {
        let cursor = column + Math.floor((span - group.reduce((sum, step) => sum + width(step), 0)) / 2);
        group.forEach(step => {
          if (positions.has(step.uid)) return;
          const position = group.length === 1 ? { column, span } : { column: cursor, span: width(step) };
          positions.set(step.uid, position);
          cursor += width(step);
          placeGroups(grouped(children.get(step.uid) || []), position.column, position.span);
        });
      });
    };
    placeGroups(rootGroups, 1, columns);
    return {
      columns,
      stages: ffStages(list).map(stage => stage.map(step => ({ step, ...(positions.get(step.uid) || { column: 1, span: columns }) }))),
    };
  }

  function ffStructureMarkup(steps) {
    const layout = ffBranchLaneLayout(steps);
    return '<div class="fixed-flow-structure">' + layout.stages.map(stage =>
      '<div class="fixed-flow-stage fixed-flow-lane-stage' + (stage.length > 1 ? ' branch' : '') + '" style="grid-template-columns:repeat(' + layout.columns + ',minmax(280px,1fr));min-width:' + (layout.columns * 280 + (layout.columns - 1) * 10) + 'px">' +
        stage.map(({ step, column, span }) => '<div class="fixed-flow-node" data-ff-step="' + ffEsc(step.uid) + '" style="grid-column:' + column + ' / span ' + span + '">' +
          '<div class="fixed-flow-node-head">' + ffStepTag(step.key, 'fixed-flow-node-number') + '<small>' + (stage.length > 1 ? '并行分支' : (step.dependsOn.length > 1 ? '汇合任务' : '流程任务')) + '</small></div>' +
          '<input data-ff-step-title="' + ffEsc(step.uid) + '" value="' + ffEsc(step.title) + '" aria-label="任务名称">' +
          '<small>前置：' + ffEsc(step.dependsOn.join('、') || '流程开始') + '</small>' +
          '<div class="fixed-flow-node-actions">' +
            '<button type="button" data-fixed-flow-insert-before="' + ffEsc(step.uid) + '">前面插入</button>' +
            '<button type="button" data-fixed-flow-add-branch="' + ffEsc(step.uid) + '">＋ 同级分支</button>' +
            '<button type="button" data-fixed-flow-split="' + ffEsc(step.uid) + '">＋ 独立下级分支</button>' +
            '<button type="button" data-fixed-flow-after="' + ffEsc(step.uid) + '">＋ 本分支下一步</button>' +
            (stage.length > 1 ? '<button type="button" data-fixed-flow-move="' + ffEsc(step.uid) + '" data-direction="-1">←</button><button type="button" data-fixed-flow-move="' + ffEsc(step.uid) + '" data-direction="1">→</button>' : '') +
            (steps.length > 1 ? '<button type="button" data-fixed-flow-delete-step="' + ffEsc(step.uid) + '">删除</button>' : '') +
          '</div></div>').join('') +
      '</div>').join('') +
      '<div class="fixed-flow-editor-bottom"><span>每条分支可独立增加下级或下一步；底部按钮将所有末端汇合。</span><button class="btn" type="button" data-fixed-flow-append>＋ 汇合并增加下一步</button></div>' +
    '</div>';
  }

  function ffRenderStructureEditor() {
    const draft = ffUi.editor;
    const body = document.querySelector('#fixedFlowEditorBody');
    const foot = document.querySelector('#fixedFlowEditorFoot');
    const templatePicker = draft.mode === 'flow'
      ? '<div class="fixed-flow-toolbar"><strong>直接编辑当前骨架</strong><select data-ff-template-picker><option value="">调用已有骨架…</option>' +
        (state.fixedFlowTemplates || []).map(template => '<option value="' + ffEsc(template.id) + '"' + (draft.templateId === template.id ? ' selected' : '') + '>' + ffEsc(template.name) + '</option>').join('') +
        '</select><button class="btn" type="button" data-fixed-flow-clear>清空重建</button></div>'
      : '';
    body.innerHTML = templatePicker + ffBasicFieldsMarkup(draft) + ffStructureMarkup(draft.steps);
    requestAnimationFrame(ffDrawStructureEdges);
    foot.innerHTML = '<button class="btn" type="button" data-fixed-flow-close>取消</button>' +
      (draft.mode === 'flow'
        ? '<button class="btn" type="button" data-fixed-flow-save-template>保存为骨架模板</button><button class="btn primary" type="button" data-fixed-flow-next>下一步：填写每条任务</button>'
        : '<button class="btn primary" type="button" data-fixed-flow-save-template>保存骨架</button>');
  }

  function ffDrawStructureEdges() {
    const host = document.querySelector('#fixedFlowEditorBody .fixed-flow-structure');
    if (!host || !ffUi.editor || ffUi.editor.stage !== 'structure') return;
    host.querySelector('.fixed-flow-edges')?.remove();
    const rect = host.getBoundingClientRect();
    const byKey = new Map(ffUi.editor.steps.map(step => [step.key, step]));
    const nodes = new Map([...host.querySelectorAll('[data-ff-step]')].map(node => [node.dataset.ffStep, node]));
    const paths = [];
    ffUi.editor.steps.forEach(step => {
      const target = nodes.get(step.uid)?.getBoundingClientRect();
      if (!target) return;
      step.dependsOn.forEach(key => {
        const source = nodes.get(byKey.get(key)?.uid)?.getBoundingClientRect();
        if (!source) return;
        const x1 = source.left + source.width / 2 - rect.left + host.scrollLeft, y1 = source.bottom - rect.top + host.scrollTop;
        const x2 = target.left + target.width / 2 - rect.left + host.scrollLeft, y2 = target.top - rect.top + host.scrollTop;
        const middle = y1 + (y2 - y1) / 2;
        paths.push('<path data-ff-edge-from="' + ffEsc(key) + '" data-ff-edge-to="' + ffEsc(step.key) + '" d="M' + x1 + ',' + y1 + ' V' + middle + ' H' + x2 + ' V' + y2 + '"/>');
      });
    });
    host.insertAdjacentHTML('afterbegin', '<svg class="fixed-flow-edges" aria-hidden="true" width="' + Math.max(host.clientWidth, host.scrollWidth) + '" height="' + Math.max(host.clientHeight, host.scrollHeight) + '">' + paths.join('') + '</svg>');
  }

  function ffSetStepTitle(step, value) {
    if (step.title === value) return;
    step.title = value;
    const detail = ffUi.editor?.details?.[step.uid];
    if (detail) {
      detail.title = value;
      detail.skeletonTitle = value;
    }
  }

  function ffCollectStructureFields() {
    const draft = ffUi.editor;
    if (!draft || draft.stage !== 'structure') return;
    document.querySelectorAll('#fixedFlowDialog [data-ff-step-title]').forEach(field => {
      const step = draft.steps.find(item => item.uid === field.dataset.ffStepTitle);
      if (step) ffSetStepTitle(step, field.value);
    });
  }

  function ffCollectTaskFields() {
    const draft = ffUi.editor;
    if (!draft || draft.stage !== 'tasks') return;
    document.querySelectorAll('#fixedFlowDialog [data-ff-detail]').forEach(field => {
      const detail = draft.details?.[field.dataset.ffUid];
      if (!detail) return;
      const key = field.dataset.ffDetail;
      detail[key] = field.type === 'checkbox' ? field.checked : key === 'minutes' ? Number(field.value) : field.value;
    });
  }

  function ffSyncDetails() {
    const draft = ffUi.editor;
    if (!draft) return;
    const existing = draft.details || {};
    draft.details = Object.fromEntries(draft.steps.map(step => {
      const old = existing[step.uid];
      return [step.uid, old ? {
        ...old,
        uid: step.uid,
        title: old.skeletonTitle !== undefined && old.skeletonTitle !== step.title ? step.title : old.title || step.title,
        skeletonTitle: step.title,
      } : ffDefaultDetail(step, draft)];
    }));
  }

  function ffTaskField(label, markup, className = '') {
    return '<div class="field ' + className + '"><label>' + label + '</label>' + markup + '</div>';
  }

  function ffRenderTaskEditor() {
    const draft = ffUi.editor;
    ffSyncDetails();
    const body = document.querySelector('#fixedFlowEditorBody');
    const foot = document.querySelector('#fixedFlowEditorFoot');
    body.innerHTML = '<div class="fixed-flow-detail-toolbar"><span>每条任务独立填写；保存后会进入工作登记，并沿用原来的编辑、删除和同步功能。</span><span>' + draft.steps.length + ' 条任务</span></div>' +
      '<div class="fixed-flow-task-forms">' + draft.steps.map((step, index) => {
        const detail = draft.details[step.uid];
        const fixed = detail.dateMode === 'fixed';
        const pending = detail.dateMode === 'pending';
        return '<details class="fixed-flow-task-form"' + (index === 0 ? ' open' : '') + ' data-ff-task-form="' + ffEsc(step.uid) + '">' +
          '<summary>' + ffStepTag(step.key) + '<strong>' + ffEsc(detail.title || step.title) + '</strong><span>' + ffEsc(detail.orgDepartment || '待选部门') + '</span><span>' + ffEsc(detail.owner || '待分配') + '</span><span>⌄</span></summary>' +
          '<div class="fixed-flow-task-form-body">' +
            ffTaskField('项目', '<select data-ff-detail="project" data-ff-uid="' + ffEsc(step.uid) + '">' + ffReferenceOptions('projects', detail.project) + '</select>') +
            ffTaskField('品牌', '<select data-ff-detail="brand" data-ff-uid="' + ffEsc(step.uid) + '">' + ffReferenceOptions('brands', detail.brand) + '</select>') +
            ffTaskField('平台', '<select data-ff-detail="platform" data-ff-uid="' + ffEsc(step.uid) + '">' + ffReferenceOptions('platforms', detail.platform) + '</select>') +
            ffTaskField('部门', '<select data-ff-detail="orgDepartment" data-ff-uid="' + ffEsc(step.uid) + '">' + ffReferenceOptions('departments', detail.orgDepartment) + '</select>') +
            ffTaskField('负责人', '<select data-ff-detail="owner" data-ff-uid="' + ffEsc(step.uid) + '">' + ffReferenceOptions('users', detail.owner) + '</select>') +
            ffTaskField('优先级', '<select data-ff-detail="priority" data-ff-uid="' + ffEsc(step.uid) + '">' + ['高','中','低'].map(value => '<option' + (detail.priority === value ? ' selected' : '') + '>' + value + '</option>').join('') + '</select>') +
            ffTaskField('预计时间（分钟）', '<input type="number" min="0.001" step="any" data-ff-detail="minutes" data-ff-uid="' + ffEsc(step.uid) + '" value="' + (detail.durationUnknown ? '' : detail.minutes) + '"' + (detail.durationUnknown ? ' disabled placeholder="时长不确定"' : '') + '><label><input style="width:auto" type="checkbox" data-ff-detail="durationUnknown" data-ff-uid="' + ffEsc(step.uid) + '"' + (detail.durationUnknown ? ' checked' : '') + '> 时长不确定</label>') +
            ffTaskField('日期方式', '<select data-ff-detail="dateMode" data-ff-uid="' + ffEsc(step.uid) + '"><option value="auto"' + (!fixed && !pending ? ' selected' : '') + '>自动流转</option><option value="fixed"' + (fixed ? ' selected' : '') + '>填写固定日期</option><option value="pending"' + (pending ? ' selected' : '') + '>日期待定</option></select>') +
            ffTaskField('任务名称', '<input data-ff-detail="title" data-ff-uid="' + ffEsc(step.uid) + '" value="' + ffEsc(detail.title) + '">', 'span2') +
            ffTaskField('工作内容', '<textarea rows="2" data-ff-detail="workContent" data-ff-uid="' + ffEsc(step.uid) + '">' + ffEsc(detail.workContent) + '</textarea>', 'span2') +
            ffTaskField('开始日期', '<input type="date" data-ff-detail="start" data-ff-uid="' + ffEsc(step.uid) + '" value="' + ffEsc(detail.start) + '"' + (fixed || pending ? '' : ' disabled') + '>') +
            ffTaskField('结束日期', '<input type="date" data-ff-detail="end" data-ff-uid="' + ffEsc(step.uid) + '" value="' + ffEsc(detail.end) + '"' + (fixed && !detail.endPending ? '' : ' disabled') + '>' + (fixed ? '<label><input style="width:auto" type="checkbox" data-ff-detail="endPending" data-ff-uid="' + ffEsc(step.uid) + '"' + (detail.endPending ? ' checked' : '') + '> 结束日期待定</label>' : '')) +
            '<div class="fixed-flow-date-note span2">' + (pending ? '开始日期可留空，结束日期待定；依赖关系保留，不强行推算后续日期。' : fixed ? '本任务使用指定日期，可单独选择结束日期待定。' : '按前置任务的已知结束日期估算；时长或前置日期不确定时，后续日期保持待定。') + '</div>' +
          '</div></details>';
      }).join('') + '</div>';
    foot.innerHTML = '<button class="btn" type="button" data-fixed-flow-prev>上一步：修改骨架</button><button class="btn" type="button" data-fixed-flow-close>取消</button><button class="btn primary" type="button" data-fixed-flow-save>保存并生成流程任务</button>';
  }

  function ffApplyTemplate(templateId) {
    const draft = ffUi.editor;
    const template = (state.fixedFlowTemplates || []).find(item => item.id === templateId);
    if (!draft || !template) return;
    const oldTasks = draft.instanceId
      ? ffTasksForFlow((state.fixedFlows || []).find(flow => flow.id === draft.instanceId) || { taskIds: [] })
      : [];
    draft.templateId = template.id;
    draft.name = template.name;
    draft.project = template.project === '所有项目' ? draft.project : template.project;
    draft.brand = template.brand === '所有品牌' ? draft.brand : template.brand;
    draft.platform = template.platform === '所有平台' ? draft.platform : template.platform;
    draft.steps = ffNormalizeSteps(ffClone(template.steps));
    draft.details = ffMakeDetails(draft.steps, draft, oldTasks);
    ffRenderEditor();
  }

  function ffRebuildSteps(mutator) {
    const draft = ffUi.editor;
    if (!draft) return;
    ffCollectStructureFields();
    const detailsByUid = draft.details || {};
    const next = mutator(ffClone(draft.steps));
    draft.steps = ffRelabelSteps(next);
    draft.details = detailsByUid;
    ffSyncDetails();
    ffRenderStructureEditor();
  }

  function ffEditorInput(event) {
    const draft = ffUi.editor;
    if (!draft) return;
    const field = event.target.closest('[data-ff-draft]');
    if (field) {
      draft[field.dataset.ffDraft] = field.value;
      return;
    }
    const detailField = event.target.closest('[data-ff-detail]');
    if (detailField) {
      const detail = draft.details?.[detailField.dataset.ffUid];
      if (!detail) return;
      detail[detailField.dataset.ffDetail] = detailField.type === 'checkbox' ? detailField.checked
        : detailField.dataset.ffDetail === 'minutes' ? Number(detailField.value) : detailField.value;
      if (['dateMode', 'durationUnknown', 'endPending'].includes(detailField.dataset.ffDetail)) {
        ffCollectTaskFields();
        if (!detail.durationUnknown && (!Number.isFinite(detail.minutes) || detail.minutes <= 0)) detail.minutes = 60;
        if (detail.dateMode === 'pending' || detail.endPending) detail.end = '';
        ffRenderTaskEditor();
      }
      return;
    }
    const titleField = event.target.closest('[data-ff-step-title]');
    if (titleField) {
      const step = draft.steps.find(item => item.uid === titleField.dataset.ffStepTitle);
      if (step) ffSetStepTitle(step, titleField.value);
      return;
    }
    const picker = event.target.closest('[data-ff-template-picker]');
    if (picker?.value) ffApplyTemplate(picker.value);
  }

  function ffEditorClick(event) {
    const draft = ffUi.editor;
    const close = event.target.closest('[data-fixed-flow-close]');
    if (close) {
      document.querySelector('#fixedFlowDialog')?.close();
      ffUi.editor = null;
      return;
    }
    if (!draft) return;
    const insert = event.target.closest('[data-fixed-flow-insert-before]');
    if (insert) return ffRebuildSteps(steps => {
      const current = steps.find(step => step.uid === insert.dataset.fixedFlowInsertBefore);
      if (!current) return steps;
      const fresh = { uid: ffUid('step'), key: ffUid('key'), title: '新任务', dependsOn: [...current.dependsOn], branchParentUid: current.branchParentUid || '' };
      current.dependsOn = [fresh.key];
      steps.splice(steps.indexOf(current), 0, fresh);
      return steps;
    });
    const branch = event.target.closest('[data-fixed-flow-add-branch]');
    if (branch) return ffRebuildSteps(steps => {
      const current = steps.find(step => step.uid === branch.dataset.fixedFlowAddBranch);
      if (!current) return steps;
      const fresh = { uid: ffUid('step'), key: ffUid('key'), title: '新横向分支', dependsOn: [...current.dependsOn], branchParentUid: current.branchParentUid || '' };
      steps.forEach(step => {
        if (step.uid !== current.uid && step.dependsOn.includes(current.key)) step.dependsOn.push(fresh.key);
      });
      steps.splice(steps.indexOf(current) + 1, 0, fresh);
      return steps;
    });
    const split = event.target.closest('[data-fixed-flow-split]');
    if (split) return ffRebuildSteps(steps => {
      const current = steps.find(step => step.uid === split.dataset.fixedFlowSplit);
      if (!current) return steps;
      if (steps.some(step => step.branchParentUid === current.uid)) {
        say('该任务已有下级，请在下级任务上增加同级分支或继续细分');
        return steps;
      }
      const children = [1, 2].map(index => ({
        uid: ffUid('step'), key: ffUid('key'), title: '下级分支 ' + index,
        dependsOn: [current.key], branchParentUid: current.uid,
      }));
      steps.forEach(step => {
        if (step.dependsOn.includes(current.key)) {
          step.dependsOn = step.dependsOn.flatMap(key => key === current.key ? children.map(child => child.key) : [key]);
        }
      });
      steps.splice(steps.indexOf(current) + 1, 0, ...children);
      return steps;
    });
    const after = event.target.closest('[data-fixed-flow-after]');
    if (after) return ffRebuildSteps(steps => {
      const current = steps.find(step => step.uid === after.dataset.fixedFlowAfter);
      if (!current) return steps;
      const fresh = { uid: ffUid('step'), key: ffUid('key'), title: '本分支下一步', dependsOn: [current.key], branchParentUid: current.uid };
      steps.forEach(step => {
        if (step.dependsOn.includes(current.key)) step.dependsOn = step.dependsOn.map(key => key === current.key ? fresh.key : key);
      });
      steps.splice(steps.indexOf(current) + 1, 0, fresh);
      return steps;
    });
    const move = event.target.closest('[data-fixed-flow-move]');
    if (move) return ffRebuildSteps(steps => {
      const uid = move.dataset.fixedFlowMove;
      const current = steps.find(step => step.uid === uid);
      if (!current) return steps;
      const peers = steps.filter(step => current.branchParentUid
        ? step.branchParentUid === current.branchParentUid
        : !step.branchParentUid && JSON.stringify(step.dependsOn) === JSON.stringify(current.dependsOn));
      const peerIndex = peers.findIndex(step => step.uid === uid);
      const target = peers[peerIndex + Number(move.dataset.direction)];
      if (!target) return steps;
      const a = steps.findIndex(step => step.uid === uid);
      const b = steps.findIndex(step => step.uid === target.uid);
      [steps[a], steps[b]] = [steps[b], steps[a]];
      return steps;
    });
    const remove = event.target.closest('[data-fixed-flow-delete-step]');
    if (remove) return ffRebuildSteps(steps => {
      const current = steps.find(step => step.uid === remove.dataset.fixedFlowDeleteStep);
      if (!current || steps.length <= 1) return steps;
      steps.forEach(step => {
        if (step.branchParentUid === current.uid) step.branchParentUid = current.branchParentUid || '';
        if (!step.dependsOn.includes(current.key)) return;
        step.dependsOn = [...new Set(step.dependsOn.flatMap(key => key === current.key ? current.dependsOn : [key]))];
      });
      return steps.filter(step => step.uid !== current.uid);
    });
    if (event.target.closest('[data-fixed-flow-append]')) return ffRebuildSteps(steps => {
      const used = new Set(steps.flatMap(step => step.dependsOn));
      const terminal = steps.filter(step => !used.has(step.key)).map(step => step.key);
      steps.push({ uid: ffUid('step'), key: ffUid('key'), title: '新任务', dependsOn: terminal });
      return steps;
    });
    if (event.target.closest('[data-fixed-flow-clear]')) {
      draft.templateId = '';
      draft.steps = ffNormalizeSteps([{ uid: ffUid('step'), key: '1', title: '新任务', dependsOn: [] }]);
      draft.details = ffMakeDetails(draft.steps, draft);
      return ffRenderStructureEditor();
    }
    if (event.target.closest('[data-fixed-flow-prev]')) {
      ffCollectTaskFields();
      draft.stage = 'structure';
      return ffRenderEditor();
    }
    if (event.target.closest('[data-fixed-flow-next]')) {
      ffCollectStructureFields();
      if (!draft.name.trim()) return say('请填写流程名称');
      if (!draft.steps.length || draft.steps.some(step => !step.title.trim())) return say('请填写每一步任务名称');
      ffSyncDetails();
      draft.stage = 'tasks';
      return ffRenderEditor();
    }
    if (event.target.closest('[data-fixed-flow-save-template]')) return ffSaveTemplate();
    if (event.target.closest('[data-fixed-flow-save]')) return ffSaveFlow();
  }

  function ffNextTaskId(project, reserved) {
    const department = String(project || referenceValues('projects')[0] || DEPTS[0] || '运营').trim();
    ensureDepartmentMeta(department);
    if (!DEPTS.includes(department)) DEPTS.push(department);
    const used = new Set([...(state.tasks || []).map(task => String(task.id)), ...reserved]);
    let id = ffUid('fft');
    while (used.has(id)) id = ffUid('fft');
    reserved.add(id);
    return id;
  }

  function ffValidateFlowDraft(draft) {
    if (!draft.name.trim()) return '请填写流程名称';
    if (!draft.steps.length) return '请至少保留一条任务';
    for (const step of draft.steps) {
      const detail = draft.details[step.uid];
      if (!detail?.project || !detail?.brand || !detail?.platform || !detail?.owner || !detail?.title.trim()) {
        return '请补充任务 ' + step.key + ' 的项目、品牌、平台、负责人和任务名称';
      }
      if (!detail.durationUnknown && (!Number.isFinite(Number(detail.minutes)) || Number(detail.minutes) <= 0)) {
        return '任务 ' + step.key + ' 请填写大于 0 的分钟数，或选择时长不确定';
      }
      if (detail.dateMode === 'fixed' && (!detail.start || (!detail.endPending && (!detail.end || detail.end < detail.start)))) {
        return '请检查任务 ' + step.key + ' 的固定日期';
      }
    }
    return '';
  }

  function ffBuildFlowTasks(draft, flowId) {
    const oldFlow = (state.fixedFlows || []).find(flow => flow.id === draft.instanceId);
    const oldTasks = oldFlow ? ffTasksForFlow(oldFlow) : [];
    const byUid = new Map(oldTasks.map(task => [String(task.fixedFlowStepUid || ''), task]));
    const byStep = new Map(oldTasks.map(task => [String(task.fixedFlowStep || ''), task]));
    const reserved = new Set();
    const idByUid = new Map();
    draft.steps.forEach(step => {
      const existing = byUid.get(step.uid);
      idByUid.set(step.uid, existing?.id || ffNextTaskId(draft.details[step.uid].project, reserved));
    });
    const stepByKey = new Map(draft.steps.map(step => [step.key, step]));
    const resultByKey = new Map();
    ffStages(draft.steps).forEach(stage => stage.forEach(step => {
      const detail = draft.details[step.uid];
      const existing = byUid.get(step.uid);
      const predecessors = step.dependsOn.map(key => resultByKey.get(key)).filter(Boolean);
      let start = detail.start || draft.baseDate || ffToday();
      let end = detail.end || start;
      if (detail.dateMode === 'pending') {
        start = detail.start || '';
        end = '';
      } else if (detail.dateMode === 'fixed') {
        end = detail.endPending ? '' : end;
      } else {
        start = predecessors.some(task => !task.end) ? '' : predecessors.length
          ? add(predecessors.map(task => task.end).sort().at(-1), 1)
          : (draft.baseDate || ffToday());
        end = !start || detail.durationUnknown ? '' : add(start, Math.max(1, Math.ceil(Number(detail.minutes) / 480)) - 1);
      }
      const dependencies = step.dependsOn.map(key => stepByKey.get(key)).filter(Boolean).map(predecessor => ({
        taskId: idByUid.get(predecessor.uid),
        relation: 'FS',
        gap: 0,
      }));
      const task = {
        ...(existing || {}),
        id: idByUid.get(step.uid),
        department: detail.project,
        subItem: detail.brand,
        sortOrder: existing?.sortOrder || nextTaskOrder(detail.project, detail.brand),
        platform: detail.platform,
        title: detail.title.trim(),
        taskGroup: draft.name.trim(),
        workContent: detail.workContent.trim(),
        orgDepartment: detail.orgDepartment,
        owner: detail.owner,
        owners: String(detail.owner || '').split(/[、,，;；|/]+/).map(name => name.trim()).filter(Boolean),
        fixedFlowDelegator: draft.delegator || '',
        estimatedHours: detail.durationUnknown ? null : Number(detail.minutes),
        estimatedDurationUnknown: detail.durationUnknown === true,
        status: existing?.status || '未开始',
        start,
        end,
        progress: Math.min(100, Math.max(0, Number(existing?.progress) || 0)),
        priority: detail.priority || draft.priority || '低',
        locked: detail.dateMode === 'fixed',
        notes: existing?.notes || '',
        dependencies,
        fixedFlowId: flowId,
        fixedFlowName: draft.name.trim(),
        fixedFlowStep: step.key,
        fixedFlowStepUid: step.uid,
        fixedFlowBranchParentUid: step.branchParentUid || '',
        fixedFlowTemplateId: draft.templateId || '',
        fixedFlowDateMode: detail.dateMode,
        fixedFlowEndPending: detail.dateMode === 'pending' || detail.endPending === true,
      };
      resultByKey.set(step.key, task);
    }));
    return draft.steps.map(step => resultByKey.get(step.key)).filter(Boolean);
  }

  function ffSaveFlow() {
    const draft = ffUi.editor;
    if (!draft || draft.mode !== 'flow') return;
    if (ffUi.pendingFlowSave) return say('正在保存，请稍候…');
    ffCollectTaskFields();
    ffSyncDetails();
    const error = ffValidateFlowDraft(draft);
    if (error) return say(error);
    const flowId = draft.instanceId || ffUid('flow');
    const oldFlow = (state.fixedFlows || []).find(flow => flow.id === flowId);
    const oldIds = new Set(oldFlow ? ffTasksForFlow(oldFlow, state.tasks).map(task => task.id) : []);
    const built = ffBuildFlowTasks(draft, flowId);
    const builtIds = new Set(built.map(task => task.id));
    const removedIds = new Set([...oldIds].filter(id => !builtIds.has(id)));
    const untouched = (state.tasks || []).filter(task => !oldIds.has(task.id)).map(task => ({
      ...task,
      dependencies: (task.dependencies || []).filter(dependency => !removedIds.has(dependency.taskId)),
    }));
    const starts = built.map(task => task.start).filter(Boolean).sort();
    const ends = built.map(task => task.end).filter(Boolean).sort();
    const instance = {
      ...(oldFlow || {}),
      id: flowId,
      name: draft.name.trim(),
      templateId: draft.templateId || '',
      taskIds: built.map(task => task.id),
      steps: ffClone(draft.steps),
      project: draft.project || built[0]?.department || '',
      brand: draft.brand || built[0]?.subItem || '',
      platform: draft.platform || built[0]?.platform || '',
      delegator: draft.delegator || '',
      owner: [...new Set(built.map(task => task.owner).filter(Boolean))].join('、'),
      baseDate: draft.baseDate,
      start: built.some(task => !task.start) ? '' : (starts[0] || ''),
      end: built.some(task => !task.end) ? '' : (ends.at(-1) || ''),
      batch: oldFlow?.batch || ffToday().replaceAll('-', '') + '-' + String((state.fixedFlows || []).length + 1).padStart(2, '0'),
      priority: draft.priority || '低',
      createdAt: oldFlow?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.fixedFlows = oldFlow
      ? state.fixedFlows.map(flow => flow.id === flowId ? instance : flow)
      : [...state.fixedFlows, instance];
    // 保留草稿和本次实例 ID，失败重试不生成重复流程。
    draft.instanceId = flowId;
    ffUi.pendingFlowSave = { flowId };
    commit([...untouched, ...built], (oldFlow ? '修改' : '创建') + '固定流程「' + instance.name + '」');
    persist(true);
    say('正在保存固定流程并同步工作登记…');
  }

  function ffSaveTemplate() {
    const draft = ffUi.editor;
    if (!draft) return;
    ffCollectStructureFields();
    if (!draft.name.trim() || !draft.steps.length || draft.steps.some(step => !step.title.trim())) {
      return say('请填写骨架名称和每一步任务名称');
    }
    const existing = draft.mode === 'template'
      ? (state.fixedFlowTemplates || []).find(template => template.id === draft.templateId)
      : null;
    const template = {
      id: existing?.id || ffUid('fftpl'),
      name: draft.name.trim(),
      project: draft.project || '所有项目',
      brand: draft.brand || '所有品牌',
      platform: draft.platform || '所有平台',
      steps: ffClone(draft.steps),
      updatedAt: new Date().toISOString(),
    };
    state.fixedFlowTemplates = existing
      ? state.fixedFlowTemplates.map(item => item.id === existing.id ? template : item)
      : [...state.fixedFlowTemplates, template];
    state.fixedFlowTemplatesInitialized = true;
    persist(true, 'workspace');
    if (draft.mode === 'template') {
      document.querySelector('#fixedFlowDialog')?.close();
      ffUi.editor = null;
      ffRenderTemplateLibrary();
      say('骨架已保存');
    } else {
      draft.templateId = template.id;
      say('已另存为骨架模板，可继续生成当前固定流程');
      ffRenderStructureEditor();
    }
  }

  function ffDeleteTemplate(templateId) {
    const template = (state.fixedFlowTemplates || []).find(item => item.id === templateId);
    if (!template || !confirm('确认删除骨架「' + template.name + '」？已生成的固定流程不会受影响。')) return;
    state.fixedFlowTemplates = state.fixedFlowTemplates.filter(item => item.id !== templateId);
    state.fixedFlowTemplatesInitialized = true;
    persist(true, 'workspace');
    ffRenderTemplateLibrary();
    say('骨架已删除，已有固定流程未改变');
  }

  function ffDeleteFlow(flowId) {
    const flow = (state.fixedFlows || []).find(item => item.id === flowId);
    if (!flow) return;
    const ids = new Set(ffTasksForFlow(flow, state.tasks).map(task => task.id));
    if (!confirm('确认删除固定流程「' + flow.name + '」及其 ' + ids.size + ' 条任务？')) return;
    state.fixedFlows = state.fixedFlows.filter(item => item.id !== flowId);
    const remaining = (state.tasks || []).filter(task => !ids.has(task.id)).map(task => ({
      ...task,
      dependencies: (task.dependencies || []).filter(dependency => !ids.has(dependency.taskId)),
    }));
    ffUi.expandedFlowId = '';
    ffUi.expandedWorkFlows.delete(flowId);
    commit(remaining, '删除固定流程「' + flow.name + '」');
    if (ffUi.view === 'flows') ffRenderFlowList();
    say('固定流程及关联任务已删除');
  }

  function ffDeleteSingleTask(taskId) {
    const task = (state.tasks || []).find(item => item.id === taskId && item.fixedFlowId);
    if (!task || !confirm('确认删除任务「' + task.title + '」？相关依赖会一并解除。')) return;
    const flow = (state.fixedFlows || []).find(item => item.id === task.fixedFlowId);
    if (flow) {
      const removedStep = flow.steps.find(step => step.key === task.fixedFlowStep);
      flow.taskIds = flow.taskIds.filter(id => id !== taskId);
      if (removedStep) {
        flow.steps.forEach(step => {
          if (step.branchParentUid === removedStep.uid) step.branchParentUid = removedStep.branchParentUid || '';
          if (step.dependsOn.includes(removedStep.key)) {
            step.dependsOn = [...new Set(step.dependsOn.flatMap(key => key === removedStep.key ? removedStep.dependsOn : [key]))];
          }
        });
        flow.steps = flow.steps.filter(step => step.key !== removedStep.key);
      }
      flow.updatedAt = new Date().toISOString();
    }
    const remaining = (state.tasks || []).filter(item => item.id !== taskId).map(item => ({
      ...item,
      dependencies: (item.dependencies || []).flatMap(dependency => dependency.taskId === taskId ? (task.dependencies || []).map(predecessor => ({ ...predecessor })) : [dependency]),
    }));
    commit(remaining, '删除固定流程任务「' + task.title + '」');
  }

  function ffOpenExistingTask(taskId) {
    const task = (state.tasks || []).find(item => item.id === taskId && item.fixedFlowId);
    if (!task) return say('任务已不存在，请刷新后重试');
    openTask(task.id, task.department, document.querySelector('#fixedFlowWorkspace'));
    // The original editor's workspace groups are not the business project taxonomy.
    // Restore the actual project after it fills/clamps its legacy department select.
    const project = String(task.department || (state.fixedFlows || []).find(flow => flow.id === task.fixedFlowId)?.project || '').trim();
    const select = document.querySelector('#tDept');
    if (select && typeof draft !== 'undefined' && draft) {
      select.innerHTML = ffReferenceOptions('projects', project, '请选择项目');
      select.value = project;
      draft.department = project;
      if (project) ensureDepartmentMeta(project);
    }
  }

  function ffWorkSummaryMarkup(flow) {
    const summary = ffFlowSummary(flow);
    const expanded = ffUi.expandedWorkFlows.has(flow.id);
    return '<div class="fixed-flow-summary-main">' +
      '<button class="fixed-flow-tag" type="button" data-fixed-work-toggle="' + ffEsc(flow.id) + '" title="展开流程任务">固定流程</button>' +
      '<div class="fixed-flow-summary-info"><strong>' + ffEsc(flow.name) + '</strong><small>批次 ' + ffEsc(flow.batch || '-') + ' · ' + summary.completed + '/' + summary.tasks.length + ' 已完成</small></div>' +
      '<div class="fixed-flow-summary-meta"><span>' + ffEsc(summary.project) + '</span><span>' + ffEsc(summary.brand) + '</span><span>' + ffEsc(summary.platform) + '</span><span>' + ffEsc(summary.owner) + '</span><span>' + ffEsc(summary.start) + '—' + ffEsc(summary.end) + '</span><span>' + (summary.durationUnknown ? '时长不确定' : summary.minutes + '分钟') + '</span><span>' + summary.status.progress + '%</span><span class="fixed-flow-state ' + summary.status.className + '">' + summary.status.label + '</span></div>' +
      '<button class="fixed-flow-summary-toggle" type="button" data-fixed-work-toggle="' + ffEsc(flow.id) + '">' + (expanded ? '收起' : '展开') + '</button>' +
      '<button class="fixed-flow-icon danger" type="button" data-fixed-flow-delete="' + ffEsc(flow.id) + '" title="删除固定流程">⌫</button>' +
    '</div><div class="fixed-flow-summary-detail"' + (expanded ? '' : ' hidden') + '>' + ffFlowTaskTable(summary.tasks) + '</div>';
  }

  function ffDecorateWorkRegistration() {
    if (ffUi.view !== 'work') return;
    document.querySelectorAll('#compare .fixed-flow-summary-card').forEach(card => card.remove());
    document.querySelectorAll('#compare .compact-task').forEach(card => card.classList.remove('fixed-flow-child-task'));
    document.querySelectorAll('#compare .task-edit-list').forEach(list => {
      const cards = [...list.querySelectorAll('.compact-task[data-row]')];
      const flowIds = [...new Set(cards.map(card => {
        const task = taskWorking.find(item => item.id === card.dataset.row);
        return task?.fixedFlowId || '';
      }).filter(Boolean))];
      flowIds.forEach(flowId => {
        const flow = (state.fixedFlows || []).find(item => item.id === flowId);
        if (!flow) return;
        cards.forEach(card => {
          const task = taskWorking.find(item => item.id === card.dataset.row);
          if (task?.fixedFlowId === flowId) card.classList.add('fixed-flow-child-task');
        });
        const summaryCard = document.createElement('article');
        summaryCard.className = 'fixed-flow-summary-card';
        summaryCard.dataset.fixedFlowSummary = flowId;
        summaryCard.innerHTML = ffWorkSummaryMarkup(flow);
        summaryCard.addEventListener('click', event => {
          const toggle = event.target.closest('[data-fixed-work-toggle]');
          if (toggle) {
            const id = toggle.dataset.fixedWorkToggle;
            if (ffUi.expandedWorkFlows.has(id)) ffUi.expandedWorkFlows.delete(id);
            else ffUi.expandedWorkFlows.add(id);
            return ffDecorateWorkRegistration();
          }
          ffWorkspaceClick(event);
        });
        list.prepend(summaryCard);
      });
    });
    if (typeof syncAllTaskGroupVisibility === 'function') syncAllTaskGroupVisibility();
  }

  // 未定日期不参与旧甘特图的日期加减；依赖仍完整保存在任务上。
  const ffCascadeBase = cascade;
  cascade = function fixedFlowPendingDateCascade(tasks) {
    const dated = tasks.filter(task => task.start && task.end);
    const datedIds = new Set(dated.map(task => task.id));
    const result = ffCascadeBase(dated.map(task => ({ ...task, dependencies: (task.dependencies || []).filter(dep => datedIds.has(dep.taskId)) })));
    const byId = new Map(result.map(task => [task.id, task]));
    return tasks.map(task => byId.has(task.id) ? { ...byId.get(task.id), dependencies: task.dependencies || [] } : task);
  };

  const ffCommitBase = commit;
  commit = function fixedFlowAwareCommit(tasks, text) {
    ffEnsureState();
    state.fixedFlows = (state.fixedFlows || []).map(flow => ({
      ...flow,
      taskIds: ffTasksForFlow(flow, tasks || []).map(task => task.id),
    }));
    return ffCommitBase(tasks, text);
  };

  const ffRenderCompareBase = renderCompare;
  renderCompare = function fixedFlowAwareCompare(...args) {
    // 已移除重复工作登记入口，固定流程板块不再渲染不可见的旧任务对比栏。
    if (ffUi.view !== 'work') return;
    const result = ffRenderCompareBase(...args);
    if (ffUi.view === 'work') queueMicrotask(ffDecorateWorkRegistration);
    return result;
  };

  const ffRenderBase = render;
  render = function fixedFlowAwareRender(...args) {
    const seeded = ffEnsureState();
    const result = ffRenderBase(...args);
    ffMount();
    queueMicrotask(() => {
      ffSwitchView(ffUi.view);
      if (seeded && parentSyncReady) persist(true, 'workspace');
    });
    return result;
  };

  window.addEventListener('message', event => {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    if (event.data?.type === 'activity-workbench-save-result') {
      if (event.data.fixedFlowSourceVersions) {
        state.fixedFlowSourceVersions = event.data.fixedFlowSourceVersions;
        localStorage.setItem(workspaceStateStorageKey, JSON.stringify(state));
      }
      if (event.data.scope === 'all' && ffUi.pendingFlowSave) {
        const pending = ffUi.pendingFlowSave;
        ffUi.pendingFlowSave = null;
        if (event.data.success) {
          document.querySelector('#fixedFlowDialog')?.close();
          ffUi.editor = null;
          ffUi.expandedFlowId = pending.flowId;
          ffSwitchView('flows');
        }
      }
      say(event.data.success ? '固定流程与工作登记已同步' : '同步失败：' + (event.data.error || '请重试'));
    }
    if (event.data?.type !== 'activity-workbench-load') return;
    queueMicrotask(() => {
      const seeded = ffEnsureState();
      ffMount();
      ffSwitchView(ffUi.view);
      if (seeded && parentSyncReady) persist(true, 'workspace');
    });
  });
  window.addEventListener('resize', () => requestAnimationFrame(ffDrawStructureEdges));

  ffEnsureState();
  ffMount();
  render();
})();
