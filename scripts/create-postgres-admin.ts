import { config } from 'dotenv';
import { usernameToInternalEmail } from '../src/lib/internal-account';
import { createPostgresAccount } from '../src/storage/database/postgres-auth';
import { closePostgresPool } from '../src/storage/database/postgres';

config({ quiet: true });

async function createAdmin() {
  const username = process.argv[2]?.trim();
  if (!username || username.includes('@')) throw new Error('请输入有效的初始管理员用户名。');
  if (process.stdin.isTTY) throw new Error('请通过标准输入传入初始管理员密码。');
  process.stdin.setEncoding('utf8');
  let password = '';
  for await (const chunk of process.stdin) {
    password += chunk;
    if (password.length > 1026) throw new Error('密码过长。');
  }
  const user = await createPostgresAccount(usernameToInternalEmail(username), password.replace(/\r?\n$/, ''), {
    username, display_name: username,
  }, true);
  if (!user) throw new Error('已有用户，请通过用户管理创建账号。');
  console.log('初始管理员已创建。');
}

createAdmin().catch(error => {
  console.error(error instanceof Error ? error.message : '创建管理员失败。');
  process.exitCode = 1;
}).finally(closePostgresPool);
