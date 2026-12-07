const INTERNAL_EMAIL_DOMAIN = 'workflow.local';

// Supabase Auth 仍需要邮箱格式的内部标识；该地址仅用于认证，不发送邮件、不展示给员工。
export function usernameToInternalEmail(username: string): string {
  const normalized = username.trim().normalize('NFKC').toLowerCase();
  const bytes = new TextEncoder().encode(normalized);
  let hashA = 0x811c9dc5;
  let hashB = 0x9e3779b9;

  for (const byte of bytes) {
    hashA = Math.imul(hashA ^ byte, 0x01000193);
    hashB = Math.imul(hashB ^ byte, 0x85ebca6b);
  }

  const key = [hashA, hashB]
    .map(value => (value >>> 0).toString(16).padStart(8, '0'))
    .join('');
  return `u-${key}@${INTERNAL_EMAIL_DOMAIN}`;
}
