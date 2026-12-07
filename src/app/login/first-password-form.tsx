import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function FirstPasswordForm({ token, onSignOut }: { token: string; onSignOut: () => Promise<void> }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      setError('两次输入的密码不一致');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const response = await fetch('/api/auth/first-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-session': token },
        body: JSON.stringify({ password }),
      });
      if (response.status === 401) {
        window.location.replace('/login');
        return;
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      window.location.replace('/login?password_changed=1');
    } catch (error) {
      setError(error instanceof Error ? error.message : '密码修改失败，请稍后重试');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] px-4">
      <form onSubmit={submit} className="w-full max-w-[400px] space-y-4 rounded-lg border bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold">设置新密码</h1>
        <p className="text-sm text-slate-600">首次使用临时密码登录，请设置新密码后重新登录。</p>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <Label htmlFor="first-password">新密码</Label>
        <Input id="first-password" type="password" autoComplete="new-password" minLength={6} maxLength={1024}
          value={password} onChange={event => setPassword(event.target.value)} required />
        <Label htmlFor="first-password-confirmation">确认新密码</Label>
        <Input id="first-password-confirmation" type="password" autoComplete="new-password" minLength={6} maxLength={1024}
          value={confirmation} onChange={event => setConfirmation(event.target.value)} required />
        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" disabled={saving} onClick={() => void onSignOut()}>退出登录</Button>
          <Button type="submit" disabled={saving}>{saving ? '正在保存…' : '保存新密码'}</Button>
        </div>
      </form>
    </div>
  );
}
