'use client';

import { useCallback, useEffect, useState } from 'react';
import { Edit, Plus, Store, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface ShopNameItem {
  id: string;
  name: string;
  created_at: string;
}

interface Props {
  sessionToken: string;
}

export default function ShopBasicDataTab({ sessionToken }: Props) {
  const [shops, setShops] = useState<ShopNameItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editingShop, setEditingShop] = useState<ShopNameItem | null>(null);
  const [shopName, setShopName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadShops = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/shop-names', { headers: { 'x-session': sessionToken } });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || '店铺名称列表加载失败');
      setShops(data.data || []);
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : '店铺名称列表加载失败');
    } finally {
      setLoading(false);
    }
  }, [sessionToken]);

  useEffect(() => { loadShops(); }, [loadShops]);

  const resetForm = () => {
    setEditingShop(null);
    setShopName('');
    setError('');
  };

  const openCreate = () => {
    resetForm();
    setShowDialog(true);
  };

  const openEdit = (shop: ShopNameItem) => {
    setEditingShop(shop);
    setShopName(shop.name);
    setError('');
    setShowDialog(true);
  };

  const saveShop = async () => {
    const name = shopName.trim();
    if (!name) {
      setError('请输入店铺名称');
      return;
    }
    if (!sessionToken) {
      setError('登录已失效，请重新登录');
      return;
    }

    try {
      setSaving(true);
      setError('');
      const res = await fetch('/api/shop-names', {
        method: editingShop ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', 'x-session': sessionToken },
        body: JSON.stringify({ id: editingShop?.id, name }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || '保存店铺名称失败');
      setShowDialog(false);
      resetForm();
      await loadShops();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : '保存店铺名称失败');
    } finally {
      setSaving(false);
    }
  };

  const deleteShop = async (shop: ShopNameItem) => {
    if (!confirm(`确定从基础资料中删除“${shop.name}”吗？已创建的扑克/巡店店铺不会被删除。`)) return;
    try {
      const res = await fetch(`/api/shop-names?id=${encodeURIComponent(shop.id)}`, {
        method: 'DELETE',
        headers: { 'x-session': sessionToken },
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || '删除店铺名称失败');
      await loadShops();
    } catch (deleteError) {
      alert(deleteError instanceof Error ? deleteError.message : '删除店铺名称失败');
    }
  };

  return (
    <>
      <Card className="apple-card border-slate-700/80 bg-slate-800/75">
        <CardHeader className="flex flex-row items-center justify-between px-4 py-3">
          <div>
            <CardTitle className="text-sm font-medium text-white">店铺名称列表</CardTitle>
            <p className="mt-1 text-xs text-slate-400">这里只维护店铺名称，品牌、平台和负责人在创建业务店铺时再选择</p>
          </div>
          <Button onClick={openCreate} className="h-8 bg-blue-600 text-xs hover:bg-blue-500">
            <Plus className="mr-1.5 h-3.5 w-3.5" />添加店铺
          </Button>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          {error && !showDialog && <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>}
          <Table className="border-dashed">
            <TableHeader><TableRow className="border-dashed border-slate-700">
              <TableHead className="border-r border-dashed border-slate-700 py-2 text-xs text-white">店铺名称</TableHead>
              <TableHead className="border-r border-dashed border-slate-700 py-2 text-xs text-white">创建时间</TableHead>
              <TableHead className="py-2 text-right text-xs text-white">操作</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={3} className="py-8 text-center text-xs text-slate-400">加载中...</TableCell></TableRow>
              ) : shops.length === 0 ? (
                <TableRow><TableCell colSpan={3} className="py-8 text-center text-xs text-slate-500">暂无店铺名称，点击右上角添加</TableCell></TableRow>
              ) : shops.map((shop) => (
                <TableRow key={shop.id} className="border-dashed border-slate-700">
                  <TableCell className="border-r border-dashed border-slate-700 py-2 text-sm font-medium text-white">{shop.name}</TableCell>
                  <TableCell className="border-r border-dashed border-slate-700 py-2 text-xs text-slate-400">{new Date(shop.created_at).toLocaleDateString('zh-CN')}</TableCell>
                  <TableCell className="py-2 text-right"><div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(shop)} className="h-7 w-7 p-0"><Edit className="h-3.5 w-3.5" /></Button>
                    <Button variant="ghost" size="sm" onClick={() => deleteShop(shop)} className="h-7 w-7 p-0"><Trash2 className="h-3.5 w-3.5 text-red-400" /></Button>
                  </div></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={showDialog} onOpenChange={(open) => { setShowDialog(open); if (!open) resetForm(); }}>
        <DialogContent className="apple-card border-slate-700 bg-slate-800 sm:max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2 text-white"><Store className="h-5 w-5 text-blue-400" />{editingShop ? '编辑店铺名称' : '添加店铺名称'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <Label className="text-white">店铺名称 *</Label>
              <Input value={shopName} onChange={(event) => setShopName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') saveShop(); }} placeholder="请输入店铺名称" className="border-slate-600 bg-slate-700 text-white placeholder:text-slate-400" autoFocus />
            </div>
            {error && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>}
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setShowDialog(false)} className="border-slate-600 text-slate-300 hover:bg-slate-700">取消</Button>
            <Button onClick={saveShop} disabled={saving} className="bg-blue-600 hover:bg-blue-500">{saving ? '保存中...' : editingShop ? '保存' : '创建'}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
