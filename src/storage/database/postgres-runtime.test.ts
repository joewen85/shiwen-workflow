import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { NextRequest } from 'next/server';
import { GET as getConfig } from '../../app/api/supabase-config/route';
import { GET as getSession, POST as login, DELETE as logout } from '../../app/api/auth/session/route';
import { GET as getProfile, PUT as updateProfile } from '../../app/api/profile/route';
import { GET as getDashboard } from '../../app/api/dashboard/route';
import { GET as getProducts, POST as addProduct } from '../../app/api/products/route';
import { POST as register } from '../../app/api/auth/register/route';
import { POST as addUser, DELETE as deleteUser } from '../../app/api/users/route';
import { POST as resetPassword } from '../../app/api/users/password/route';
import { POST as changeFirstPassword } from '../../app/api/auth/first-password/route';
import { GET as getWorkflows, POST as addWorkflow } from '../../app/api/workflows/route';
import { GET as getWorkbench, POST as saveWorkbench } from '../../app/api/activity-workbench/route';
import { GET as getLibrary, POST as addLibraryEntry } from '../../app/api/resource-library/route';
import { usernameToInternalEmail } from '../../lib/internal-account';
import { mkdtemp, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPostgresAccount, findPostgresUser } from './postgres-auth';
import { getPostgresClient } from './postgres-client';
import { closePostgresPool, getPostgresPool } from './postgres';

const testUrl = process.env.TEST_POSTGRES_URL;
const previousDirectory = process.cwd();
let directory: string | undefined;
let accountId: string | undefined;
let secondaryId: string | undefined;

after(async () => {
  process.chdir(previousDirectory);
  if (secondaryId) {
    await getPostgresPool().query('delete from public.profiles where id = $1', [secondaryId]);
  }
  if (accountId) {
    await getPostgresPool().query('delete from public.workflows where created_by = $1', [accountId]);
    await getPostgresPool().query('delete from public.products where created_by = $1', [accountId]);
    await getPostgresPool().query('delete from public.profiles where id = $1', [accountId]);
    await getPostgresPool().query('delete from workflow_auth.accounts where id = $1', [accountId]);
  }
  await closePostgresPool();
  if (directory) await rm(directory, { force: true, recursive: true });
});

function request(path: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  return new NextRequest('http://localhost' + path, init);
}

test('PostgreSQL mode supports sign-in, RBAC, data access, library and sign-out', { skip: !testUrl }, async () => {
  process.env.DATABASE_URL = testUrl;
  delete process.env.COZE_SUPABASE_URL;
  delete process.env.COZE_SUPABASE_ANON_KEY;
  delete process.env.RESOURCE_LIBRARY_STORAGE_DIR;

  const username = 'integration-admin';
  const email = usernameToInternalEmail(username);
  const password = 'an-integration-password';
  const user = await createPostgresAccount(email, password, { username, display_name: username }, true);
  assert.ok(user, 'Run db:migrate on a disposable empty database before this test');
  accountId = user.id;
  assert.equal(await createPostgresAccount('second@example.test', password, {}, true), null);

  const config = await getConfig();
  assert.deepEqual(await config.json(), { provider: 'postgres' });
  const loginRequest = (password: string) => request('/api/auth/session', {
    method: 'POST', body: JSON.stringify({ email, password }),
  });
  assert.equal((await login(loginRequest('incorrect'))).status, 401);
  const response = await login(loginRequest(password));
  assert.equal(response.status, 200);
  const { session } = await response.json();
  const cookie = response.headers.get('set-cookie')!.split(';')[0];
  const headers = { 'x-session': session.access_token };
  assert.ok(response.headers.get('set-cookie')?.includes('HttpOnly'));
  assert.equal((await (await getSession(request('/api/auth/session', { headers: { cookie } }))).json()).session.user.id, accountId);

  const profile = await getProfile(request('/api/profile', { headers }));
  assert.equal(profile.status, 200);
  const profileData = await profile.json();
  assert.equal(profileData.role_name, 'super_admin');
  assert.ok(profileData.permissions.includes('resource_library:view'));
  const dashboard = await getDashboard(request('/api/dashboard', { headers }));
  assert.equal((await dashboard.json()).active_users, 1);

  const planningUrl = '/api/activity-workbench?workspace=daily&include=reference';
  assert.equal((await getWorkbench(request(planningUrl))).status, 401);
  const pool = getPostgresPool();
  await pool.query(`insert into public.shops (shop_name, brand) values ('集成测试店铺', '集成测试品牌')`);
  try {
    const legacyDaily = await getWorkbench(request('/api/activity-workbench?workspace=daily', { headers }));
    assert.equal(legacyDaily.status, 200);
    const legacyActivity = await getWorkbench(request('/api/activity-workbench', { headers }));
    assert.equal(legacyActivity.status, 200);
    await pool.query(`
      insert into public.workflows (id, name, project, category, created_by, canvas_data)
      select ('ffffffff-ffff-ffff-ffff-' || lpad(n::text, 12, '0'))::uuid,
        '批量任务 ' || n, '集成测试项目', 'activity', $1,
        jsonb_build_object('activityTask', jsonb_build_object('id', 'batch-' || n, 'sortOrder', n))
      from generate_series(1, 1005) n
    `, [accountId]);
    await pool.query(`
      insert into public.workflows (name, project, category, created_by, canvas_data)
      values ('模板任务', '潮玩扑克', 'activity', $1, '{"activityTask":{"id":"planning-template","title":"模板任务"}}')
    `, [accountId]);
    const activityResponse = await getWorkbench(request('/api/activity-workbench', { headers }));
    assert.equal(activityResponse.status, 200);
    const activity = await activityResponse.json();
    assert.equal(activity.state.tasks.filter((task: { id: string }) => task.id.startsWith('batch-')).length, 1005);
    const activityUrl = '/api/activity-workbench?include=reference';
    assert.equal((await getWorkbench(request(activityUrl))).status, 401);
    const combined = await getWorkbench(request(activityUrl, { headers }));
    assert.equal(combined.status, 200);
    const { state: combinedState, referenceData: activityReferenceData } = await combined.json();
    assert.deepEqual(combinedState, activity.state);
    assert.deepEqual(activityReferenceData.users, [username]);
    assert.deepEqual(activityReferenceData.shops, ['集成测试店铺']);
    assert.deepEqual(activityReferenceData.activityProjectTemplates, []);
    assert.equal(activity.referenceData, undefined);

    const taskId = 'batch-1005';
    const lastTask = combinedState.tasks.find((task: { id: string }) => task.id === taskId);
    const version = combinedState.taskSourceVersions[taskId];
    assert.ok(version);
    const saveTask = (title: string) => saveWorkbench(request('/api/activity-workbench', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        state: { ...combinedState, tasks: [{ ...lastTask, title }] },
        taskPatch: true,
        changedTaskIds: [taskId],
      }),
    }));
    const saved = await saveTask('已更新的末页任务');
    assert.equal(saved.status, 200, await saved.clone().text());
    const savedPayload = await saved.json();
    assert.notEqual(savedPayload.taskSourceVersions[taskId], version);
    assert.equal(savedPayload.state.tasks.find((task: { id: string }) => task.id === taskId).title, '已更新的末页任务');
    assert.equal((await saveTask('过期修改')).status, 409);
    const workspaceSave = await saveWorkbench(request('/api/activity-workbench', {
      method: 'POST',
      headers,
      body: JSON.stringify({ state: { ...combinedState, tasks: [] }, scope: 'workspace' }),
    }));
    assert.equal(workspaceSave.status, 200);
    assert.equal((await workspaceSave.json()).taskSourceVersions[taskId], savedPayload.taskSourceVersions[taskId]);
    const ordinaryDaily = await getWorkbench(request('/api/activity-workbench?workspace=daily', { headers }));
    const expectedState = (await ordinaryDaily.json()).state;
    const planning = await getWorkbench(request(planningUrl, { headers }));
    assert.equal(planning.status, 200, await planning.clone().text());
    const { state, referenceData } = await planning.json();
    assert.deepEqual(state, expectedState);
    assert.deepEqual(referenceData.users, [username]);
    assert.deepEqual(referenceData.shops, ['集成测试店铺']);
    const templateNames = ['潮玩扑克', '潮玩扑克-单品格式', '潮玩扑克-活动格式'];
    const templates = templateNames.map(name => ({
      name,
      tasks: activity.state.tasks.filter((task: { department?: string }) => task.department?.trim() === name),
    })).filter(template => template.tasks.length > 0);
    assert.ok(templates.some(template => template.tasks.some((task: { id: string }) => task.id === 'planning-template')));
    assert.deepEqual(referenceData.activityProjectTemplates, templates);
    const catalog = await pool.query("select count(*)::int as count from public.shops where brand is null");
    assert.equal(catalog.rows[0].count, 0);
  } finally {
    await pool.query("delete from public.shops where shop_name = '集成测试店铺'");
    await pool.query("delete from public.workflows where created_by = $1 and category in ('activity','activity_workspace','daily_workspace')", [accountId]);
  }

  const product = await addProduct(request('/api/products', {
    method: 'POST', headers, body: JSON.stringify({ brand: '品牌', platform: '渠道', product_name: '示例产品' }),
  }));
  assert.equal(product.status, 200);
  const products = await getProducts(request('/api/products?product=' + encodeURIComponent('示例'), { headers }));
  assert.equal((await products.json()).data.length, 1);
  const workflow = await addWorkflow(request('/api/workflows', {
    method: 'POST', headers, body: JSON.stringify({ name: '测试流程', estimated_time: 1.25, canvas_data: { test: [1, 2] } }),
  }));
  assert.equal(workflow.status, 200, await workflow.clone().text());
  const workflows = await getWorkflows(request('/api/workflows', { headers }));
  assert.equal(workflows.status, 200);

  assert.equal((await register(request('/api/auth/register', { method: 'POST' }))).status, 403);
  const ordinaryUser = await addUser(request('/api/users', {
    method: 'POST', headers, body: JSON.stringify({ username: 'integration-user', password }),
  }));
  assert.ok(ordinaryUser.ok, await ordinaryUser.clone().text());
  secondaryId = (await ordinaryUser.json()).user.id;
  const ordinaryEmail = usernameToInternalEmail('integration-user');
  const signIn = (email: string, password: string) => login(request('/api/auth/session', {
    method: 'POST', body: JSON.stringify({ email, password }),
  }));
  const postPassword = (path: string, token: string, body: object, cookie?: string) => request(path, {
    method: 'POST', headers: { 'x-session': token, ...(cookie && { cookie }) }, body: JSON.stringify(body),
  });
  const reset = (token: string, password: string, mustChange?: boolean) =>
    resetPassword(postPassword('/api/users/password', token, {
      id: secondaryId, password, must_change_password: mustChange,
    }));
  const complete = (token: string, password: string, cookie?: string) =>
    changeFirstPassword(postPassword('/api/auth/first-password', token, { password }, cookie));

  const ordinaryLogin = await signIn(ordinaryEmail, password);
  const { session: ordinarySession } = await ordinaryLogin.json();
  assert.equal(ordinarySession.user.app_metadata.must_change_password, false);
  assert.equal((await addUser(request('/api/users', {
    method: 'POST', headers: { 'x-session': ordinarySession.access_token },
  }))).status, 403);
  const temporaryPassword = 'integration-temporary-password';
  const changedPassword = 'integration-changed-password';
  assert.equal((await reset('', temporaryPassword, true)).status, 401);
  assert.equal((await reset(ordinarySession.access_token, temporaryPassword, true)).status, 403);
  await pool.query("update public.profiles set role_id = 'role-admin' where id = $1", [secondaryId]);
  assert.equal((await reset(ordinarySession.access_token, temporaryPassword, true)).status, 403);
  assert.equal((await reset(session.access_token, 'short', true)).status, 400);
  const missing = await resetPassword(postPassword('/api/users/password', session.access_token, {
    id: 'd8bfc36d-0038-40f1-9696-2557f95c17fa', password: temporaryPassword,
  }));
  assert.equal(missing.status, 404);

  assert.equal((await reset(session.access_token, temporaryPassword, true)).status, 200);
  assert.equal((await signIn(ordinaryEmail, password)).status, 401);
  assert.equal(await findPostgresUser(ordinarySession.access_token), null);
  const temporaryLogin = await signIn(ordinaryEmail, temporaryPassword);
  assert.equal(temporaryLogin.status, 200);
  const temporaryCookie = temporaryLogin.headers.get('set-cookie')!.split(';')[0];
  const { session: temporarySession } = await temporaryLogin.json();
  const temporaryToken = temporarySession.access_token;
  const temporaryHeaders = { 'x-session': temporaryToken };
  assert.equal(temporarySession.user.app_metadata.must_change_password, true);
  const restored = await getSession(request('/api/auth/session', { headers: { cookie: temporaryCookie } }));
  assert.equal((await restored.json()).session.user.app_metadata.must_change_password, true);
  assert.equal((await getDashboard(request('/api/dashboard', { headers: temporaryHeaders }))).status, 401);
  assert.equal((await getProfile(request('/api/profile', { headers: temporaryHeaders }))).status, 401);
  assert.equal((await complete(temporaryToken, temporaryPassword)).status, 400);
  assert.equal((await complete(session.access_token, changedPassword)).status, 401);

  const parallelLogin = await signIn(ordinaryEmail, temporaryPassword);
  const { session: anotherTemporarySession } = await parallelLogin.json();
  const completed = await complete(temporaryToken, changedPassword, temporaryCookie);
  assert.equal(completed.status, 200, await completed.clone().text());
  assert.match(completed.headers.get('set-cookie') ?? '', /workflow_session=;/);
  assert.equal((await getDashboard(request('/api/dashboard', { headers: temporaryHeaders }))).status, 401);
  assert.equal((await complete(anotherTemporarySession.access_token, password)).status, 401);
  assert.equal((await signIn(ordinaryEmail, temporaryPassword)).status, 401);
  const changedLogin = await signIn(ordinaryEmail, changedPassword);
  const { session: newSession } = await changedLogin.json();
  assert.equal(newSession.user.app_metadata.must_change_password, false);
  assert.equal((await getDashboard(request('/api/dashboard', { headers: { 'x-session': newSession.access_token } }))).status, 200);

  assert.equal((await reset(session.access_token, password)).status, 200);
  const directLogin = await signIn(ordinaryEmail, password);
  const { session: directSession } = await directLogin.json();
  assert.equal(directSession.user.app_metadata.must_change_password, false);
  assert.equal(await findPostgresUser(newSession.access_token), null);
  assert.ok((await deleteUser(request('/api/users?id=' + secondaryId, { method: 'DELETE', headers }))).ok);
  assert.equal(await findPostgresUser(directSession.access_token), null);

  const newAccount = await addUser(request('/api/users', {
    method: 'POST', headers, body: JSON.stringify({
      username: 'integration-first-login', password: temporaryPassword, must_change_password: true,
    }),
  }));
  assert.ok(newAccount.ok, await newAccount.clone().text());
  secondaryId = (await newAccount.json()).user.id;
  const newAccountLogin = await signIn(usernameToInternalEmail('integration-first-login'), temporaryPassword);
  assert.equal((await newAccountLogin.json()).session.user.app_metadata.must_change_password, true);

  const client = getPostgresClient();
  const denied = await getPostgresClient('invalid').from('profiles').select('id');
  assert.equal(denied.error?.code, '401');
  assert.equal((await client.from('products').eq('product_name', "' OR 1=1").select()).data?.length, 0);

  directory = await mkdtemp(join(tmpdir(), 'workflow-library-'));
  process.chdir(directory);
  const library = await addLibraryEntry(request('/api/resource-library', {
    method: 'POST', headers, body: JSON.stringify({ action: 'create', kind: 'folder', name: '测试', parent_id: null }),
  }));
  assert.equal(library.status, 200);
  const listed = await getLibrary(request('/api/resource-library', { headers }));
  assert.equal((await listed.json()).entries[0].name, '测试');

  const secondLogin = await login(loginRequest(password));
  const secondSession = (await secondLogin.json()).session;
  const newPassword = 'new-integration-password';
  const passwordChange = await updateProfile(request('/api/profile', {
    method: 'PUT', headers, body: JSON.stringify({ password: newPassword }),
  }));
  assert.equal(passwordChange.status, 200);
  assert.equal(await findPostgresUser(secondSession.access_token), null);
  assert.equal((await login(loginRequest(password))).status, 401);
  const newLogin = await login(loginRequest(newPassword));
  assert.equal(newLogin.status, 200);
  await logout(request('/api/auth/session', { method: 'DELETE', headers: {
    cookie: newLogin.headers.get('set-cookie')!.split(';')[0],
  } }));

  assert.equal((await logout(request('/api/auth/session', { method: 'DELETE', headers: { cookie } }))).status, 200);
  assert.equal(await findPostgresUser(session.access_token), null);
  assert.equal((await getProfile(request('/api/profile', { headers }))).status, 401);
});


test('restores migrated profiles by UUID and rolls back incomplete account creation', { skip: !testUrl }, async (t) => {
  const pool = getPostgresPool();
  const ids = { superAdmin: randomUUID(), employee: randomUUID(), duplicate: randomUUID(), orphan: randomUUID(), inactive: randomUUID() };
  t.after(async () => {
    await pool.query('delete from public.profiles where id = any($1::uuid[])', [Object.values(ids)]);
    await pool.query('delete from workflow_auth.accounts where id = $1', [ids.orphan]);
  });
  await pool.query(
    `insert into public.profiles(id, username, display_name, email, phone, role_id, is_active) values
       ($1, 'legacy-admin', '旧管理员', null, null, 'role-super-admin', true),
       ($2, '旧员工', '原员工姓名', 'original@example.test', '123', 'role-admin', true),
       ($3, 'duplicate-email', '邮箱冲突', 'orphan@example.test', null, 'role-user', true),
       ($4, 'inactive-admin', '停用的管理员', null, null, 'role-super-admin', false)`,
    [ids.superAdmin, ids.employee, ids.duplicate, ids.inactive],
  );

  await pool.query(
    'insert into workflow_auth.accounts(id, email, password_hash) values ($1, $2, $3)',
    [ids.orphan, 'orphan@example.test', 'legacy-placeholder'],
  );
  const password = 'test-restored-password';
  const restore = (id: string) => spawnSync(process.execPath, ['--import', 'tsx', 'scripts/create-postgres-admin.ts',
    '--restore-profile', id], { cwd: previousDirectory, encoding: 'utf8', input: password });
  assert.equal(restore(ids.employee).status, 1);
  assert.equal(restore(ids.inactive).status, 1);
  const restored = restore(ids.superAdmin);
  assert.equal(restored.status, 0, restored.stderr);

  const signIn = (email: string) => login(request('/api/auth/session', {
    method: 'POST', body: JSON.stringify({ email, password }),
  }));
  const adminLogin = await signIn('legacy-admin');
  assert.equal(adminLogin.status, 200);
  const { session } = await adminLogin.json();
  assert.equal(session.user.id, ids.superAdmin);
  const headers = { 'x-session': session.access_token };
  const reset = (id: string) => resetPassword(request('/api/users/password', {
    method: 'POST', headers, body: JSON.stringify({ id, password }),
  }));
  assert.equal((await reset(ids.employee)).status, 200);
  assert.equal((await reset(ids.duplicate)).status, 409);
  assert.equal((await signIn('旧员工')).status, 200);
  const emailLogin = await signIn('original@example.test');
  const { session: employeeSession } = await emailLogin.json();
  assert.equal(employeeSession.user.id, ids.employee);
  assert.equal(employeeSession.user.user_metadata.display_name, '原员工姓名');
  const employeeProfile = await getProfile(request('/api/profile', {
    headers: { 'x-session': employeeSession.access_token },
  }));
  assert.equal((await employeeProfile.json()).role_name, 'admin');

  await pool.query('update public.profiles set username = $1, display_name = $2 where id = $3',
    ['新员工名', '新显示名称', ids.employee]);
  assert.equal((await signIn('旧员工')).status, 401);
  const renamed = await signIn('新员工名');
  assert.equal((await renamed.json()).session.user.user_metadata.display_name, '新显示名称');

  await assert.rejects(createPostgresAccount('orphan@example.test', password,
    { username: 'lost-account', display_name: 'lost-account' }), { code: '23505' });
  const orphan = await pool.query("select 1 from public.profiles where username = 'lost-account'");
  assert.equal(orphan.rowCount, 0);
});
