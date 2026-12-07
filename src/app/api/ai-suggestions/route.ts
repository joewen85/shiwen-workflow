import { NextRequest, NextResponse } from "next/server";
import { LLMClient, Config, HeaderUtils } from "coze-coding-dev-sdk";

export async function POST(request: NextRequest) {
  try {
    const { tasks, executor } = await request.json();
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);

    if (!tasks || !Array.isArray(tasks) || tasks.length === 0) {
      return NextResponse.json(
        { error: "任务列表不能为空" },
        { status: 400 }
      );
    }

    const config = new Config();
    const client = new LLMClient(config, customHeaders);

    // 构建任务信息文本
    const tasksInfo = tasks
      .map((task: any, index: number) => {
        const source = task.source === "fixed" ? "固定工作" : "会议登记";
        return `${index + 1}. 【${source}】${task.task_name}
   - 项目：${task.project || "未指定"}
   - 品牌：${task.brand || "未指定"}
   - 平台：${task.platform || "未指定"}
   - 工作内容：${task.work_content || "未填写"}
   - 固定日期：${task.day || "未指定"}
   - 提醒日期：${task.reminder_date || "未指定"}`;
      })
      .join("\n\n");

    const systemPrompt = `你是一位经验丰富的电商运营专家，擅长根据具体工作内容提供实用的工作提醒和注意事项。

请根据以下任务信息，为每个任务生成工作提醒：
1. **AI 建议理由**：简短说明今天为什么要做这个工作（结合星期几、工作类型）
2. **注意问题**：列出做这个工作时需要注意的具体事项、容易忽略的细节、可能遇到的问题（3-5 条）
3. **解决方向**：给出具体可操作的工作步骤和检查要点（3-5 条）

要求：
- 注意问题要针对具体工作内容，比如"扭蛋池跟新"要提醒检查库存、商品状态、热门商品等
- 解决方向要给出实际可执行的步骤，比如"先查看后台数据→确认商品状态→按优先级更新"
- 语言简洁实用，像老员工带新员工一样给出提醒
- 不要泛泛而谈，要针对具体工作场景`;

    const userPrompt = `今天是${getWeekdayName(new Date().getDay())}，执行人是${executor || "未指定"}。

请为以下${tasks.length}个工作任务生成工作提醒和注意事项：

${tasksInfo}

请按以下 JSON 格式返回（不要包含 markdown 代码块标记）：
[
  {
    "taskIndex": 0,
    "reason": "简短说明今天为什么要做这个工作",
    "warning": "注意问题 1；注意问题 2；注意问题 3（用分号分隔多条）",
    "solution": "解决步骤 1；解决步骤 2；解决步骤 3（用分号分隔多条）"
  },
  ...
]`;

    const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ];

    const response = await client.invoke(messages, {
      model: "doubao-seed-2-0-lite-260215",
      temperature: 0.7,
    });

    // 解析 AI 响应
    let suggestions: any[] = [];
    try {
      const content = response.content.trim();
      // 移除可能的 markdown 代码块标记
      const jsonStr = content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      suggestions = JSON.parse(jsonStr);
    } catch (parseError) {
      console.error("解析 AI 响应失败:", parseError);
      console.error("原始响应:", response.content);
      // 返回空建议，使用默认值
      suggestions = tasks.map((_: any, index: number) => ({
        taskIndex: index,
        reason: "根据任务安排，今天需要处理此任务",
        warning: "注意检查工作内容是否完整；确认相关资源是否到位；注意时间节点",
        solution: "先查看任务详情；按步骤执行；完成后检查确认",
      }));
    }

    return NextResponse.json({ suggestions });
  } catch (error) {
    console.error("生成 AI 建议失败:", error);
    return NextResponse.json(
      { error: "生成 AI 建议失败" },
      { status: 500 }
    );
  }
}

function getWeekdayName(day: number): string {
  const names = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  return names[day];
}
