export default function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-[60vh]">
      <div className="w-16 h-16 bg-[#f1f5f9] rounded-2xl flex items-center justify-center mb-4">
        <svg className="w-8 h-8 text-[#94a3b8]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M11.42 15.17l-5.384-3.191A1.488 1.488 0 015 10.657V7.343a1.488 1.488 0 011.036-1.322l5.384-3.191a1.488 1.488 0 011.928 0l5.384 3.191A1.488 1.488 0 0119 7.343v3.314a1.488 1.488 0 01-1.036 1.322l-5.384 3.191a1.488 1.488 0 01-1.928 0z" />
        </svg>
      </div>
      <h2 className="text-lg font-semibold text-[#1e293b] mb-2">{title}</h2>
      <p className="text-sm text-[#64748b] text-center max-w-sm">{description}</p>
      <div className="mt-4 px-3 py-1.5 bg-[#f1f5f9] rounded-md">
        <span className="text-xs text-[#64748b]">模块开发中，敬请期待</span>
      </div>
    </div>
  );
}
