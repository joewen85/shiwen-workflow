'use client';

import { useCallback, useEffect, useState } from 'react';
import { Edit, Package, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface ProductTagItem {
  id: string;
  name: string;
  created_at: string;
}

export default function ProductTagBasicDataTab({ sessionToken }: { sessionToken: string }) {
  const [items, setItems] = useState<ProductTagItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editingItem, setEditingItem] = useState<ProductTagItem | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadItems = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/product-tags', { headers: { 'x-session': sessionToken }, cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || '产品标签加载失败');
      setItems(result.data || []);
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : '产品标签加载失败');
    } finally {
      setLoading(false);
    }
  }, [sessionToken]);

  useEffect(() => { loadItems(); }, [loadItems]);

  const closeDialog = () => {
    setShowDialog(false);
    setEditingItem(null);
    setName('');
    setError('');
  };

  const saveItem = async () => {
    const productName = name.trim();
    if (!productName) {
      setError('请输入产品名称');
      return;
    }
    try {
      setSaving(true);
      setError('');
      const response = await fetch('/api/product-tags', {
        method: editingItem ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', 'x-session': sessionToken },
        body: JSON.stringify({ id: editingItem?.id, name: productName }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || '产品标签保存失败');
      closeDialog();
      await loadItems();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : '产品标签保存失败');
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async (item: ProductTagItem) => {
    if (!confirm(`确定删除产品标签“${item.name}”吗？店铺上已选择的同名标签也会移除。`)) return;
    try {
      const response = await fetch(`/api/product-tags?id=${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
        headers: { 'x-session': sessionToken },
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || '产品标签删除失败');
      await loadItems();
    } catch (deleteError) {
      alert(deleteError instanceof Error ? deleteError.message : '产品标签删除失败');
    }
  };

  return (
    <>
      <Card className="apple-card border-slate-700/80 bg-slate-800/75">
        <CardHeader className="flex flex-row items-center justify-between px-4 py-3">
          <div>
            <CardTitle className="text-sm font-medium text-white">产品标签列表</CardTitle>
            <p className="mt-1 text-xs text-slate-400">统一维护每日巡事店铺可选择的产品标签</p>
          </div>
          <Button onClick={() => { setEditingItem(null); setName(''); setError(''); setShowDialog(true); }} className="h-8 bg-cyan-600 text-xs hover:bg-cyan-500">
            <Plus className="mr-1.5 h-3.5 w-3.5" />添加产品
          </Button>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          {error && !showDialog && <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>}
          <Table className="border-dashed">
            <TableHeader><TableRow className="border-dashed border-slate-700">
              <TableHead className="border-r border-dashed border-slate-700 py-2 text-xs text-white">产品名称</TableHead>
              <TableHead className="border-r border-dashed border-slate-700 py-2 text-xs text-white">创建时间</TableHead>
              <TableHead className="py-2 text-right text-xs text-white">操作</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={3} className="py-8 text-center text-xs text-slate-400">加载中...</TableCell></TableRow>
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={3} className="py-8 text-center text-xs text-slate-500">暂无产品标签，点击右上角添加</TableCell></TableRow>
              ) : items.map(item => (
                <TableRow key={item.id} className="border-dashed border-slate-700">
                  <TableCell className="border-r border-dashed border-slate-700 py-2 text-sm font-medium text-white">{item.name}</TableCell>
                  <TableCell className="border-r border-dashed border-slate-700 py-2 text-xs text-slate-400">{new Date(item.created_at).toLocaleDateString('zh-CN')}</TableCell>
                  <TableCell className="py-2 text-right"><div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" onClick={() => { setEditingItem(item); setName(item.name); setError(''); setShowDialog(true); }} className="h-7 w-7 p-0"><Edit className="h-3.5 w-3.5" /></Button>
                    <Button variant="ghost" size="sm" onClick={() => deleteItem(item)} className="h-7 w-7 p-0"><Trash2 className="h-3.5 w-3.5 text-red-400" /></Button>
                  </div></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={showDialog} onOpenChange={open => { if (!open) closeDialog(); else setShowDialog(true); }}>
        <DialogContent className="apple-card border-slate-700 bg-slate-800 sm:max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2 text-white"><Package className="h-5 w-5 text-cyan-400" />{editingItem ? '编辑产品标签' : '添加产品标签'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <Label className="text-white">产品名称 *</Label>
              <Input value={name} onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') saveItem(); }} placeholder="例如：扑克牌、塔罗牌、配件" className="border-slate-600 bg-slate-700 text-white placeholder:text-slate-400" autoFocus />
            </div>
            {error && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>}
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={closeDialog} className="border-slate-600 text-slate-300 hover:bg-slate-700">取消</Button>
            <Button onClick={saveItem} disabled={saving} className="bg-cyan-600 hover:bg-cyan-500">{saving ? '保存中...' : '保存'}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

