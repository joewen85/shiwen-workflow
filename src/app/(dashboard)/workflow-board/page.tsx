'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function WorkflowBoardPage() {
  return (
    <div className="space-y-6 bg-slate-900 min-h-screen p-6">
      <div>
        <h1 className="text-lg font-semibold text-white">工作流程</h1>
        <p className="text-slate-400 mt-1">工作流程管理面板</p>
      </div>

      <Card className="bg-slate-800 border-slate-700">
        <CardHeader>
          <CardTitle className="text-white">工作流程看板</CardTitle>
          <CardDescription className="text-slate-400">
            管理和可视化工作流程执行情况
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="bg-slate-700 border-slate-600">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-slate-300">待处理</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-white">0</div>
              </CardContent>
            </Card>
            <Card className="bg-slate-700 border-slate-600">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-slate-300">进行中</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-white">0</div>
              </CardContent>
            </Card>
            <Card className="bg-slate-700 border-slate-600">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-slate-300">已完成</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-white">0</div>
              </CardContent>
            </Card>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
