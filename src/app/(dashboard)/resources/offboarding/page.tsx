'use client';

import { useState } from 'react';

interface Document {
  id: string;
  name: string;
  category: string;
  uploadDate: string;
  size: string;
  uploader: string;
}

export default function OffboardingPage() {
  const [documents] = useState<Document[]>([
    {
      id: '1',
      name: '离职申请表',
      category: '表格',
      uploadDate: '2024-01-12',
      size: '128 KB',
      uploader: 'HR',
    },
    {
      id: '2',
      name: '工作交接清单',
      category: '表格',
      uploadDate: '2024-01-11',
      size: '256 KB',
      uploader: 'HR',
    },
    {
      id: '3',
      name: '离职面谈记录表',
      category: '表格',
      uploadDate: '2024-01-10',
      size: '192 KB',
      uploader: 'HR',
    },
    {
      id: '4',
      name: '离职手续办理指南',
      category: '文档',
      uploadDate: '2024-01-08',
      size: '512 KB',
      uploader: 'HR',
    },
  ]);

  const categoryColors = {
    '表格': 'bg-blue-500',
    '文档': 'bg-green-500',
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">离职资料</h1>
        <p className="text-[#94a3b8] mt-1">管理员工离职相关文档和手续</p>
      </div>

      <div className="bg-[#1e293b] rounded-lg border border-[#334155] p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-white">资料列表</h2>
          <button className="px-4 py-2 bg-[#2563eb] text-white text-sm rounded-md hover:bg-[#1d4ed8] transition-colors">
            上传资料
          </button>
        </div>

        <div className="space-y-3">
          {documents.map((doc) => (
            <div key={doc.id} className="bg-[#0f172a] p-4 rounded-lg border border-[#334155] flex items-center justify-between">
              <div className="flex items-center gap-4">
                <svg className="w-10 h-10 text-[#64748b]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                </svg>
                <div>
                  <h3 className="text-white font-medium">{doc.name}</h3>
                  <div className="flex items-center gap-3 text-sm text-[#94a3b8] mt-1">
                    <span className={`px-2 py-0.5 rounded text-xs text-white ${categoryColors[doc.category as keyof typeof categoryColors]}`}>
                      {doc.category}
                    </span>
                    <span>{doc.size}</span>
                    <span>上传人：{doc.uploader}</span>
                  </div>
                </div>
              </div>
              <div className="text-sm text-[#64748b]">
                {doc.uploadDate}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
