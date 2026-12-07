'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Check, ChevronDown, Download, Upload, Plus, EyeOff, Trash2, Save, Edit, Store } from 'lucide-react';
import { PersonBadgeList, splitPersonNames } from '@/components/ui/person-badge';
import { TaxonomyBadge } from '@/components/ui/taxonomy-badge';

interface Product {
  id: string;
  brand: string;
  platform: string;
  product_name: string; // 兼容旧组件字段，实际对应 shops.shop_name
  manager?: string;
  product_tags?: string[];
  created_at: string;
}

interface ProfileRecord {
  display_name?: string | null;
  username?: string | null;
}

interface WorkDataRecord {
  id: string;
  name: string;
}

interface ShopNameRecord {
  id: string;
  name: string;
}

interface ShopRecord {
  id: string;
  brand: string;
  platform: string;
  shop_name: string;
  owner?: string | null;
  product_tags?: string[];
  created_at: string;
}

const splitOwnerNames = (value?: string | null) =>
  String(value || '')
    .split(/[,，、]/)
    .map((name) => name.trim())
    .filter(Boolean);

interface ManagerMultiSelectProps {
  value: string[];
  options: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  emptyText?: string;
}

function ManagerMultiSelect({ value, options, onChange, placeholder = '请选择负责人', emptyText = '基础资料中暂无负责人' }: ManagerMultiSelectProps) {
  const [open, setOpen] = useState(false);

  const toggle = (name: string) => {
    onChange(value.includes(name) ? value.filter((item) => item !== name) : [...value, name]);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-10 w-full items-center justify-between gap-3 rounded-lg border border-slate-600 bg-slate-700 px-3 py-2 text-left text-sm text-white transition hover:border-slate-500 focus:border-slate-400 focus:outline-none"
      >
        <span className={value.length ? 'text-white' : 'text-slate-400'}>
          {value.length ? value.join('、') : placeholder}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute z-[70] mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-600 bg-slate-800 p-1 shadow-2xl">
          {options.length ? options.map((name) => {
            const selected = value.includes(name);
            return (
              <button
                type="button"
                key={name}
                onClick={() => toggle(name)}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-slate-200 transition hover:bg-slate-700"
              >
                <span className={`flex h-4 w-4 items-center justify-center rounded border ${selected ? 'border-slate-300 bg-slate-200 text-slate-900' : 'border-slate-500'}`}>
                  {selected && <Check className="h-3 w-3" />}
                </span>
                <span>{name}</span>
              </button>
            );
          }) : (
            <div className="px-3 py-3 text-sm text-slate-400">{emptyText}</div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ProductManagement() {
  const { session } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [allManagersList, setAllManagersList] = useState<string[]>([]);
  const [basicBrands, setBasicBrands] = useState<WorkDataRecord[]>([]);
  const [basicPlatforms, setBasicPlatforms] = useState<WorkDataRecord[]>([]);
  const [basicShopNames, setBasicShopNames] = useState<ShopNameRecord[]>([]);
  const [basicProductTags, setBasicProductTags] = useState<WorkDataRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [showList, setShowList] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  
  // 筛选
  const [brandFilter, setBrandFilter] = useState('全部品牌');
  const [platformFilter, setPlatformFilter] = useState('全部平台');
  const [productFilter, setProductFilter] = useState('所有店铺');
  const [managerFilter, setManagerFilter] = useState('全部负责人');
  
  // 新增产品表单
  const [newBrand, setNewBrand] = useState('');
  const [newPlatform, setNewPlatform] = useState('');
  const [newProduct, setNewProduct] = useState('');
  const [newManagers, setNewManagers] = useState<string[]>([]);
  const [newProductTags, setNewProductTags] = useState<string[]>([]);
  
  // 编辑表单
  const [editBrand, setEditBrand] = useState('');
  const [editPlatform, setEditPlatform] = useState('');
  const [editProductName, setEditProductName] = useState('');
  const [editManagers, setEditManagers] = useState<string[]>([]);
  const [editProductTags, setEditProductTags] = useState<string[]>([]);

  // 获取所有品牌、平台、产品用于筛选
  const allBrands = [...new Set(products.map(p => p.brand))];
  const allPlatforms = [...new Set(products.map(p => p.platform))];
  const allProducts = [...new Set(products.map(p => p.product_name))];

  useEffect(() => {
    if (session) {
      loadSelectedProducts();
      loadAllManagers();
      loadWorkData();
    }
  }, [session]);

  useEffect(() => {
    if (session) loadProducts();
  }, [session, brandFilter, platformFilter, productFilter, managerFilter]);

  const loadAllManagers = async () => {
    if (!session) return;
    try {
      const res = await fetch('/api/profiles', {
        headers: { 'x-session': session.access_token },
      });
      const data = await res.json();
      if (data.success) {
        setAllManagersList([...new Set<string>((data.data || [])
          .map((item: ProfileRecord) => item.display_name || item.username)
          .filter(Boolean))]);
      }
    } catch (error) {
      console.error('加载负责人列表失败:', error);
    }
  };

  const loadWorkData = async () => {
    if (!session) return;
    try {
      const headers = { 'x-session': session.access_token };
      const [workDataRes, shopNamesRes, productTagsRes] = await Promise.all([
        fetch('/api/work-data', { headers }),
        fetch('/api/shop-names', { headers }),
        fetch('/api/product-tags', { headers, cache: 'no-store' }),
      ]);
      const [workData, shopNames, productTags] = await Promise.all([workDataRes.json(), shopNamesRes.json(), productTagsRes.json()]);
      if (workDataRes.ok) {
        setBasicBrands(workData.brands || []);
        setBasicPlatforms(workData.platforms || []);
      }
      if (shopNamesRes.ok && shopNames.success) setBasicShopNames(shopNames.data || []);
      if (productTagsRes.ok && productTags.success) setBasicProductTags(productTags.data || []);
    } catch (error) {
      console.error('加载店铺基础资料失败:', error);
    }
  };

  const loadSelectedProducts = async () => {
    try {
      const saved = window.localStorage.getItem('work-planning-selected-shops');
      setSelectedProducts(saved ? JSON.parse(saved) : []);
    } catch (error) {
      console.error('加载选中店铺失败:', error);
      setSelectedProducts([]);
    }
  };

  const loadProducts = async () => {
    if (!session) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (brandFilter !== '全部品牌') params.set('brand', brandFilter);
      if (platformFilter !== '全部平台') params.set('platform', platformFilter);
      if (productFilter !== '所有店铺') params.set('shopName', productFilter);
      if (managerFilter !== '全部负责人') params.set('owner', managerFilter);

      const res = await fetch(`/api/shops?${params}`, {
        headers: { 'x-session': session.access_token },
      });
      const data = await res.json();
      if (data.success) {
        const products = (data.data || []).map((shop: ShopRecord) => ({
          id: shop.id,
          brand: shop.brand,
          platform: shop.platform,
          product_name: shop.shop_name,
          manager: shop.owner,
          product_tags: shop.product_tags || [],
          created_at: shop.created_at,
        }));
        setProducts(products);
      }
    } catch (error) {
      console.error('加载店铺失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddProduct = async () => {
    if (adding) return;

    const brand = newBrand.trim();
    const platform = newPlatform.trim();
    const shopName = newProduct.trim();
    const owner = newManagers.join(', ');
    if (!brand || !platform || !shopName || !owner) {
      setAddError('请填写品牌、平台、店铺名称和负责人');
      return;
    }
    if (!session?.access_token) {
      setAddError('登录已失效，请重新登录后再新增店铺');
      return;
    }

    setAdding(true);
    setAddError('');
    try {
      const res = await fetch('/api/shops', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({ shops: [{
          brand,
          platform,
          shop_name: shopName,
          owner,
          product_tags: newProductTags,
        }] }),
      });

      const responseText = await res.text();
      let data: { success?: boolean; error?: string } | null = null;
      try {
        data = responseText ? JSON.parse(responseText) : null;
      } catch {
        data = null;
      }
      if (res.ok && data?.success) {
        setShowAddModal(false);
        setNewBrand('');
        setNewPlatform('');
        setNewProduct('');
        setNewManagers([]);
        setNewProductTags([]);
        await loadProducts();
      } else {
        const message = data?.error
          || (responseText && !responseText.trimStart().startsWith('<') ? responseText.slice(0, 200) : '')
          || `添加失败（HTTP ${res.status}）`;
        setAddError(message);
      }
    } catch (error) {
      console.error('添加店铺失败:', error);
      setAddError('添加失败：' + (error instanceof Error ? error.message : String(error)));
    } finally {
      setAdding(false);
    }
  };

  const handleEditProduct = (product: Product) => {
    setEditProduct(product);
    setEditBrand(product.brand);
    setEditPlatform(product.platform);
    setEditProductName(product.product_name);
    setEditManagers(splitOwnerNames(product.manager));
    setEditProductTags(product.product_tags || []);
    setShowEditModal(true);
  };

  const handleSaveEdit = async () => {
    if (!session || !editProduct || !editBrand || !editPlatform || !editProductName || editManagers.length === 0) {
      alert('请填写品牌、平台、店铺名称和负责人');
      return;
    }

    try {
      const res = await fetch('/api/shops', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({ shops: [{
          id: editProduct.id,
          brand: editBrand,
          platform: editPlatform,
          shop_name: editProductName,
          owner: editManagers.join(', '),
          product_tags: editProductTags,
        }] }),
      });

      const data = await res.json();
      if (data.success) {
        setShowEditModal(false);
        setEditProduct(null);
        await loadProducts();
      } else {
        alert(`修改失败：${data.error}`);
      }
    } catch (error) {
      console.error('修改店铺失败:', error);
      alert('修改失败');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!confirm('确定删除这个店铺吗？')) return;

    try {
      const res = await fetch(`/api/shops?ids=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'x-session': session!.access_token },
      });

      const data = await res.json();
      if (data.success) {
        await loadProducts();
      } else {
        alert(`删除失败：${data.error}`);
      }
    } catch (error) {
      console.error('删除店铺失败:', error);
      alert('删除失败');
    }
  };

  const handleBatchDelete = async () => {
    if (!confirm(`确定删除选中的 ${selectedProducts.length} 个店铺吗？`)) return;

    try {
      let successCount = 0;
      for (const id of selectedProducts) {
        const res = await fetch(`/api/shops?ids=${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { 'x-session': session!.access_token },
        });
        const data = await res.json();
        if (data.success) successCount++;
      }
      
      if (successCount > 0) {
        setSelectedProducts([]);
        await loadProducts();
      } else {
        alert('删除失败');
      }
    } catch (error) {
      console.error('批量删除店铺失败:', error);
      alert('删除失败');
    }
  };

  const handleSave = async () => {
    if (selectedProducts.length === 0) {
      alert('请先选择店铺');
      return;
    }

    try {
      window.localStorage.setItem('work-planning-selected-shops', JSON.stringify(selectedProducts));
      alert(`已保存 ${selectedProducts.length} 个店铺`);
    } catch (error) {
      console.error('保存店铺失败:', error);
      alert('保存失败');
    }
  };

  const handleExport = () => {
    const csvContent = [
      ['品牌', '平台', '店铺名称', '负责人'].join(','),
      ...products.map(p => [p.brand, p.platform, p.product_name, p.manager || ''].join(','))
    ].join('\n');

    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `产品管理_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const text = event.target?.result as string;
          const lines = text.replace(/^\uFEFF/, '').split('\n').filter(l => l.trim());
          if (lines.length <= 1) {
            alert('文件为空或格式错误');
            return;
          }

          const importedProducts = lines.slice(1).map(line => {
            const parts = line.split(',');
            return {
              brand: parts[0]?.trim() || '',
              platform: parts[1]?.trim() || '',
              product_name: parts[2]?.trim() || '',
              manager: parts[3]?.trim() || '',
            };
          }).filter(p => p.brand && p.platform && p.product_name && p.manager);

          if (importedProducts.length === 0) {
            alert('没有有效的店铺数据');
            return;
          }

          if (!confirm(`确认导入 ${importedProducts.length} 个店铺？`)) return;

          for (const product of importedProducts) {
            await fetch('/api/shops', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-session': session!.access_token,
              },
              body: JSON.stringify({ shops: [{
                brand: product.brand,
                platform: product.platform,
                shop_name: product.product_name,
                owner: product.manager,
              }] }),
            });
          }

          await loadProducts();
          alert('导入成功');
        } catch (err) {
          console.error('导入失败:', err);
          alert('导入失败');
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const toggleSelectAll = () => {
    if (selectedProducts.length === products.length) {
      setSelectedProducts([]);
    } else {
      setSelectedProducts(products.map(p => p.id));
    }
  };

  const toggleSelectProduct = (id: string) => {
    if (selectedProducts.includes(id)) {
      setSelectedProducts(selectedProducts.filter(p => p !== id));
    } else {
      setSelectedProducts([...selectedProducts, id]);
    }
  };

  // 按品牌分组
  const groupedByBrand = products.reduce((acc, product) => {
    if (!acc[product.brand]) {
      acc[product.brand] = [];
    }
    acc[product.brand].push(product);
    return acc;
  }, {} as Record<string, Product[]>);

  return (
    <div className="rounded-2xl border border-slate-700/80 bg-slate-900 p-5 shadow-xl shadow-black/10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-700 text-slate-100">
            <Store className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-white">店铺管理</h2>
            <p className="mt-0.5 text-xs text-slate-400">统一维护扑克业务使用的品牌、平台、店铺与负责人</p>
          </div>
        </div>
        <span className="rounded-full border border-slate-600 bg-slate-800 px-3 py-1 text-xs text-slate-300">{products.length} 家店铺</span>
      </div>

      {/* 筛选 */}
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-700 bg-slate-800/70 p-3">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-400">筛选</span>
        <select
          value={brandFilter}
          onChange={(e) => setBrandFilter(e.target.value)}
          className="px-3 py-1.5 text-sm rounded bg-gray-700 text-white border border-gray-600 focus:outline-none focus:border-blue-500"
        >
          <option>全部品牌</option>
          {allBrands.map(b => <option key={b}>{b}</option>)}
        </select>
        <select
          value={platformFilter}
          onChange={(e) => setPlatformFilter(e.target.value)}
          className="px-3 py-1.5 text-sm rounded bg-gray-700 text-white border border-gray-600 focus:outline-none focus:border-blue-500"
        >
          <option>全部平台</option>
          {allPlatforms.map(p => <option key={p}>{p}</option>)}
        </select>
        <select
          value={productFilter}
          onChange={(e) => setProductFilter(e.target.value)}
          className="px-3 py-1.5 text-sm rounded bg-gray-700 text-white border border-gray-600 focus:outline-none focus:border-blue-500"
        >
          <option>所有店铺</option>
          {allProducts.map(p => <option key={p}>{p}</option>)}
        </select>
        <select
          value={managerFilter}
          onChange={(e) => setManagerFilter(e.target.value)}
          className="px-3 py-1.5 text-sm rounded bg-gray-700 text-white border border-gray-600 focus:outline-none focus:border-blue-500"
        >
          <option>全部负责人</option>
          {allManagersList.map(m => <option key={m}>{m}</option>)}
        </select>
      </div>

      {/* 操作按钮 */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setAddError('');
            setShowAddModal(true);
          }}
          className="flex h-9 items-center gap-1.5 rounded-lg bg-slate-100 px-3 text-sm font-medium text-slate-900 transition hover:bg-white"
        >
          <Plus size={14} />
          新增店铺
        </button>
        <button
          onClick={() => setShowList(!showList)}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm text-slate-200 transition hover:bg-slate-700"
        >
          <EyeOff size={14} />
          {showList ? '隐藏' : '显示'}店铺列表
        </button>
        {selectedProducts.length > 0 && (
          <button
            onClick={handleBatchDelete}
            className="px-3 py-1.5 text-sm rounded bg-red-600 hover:bg-red-700 text-white transition flex items-center gap-1"
          >
            <Trash2 size={14} />
            删除选中 ({selectedProducts.length})
          </button>
        )}
        <button
          onClick={handleSave}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm text-slate-200 transition hover:bg-slate-700"
        >
          <Save size={14} />
          保存
        </button>
        <button
          onClick={handleExport}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm text-slate-200 transition hover:bg-slate-700"
        >
          <Download size={14} />
          导出
        </button>
        <button
          onClick={handleImport}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 text-sm text-slate-200 transition hover:bg-slate-700"
        >
          <Upload size={14} />
          导入
        </button>
        {loading && <span className="ml-2 text-sm text-slate-400">正在同步店铺…</span>}
      </div>

      {/* 产品列表 */}
      {showList && (
        <div className="rounded-xl border border-slate-700 bg-slate-950/50 p-3">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-sm text-gray-300">店铺列表：</span>
            <button
              onClick={toggleSelectAll}
              className="text-xs text-blue-400 hover:text-blue-300"
            >
              {selectedProducts.length === products.length ? '取消全选' : '全选'}
            </button>
            <span className="text-xs text-gray-500">
              已选 {selectedProducts.length}/{products.length}
            </span>
          </div>

          {/* 每个品牌一张紧凑卡片，桌面端每行四个 */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries(groupedByBrand).map(([brand, brandProducts]) => {
              return (
                <div key={brand} className="rounded-xl border border-slate-700 bg-slate-800/70 p-2.5 shadow-sm">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="inline-flex w-auto max-w-[75%] rounded-md bg-slate-600 px-2 py-1 text-[11px] font-medium leading-none text-white">
                      {brand}
                    </span>
                    <span className="text-[10px] text-white/50">
                      {brandProducts.length} 家
                    </span>
                  </div>
                  <div className="space-y-1">
                    {brandProducts.map(product => (
                      <div key={product.id} className="flex items-center gap-2 rounded-lg border border-transparent bg-slate-900/40 px-2 py-1.5 transition hover:border-slate-600 hover:bg-slate-800">
                        <input
                          type="checkbox"
                          checked={selectedProducts.includes(product.id)}
                          onChange={() => toggleSelectProduct(product.id)}
                          className="w-3 h-3 rounded border-gray-600 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-xs font-medium text-white">
                          <TaxonomyBadge type="platform" value={product.platform} compact />
                          <span className="truncate">{product.product_name}</span>
                          {(product.product_tags || []).map(tag => <span key={tag} className="rounded-full border border-cyan-400/45 bg-cyan-500/15 px-1.5 py-0.5 text-[9px] text-cyan-200">{tag}</span>)}
                          <PersonBadgeList names={splitPersonNames(product.manager)} compact emptyText="未设置负责人" />
                        </span>
                        <button
                          onClick={() => handleEditProduct(product)}
                          className="text-blue-400 hover:text-blue-300 p-0.5 hover:bg-blue-900/30 rounded transition"
                          title="编辑"
                        >
                          <Edit size={12} />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(product.id)}
                          className="text-red-400 hover:text-red-300 p-0.5 hover:bg-red-900/30 rounded transition"
                          title="删除"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {products.length === 0 && (
            <div className="text-center text-gray-500 py-4 text-sm">
              暂无店铺数据
            </div>
          )}
        </div>
      )}

      {/* 新增店铺弹窗 */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-600 bg-slate-800 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">新增店铺</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              {addError && (
                <div className="rounded border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                  {addError}
                </div>
              )}
              <div>
                <label className="block text-sm text-gray-300 mb-1">品牌</label>
                <select
                  value={newBrand}
                  onChange={(e) => setNewBrand(e.target.value)}
                  className="w-full rounded-lg border border-slate-600 bg-slate-700 px-3 py-2 text-white focus:border-slate-400 focus:outline-none"
                >
                  <option value="" disabled>请选择基础资料中的品牌</option>
                  {basicBrands.map((brand) => <option key={brand.id} value={brand.name}>{brand.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-300 mb-1">平台</label>
                <select
                  value={newPlatform}
                  onChange={(e) => setNewPlatform(e.target.value)}
                  className="w-full rounded-lg border border-slate-600 bg-slate-700 px-3 py-2 text-white focus:border-slate-400 focus:outline-none"
                >
                  <option value="" disabled>请选择基础资料中的平台</option>
                  {basicPlatforms.map((platform) => <option key={platform.id} value={platform.name}>{platform.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-300 mb-1">店铺名称</label>
                <select
                  value={newProduct}
                  onChange={(e) => setNewProduct(e.target.value)}
                  className="w-full rounded-lg border border-slate-600 bg-slate-700 px-3 py-2 text-white focus:border-slate-400 focus:outline-none"
                >
                  <option value="" disabled>请选择基础资料中的店铺名称</option>
                  {basicShopNames.map((shop) => <option key={shop.id} value={shop.name}>{shop.name}</option>)}
                </select>
                {basicShopNames.length === 0 && <p className="mt-1 text-xs text-amber-300">请先到“基础资料 → 店铺”添加店铺名称</p>}
              </div>
              <div>
                <label className="mb-1 block text-sm text-gray-300">负责人（可多选）</label>
                <ManagerMultiSelect
                  value={newManagers}
                  onChange={setNewManagers}
                  options={[...new Set([...allManagersList, ...newManagers])]}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm text-gray-300">产品标签（可多选）</label>
                <ManagerMultiSelect
                  value={newProductTags}
                  onChange={setNewProductTags}
                  options={basicProductTags.map(item => item.name)}
                  placeholder="请选择产品标签"
                  emptyText="请先到基础资料 → 产品添加产品标签"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-sm rounded bg-gray-600 hover:bg-gray-700 text-white transition"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleAddProduct}
                disabled={adding}
                className="px-4 py-2 text-sm rounded bg-green-600 hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60 text-white transition"
              >
                {adding ? '正在添加…' : '确定'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 编辑店铺弹窗 */}
      {showEditModal && editProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-600 bg-slate-800 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">编辑店铺</h3>
              <button
                onClick={() => setShowEditModal(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-300 mb-1">品牌</label>
                <select
                  value={editBrand}
                  onChange={(e) => setEditBrand(e.target.value)}
                  className="w-full rounded-lg border border-slate-600 bg-slate-700 px-3 py-2 text-white focus:border-slate-400 focus:outline-none"
                >
                  {editBrand && !basicBrands.some((brand) => brand.name === editBrand) && <option value={editBrand}>{editBrand}</option>}
                  {basicBrands.map((brand) => <option key={brand.id} value={brand.name}>{brand.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-300 mb-1">平台</label>
                <select
                  value={editPlatform}
                  onChange={(e) => setEditPlatform(e.target.value)}
                  className="w-full rounded-lg border border-slate-600 bg-slate-700 px-3 py-2 text-white focus:border-slate-400 focus:outline-none"
                >
                  {editPlatform && !basicPlatforms.some((platform) => platform.name === editPlatform) && <option value={editPlatform}>{editPlatform}</option>}
                  {basicPlatforms.map((platform) => <option key={platform.id} value={platform.name}>{platform.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-300 mb-1">店铺名称</label>
                <select
                  value={editProductName}
                  onChange={(e) => setEditProductName(e.target.value)}
                  className="w-full rounded-lg border border-slate-600 bg-slate-700 px-3 py-2 text-white focus:border-slate-400 focus:outline-none"
                >
                  {editProductName && !basicShopNames.some((shop) => shop.name === editProductName) && <option value={editProductName}>{editProductName}</option>}
                  {basicShopNames.map((shop) => <option key={shop.id} value={shop.name}>{shop.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm text-gray-300">负责人（可多选）</label>
                <ManagerMultiSelect
                  value={editManagers}
                  onChange={setEditManagers}
                  options={[...new Set([...allManagersList, ...editManagers])]}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm text-gray-300">产品标签（可多选）</label>
                <ManagerMultiSelect
                  value={editProductTags}
                  onChange={setEditProductTags}
                  options={[...new Set([...basicProductTags.map(item => item.name), ...editProductTags])]}
                  placeholder="请选择产品标签"
                  emptyText="请先到基础资料 → 产品添加产品标签"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setShowEditModal(false)}
                className="px-4 py-2 text-sm rounded bg-gray-600 hover:bg-gray-700 text-white transition"
              >
                取消
              </button>
              <button
                onClick={handleSaveEdit}
                className="px-4 py-2 text-sm rounded bg-blue-600 hover:bg-blue-700 text-white transition"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
