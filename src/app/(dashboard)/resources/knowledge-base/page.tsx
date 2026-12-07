'use client';

import { useState } from 'react';

interface Article {
  id: string;
  title: string;
  category: string;
  author: string;
  updateDate: string;
  views: number;
}

export default function KnowledgeBasePage() {
  const [articles] = useState<Article[]>([
    {
      id: '1',
      title: '产品使用常见问题解答',
      category: '产品知识',
      author: '培训部',
      updateDate: '2024-01-15',
      views: 156,
    },
    {
      id: '2',
      title: '销售技巧与话术指南',
      category: '销售培训',
      author: '销售部',
      updateDate: '2024-01-14',
      views: 234,
    },
    {
      id: '3',
      title: '客户服务标准流程',
      category: '客服规范',
      author: '客服部',
      updateDate: '2024-01-13',
      views: 189,
    },
    {
      id: '4',
      title: '电商平台操作手册',
      category: '操作指南',
      author: '运营部',
      updateDate: '2024-01-12',
      views: 312,
    },
    {
      id: '5',
      title: '仓储物流管理规范',
      category: '物流规范',
      author: '物流部',
      updateDate: '2024-01-11',
      views: 98,
    },
    {
      id: '6',
      title: '财务报销流程说明',
      category: '财务制度',
      author: '财务部',
      updateDate: '2024-01-10',
      views: 267,
    },
  ]);

  const categoryColors = {
    '产品知识': 'bg-blue-500',
    '销售培训': 'bg-green-500',
    '客服规范': 'bg-purple-500',
    '操作指南': 'bg-orange-500',
    '物流规范': 'bg-yellow-500',
    '财务制度': 'bg-red-500',
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">知识库</h1>
        <p className="text-[#94a3b8] mt-1">团队知识沉淀和经验分享</p>
      </div>

      <div className="bg-[#1e293b] rounded-lg border border-[#334155] p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-white">文章列表</h2>
          <button className="px-4 py-2 bg-[#2563eb] text-white text-sm rounded-md hover:bg-[#1d4ed8] transition-colors">
            新建文章
          </button>
        </div>

        <div className="space-y-3">
          {articles.map((article) => (
            <div key={article.id} className="bg-[#0f172a] p-4 rounded-lg border border-[#334155] flex items-center justify-between hover:border-[#475569] transition-colors">
              <div className="flex items-center gap-4">
                <svg className="w-10 h-10 text-[#64748b]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
                </svg>
                <div>
                  <h3 className="text-white font-medium">{article.title}</h3>
                  <div className="flex items-center gap-3 text-sm text-[#94a3b8] mt-1">
                    <span className={`px-2 py-0.5 rounded text-xs text-white ${categoryColors[article.category as keyof typeof categoryColors]}`}>
                      {article.category}
                    </span>
                    <span>作者：{article.author}</span>
                    <span>浏览：{article.views}次</span>
                  </div>
                </div>
              </div>
              <div className="text-sm text-[#64748b]">
                {article.updateDate}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
