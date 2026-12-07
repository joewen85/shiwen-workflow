'use client';

import { Suspense, useState, useEffect, useCallback } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useSupabaseConfig } from '@/lib/supabase-config-inject';
import Link from 'next/link';
import { CalendarDays, FlaskConical, FolderOpen, Library, Lightbulb, Table2 } from 'lucide-react';


interface MenuItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  path: string;
  permission?: string;
}

const menuItems: MenuItem[] = [
  {
    key: 'dashboard',
    label: '用户数据',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
      </svg>
    ),
    path: '/dashboard',
    permission: 'dashboard:view',
  },
  {
    key: 'tasks',
    label: '任务看板',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
      </svg>
    ),
    path: '/tasks',
  },
  {
    key: 'notifications',
    label: '通知中心',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
      </svg>
    ),
    path: '/notifications',
  },
  {
    key: 'work-register',
    label: '工作登记',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
      </svg>
    ),
    path: '/workflow',
    permission: 'workflow:access',
  },
  {
    key: 'oa',
    label: 'OA审批',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
      </svg>
    ),
    path: '/oa',
    permission: 'oa:access',
  },
  {
    key: 'data-board',
    label: '数据看板',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
      </svg>
    ),
    path: '/data-board',
    permission: 'data_board:access',
  },
  {
    key: 'brand',
    label: '品牌战略',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.53 16.122a3 3 0 00-5.78 1.128 2.25 2.25 0 01-2.4 2.245 4.5 4.5 0 008.4-2.245c0-.399-.078-.78-.22-1.126zm0 0a15.998 15.998 0 003.388-1.62m-5.043-.025a15.994 15.994 0 011.622-3.395m3.42 3.42a15.995 15.995 0 004.764-4.648l3.876-5.814a1.151 1.151 0 00-1.597-1.597L14.146 6.32a15.996 15.996 0 00-4.649 4.763m3.42 3.42a6.776 6.776 0 00-3.42-3.42" />
      </svg>
    ),
    path: '/brand',
    permission: 'brand:access',
  },
  {
    key: 'ecommerce',
    label: '电商商城',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
      </svg>
    ),
    path: '/ecommerce',
    permission: 'ecommerce:access',
  },
  {
    key: 'customer-service',
    label: '客服',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 01-.825-.242m9.345-8.334a2.126 2.126 0 00-.476-.095 48.64 48.64 0 00-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0011.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155" />
      </svg>
    ),
    path: '/customer-service',
    permission: 'oa:access',
  },
  {
    key: 'product-development',
    label: '产品研发系统',
    icon: <FlaskConical className="h-5 w-5" />,
    path: '/product-development',
    permission: 'workflow:access',
  },
  {
    key: 'resource-library',
    label: '资料库',
    icon: <Library className="h-5 w-5" />,
    path: '/resources/library',
    permission: 'resource_library:view',
  },
  {
    key: 'resources',
    label: '资料',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
      </svg>
    ),
    path: '/resources',
    permission: 'workflow:access',
  },
  {
    key: 'login-logs',
    label: '登录日志',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z" />
      </svg>
    ),
    path: '/login-logs',
    permission: 'user:view',
  },
  {
    key: 'system',
    label: '系统管理',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
    path: '/system',
    permission: 'user:view',
  },
];

const workRegisterSubItems: MenuItem[] = [
  {
    key: 'ai-suggestions',
    label: '个人 AI 建议',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
      </svg>
    ),
    path: '/ai-suggestions',
  },
  {
    key: 'workflow',
    label: '日常登记',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
      </svg>
    ),
    path: '/workflow',
    permission: 'workflow:access',
  },
  {
    key: 'fixed-work-parent',
    label: '固定工作',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
      </svg>
    ),
    path: '/fixed-work',
    permission: 'workflow:access',
  },
  {
    key: 'work-planning-parent',
    label: '活动/产品/设计',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5m-9-6h.008v.008H12v-.008zM12 15h.008v.008H12V15zm0 2.25h.008v.008H12v-.008zM9.75 15h.008v.008H9.75V15zm0 2.25h.008v.008H9.75v-.008zM7.5 15h.008v.008H7.5V15zm0 2.25h.008v.008H7.5v-.008zm6.75-4.5h.008v.008h-.008v-.008zm0 2.25h.008v.008h-.008V15zm0 2.25h.008v.008h-.008v-.008zm2.25-4.5h.008v.008H16.5v-.008zm0 2.25h.008v.008H16.5V15z" />
      </svg>
    ),
    path: '/work-planning',
    permission: 'workflow:access',
  },
  {
    key: 'daily-patrol-parent',
    label: '每日巡事',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
      </svg>
    ),
    path: '/work-content-table',
    permission: 'workflow:access',
  },
  {
    key: 'workflow-process',
    label: '工作流程',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 6.75h6m3 0h6m-15 5.25h15m-15 5.25h6m3 0h6M10.5 4.5v4.5m3-4.5v4.5m-3 6v4.5m3-4.5v4.5" />
      </svg>
    ),
    path: '/workflow-board',
    permission: 'workflow:access',
  },
  {
    key: 'work-data',
    label: '基础资料',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
      </svg>
    ),
    path: '/work-data',
    permission: 'workflow:access',
  },
];

const fixedWorkSubItems: MenuItem[] = [
  {
    key: 'fixed-work',
    label: '每周固定',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
      </svg>
    ),
    path: '/fixed-work',
    permission: 'workflow:access',
  },
];

const pokerSubItems: MenuItem[] = [
  {
    key: 'activity-workbench',
    label: 'S级活动页面',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M6.75 3.75v6m10.5-6v6M5.25 21h13.5A2.25 2.25 0 0021 18.75V6.75a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 6.75v12A2.25 2.25 0 005.25 21z" />
      </svg>
    ),
    path: '/activity-workbench',
    permission: 'workflow:access',
  },
  {
    key: 'work-planning',
    label: '日常专属',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5m-9-6h.008v.008H12v-.008zM12 15h.008v.008H12V15zm0 2.25h.008v.008H12v-.008zM9.75 15h.008v.008H9.75V15zm0 2.25h.008v.008H9.75v-.008zM7.5 15h.008v.008H7.5V15zm0 2.25h.008v.008H7.5v-.008zm6.75-4.5h.008v.008h-.008v-.008zm0 2.25h.008v.008h-.008V15zm0 2.25h.008v.008h-.008v-.008zm2.25-4.5h.008v.008H16.5v-.008zm0 2.25h.008v.008H16.5V15z" />
      </svg>
    ),
    path: '/work-planning',
    permission: 'workflow:access',
  },
];

const customerServiceSubItems: MenuItem[] = [
  {
    key: 'schedule',
    label: '排班',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
      </svg>
    ),
    path: '/shift-schedule',
    permission: 'oa:access',
  },
  {
    key: 'pre-sales',
    label: '售前工单',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v6m3-3H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    path: '/customer-service/pre-sales',
    permission: 'oa:access',
  },
  {
    key: 'after-sales',
    label: '售后工单',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" />
      </svg>
    ),
    path: '/customer-service/after-sales',
    permission: 'oa:access',
  },
];

const productDevelopmentSubItems: MenuItem[] = [
  { key: 'development-ideas', label: '研发思路', icon: <Lightbulb className="h-4 w-4" />,
    path: '/product-development/ideas' },
  { key: 'development-schedule', label: '研发排期', icon: <CalendarDays className="h-4 w-4" />,
    path: '/product-development/schedule' },
];

const librarySubItems: MenuItem[] = [
  { key: 'library-files', label: '素材库', icon: <FolderOpen className="h-4 w-4" />,
    path: '/resources/library/files', permission: 'resource_library:view' },
  { key: 'library-tables', label: '基础表格', icon: <Table2 className="h-4 w-4" />,
    path: '/resources/library/tables', permission: 'resource_library:view' },
];

const resourcesSubItems: MenuItem[] = [
  {
    key: 'onboarding',
    label: '入职资料',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
      </svg>
    ),
    path: '/resources/onboarding',
    permission: 'workflow:access',
  },
  {
    key: 'offboarding',
    label: '离职资料',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
      </svg>
    ),
    path: '/resources/offboarding',
    permission: 'workflow:access',
  },
  {
    key: 'knowledge-base',
    label: '知识库',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
      </svg>
    ),
    path: '/resources/knowledge-base',
    permission: 'workflow:access',
  },
];

const systemSubItems: MenuItem[] = [
  {
    key: 'users',
    label: '用户管理',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
      </svg>
    ),
    path: '/system/users',
    permission: 'user:view',
  },
  {
    key: 'roles',
    label: '角色管理',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
      </svg>
    ),
    path: '/system/roles',
    permission: 'role:view',
  },
];

function WorkflowRegistrationNav() {
  const searchParams = useSearchParams();
  const isFixedFlowRegistration = searchParams.get('view') === 'fixed';
  return (
    <nav className="hidden items-center gap-1 rounded-xl border border-[#27364b] bg-[#0b111a]/80 p-1 sm:flex" aria-label="工作登记与固定流程切换">
      <Link
        href="/workflow"
        className={`rounded-lg px-4 py-1.5 text-xs font-medium transition ${!isFixedFlowRegistration ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
      >
        工作登记
      </Link>
      <Link
        href="/workflow?view=fixed&fixedFlowView=flows"
        className={`rounded-lg px-4 py-1.5 text-xs font-medium transition ${isFixedFlowRegistration ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
      >
        固定流程
      </Link>
    </nav>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [systemExpanded, setSystemExpanded] = useState(true);
  const [workRegisterExpanded, setWorkRegisterExpanded] = useState(true);
  const [customerServiceExpanded, setCustomerServiceExpanded] = useState(true);
  const [productDevelopmentExpanded, setProductDevelopmentExpanded] = useState(true);
  const [libraryExpanded, setLibraryExpanded] = useState(true);
  const [resourcesExpanded, setResourcesExpanded] = useState(true);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const { user, profile, session, isAuthenticated, isLoading: authLoading, signOut } = useAuth();
  const { isLoading: configLoading } = useSupabaseConfig();
  const router = useRouter();
  const pathname = usePathname();
  const mustChangePassword = session?.user.app_metadata?.must_change_password === true;

  const hasPermission = useCallback((permission?: string) => {
    if (!permission) return true;
    if (!profile?.permissions) {
      console.log('hasPermission: profile.permissions is null/undefined', { profile });
      return false;
    }
    const has = profile.permissions.includes(permission);
    console.log('hasPermission:', { permission, permissions: profile.permissions, has });
    return has;
  }, [profile]);

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || mustChangePassword)) {
      router.replace('/login');
    }
  }, [isAuthenticated, authLoading, mustChangePassword, router]);

  useEffect(() => {
    const handleClickOutside = () => setShowUserMenu(false);
    if (showUserMenu) {
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
  }, [showUserMenu]);

  const handleLogout = async () => {
    await signOut();
    setShowLogoutConfirm(false);
    router.replace('/login');
  };

  if (authLoading || configLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc]">
        <div className="animate-pulse text-[#64748b]">加载中...</div>
      </div>
    );
  }

  if (!isAuthenticated || mustChangePassword) return null;

  const visibleMenuItems = menuItems.filter(item => {
    // 任务看板和通知中心始终显示
    if (item.key === 'tasks' || item.key === 'notifications') return true;
    if (item.key === 'resources') return resourcesSubItems.some(sub => hasPermission(sub.permission));
    return hasPermission(item.permission);
  });
  const visibleSystemSubItems = systemSubItems.filter(item => hasPermission(item.permission));
  const visibleWorkRegisterSubItems = workRegisterSubItems.filter(item => hasPermission(item.permission));
  const visiblePokerSubItems = pokerSubItems.filter(item => hasPermission(item.permission));
  const visibleFixedWorkSubItems = fixedWorkSubItems.filter(item => hasPermission(item.permission));
  const visibleCustomerServiceSubItems = customerServiceSubItems.filter(item => hasPermission(item.permission));
  const visibleResourcesSubItems = resourcesSubItems.filter(item => hasPermission(item.permission));

  console.log('菜单过滤结果:', {
    visibleMenuItems: visibleMenuItems.map(i => i.key),
    visibleWorkRegisterSubItems: visibleWorkRegisterSubItems.map(i => i.key),
    visibleResourcesSubItems: visibleResourcesSubItems.map(i => i.key),
    profile: profile ? { username: profile.username, role_name: profile.role_name, permissions: profile.permissions } : null,
  });

  const renderMenuItem = (item: MenuItem) => {
    // 任务看板 - 简单菜单项
    if (item.key === 'tasks') {
      return (
        <Link
          key={item.key}
          href={item.path}
          className={`flex items-center px-4 py-2.5 text-[15px] font-semibold tracking-wide transition-colors ${
            pathname === '/tasks'
              ? 'text-white bg-[#1e293b]'
              : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
          }`}
        >
          <span className="flex-shrink-0">{item.icon}</span>
          {!collapsed && <span className="ml-3 whitespace-nowrap">{item.label}</span>}
        </Link>
      );
    }

    // 通知中心 - 简单菜单项
    if (item.key === 'notifications') {
      return (
        <Link
          key={item.key}
          href={item.path}
          className={`flex items-center px-4 py-2.5 text-[15px] font-semibold tracking-wide transition-colors ${
            pathname === '/notifications'
              ? 'text-white bg-[#1e293b]'
              : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
          }`}
        >
          <span className="flex-shrink-0">{item.icon}</span>
          {!collapsed && <span className="ml-3 whitespace-nowrap">{item.label}</span>}
        </Link>
      );
    }

    // 工作登记 - 带二级菜单
    if (item.key === 'work-register') {
      return (
        <div key={item.key}>
          <button
            onClick={() => setWorkRegisterExpanded(!workRegisterExpanded)}
            className={`w-full flex items-center px-4 py-2.5 text-[15px] font-semibold tracking-wide transition-colors ${
              pathname.startsWith('/workflow') || pathname.startsWith('/daily-work') || pathname.startsWith('/fixed-work') || pathname.startsWith('/monthly-work') || pathname.startsWith('/meeting-register') || pathname.startsWith('/daily-patrol') || pathname.startsWith('/design') || pathname.startsWith('/new-product') || pathname.startsWith('/campaign') || pathname.startsWith('/activity-workbench') || pathname.startsWith('/work-data') || pathname.startsWith('/ai-suggestions') || pathname.startsWith('/product-registration')
                ? 'text-white bg-[#1e293b]'
                : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
            }`}
          >
            <span className="flex-shrink-0">{item.icon}</span>
            {!collapsed && (
              <>
                <span className="ml-3 whitespace-nowrap">{item.label}</span>
                <svg
                  className={`ml-auto w-4 h-4 transition-transform ${workRegisterExpanded ? 'rotate-90' : ''}`}
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </>
            )}
          </button>
          {workRegisterExpanded && !collapsed && visibleWorkRegisterSubItems.map((sub) => (
            sub.key === 'work-planning-parent' ? (
              <Link
                key={sub.key}
                href={sub.path}
                className={`flex items-center pl-12 pr-4 py-2 text-sm transition-colors ${
                  pathname.startsWith('/work-planning') || pathname.startsWith('/activity-workbench')
                    ? 'text-white bg-[#1e293b]'
                    : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
                }`}
              >
                <span className="flex-shrink-0">{sub.icon}</span>
                <span className="ml-2">{sub.label}</span>
              </Link>
            ) : sub.key === 'fixed-work-parent' ? (
              <Link
                key={sub.key}
                href={sub.path}
                className={`flex items-center pl-12 pr-4 py-2 text-sm transition-colors ${
                  pathname.startsWith('/daily-work') || pathname.startsWith('/fixed-work') || pathname.startsWith('/monthly-work') || pathname.startsWith('/meeting-register')
                    ? 'text-white bg-[#1e293b]'
                    : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
                }`}
              >
                <span className="flex-shrink-0">{sub.icon}</span>
                <span className="ml-2">{sub.label}</span>
              </Link>
            ) : sub.key === 'daily-patrol-parent' ? (
              <Link
                key={sub.key}
                href={sub.path}
                className={`flex items-center pl-12 pr-4 py-2 text-sm transition-colors ${
                  pathname === '/work-content-table' || pathname === '/new-product'
                    ? 'text-white bg-[#1e293b]'
                    : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
                }`}
              >
                <span className="flex-shrink-0">{sub.icon}</span>
                <span className="ml-2">{sub.label}</span>
              </Link>
            ) : (
              <Link
                key={sub.key}
                href={sub.path}
                className={`flex items-center pl-12 pr-4 py-2 text-sm transition-colors ${
                  pathname === sub.path
                    ? 'text-white bg-[#1e293b]'
                    : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
                }`}
              >
                <span className="flex-shrink-0">{sub.icon}</span>
                <span className="ml-2">{sub.label}</span>
              </Link>
            )
          ))}
        </div>
      );
    }


    // 客服 - 带二级菜单
    if (item.key === 'customer-service') {
      return (
        <div key={item.key}>
          <button
            onClick={() => setCustomerServiceExpanded(!customerServiceExpanded)}
            className={`w-full flex items-center px-4 py-2.5 text-[15px] font-semibold tracking-wide transition-colors ${
              pathname.startsWith('/customer-service')
                ? 'text-white bg-[#1e293b]'
                : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
            }`}
          >
            <span className="flex-shrink-0">{item.icon}</span>
            {!collapsed && (
              <>
                <span className="ml-3 whitespace-nowrap">{item.label}</span>
                <svg
                  className={`ml-auto w-4 h-4 transition-transform ${customerServiceExpanded ? 'rotate-90' : ''}`}
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </>
            )}
          </button>
          {customerServiceExpanded && !collapsed && visibleCustomerServiceSubItems.map((sub) => (
            <Link
              key={sub.key}
              href={sub.path}
              className={`flex items-center pl-12 pr-4 py-2 text-sm transition-colors ${
                pathname === sub.path
                  ? 'text-white bg-[#1e293b]'
                  : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
              }`}
            >
              <span className="flex-shrink-0">{sub.icon}</span>
              <span className="ml-2">{sub.label}</span>
            </Link>
          ))}
        </div>
      );
    }

    if (item.key === 'product-development' || item.key === 'resources' || item.key === 'resource-library') {
      const [expanded, setExpanded, subItems] = item.key === 'product-development'
        ? [productDevelopmentExpanded, setProductDevelopmentExpanded, productDevelopmentSubItems] as const
        : item.key === 'resource-library'
          ? [libraryExpanded, setLibraryExpanded, librarySubItems] as const
          : [resourcesExpanded, setResourcesExpanded, visibleResourcesSubItems] as const;
      const active = item.key === 'resources'
        ? pathname.startsWith('/resources/') && !pathname.startsWith('/resources/library')
        : pathname === item.path || pathname.startsWith(item.path + '/');
      return (
        <div key={item.key}>
          <button
            aria-expanded={expanded} aria-label={item.label} onClick={() => {
              if (collapsed) {
                setCollapsed(false);
                setExpanded(true);
              } else {
                setExpanded(!expanded);
              }
            }}
            className={`w-full flex items-center px-4 py-2.5 text-[15px] font-semibold tracking-wide transition-colors ${
              active
                ? 'text-white bg-[#1e293b]'
                : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
            }`}
          >
            <span className="flex-shrink-0">{item.icon}</span>
            {!collapsed && (
              <>
                <span className="ml-3 whitespace-nowrap">{item.label}</span>
                <svg
                  className={`ml-auto w-4 h-4 transition-transform ${expanded ? 'rotate-90' : ''}`}
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </>
            )}
          </button>
          {expanded && !collapsed && subItems.map((sub) => (
            <Link
              key={sub.key}
              href={sub.path}
              className={`flex items-center pl-12 pr-4 py-2 text-sm transition-colors ${
                pathname === sub.path
                  ? 'text-white bg-[#1e293b]'
                  : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
              }`}
            >
              <span className="flex-shrink-0">{sub.icon}</span>
              <span className="ml-2">{sub.label}</span>
            </Link>
          ))}
        </div>
      );
    }

    // 系统管理 - 带二级菜单
    if (item.key === 'system') {
      return (
        <div key={item.key}>
          <button
            onClick={() => setSystemExpanded(!systemExpanded)}
            className={`w-full flex items-center px-4 py-2.5 text-[15px] font-semibold tracking-wide transition-colors ${
              pathname.startsWith('/system')
                ? 'text-white bg-[#1e293b]'
                : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
            }`}
          >
            <span className="flex-shrink-0">{item.icon}</span>
            {!collapsed && (
              <>
                <span className="ml-3 whitespace-nowrap">{item.label}</span>
                <svg
                  className={`ml-auto w-4 h-4 transition-transform ${systemExpanded ? 'rotate-90' : ''}`}
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </>
            )}
          </button>
          {systemExpanded && !collapsed && visibleSystemSubItems.map((sub) => (
            <Link
              key={sub.key}
              href={sub.path}
              className={`flex items-center pl-12 pr-4 py-2 text-sm transition-colors ${
                pathname === sub.path
                  ? 'text-white bg-[#1e293b]'
                  : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
              }`}
            >
              <span className="flex-shrink-0">{sub.icon}</span>
              <span className="ml-2">{sub.label}</span>
            </Link>
          ))}
        </div>
      );
    }

    // 普通菜单项
    return (
      <Link
        key={item.key}
        href={item.path}
        className={`flex items-center px-4 py-2.5 mx-2 rounded-md text-sm transition-colors mb-0.5 ${
          pathname === item.path || (item.key === 'dashboard' && pathname === '/dashboard')
            ? 'text-white bg-[#1e293b]'
            : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]/50'
        } ${collapsed ? 'justify-center mx-1' : ''}`}
        title={collapsed ? item.label : undefined}
      >
        <span className="flex-shrink-0">{item.icon}</span>
        {!collapsed && <span className="ml-3 whitespace-nowrap">{item.label}</span>}
      </Link>
    );
  };

  return (
    <div className="app-shell min-h-screen bg-[#0f172a] flex">
      {/* Sidebar */}
      <aside
        className={`apple-sidebar fixed left-0 top-0 h-full bg-[#0f172a] transition-all duration-200 z-30 flex flex-col ${
          collapsed ? 'w-16' : 'w-[272px]'
        }`}
      >
        {/* Logo */}
        <div className="h-16 flex items-center px-4 border-b border-white/10">
          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#60a5fa] via-[#2563eb] to-[#4f46e5] shadow-[0_7px_20px_rgba(29,78,216,0.30)] ring-1 ring-white/10">
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          {!collapsed && (
            <span className="ml-3 whitespace-nowrap text-[15px] font-semibold tracking-[-0.015em] text-white">企业工作流平台</span>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto">
          {visibleMenuItems.map(renderMenuItem)}
        </nav>

        {/* Collapse Toggle */}
        <div className="p-3 border-t border-white/10">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="flex w-full items-center justify-center rounded-xl border border-transparent py-2 text-[#94a3b8] transition-all hover:border-white/10 hover:bg-white/5 hover:text-white"
          >
            <svg
              className={`w-5 h-5 transition-transform ${collapsed ? 'rotate-180' : ''}`}
              fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M18.75 19.5l-7.5-7.5 7.5-7.5m-6 15L5.25 12l7.5-7.5" />
            </svg>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className={`app-main flex-1 transition-all duration-200 ${collapsed ? 'ml-16' : 'ml-[272px]'}`}>
        {/* Top Bar */}
        <header className="apple-topbar h-16 bg-[#1e293b] border-b border-[#334155] flex items-center justify-between px-6 sticky top-0 z-20">
          <div className="flex items-center gap-4">
            <div className="flex items-center">
            <div className="mr-3 h-5 w-[3px] rounded-full bg-[#3b82f6] shadow-[0_0_10px_rgba(59,130,246,0.45)]" />
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#f4f7fb]">
              {pathname === '/daily-work' || pathname === '/fixed-work' || pathname === '/monthly-work' || pathname === '/meeting-register' ? '固定工作' :
               pathname === '/work-content-table' || pathname === '/new-product' ? '每日巡事' :
               visibleMenuItems.find(item => pathname === item.path)?.label || 
               visibleWorkRegisterSubItems.find(item => pathname === item.path)?.label ||
               visibleFixedWorkSubItems.find(item => pathname === item.path)?.label ||
               visiblePokerSubItems.find(item => pathname === item.path)?.label ||
               visibleCustomerServiceSubItems.find(item => pathname === item.path)?.label ||
               productDevelopmentSubItems.find(item => pathname === item.path)?.label ||
               librarySubItems.find(item => pathname === item.path)?.label ||
               visibleResourcesSubItems.find(item => pathname === item.path)?.label ||
               visibleSystemSubItems.find(item => pathname === item.path)?.label ||
               '用户数据'}
            </h2>
            </div>
            {pathname === '/workflow' && (
              <Suspense fallback={null}>
                <WorkflowRegistrationNav />
              </Suspense>
            )}
            {(pathname === '/work-content-table' || pathname === '/new-product') && (
              <nav className="hidden items-center gap-1 rounded-xl border border-[#27364b] bg-[#0b111a]/80 p-1 sm:flex" aria-label="监控模块切换">
                <Link
                  href="/work-content-table"
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${pathname === '/work-content-table' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                >
                  店铺监控
                </Link>
                <Link
                  href="/new-product"
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${pathname === '/new-product' ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                >
                  新品监控
                </Link>
              </nav>
            )}
            {(pathname === '/work-planning' || pathname === '/activity-workbench') && (
              <nav className="hidden items-center gap-1 rounded-xl border border-[#27364b] bg-[#0b111a]/80 p-1 sm:flex" aria-label="专属工作台切换">
                <Link
                  href="/work-planning"
                  className={`rounded-lg px-4 py-1.5 text-xs font-medium transition ${pathname === '/work-planning' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                >
                  日常专属
                </Link>
                <Link
                  href="/activity-workbench"
                  className={`rounded-lg px-4 py-1.5 text-xs font-medium transition ${pathname === '/activity-workbench' ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                >
                  S级活动
                </Link>
              </nav>
            )}
            {(pathname === '/daily-work' || pathname === '/fixed-work' || pathname === '/monthly-work' || pathname === '/meeting-register') && (
              <nav className="hidden items-center gap-1 rounded-xl border border-[#27364b] bg-[#0b111a]/80 p-1 sm:flex" aria-label="固定工作模块切换">
                <Link
                  href="/daily-work"
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${pathname === '/daily-work' ? 'bg-cyan-600 text-white shadow-sm' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                >
                  每日工作
                </Link>
                <Link
                  href="/fixed-work"
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${pathname === '/fixed-work' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                >
                  每周工作
                </Link>
                <Link
                  href="/monthly-work"
                  className={"rounded-lg px-3 py-1.5 text-xs font-medium transition " + (pathname === "/monthly-work" ? "bg-blue-600 text-white shadow-sm" : "text-slate-400 hover:bg-slate-800 hover:text-white")}
                >
                  每月工作
                </Link>
                <Link
                  href="/meeting-register"
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${pathname === '/meeting-register' ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                >
                  会议
                </Link>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-4">
            {/* Notification Bell */}
            <button className="relative rounded-xl border border-transparent p-2 text-[#7f8b9d] transition-all hover:border-[#27364b] hover:bg-[#162131] hover:text-[#f4f7fb]">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
              </svg>
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#ef4444] rounded-full"></span>
            </button>

            {/* User Menu */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => setShowUserMenu(!showUserMenu)}
                className="flex items-center gap-2 rounded-xl border border-transparent p-1.5 transition-all hover:border-[#27364b] hover:bg-[#162131]"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#60a5fa] to-[#2563eb] text-sm font-semibold text-white shadow-md ring-1 ring-white/10">
                  {(profile?.display_name || profile?.username || user?.email || 'U')[0].toUpperCase()}
                </div>
                <span className="hidden text-sm font-medium text-[#e6edf6] sm:block">
                  {profile?.display_name || profile?.username || '用户'}
                </span>
                <svg className="h-4 w-4 text-[#7f8b9d]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                </svg>
              </button>

              {showUserMenu && (
                <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-xl border border-[#27364b] bg-[#0e1622] py-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.42)]">
                  <div className="border-b border-[#243247] px-4 py-2.5">
                    <p className="text-sm font-medium text-[#f4f7fb]">{profile?.display_name || profile?.username || '用户'}</p>
                    <p className="text-xs text-[#7f8b9d]">{user?.email}</p>
                    <p className="mt-0.5 text-xs text-[#7f8b9d]">{profile?.role_display_name || '普通用户'}</p>
                  </div>
                  <Link
                    href="/profile"
                    className="flex items-center px-4 py-2 text-sm text-[#c7d0dc] transition-colors hover:bg-[#162131] hover:text-[#f4f7fb]"
                    onClick={() => setShowUserMenu(false)}
                  >
                    <svg className="mr-2 h-4 w-4 text-[#7f8b9d]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                    </svg>
                    个人中心
                  </Link>
                  <button
                    onClick={() => { setShowUserMenu(false); setShowLogoutConfirm(true); }}
                    className="w-full flex items-center px-4 py-2 text-sm text-[#ef4444] hover:bg-[#451a1a] transition-colors"
                  >
                    <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
                    </svg>
                    退出登录
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="apple-page p-6 bg-[#0f172a] min-h-[calc(100vh-4rem)]">
          {children}
        </main>
      </div>

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-[360px] rounded-2xl border border-[#27364b] bg-[#0e1622] p-6 shadow-[0_30px_90px_rgba(0,0,0,0.52)]">
            <h3 className="mb-2 text-lg font-semibold text-[#f4f7fb]">确认退出</h3>
            <p className="mb-6 text-sm text-[#7f8b9d]">确定要退出登录吗？退出后需要重新登录。</p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="rounded-lg border border-[#2a3a50] bg-[#0c1420] px-4 py-2 text-sm text-[#91a0b3] transition-colors hover:bg-[#162131] hover:text-[#f4f7fb]"
              >
                取消
              </button>
              <button
                onClick={handleLogout}
                className="px-4 py-2 text-sm text-white bg-[#ef4444] hover:bg-[#dc2626] rounded-md transition-colors"
              >
                确认退出
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
