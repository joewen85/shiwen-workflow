'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Download, Search, Calendar } from 'lucide-react';

interface LoginLog {
  id: string;
  created_at: string;
  ip_address: string;
  event_type: string;
  email: string;
  raw_payload: any;
}

const eventTypeMap: Record<string, string> = {
  'signed_in': '登录',
  'signed_out': '登出',
  'user_created': '用户创建',
  'user_updated': '用户更新',
  'user_deleted': '用户删除',
  'token_refreshed': 'Token 刷新',
  'password_changed': '密码修改',
  'email_changed': '邮箱修改',
  'unknown': '未知',
};

export default function LoginLogsPage() {
  const { session } = useAuth();
  const [logs, setLogs] = useState<LoginLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(50);
  const [emailFilter, setEmailFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const fetchLogs = useCallback(async () => {
    if (!session?.access_token) return;
    
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        pageSize: pageSize.toString(),
      });
      
      if (emailFilter) params.set('email', emailFilter);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      const res = await fetch(`/api/login-logs?${params}`, {
        headers: { 'x-session': session.access_token },
      });
      
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
        setTotal(data.total || 0);
      }
    } catch (error) {
      console.error('获取登录日志失败:', error);
    } finally {
      setLoading(false);
    }
  }, [session, page, pageSize, emailFilter, startDate, endDate]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleExport = () => {
    if (logs.length === 0) {
      alert('没有数据可导出');
      return;
    }

    // CSV 表头
    const headers = ['时间', '邮箱', '事件类型', 'IP 地址'];
    
    // 数据行
    const rows = logs.map(log => [
      new Date(log.created_at).toLocaleString('zh-CN'),
      log.email,
      eventTypeMap[log.event_type] || log.event_type,
      log.ip_address || '-',
    ]);

    // 合并表头和数据
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    // 添加 BOM 以支持中文
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `登录日志_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">登录日志</h1>
          <p className="text-slate-400 mt-1">查看和导出用户登录记录</p>
        </div>
        <Button onClick={handleExport} className="bg-blue-600 hover:bg-blue-700">
          <Download className="w-4 h-4 mr-2" />
          导出日志
        </Button>
      </div>

      {/* 筛选 */}
      <Card className="bg-slate-800 border-slate-700">
        <CardContent className="p-4">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400" />
              <Input
                placeholder="搜索邮箱..."
                value={emailFilter}
                onChange={(e) => setEmailFilter(e.target.value)}
                className="bg-slate-700 border-slate-600 text-white w-64"
              />
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-400" />
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-slate-700 border-slate-600 text-white"
                placeholder="开始日期"
              />
              <span className="text-slate-400">至</span>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-slate-700 border-slate-600 text-white"
                placeholder="结束日期"
              />
            </div>
            <Button
              onClick={fetchLogs}
              variant="outline"
              className="border-slate-600 text-white hover:bg-slate-700"
            >
              查询
            </Button>
            <Button
              onClick={() => {
                setEmailFilter('');
                setStartDate('');
                setEndDate('');
                setPage(1);
              }}
              variant="outline"
              className="border-slate-600 text-white hover:bg-slate-700"
            >
              重置
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 日志列表 */}
      <Card className="bg-slate-800 border-slate-700">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-white text-base">登录记录</CardTitle>
            <span className="text-sm text-slate-400">共 {total} 条记录</span>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-12 text-slate-400">加载中...</div>
          ) : logs.length === 0 ? (
            <div className="text-center py-12 text-slate-400">暂无登录日志</div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-700 hover:bg-slate-700/50">
                      <TableHead className="text-white">时间</TableHead>
                      <TableHead className="text-white">邮箱</TableHead>
                      <TableHead className="text-white">事件类型</TableHead>
                      <TableHead className="text-white">IP 地址</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.map((log) => (
                      <TableRow key={log.id} className="border-slate-700 hover:bg-slate-700/30">
                        <TableCell className="text-slate-300 text-sm">
                          {new Date(log.created_at).toLocaleString('zh-CN')}
                        </TableCell>
                        <TableCell className="text-slate-300 text-sm">{log.email}</TableCell>
                        <TableCell className="text-slate-300 text-sm">
                          <span className={`px-2 py-1 rounded text-xs ${
                            log.event_type === 'signed_in' ? 'bg-green-900/30 text-green-400' :
                            log.event_type === 'signed_out' ? 'bg-gray-700 text-gray-400' :
                            'bg-blue-900/30 text-blue-400'
                          }`}>
                            {eventTypeMap[log.event_type] || log.event_type}
                          </span>
                        </TableCell>
                        <TableCell className="text-slate-300 text-sm font-mono">{log.ip_address || '-'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* 分页 */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-700">
                  <div className="text-sm text-slate-400">
                    第 {page} 页，共 {totalPages} 页
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="border-slate-600 text-white hover:bg-slate-700"
                    >
                      上一页
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                      className="border-slate-600 text-white hover:bg-slate-700"
                    >
                      下一页
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
