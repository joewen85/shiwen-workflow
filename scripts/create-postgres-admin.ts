import { config } from 'dotenv';
import { usernameToInternalEmail } from '../src/lib/internal-account';
import { createPostgresAccount, resetPostgresPassword } from '../src/storage/database/postgres-auth';
import { closePostgresPool } from '../src/storage/database/postgres';

config({ quiet: true });

async function createAdmin() {
  const args = process.argv.slice(2);
  const restore = args[0] === '--restore-profile';
  const identifier = args[restore ? 1 : 0]?.trim();
  if (restore ? args.length !== 2 || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(identifier ?? '')
    : args.length !== 1 || !identifier || identifier.includes('@')) {
    throw new Error('用法：db:create-admin <用户名> 或 db:create-admin --restore-profile <用户 UUID>');
  }
  if (process.stdin.isTTY) throw new Error('请通过标准输入传入初始管理员密码。');
  process.stdin.setEncoding('utf8');
  let password = '';
  for await (const chunk of process.stdin) {
    password += chunk;
    if (password.length > 1026) throw new Error('密码过长。');
  }
  const newPassword = password.replace(/\r?\n$/, '');
  if (restore) {
    if (!(await resetPostgresPassword(identifier, newPassword, false, true))) {
      throw new Error('指定资料不属于启用的超级管理员。');
    }
    console.log('超级管理员登录已恢复。');
    return;
  }
  const user = await createPostgresAccount(usernameToInternalEmail(identifier), newPassword, {
    username: identifier, display_name: identifier,
  }, true);
  if (!user) throw new Error('已有用户，请通过用户管理创建账号。');
  console.log('初始管理员已创建。');
}

createAdmin().catch(error => {
  console.error(error instanceof Error ? error.message : '创建管理员失败。');
  process.exitCode = 1;
}).finally(closePostgresPool);
