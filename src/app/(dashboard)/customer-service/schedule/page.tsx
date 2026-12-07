'use client';

import { useState } from 'react';

interface ShiftSchedule {
  id: string;
  employee: string;
  position: string;
  monday: string;
  tuesday: string;
  wednesday: string;
  thursday: string;
  friday: string;
  saturday: string;
  sunday: string;
}

export default function SchedulePage() {
  const [schedules] = useState<ShiftSchedule[]>([
    {
      id: '1',
      employee: '曹维向',
      position: '售前',
      monday: '早前',
      tuesday: '早前',
      wednesday: '早后',
      thursday: '早后',
      friday: '休',
      saturday: '休',
      sunday: '休',
    },
    {
      id: '2',
      employee: '王哲',
      position: '售前',
      monday: '晚前',
      tuesday: '晚前',
      wednesday: '晚后',
      thursday: '晚后',
      friday: '休',
      saturday: '休',
      sunday: '休',
    },
    {
      id: '3',
      employee: '杨碧霞',
      position: '售后/售前',
      monday: '早',
      tuesday: '早',
      wednesday: '中后',
      thursday: '中后',
      friday: '早',
      saturday: '休',
      sunday: '休',
    },
    {
      id: '4',
      employee: '邓丽珍',
      position: '售后',
      monday: '晚前',
      tuesday: '晚前',
      wednesday: '晚前',
      thursday: '晚后',
      friday: '晚后',
      saturday: '休',
      sunday: '休',
    },
    {
      id: '5',
      employee: '余嘉欣',
      position: '售后',
      monday: '早前',
      tuesday: '早后',
      wednesday: '晚前',
      thursday: '晚后',
      friday: '休',
      saturday: '休',
      sunday: '休',
    },
    {
      id: '6',
      employee: '莫凤娇',
      position: '审单/打单',
      monday: '早',
      tuesday: '早',
      wednesday: '早',
      thursday: '早',
      friday: '早',
      saturday: '休',
      sunday: '休',
    },
    {
      id: '7',
      employee: '梁琦',
      position: '代发/物流跟踪',
      monday: '早',
      tuesday: '早',
      wednesday: '早',
      thursday: '早',
      friday: '早',
      saturday: '休',
      sunday: '休',
    },
    {
      id: '8',
      employee: '翁燕飞',
      position: '退件/拆包',
      monday: '早',
      tuesday: '早',
      wednesday: '早',
      thursday: '早',
      friday: '早',
      saturday: '休',
      sunday: '休',
    },
  ]);

  const shiftColors: Record<string, string> = {
    '早前': 'bg-green-600 text-white',
    '早后': 'bg-orange-500 text-white',
    '晚前': 'bg-green-700 text-white',
    '晚后': 'bg-orange-600 text-white',
    '中后': 'bg-blue-500 text-white',
    '早': 'bg-green-400 text-white',
    '休': 'bg-gray-500 text-white',
  };

  const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const dayLabels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">排班管理</h1>
        <p className="text-[#94a3b8] mt-1">管理客服团队排班计划</p>
      </div>

      <div className="bg-[#1e293b] rounded-lg border border-[#334155] p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-white">本周排班</h2>
          <button className="px-4 py-2 bg-[#2563eb] text-white text-sm rounded-md hover:bg-[#1d4ed8] transition-colors">
            新建排班
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[#334155]">
                <th className="text-left py-3 px-4 text-sm font-medium text-[#94a3b8]">员工</th>
                <th className="text-left py-3 px-4 text-sm font-medium text-[#94a3b8]">职位</th>
                {dayLabels.map((day) => (
                  <th key={day} className="text-center py-3 px-4 text-sm font-medium text-[#94a3b8]">
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {schedules.map((schedule) => (
                <tr key={schedule.id} className="border-b border-[#334155] hover:bg-[#252f3f] transition-colors">
                  <td className="py-3 px-4 text-sm text-white font-medium">{schedule.employee}</td>
                  <td className="py-3 px-4 text-sm text-[#94a3b8]">{schedule.position}</td>
                  {days.map((day) => (
                    <td key={day} className="py-3 px-4 text-center">
                      <span className={`inline-block px-3 py-1 rounded text-xs font-medium ${shiftColors[schedule[day as keyof ShiftSchedule] as string] || 'bg-gray-700 text-white'}`}>
                        {schedule[day as keyof ShiftSchedule] || '休'}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          {Object.entries(shiftColors).map(([shift, color]) => (
            <div key={shift} className="flex items-center gap-2">
              <span className={`inline-block w-6 h-6 rounded ${color} text-center text-xs leading-6`}>
                {shift.charAt(0)}
              </span>
              <span className="text-xs text-[#94a3b8]">{shift}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
