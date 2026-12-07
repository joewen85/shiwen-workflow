import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function ResetPasswordDialog({ userId, name, token, supportsFirstLoginChange, onClose, onSuccess }: {
  userId: string;
  name: string;
  token: string;
  supportsFirstLoginChange: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [mustChange, setMustChange] = useState(false);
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
      const response = await fetch('/api/users/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-session': token },
        body: JSON.stringify({ id: userId, password, must_change_password: mustChange }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      onSuccess();
    } catch (error) {
      setError(error instanceof Error ? error.message : '密码重置失败，请稍后重试');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>重置密码</DialogTitle>
          <DialogDescription>为 {name} 设置新的登录密码。</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <Label htmlFor="reset-password">新密码</Label>
          <Input id="reset-password" type="password" autoComplete="new-password" minLength={6} maxLength={1024}
            value={password} onChange={event => setPassword(event.target.value)} required />
          <Label htmlFor="reset-password-confirmation">确认新密码</Label>
          <Input id="reset-password-confirmation" type="password" autoComplete="new-password" minLength={6} maxLength={1024}
            value={confirmation} onChange={event => setConfirmation(event.target.value)} required />
          {supportsFirstLoginChange && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={mustChange} onChange={event => setMustChange(event.target.checked)} />
              要求下次登录时修改密码
            </label>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>取消</Button>
            <Button type="submit" disabled={saving}>{saving ? '正在重置…' : '重置密码'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
