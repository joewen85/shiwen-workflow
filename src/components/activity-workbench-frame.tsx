'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth-context';

type Workspace = 'activity' | 'daily' | 'research';
type BoardMode = 'full' | 'ai-platform' | 'ai-visual' | 'ai-operations';
type WorkspaceSection = 'storeExecution' | 'productSchedules';
type WorkbenchMessage = { type?: string; state?: unknown; immediate?: boolean; scope?: 'all' | 'workspace'; workspace?: Workspace; workspaceSection?: WorkspaceSection };
type ReferenceData = {
  brands: string[];
  projects: string[];
  departments: string[];
  platforms: string[];
  shops: string[];
  users: string[];
  activityProjectTemplates: ActivityProjectTemplate[];
};
type NamedItem = { name?: string; display_name?: string; username?: string };
type ActivityTemplateTask = Record<string, unknown> & { department?: unknown };
type ActivityProjectTemplate = { name: string; tasks: ActivityTemplateTask[] };
type WorkbenchLoadPayload = { state: unknown; referenceData: ReferenceData };
type WorkbenchSyncDetail = { workspace: Workspace; state: unknown; source: string };

function stableJson(value: unknown): string {
  const normalize = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(normalize);
    if (item && typeof item === 'object') {
      return Object.fromEntries(Object.entries(item as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, nested]) => [key, normalize(nested)]));
    }
    return item;
  };
  return JSON.stringify(normalize(value));
}

function taskMap(value: unknown): Map<string, Record<string, unknown>> {
  const tasks = value && typeof value === 'object' && Array.isArray((value as { tasks?: unknown[] }).tasks)
    ? (value as { tasks: Array<Record<string, unknown>> }).tasks
    : [];
  return new Map(
    tasks
      .map(task => [String(task.id || ''), task] as const)
      .filter(([id]) => Boolean(id)),
  );
}

function workspaceSignature(value: unknown) {
  if (!value || typeof value !== 'object') return '';
  const { tasks: _tasks, taskSourceVersions: _taskVersions, fixedFlowSourceVersions: _fixedVersions, ...workspace } = value as Record<string, unknown>;
  return stableJson(workspace);
}

const WORKBENCH_DATA_CACHE_MS = 60_000;
const workbenchDataCache = new Map<string, { payload: WorkbenchLoadPayload; expiresAt: number }>();
const workbenchDataRequests = new Map<string, Promise<WorkbenchLoadPayload>>();
const WORKBENCH_SYNC_EVENT = 'activity-workbench-state-updated';

function workbenchDataKey(workspace: Workspace, accessToken: string) {
  return `${workspace}:${accessToken}`;
}

function readWorkbenchDataCache(workspace: Workspace, accessToken: string) {
  const key = workbenchDataKey(workspace, accessToken);
  const cached = workbenchDataCache.get(key);
  if (!cached || cached.expiresAt <= Date.now()) {
    workbenchDataCache.delete(key);
    return null;
  }
  return cached.payload;
}

function writeWorkbenchDataCache(workspace: Workspace, accessToken: string, payload: WorkbenchLoadPayload) {
  workbenchDataCache.set(workbenchDataKey(workspace, accessToken), {
    payload,
    expiresAt: Date.now() + WORKBENCH_DATA_CACHE_MS,
  });
}

function workbenchEndpoint(workspace: Workspace, fixedFlows: boolean) {
  const params = new URLSearchParams();
  if (workspace !== 'activity') params.set('workspace', workspace);
  if (workspace === 'daily' && fixedFlows) params.set('fixedFlows', '1');
  return '/api/activity-workbench' + (params.size ? '?' + params.toString() : '');
}

async function loadWorkbenchData(workspace: Workspace, accessToken: string, fixedFlows = false, bypassCache = false) {
  const cached = fixedFlows || bypassCache ? null : readWorkbenchDataCache(workspace, accessToken);
  if (cached) return cached;

  const key = (fixedFlows ? 'fixed:' : bypassCache ? 'fresh:' : '') + workbenchDataKey(workspace, accessToken);
  const pending = workbenchDataRequests.get(key);
  if (pending) return pending;

  const request = (async () => {
    const headers = { 'x-session': accessToken };
    const workbenchApi = workbenchEndpoint(workspace, fixedFlows);
    if (workspace !== 'research' && !fixedFlows) {
      const separator = workspace === 'activity' ? '?' : '&';
      const response = await fetch(workbenchApi + separator + 'include=reference', { headers, cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '加载工作台数据失败');
      const payload: WorkbenchLoadPayload = { state: result.state, referenceData: result.referenceData };
      writeWorkbenchDataCache(workspace, accessToken, payload);
      return payload;
    }
    const [response, referenceResponse, shopResponse] = await Promise.all([
      fetch(workbenchApi, { headers, cache: 'no-store' }),
      fetch('/api/work-data', { headers, cache: 'no-store' }),
      workspace === 'research' ? Promise.resolve(null) : fetch('/api/shop-names', { headers, cache: 'no-store' }),
    ]);
    const [result, referenceResult, shopResult] = await Promise.all([
      response.json(),
      referenceResponse.json(),
      shopResponse ? shopResponse.json() : Promise.resolve(null),
    ]);
    if (!response.ok) throw new Error(result.error || '加载活动数据失败');
    if (!referenceResponse.ok) throw new Error(referenceResult.error || '加载基础资料失败');

    const names = (items: NamedItem[] = []) => items.map(item => String(item.name || '').trim()).filter(Boolean);
    const payload: WorkbenchLoadPayload = {
      state: result.state,
      referenceData: {
        brands: names(referenceResult.brands),
        projects: names(referenceResult.projects),
        departments: names(referenceResult.departments),
        platforms: names(referenceResult.platforms),
        shops: shopResponse?.ok && shopResult.success ? names(shopResult.data) : names(referenceResult.platforms),
        users: (referenceResult.users || [])
          .map((item: NamedItem) => String(item.display_name || item.username || '').trim())
          .filter(Boolean),
        activityProjectTemplates: [],
      },
    };
    if (!fixedFlows) writeWorkbenchDataCache(workspace, accessToken, payload);
    return payload;
  })().finally(() => {
    workbenchDataRequests.delete(key);
  });

  workbenchDataRequests.set(key, request);
  return request;
}

export async function preloadActivityWorkbenchData(accessToken: string, workspace: Workspace = 'activity') {
  if (!accessToken) return;
  await loadWorkbenchData(workspace, accessToken);
}

interface ActivityWorkbenchFrameProps {
  workspace?: Workspace;
  boardMode?: BoardMode;
  selectedExecutor?: string;
  fixedFlowView?: 'work' | 'flows' | 'templates';
  enableFixedFlow?: boolean;
  className?: string;
}

export function ActivityWorkbenchFrame({
  workspace = 'activity',
  boardMode = 'full',
  selectedExecutor = '',
  fixedFlowView = 'work',
  enableFixedFlow = false,
  className = 'h-full w-full',
}: ActivityWorkbenchFrameProps) {
  const { session } = useAuth();
  const workbenchApi = workbenchEndpoint(workspace, enableFixedFlow);
  const workbenchFrame = useMemo(() => {
    const params = new URLSearchParams({ v: enableFixedFlow ? '20261203-fixed-flow-scope' : '20261127-research-schedule' });
    if (workspace !== 'activity') params.set('workspace', workspace);
    if (workspace === 'daily' && enableFixedFlow) {
      params.set('enableFixedFlow', '1');
      params.set('fixedFlowView', fixedFlowView);
    }
    if (boardMode === 'ai-platform') params.set('aiBoard', 'platform');
    if (boardMode === 'ai-visual') params.set('aiBoard', 'visual');
    if (boardMode === 'ai-operations') params.set('aiBoard', 'operations');
    if (selectedExecutor) params.set('executor', selectedExecutor);
    return `/activity-workbench/index.html?${params.toString()}`;
  }, [boardMode, enableFixedFlow, fixedFlowView, selectedExecutor, workspace]);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const instanceIdRef = useRef(`workbench-${Math.random().toString(36).slice(2)}`);
  const remoteStateRef = useRef<unknown>(null);
  const lastSavedStateRef = useRef<unknown>(null);
  const taskVersionsRef = useRef<Record<string, string>>({});
  const referenceDataRef = useRef<ReferenceData>({ brands: [], projects: [], departments: [], platforms: [], shops: [], users: [], activityProjectTemplates: [] });
  const frameReadyRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const saveRevisionRef = useRef(0);
  const fixedFlowVersionsRef = useRef<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [boardRendered, setBoardRendered] = useState(false);
  const [error, setError] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const sendStateToFrame = useCallback(() => {
    if (!frameReadyRef.current || !remoteStateRef.current || !frameRef.current?.contentWindow) return;
    const viewer = session?.user
      ? {
          id: session.user.id,
          name: String(
            session.user.user_metadata?.display_name
            || session.user.user_metadata?.full_name
            || session.user.user_metadata?.name
            || '',
          ).trim(),
        }
      : null;
    frameRef.current.contentWindow.postMessage(
      { type: 'activity-workbench-load', state: remoteStateRef.current, referenceData: referenceDataRef.current, viewer },
      window.location.origin,
    );
  }, [session?.user]);

  useEffect(() => {
    if (enableFixedFlow) return;
    const handleWorkspaceSync = (event: Event) => {
      const detail = (event as CustomEvent<WorkbenchSyncDetail>).detail;
      if (!detail || detail.workspace !== workspace || detail.source === instanceIdRef.current) return;
      remoteStateRef.current = detail.state;
      lastSavedStateRef.current = structuredClone(detail.state);
      taskVersionsRef.current = (detail.state as { taskSourceVersions?: Record<string, string> })?.taskSourceVersions || {};
      sendStateToFrame();
    };
    window.addEventListener(WORKBENCH_SYNC_EVENT, handleWorkspaceSync);
    return () => window.removeEventListener(WORKBENCH_SYNC_EVENT, handleWorkspaceSync);
  }, [enableFixedFlow, sendStateToFrame, workspace]);

  useEffect(() => {
    frameReadyRef.current = false;
    setBoardRendered(false);
  }, [boardMode, workbenchFrame]);

  useEffect(() => {
    if (enableFixedFlow || boardRendered || error) return;
    const fallback = window.setTimeout(() => setBoardRendered(true), 1400);
    return () => window.clearTimeout(fallback);
  }, [boardMode, boardRendered, enableFixedFlow, error, workbenchFrame]);

  useEffect(() => {
    if (!session?.access_token) return;
    let cancelled = false;
    const load = async () => {
      const cached = enableFixedFlow || workspace === 'research' ? null : readWorkbenchDataCache(workspace, session.access_token);
      remoteStateRef.current = cached?.state || null;
      lastSavedStateRef.current = cached?.state ? structuredClone(cached.state) : null;
      taskVersionsRef.current = (cached?.state as { taskSourceVersions?: Record<string, string> })?.taskSourceVersions || {};
      referenceDataRef.current = cached?.referenceData || { brands: [], projects: [], departments: [], platforms: [], shops: [], users: [], activityProjectTemplates: [] };
      setLoading(!cached);
      setError('');
      try {
        // 同一工作区的多个板块共用最近一次已加载的数据；保存时会同步更新缓存。
        // 避免每次切换平台/视觉/运营板块都重复下载工作台、基础资料和店铺资料。
        const payload = await loadWorkbenchData(workspace, session.access_token, enableFixedFlow, workspace === 'research');
        if (cancelled) return;
        remoteStateRef.current = payload.state;
        lastSavedStateRef.current = structuredClone(payload.state);
        taskVersionsRef.current = (payload.state as { taskSourceVersions?: Record<string, string> })?.taskSourceVersions || {};
        fixedFlowVersionsRef.current = (payload.state as { fixedFlowSourceVersions?: Record<string, string> })?.fixedFlowSourceVersions || {};
        referenceDataRef.current = payload.referenceData;
        setLoading(false);
        sendStateToFrame();
      } catch (loadError) {
        if (cancelled) return;
        if (cached) {
          setLoading(false);
          return;
        }
        setError(loadError instanceof Error ? loadError.message : '加载活动数据失败');
        setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [enableFixedFlow, sendStateToFrame, session?.access_token, workspace]);

  useEffect(() => {
    const notifyFrame = (message: Record<string, unknown>) => frameRef.current?.contentWindow?.postMessage(message, window.location.origin);
    const saveRemoteState = async (nextState: unknown, keepalive: boolean, scope: 'all' | 'workspace', revision: number, workspaceSection?: WorkspaceSection) => {
      try {
        const baseline = lastSavedStateRef.current;
        const nextTasks = taskMap(nextState);
        const baselineTasks = taskMap(baseline);
        const changedTaskIds = scope === 'all'
          ? [...nextTasks].filter(([id, task]) => !baselineTasks.has(id) || stableJson(task) !== stableJson(baselineTasks.get(id))).map(([id]) => id)
          : [];
        const deletedTaskIds = scope === 'all'
          ? [...baselineTasks.keys()].filter(id => !nextTasks.has(id))
          : [];
        const workspaceChanged = scope === 'all' && workspaceSignature(nextState) !== workspaceSignature(baseline);
        const taskPatch = scope === 'all' && baseline !== null;
        if (taskPatch && !changedTaskIds.length && !deletedTaskIds.length && !workspaceChanged) {
          if (revision === saveRevisionRef.current) {
            setSaveState('saved');
            window.setTimeout(() => setSaveState('idle'), 900);
          }
          return;
        }
        const compactActivityPatch = workspace === 'activity' && taskPatch;
        const activityWorkspaceOnly = workspace === 'activity' && scope === 'workspace';
        const taskVersions = taskVersionsRef.current;
        const stateWithVersions = nextState && typeof nextState === 'object'
          ? {
              ...(nextState as Record<string, unknown>),
              ...(compactActivityPatch ? { tasks: changedTaskIds.map(id => nextTasks.get(id)) } : {}),
              ...(activityWorkspaceOnly ? { tasks: [] } : {}),
              taskSourceVersions: activityWorkspaceOnly ? undefined : compactActivityPatch
                ? Object.fromEntries([...changedTaskIds, ...deletedTaskIds]
                    .filter(id => Object.hasOwn(taskVersions, id))
                    .map(id => [id, taskVersions[id]]))
                : taskVersions,
              ...(enableFixedFlow ? { fixedFlowSourceVersions: fixedFlowVersionsRef.current } : {}),
            }
          : nextState;
        const requestBody = JSON.stringify({
          state: stateWithVersions,
          scope,
          workspaceSection,
          taskPatch,
          changedTaskIds,
          deletedTaskIds,
          workspaceChanged,
          ...(workspace === 'research' ? { scheduleVersion: (baseline as { scheduleVersion?: string | null } | null)?.scheduleVersion } : {}),
        });
        const useKeepalive = keepalive
          && !enableFixedFlow
          && !workspaceSection
          && new Blob([requestBody]).size <= 60 * 1024;
        const response = await fetch(workbenchApi, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-session': session?.access_token || '' },
          body: requestBody,
          keepalive: useKeepalive,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || '保存失败');
        if (enableFixedFlow && result.fixedFlowSourceVersions) fixedFlowVersionsRef.current = result.fixedFlowSourceVersions;
        if (result.taskSourceVersions) {
          const savedVersions = result.taskSourceVersions as Record<string, string>;
          const nextVersions = { ...taskVersionsRef.current };
          changedTaskIds.forEach(id => {
            if (savedVersions[id]) nextVersions[id] = savedVersions[id];
          });
          deletedTaskIds.forEach(id => delete nextVersions[id]);
          taskVersionsRef.current = nextVersions;
        }
        let synchronizedState = result.state && typeof result.state === 'object'
          ? result.state
          : Array.isArray(result.productSchedules) && nextState && typeof nextState === 'object'
            ? {
                ...(nextState as Record<string, unknown>),
                productSchedules: result.productSchedules,
                ...(workspace === 'research' ? { scheduleVersion: result.scheduleVersion } : {}),
              }
            : nextState;
        if (result.storeExecution && synchronizedState && typeof synchronizedState === 'object') {
          const synchronizedRecord = synchronizedState as Record<string, unknown>;
          const activity = synchronizedRecord.activity && typeof synchronizedRecord.activity === 'object'
            ? synchronizedRecord.activity as Record<string, unknown>
            : {};
          synchronizedState = { ...synchronizedRecord, activity: { ...activity, storeExecution: result.storeExecution } };
        }
        synchronizedState = synchronizedState && typeof synchronizedState === 'object'
          ? { ...(synchronizedState as Record<string, unknown>), taskSourceVersions: taskVersionsRef.current }
          : synchronizedState;
        remoteStateRef.current = synchronizedState;
        lastSavedStateRef.current = synchronizedState ? structuredClone(synchronizedState) : synchronizedState;
        if (Array.isArray(result.productSchedules) && (workspace !== 'research' || revision === saveRevisionRef.current)) {
          notifyFrame({ type: 'activity-workbench-product-schedules', productSchedules: result.productSchedules });
        }
        if (result.storeExecution) {
          notifyFrame({ type: 'activity-workbench-store-execution', storeExecution: result.storeExecution });
        }
        if (session?.access_token && !enableFixedFlow) {
          writeWorkbenchDataCache(workspace, session.access_token, {
            state: synchronizedState,
            referenceData: referenceDataRef.current,
          });
          window.dispatchEvent(new CustomEvent<WorkbenchSyncDetail>(WORKBENCH_SYNC_EVENT, {
            detail: { workspace, state: synchronizedState, source: instanceIdRef.current },
          }));
        }
        if (revision === saveRevisionRef.current) {
          setError('');
          setSaveState('saved');
          notifyFrame({ type: 'activity-workbench-save-result', success: true, scope, workspaceSection, storeExecutionSummary: result.storeExecutionSummary, fixedFlowSourceVersions: result.fixedFlowSourceVersions });
          window.setTimeout(() => setSaveState('idle'), 1800);
        }
      } catch (saveError) {
        if (revision === saveRevisionRef.current) {
          const message = saveError instanceof Error ? saveError.message : '保存活动数据失败';
          setError(message);
          setSaveState('idle');
          notifyFrame({ type: 'activity-workbench-save-result', success: false, scope, workspaceSection, error: message });
        }
      }
    };
    const enqueueRemoteSave = (nextState: unknown, keepalive = false, scope: 'all' | 'workspace' = 'all', workspaceSection?: WorkspaceSection) => {
      const revision = ++saveRevisionRef.current;
      setSaveState('saving');
      saveQueueRef.current = saveQueueRef.current.catch(() => undefined).then(() => saveRemoteState(nextState, keepalive, scope, revision, workspaceSection));
    };
    const handleMessage = (event: MessageEvent<WorkbenchMessage>) => {
      if (event.origin !== window.location.origin || event.source !== frameRef.current?.contentWindow) return;
      if (event.data?.workspace !== workspace) return;
      if (event.data?.type === 'activity-workbench-ready') {
        frameReadyRef.current = true;
        sendStateToFrame();
        return;
      }
      if (event.data?.type === 'activity-workbench-board-ready') {
        if (enableFixedFlow && !remoteStateRef.current) return;
        setBoardRendered(true);
        return;
      }
      if (event.data?.type !== 'activity-workbench-save' || !event.data.state || !session?.access_token) return;
      if (workspace === 'research' && event.data.workspaceSection !== 'productSchedules') return;
      remoteStateRef.current = event.data.state;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (event.data.immediate) {
        enqueueRemoteSave(event.data.state, true, event.data.scope || 'all', event.data.workspaceSection);
        return;
      }
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        enqueueRemoteSave(remoteStateRef.current, false, event.data.scope || 'all', event.data.workspaceSection);
      }, 650);
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [enableFixedFlow, sendStateToFrame, session?.access_token, workbenchApi, workspace]);

  const label = enableFixedFlow ? '固定流程' : workspace === 'research' ? '研发排期' : boardMode === 'ai-platform'
    ? '平台活动'
    : boardMode === 'ai-visual'
      ? workspace === 'daily' ? '日常视觉' : 'S级视觉'
      : boardMode === 'ai-operations'
        ? 'S级运营'
        : workspace === 'daily' ? '日常专属' : 'S级活动';
  const gateBoard = !boardRendered || ((enableFixedFlow || workspace === 'research') && (loading || !remoteStateRef.current));
  return (
    <div className={`relative overflow-hidden bg-[#090e16] ${className}`}>
      {(loading || error || saveState !== 'idle') && (
        <div className="absolute right-5 top-4 z-20 rounded-lg border border-slate-600 bg-slate-900/95 px-4 py-2 text-sm text-slate-100 shadow-xl">
          {error || (loading ? `正在加载${label}数据…` : saveState === 'saving' ? '正在同步…' : '已同步')}
        </div>
      )}
      {gateBoard && !error && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#090e16]">
          <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-700/80 bg-slate-900/70 px-8 py-6 text-slate-300 shadow-2xl">
            <span className="h-7 w-7 animate-spin rounded-full border-2 border-slate-600 border-t-blue-400" />
            <span className="text-sm font-medium">正在准备{label}…</span>
            <span className="text-xs text-slate-500">筛选和数据准备完成后将一次显示</span>
          </div>
        </div>
      )}
      <iframe
        ref={frameRef}
        src={workbenchFrame}
        title={`${label}工作台`}
        className={`h-full w-full border-0 transition-opacity duration-75 ${gateBoard ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      />
    </div>
  );
}
