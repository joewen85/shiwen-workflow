import { NextResponse } from 'next/server';

// 模拟通知数据
let notifications = [
  {
    id: '1',
    type: 'task_assigned',
    title: '新任务分配',
    message: '你有一个新任务：完成用户管理模块',
    time: '2024-01-15 10:30',
    read: false,
  },
  {
    id: '2',
    type: 'task_due',
    title: '任务即将到期',
    message: '任务"设计巡店流程"将在 3 天后到期',
    time: '2024-01-15 09:00',
    read: false,
  },
  {
    id: '3',
    type: 'task_completed',
    title: '任务已完成',
    message: '李四完成了任务"编写操作手册"',
    time: '2024-01-14 16:45',
    read: true,
  },
];

export async function GET() {
  try {
    return NextResponse.json({
      success: true,
      data: {
        notifications,
        unread_count: notifications.filter(n => !n.read).length,
      },
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      message: '获取通知失败',
    }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { action, notificationId } = await request.json();

    if (action === 'mark_read') {
      notifications = notifications.map(n =>
        n.id === notificationId ? { ...n, read: true } : n
      );
      return NextResponse.json({
        success: true,
        message: '已标记为已读',
      });
    }

    if (action === 'mark_all_read') {
      notifications = notifications.map(n => ({ ...n, read: true }));
      return NextResponse.json({
        success: true,
        message: '全部标记为已读',
      });
    }

    if (action === 'delete') {
      notifications = notifications.filter(n => n.id !== notificationId);
      return NextResponse.json({
        success: true,
        message: '已删除',
      });
    }

    return NextResponse.json({
      success: false,
      message: '未知操作',
    }, { status: 400 });
  } catch (error) {
    return NextResponse.json({
      success: false,
      message: '操作失败',
    }, { status: 500 });
  }
}
