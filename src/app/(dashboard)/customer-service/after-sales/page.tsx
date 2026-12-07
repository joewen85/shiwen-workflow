'use client';

import { useState } from 'react';

interface Ticket {
  id: string;
  title: string;
  customer: string;
  status: 'pending' | 'processing' | 'resolved' | 'closed';
  priority: 'high' | 'medium' | 'low';
  createdAt: string;
  assignee: string;
  issueType: string;
}

export default function AfterSalesPage() {
  const [tickets] = useState<Ticket[]>([
    {
      id: '1',
      title: '产品退换货申请',
      customer: '赵六',
      status: 'processing',
      priority: 'high',
      createdAt: '2024-01-15',
      assignee: '邓丽珍',
      issueType: '退换货',
    },
    {
      id: '2',
      title: '产品质量问题投诉',
      customer: '孙七',
      status: 'pending',
      priority: 'high',
      createdAt: '2024-01-16',
      assignee: '余嘉欣',
      issueType: '质量问题',
    },
    {
      id: '3',
      title: '物流损坏理赔',
      customer: '周八',
      status: 'resolved',
      priority: 'medium',
      createdAt: '2024-01-14',
      assignee: '杨碧霞',
      issueType: '物流问题',
    },
    {
      id: '4',
      title: '使用问题咨询',
      customer: '吴九',
      status: 'closed',
      priority: 'low',
      createdAt: '2024-01-13',
      assignee: '邓丽珍',
      issueType: '使用咨询',
    },
  ]);

  const statusConfig = {
    pending: { label: '待处理', color: 'bg-yellow-500' },
    processing: { label: '处理中', color: 'bg-blue-500' },
    resolved: { label: '已解决', color: 'bg-green-500' },
    closed: { label: '已关闭', color: 'bg-gray-500' },
  };

  const priorityConfig = {
    high: { label: '高', color: 'text-red-400' },
    medium: { label: '中', color: 'text-yellow-400' },
    low: { label: '低', color: 'text-blue-400' },
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">售后工单</h1>
        <p className="text-[#94a3b8] mt-1">处理客户售后问题和投诉</p>
      </div>

      <div className="bg-[#1e293b] rounded-lg border border-[#334155] p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-white">工单列表</h2>
          <button className="px-4 py-2 bg-[#2563eb] text-white text-sm rounded-md hover:bg-[#1d4ed8] transition-colors">
            新建工单
          </button>
        </div>

        <div className="space-y-3">
          {tickets.map((ticket) => (
            <div key={ticket.id} className="bg-[#0f172a] p-4 rounded-lg border border-[#334155]">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-white font-medium">{ticket.title}</h3>
                    <span className={`px-2 py-1 rounded text-xs ${statusConfig[ticket.status].color} text-white`}>
                      {statusConfig[ticket.status].label}
                    </span>
                    <span className={`text-xs ${priorityConfig[ticket.priority].color}`}>
                      {priorityConfig[ticket.priority].label}优先级
                    </span>
                    <span className="px-2 py-1 rounded text-xs bg-purple-500 text-white">
                      {ticket.issueType}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-[#94a3b8]">
                    <span>客户：{ticket.customer}</span>
                    <span>负责人：{ticket.assignee}</span>
                    <span>创建时间：{ticket.createdAt}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
