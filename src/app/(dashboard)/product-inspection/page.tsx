'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Search, Plus, Save, Trash2, X, Download, Upload } from 'lucide-react';
import PlanningTable from './PlanningTable';

interface ProductInfo {
  id: string;
  brand: string;
  platform: string;
  productName: string;
  shop?: string;
  remark?: string;
}

export default function ProductInspectionPage() {
  const { session } = useAuth();
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);

  // 产品筛选
  const [filterBrand, setFilterBrand] = useState('');
  const [filterPlatform, setFilterPlatform] = useState('');
  const [filterProduct, setFilterProduct] = useState('');

  // 产品信息管理
  const [products, setProducts] = useState<ProductInfo[]>([]);
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showProductList, setShowProductList] = useState(false);
  const [newProduct, setNewProduct] = useState({ brand: '', platform: '', productName: '' });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  // 加载产品数据和勾选状态
  useEffect(() => {
    const loadData = async () => {
      if (!session) return;
      try {
        // 加载产品列表
        const productsRes = await fetch('/api/products', {
          headers: { 'x-session': session.access_token || '' },
        });
        if (productsRes.ok) {
          const productsData = await productsRes.json();
          if (productsData.success && productsData.data && productsData.data.length > 0) {
            const loadedProducts: ProductInfo[] = productsData.data.map((p: any) => ({
              id: p.id.toString(),
              brand: p.brand,
              platform: p.platform,
              productName: p.product_name,
            }));
            setProducts(loadedProducts);

            // 加载勾选的产品
            const selectedRes = await fetch('/api/product-inspection/selected-products', {
              headers: { 'x-session': session.access_token || '' },
            });
            if (selectedRes.ok) {
              const selectedData = await selectedRes.json();
              if (selectedData.success && selectedData.data) {
                // 只保留仍然存在的产品的勾选状态
                const validProductIds = loadedProducts.map((p: ProductInfo) => p.id);
                const validSelected = selectedData.data.filter((id: string) => validProductIds.includes(id));
                setSelectedProducts(validSelected);
              }
            }
          } else {
            // 默认测试数据
            setProducts([
              { id: '1', brand: '品牌 A', platform: '天猫', productName: '产品 1' },
              { id: '2', brand: '品牌 A', platform: '京东', productName: '产品 2' },
              { id: '3', brand: '品牌 B', platform: '天猫', productName: '产品 3' },
            ]);
            setSelectedProducts(['1', '2']);
          }
        } else {
          // 默认测试数据
          setProducts([
            { id: '1', brand: '品牌 A', platform: '天猫', productName: '产品 1' },
            { id: '2', brand: '品牌 A', platform: '京东', productName: '产品 2' },
            { id: '3', brand: '品牌 B', platform: '天猫', productName: '产品 3' },
          ]);
          setSelectedProducts(['1', '2']);
        }
      } catch (error) {
        console.error('加载数据失败:', error);
        // 默认测试数据
        setProducts([
          { id: '1', brand: '品牌 A', platform: '天猫', productName: '产品 1' },
          { id: '2', brand: '品牌 A', platform: '京东', productName: '产品 2' },
          { id: '3', brand: '品牌 B', platform: '天猫', productName: '产品 3' },
        ]);
        setSelectedProducts(['1', '2']);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [session]);

  const handleYearMonthChange = (newYear: number, newMonth: number) => {
    let y = newYear;
    let m = newMonth;
    
    if (m < 1) {
      m = 12;
      y = y - 1;
    } else if (m > 12) {
      m = 1;
      y = y + 1;
    }
    
    setYear(y);
    setMonth(m);
  };

  const handleAddProduct = () => {
    if (!newProduct.brand || !newProduct.platform || !newProduct.productName) return;
    setProducts([...products, { id: Date.now().toString(), ...newProduct }]);
    setNewProduct({ brand: '', platform: '', productName: '' });
    setShowAddModal(false);
  };

  const handleRemoveProduct = async (id: string) => {
    if (!session) return;
    if (!confirm('确定要删除这个产品吗？')) return;
    try {
      const res = await fetch(`/api/products?id=${id}`, {
        method: 'DELETE',
        headers: { 'x-session': session.access_token || '' },
      });
      const data = await res.json();
      if (data.success) {
        const newProducts = products.filter(p => p.id !== id);
        const newSelected = selectedProducts.filter(pid => pid !== id);
        setProducts(newProducts);
        setSelectedProducts(newSelected);

        // 保存勾选状态
        await fetch('/api/product-inspection/selected-products', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-session': session.access_token || '',
          },
          body: JSON.stringify({ productIds: newSelected }),
        });
      } else {
        alert('删除失败：' + (data.error || '未知错误'));
      }
    } catch (error) {
      console.error('删除失败:', error);
      alert('删除失败');
    }
  };

  const handleToggleProduct = async (id: string) => {
    const newSelected = selectedProducts.includes(id)
      ? selectedProducts.filter(pid => pid !== id)
      : [...selectedProducts, id];
    setSelectedProducts(newSelected);

    // 保存到服务器
    if (session) {
      try {
        await fetch('/api/product-inspection/selected-products', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-session': session.access_token || '',
          },
          body: JSON.stringify({ productIds: newSelected }),
        });
      } catch (error) {
        console.error('保存勾选状态失败:', error);
      }
    }
  };

  const handleSelectAll = async () => {
    const newSelected = selectedProducts.length === filteredProducts.length
      ? []
      : filteredProducts.map(p => p.id);
    setSelectedProducts(newSelected);

    // 保存到服务器
    if (session) {
      try {
        await fetch('/api/product-inspection/selected-products', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-session': session.access_token || '',
          },
          body: JSON.stringify({ productIds: newSelected }),
        });
      } catch (error) {
        console.error('保存勾选状态失败:', error);
      }
    }
  };

  const handleSaveProducts = async () => {
    if (!session) return;
    setSaving(true);
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-session': session.access_token || '' },
        body: JSON.stringify({ products }),
      });
      const data = await res.json();
      if (data.success) {
        alert('保存成功');
        // 保存成功后重新加载数据
        const productsRes = await fetch('/api/products', {
          headers: { 'x-session': session.access_token || '' },
        });
        if (productsRes.ok) {
          const productsData = await productsRes.json();
          if (productsData.success && productsData.data && productsData.data.length > 0) {
            const loadedProducts: ProductInfo[] = productsData.data.map((p: any) => ({
              id: p.id.toString(),
              brand: p.brand,
              platform: p.platform,
              productName: p.product_name,
            }));
            setProducts(loadedProducts);
          }
        }
      } else {
        alert('保存失败：' + (data.error || '未知错误'));
      }
    } catch (error) { console.error('保存失败:', error); alert('保存失败'); }
    finally { setSaving(false); }
  };

  const handleExport = () => {
    if (products.length === 0) { alert('没有数据可导出'); return; }
    const headers = ['品牌', '平台', '产品名称'];
    const rows = products.map(p => [p.brand, p.platform, p.productName]);
    const csvContent = [headers.join(','), ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `巡店产品_${new Date().toISOString().split('T')[0]}.csv`; link.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      const text = await file.text(); const cleanText = text.replace(/^\uFEFF/, '');
      const lines = cleanText.split('\n').filter(line => line.trim());
      if (lines.length < 2) { alert('文件为空或格式不正确'); return; }
      const parseCSVLine = (line: string) => {
        const result: string[] = []; let current = ''; let inQuotes = false;
        for (let i = 0; i < line.length; i++) { const char = line[i]; if (char === '"') { if (inQuotes && line[i + 1] === '"') { current += '"'; i++; } else { inQuotes = !inQuotes; } } else if (char === ',' && !inQuotes) { result.push(current.trim()); current = ''; } else { current += char; } }
        result.push(current.trim()); return result;
      };
      const dataLines = lines.slice(1); if (!confirm(`确定要导入 ${dataLines.length} 条产品记录吗？`)) { e.target.value = ''; return; }
      const importedProducts: ProductInfo[] = [];
      for (const line of dataLines) {
        const cols = parseCSVLine(line); if (cols.length < 3) continue;
        const [brand, platform, productName] = cols;
        importedProducts.push({ id: Date.now().toString() + Math.random(), brand, platform, productName });
      }
      setProducts([...products, ...importedProducts]);
      alert(`导入完成！成功导入 ${importedProducts.length} 条记录`);
    } catch (error) { console.error('导入失败:', error); alert('导入失败，请检查文件格式'); }
    finally { e.target.value = ''; }
  };

  // 根据筛选的品牌获取平台列表
  const filteredPlatforms = filterBrand 
    ? [...new Set(products.filter(p => p.brand === filterBrand).map(p => p.platform))]
    : [...new Set(products.map(p => p.platform))];
  
  // 根据筛选条件过滤产品列表
  const filteredProducts = products.filter(p => {
    if (filterBrand && p.brand !== filterBrand) return false;
    if (filterPlatform && p.platform !== filterPlatform) return false;
    if (filterProduct && p.productName !== filterProduct) return false;
    return true;
  });

  // 获取唯一的品牌列表（根据筛选条件）
  const uniqueBrands = [...new Set(filteredProducts.map(p => p.brand))];
  
  // 品牌颜色映射（为不同品牌分配不同颜色）
  const brandColors: Record<string, string> = {
    'Bicycle': 'bg-purple-600',
    '凤凰': 'bg-blue-600',
    '永久': 'bg-green-600',
    '捷安特': 'bg-orange-600',
    '美利达': 'bg-pink-600',
    '喜德盛': 'bg-indigo-600',
    '崔克': 'bg-red-600',
    '闪电': 'bg-yellow-600',
  };
  
  // 为未预设的品牌动态分配颜色
  const getBrandColor = (brand: string) => {
    if (brandColors[brand]) return brandColors[brand];
    const colors = ['bg-purple-600', 'bg-blue-600', 'bg-green-600', 'bg-orange-600', 'bg-pink-600', 'bg-indigo-600', 'bg-red-600', 'bg-yellow-600', 'bg-teal-600', 'bg-cyan-600'];
    const index = uniqueBrands.indexOf(brand) % colors.length;
    return colors[index];
  };

  return (
    <div className="ops-page space-y-5">
      {/* 产品筛选和管理区域 */}
      <Card className="ops-section">
        <CardHeader>
          <div className="ops-kicker">扑克业务资料</div>
          <CardTitle className="text-white text-lg">产品管理</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* 产品筛选 */}
          <div className="ops-filter-panel flex flex-wrap items-center gap-4 p-3">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400" />
              <span className="text-sm text-slate-300">筛选：</span>
            </div>
            <select
              value={filterBrand}
              onChange={(e) => { setFilterBrand(e.target.value); setFilterPlatform(''); setFilterProduct(''); }}
              className="h-8 bg-[#334155] border border-slate-600 text-white rounded px-3 text-sm"
            >
              <option value="">全部品牌</option>
              {uniqueBrands.map(brand => (
                <option key={brand} value={brand}>{brand}</option>
              ))}
            </select>
            <select
              value={filterPlatform}
              onChange={(e) => { setFilterPlatform(e.target.value); setFilterProduct(''); }}
              className="h-8 bg-[#334155] border border-slate-600 text-white rounded px-3 text-sm"
            >
              <option value="">全部平台</option>
              {filteredPlatforms.map(platform => (
                <option key={platform} value={platform}>{platform}</option>
              ))}
            </select>
            <select
              value={filterProduct}
              onChange={(e) => setFilterProduct(e.target.value)}
              className="h-8 bg-[#334155] border border-slate-600 text-white rounded px-3 text-sm"
            >
              <option value="">全部产品</option>
              {filteredProducts.map(product => (
                <option key={product.id} value={product.productName}>{product.productName}</option>
              ))}
            </select>
          </div>

          {/* 产品管理按钮 */}
          <div className="flex items-center gap-3 border-t border-slate-700 pt-4">
            <Button size="sm" onClick={() => setShowAddModal(true)} className="h-8 bg-green-600 hover:bg-green-700">
              <Plus className="w-4 h-4 mr-1" />新增产品
            </Button>
            <Button size="sm" onClick={() => setShowProductList(!showProductList)} className="h-8 bg-slate-600 hover:bg-slate-700">
              {showProductList ? '隐藏' : '查看'}产品列表
            </Button>
            <Button size="sm" onClick={handleSaveProducts} disabled={saving} className="h-8 bg-blue-600 hover:bg-blue-700">
              <Save className="w-4 h-4 mr-1" />{saving ? '保存中...' : '保存'}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                const csvContent = products.map(p =>
                  [p.productName, p.brand, p.platform, p.shop, p.remark].join(',')
                ).join('\n');
                const BOM = '\uFEFF';
                const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = `巡店产品_${new Date().toISOString().split('T')[0]}.csv`;
                link.click();
                URL.revokeObjectURL(url);
              }}
              className="h-8 bg-blue-500 hover:bg-blue-600"
            >
              <Download className="w-4 h-4 mr-1" />导出
            </Button>
            <Button
              size="sm"
              onClick={() => {
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = '.csv';
                input.onchange = (e) => {
                  const file = (e.target as HTMLInputElement).files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = (event) => {
                    try {
                      const text = event.target?.result as string;
                      const lines = text.replace(/^\uFEFF/, '').split('\n').filter(l => l.trim());
                      if (lines.length === 0) {
                        alert('文件为空');
                        return;
                      }
                      const importedProducts = lines.slice(1).map((line, idx) => {
                        const parts = line.split(',');
                        return {
                          id: `imported-${Date.now()}-${idx}`,
                          productName: parts[0] || '',
                          brand: parts[1] || '',
                          platform: parts[2] || '',
                          shop: parts[3] || '',
                          remark: parts[4] || '',
                        };
                      });
                      if (window.confirm(`确认导入 ${importedProducts.length} 个产品？将覆盖当前数据。`)) {
                        setProducts(importedProducts);
                        setTimeout(() => handleSaveProducts(), 100);
                      }
                    } catch (err) {
                      console.error('导入失败:', err);
                      alert('导入失败，请检查文件格式');
                    }
                  };
                  reader.readAsText(file);
                };
                input.click();
              }}
              className="h-8 bg-green-500 hover:bg-green-600"
            >
              <Upload className="w-4 h-4 mr-1" />导入
            </Button>
            <Button size="sm" onClick={handleExport} className="h-8 bg-slate-600 hover:bg-slate-700 border border-slate-500">
              <Download className="w-4 h-4 mr-1" />导出
            </Button>
            <Button size="sm" onClick={() => document.getElementById('import-product-file-input')?.click()} className="h-8 bg-slate-600 hover:bg-slate-700 border border-slate-500">
              <Upload className="w-4 h-4 mr-1" />导入
            </Button>
            <input id="import-product-file-input" type="file" accept=".csv" className="hidden" onChange={handleImport} />
            <span className="text-sm text-slate-400">共 {products.length} 个产品</span>
          </div>

          {/* 产品列表（隐藏式） */}
          {showProductList && products.length > 0 && (
            <div className="border-t border-slate-700 pt-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-slate-300">产品列表：</span>
                  <button
                    onClick={handleSelectAll}
                    className="text-xs text-blue-400 hover:text-blue-300"
                  >
                    {selectedProducts.length === filteredProducts.length ? '取消全选' : '全选'}
                  </button>
                  <span className="text-xs text-slate-400">
                    已选 {selectedProducts.length} / {filteredProducts.length}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 max-h-64 overflow-y-auto">
                {uniqueBrands.map(brand => {
                  const brandProducts = filteredProducts.filter(p => p.brand === brand);
                  if (brandProducts.length === 0) return null;
                  return (
                    <div key={brand} className="bg-[#334155] rounded-lg p-2">
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`${getBrandColor(brand)} px-2 py-0.5 rounded text-xs font-medium text-white`}>
                          {brand}
                        </span>
                        <span className="text-xs text-slate-400">
                          {brandProducts.filter(p => selectedProducts.includes(p.id)).length} / {brandProducts.length}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {brandProducts.map((product) => (
                          <div key={product.id} className="flex items-center gap-1 bg-[#1e293b] rounded px-1.5 py-1">
                            <input
                              type="checkbox"
                              checked={selectedProducts.includes(product.id)}
                              onChange={() => handleToggleProduct(product.id)}
                              className="w-3 h-3 rounded border-slate-600 bg-[#0f172a] text-blue-600 focus:ring-blue-500 focus:ring-offset-0"
                            />
                            <div className="flex items-center gap-1 text-xs text-white">
                              <span className="bg-blue-600 px-1 py-0.5 rounded text-[10px]">{product.platform}</span>
                              <span className="font-medium text-[11px]">{product.productName}</span>
                            </div>
                            <button
                              onClick={() => handleRemoveProduct(product.id)}
                              className="text-red-400 hover:text-red-300"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 新增产品弹窗 */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-[#1e293b] rounded-lg p-6 w-96 border border-slate-700">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">新增产品</h3>
              <button
                onClick={() => { setShowAddModal(false); setNewProduct({ brand: '', platform: '', productName: '' }); }}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-slate-300 mb-1">品牌</label>
                <Input
                  placeholder="请输入品牌名称"
                  value={newProduct.brand}
                  onChange={(e) => setNewProduct({ ...newProduct, brand: e.target.value })}
                  className="bg-[#334155] border-slate-600 text-white placeholder:text-slate-400"
                />
              </div>
              <div>
                <label className="block text-sm text-slate-300 mb-1">平台</label>
                <Input
                  placeholder="请输入平台名称"
                  value={newProduct.platform}
                  onChange={(e) => setNewProduct({ ...newProduct, platform: e.target.value })}
                  className="bg-[#334155] border-slate-600 text-white placeholder:text-slate-400"
                />
              </div>
              <div>
                <label className="block text-sm text-slate-300 mb-1">产品名称</label>
                <Input
                  placeholder="请输入产品名称"
                  value={newProduct.productName}
                  onChange={(e) => setNewProduct({ ...newProduct, productName: e.target.value })}
                  className="bg-[#334155] border-slate-600 text-white placeholder:text-slate-400"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <Button
                  variant="outline"
                  onClick={() => { setShowAddModal(false); setNewProduct({ brand: '', platform: '', productName: '' }); }}
                  className="border-slate-600 text-slate-300 hover:bg-slate-700"
                >
                  取消
                </Button>
                <Button
                  onClick={handleAddProduct}
                  disabled={!newProduct.brand || !newProduct.platform || !newProduct.productName}
                  className="bg-green-600 hover:bg-green-700"
                >
                  确定
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 产品巡视 - 每个选中的产品生成一个独立的表格 */}
      {products.filter(p => selectedProducts.includes(p.id)).map(product => (
        <PlanningTable
          key={product.id}
          title={`${product.brand} - ${product.platform} - ${product.productName}`}
          apiPath="/api/product-inspection/design-arrangements"
          year={year}
          month={month}
          onYearMonthChange={handleYearMonthChange}
          colorScheme="purple"
          productId={product.id}
          products={products}
        />
      ))}

      {/* 未选择产品时的提示 */}
      {selectedProducts.length === 0 && (
        <Card className="bg-[#1e293b] border-0">
          <CardContent className="py-12 text-center">
            <p className="text-slate-400">请在上方产品列表中选择产品，每个产品将生成独立的巡视表格</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
