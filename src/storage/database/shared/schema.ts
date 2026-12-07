import { sql } from "drizzle-orm";
import { pgTable, serial, timestamp, varchar, boolean, text, integer, jsonb, index, uuid, decimal } from "drizzle-orm/pg-core";

export const healthCheck = pgTable("health_check", {
  id: serial().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
});

// 角色表
export const roles = pgTable(
  "roles",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 50 }).notNull().unique(),
    display_name: varchar("display_name", { length: 100 }).notNull(),
    description: text("description"),
    is_system: boolean("is_system").default(false).notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("roles_name_idx").on(table.name),
  ]
);

// 优先级权重配置表
export const priorityWeights = pgTable(
  "priority_weights",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    weight_value: integer("weight_value").notNull().default(0),
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("priority_weights_name_idx").on(table.name),
  ]
);

// 固定日期权重配置表
export const fixedDateWeights = pgTable(
  "fixed_date_weights",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    weight_value: integer("weight_value").notNull().default(0),
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("fixed_date_weights_name_idx").on(table.name),
  ]
);

// 先后关联权重配置表
export const sequenceWeights = pgTable(
  "sequence_weights",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    weight_value: integer("weight_value").notNull().default(0),
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("sequence_weights_name_idx").on(table.name),
  ]
);

// 登记日期权重配置表
export const registrationDateWeights = pgTable(
  "registration_date_weights",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    weight_value: integer("weight_value").notNull().default(0),
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("registration_date_weights_name_idx").on(table.name),
  ]
);

// 被依赖任务紧急程度权重配置表
export const dependencyUrgencyWeights = pgTable(
  "dependency_urgency_weights",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    weight_value: integer("weight_value").notNull().default(0),
    days_from: integer("days_from"),
    days_to: integer("days_to"),
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("dependency_urgency_weights_name_idx").on(table.name),
  ]
);

// 预估时间权重配置表
export const estimatedTimeWeights = pgTable(
  "estimated_time_weights",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    weight_value: integer("weight_value").notNull().default(0),
    hours_from: decimal("hours_from", { precision: 10, scale: 2 }),
    hours_to: decimal("hours_to", { precision: 10, scale: 2 }),
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("estimated_time_weights_name_idx").on(table.name),
  ]
);

// 权限表
export const permissions = pgTable(
  "permissions",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    code: varchar("code", { length: 100 }).notNull().unique(),
    display_name: varchar("display_name", { length: 100 }).notNull(),
    module: varchar("module", { length: 50 }).notNull(),
    description: text("description"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("permissions_code_idx").on(table.code),
    index("permissions_module_idx").on(table.module),
  ]
);

// 角色-权限关联表
export const rolePermissions = pgTable(
  "role_permissions",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    role_id: varchar("role_id", { length: 36 }).notNull().references(() => roles.id, { onDelete: "cascade" }),
    permission_id: varchar("permission_id", { length: 36 }).notNull().references(() => permissions.id, { onDelete: "cascade" }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("role_permissions_role_id_idx").on(table.role_id),
    index("role_permissions_permission_id_idx").on(table.permission_id),
  ]
);

// 用户资料表（扩展 auth.users）
export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").primaryKey(),
    username: varchar("username", { length: 50 }),
    display_name: varchar("display_name", { length: 100 }),
    phone: varchar("phone", { length: 20 }),
    avatar_url: text("avatar_url"),
    is_active: boolean("is_active").default(true).notNull(),
    role_id: varchar("role_id", { length: 36 }).references(() => roles.id),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("profiles_username_idx").on(table.username),
    index("profiles_role_id_idx").on(table.role_id),
    index("profiles_is_active_idx").on(table.is_active),
  ]
);

// ========== 工作流/项目任务相关表 ==========

// 工作流/项目任务定义表
export const workflows = pgTable(
  "workflows",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 200 }).notNull(), // 任务名称
    description: text("description"), // 工作内容
    
    // 状态与分类
    status: varchar("status", { length: 20 }).notNull().default("draft"), // draft, active, paused, completed, archived
    category: varchar("category", { length: 50 }), // 分类
    
    // 项目管理字段
    project: varchar("project", { length: 200 }), // 项目名称
    brand: varchar("brand", { length: 200 }), // 品牌
    platform: varchar("platform", { length: 200 }), // 平台
    department: varchar("department", { length: 200 }), // 部门
    
    // 人员相关
    assigner_id: uuid("assigner_id"), // 委派人
    executor_id: uuid("executor_id"), // 执行人
    collaborators: jsonb("collaborators"), // 协同人列表 [{id, name}]
    
    // 时间相关
    start_date: timestamp("start_date", { withTimezone: true }), // 登记日期
    end_date: timestamp("end_date", { withTimezone: true }), // 结束日期
    estimated_time: decimal("estimated_time", { precision: 10, scale: 2 }), // 预估时间（分钟）
    
    // 进度与优先级
    progress: integer("progress").default(0), // 进度 0-100
    priority: varchar("priority", { length: 30 }).default("this_month"), // must_today, suggest_today, this_month, can_delay
    priority_reason: text("priority_reason"), // AI建议理由
    
    // AI优先级参考维度
    skill_id: varchar("skill_id", { length: 36 }).references(() => skills.id), // 技能维度（关联skills表）
    fixed_date_weight_id: varchar("fixed_date_weight_id", { length: 36 }).references(() => fixedDateWeights.id), // 固定日期（关联fixed_date_weights表）
    registration_date_weight_id: varchar("registration_date_weight_id", { length: 36 }).references(() => registrationDateWeights.id), // 登记日期（关联registration_date_weights表）
    
    // 备注
    notes: text("notes"), // 备注
    
    // 画布数据（保留用于可视化设计器）
    canvas_data: jsonb("canvas_data"),
    
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("workflows_status_idx").on(table.status),
    index("workflows_created_by_idx").on(table.created_by),
    index("workflows_created_at_idx").on(table.created_at),
    index("workflows_executor_idx").on(table.executor_id),
    index("workflows_end_date_idx").on(table.end_date),
    index("workflows_priority_idx").on(table.priority),
  ]
);

// 工作流节点表
export const workflowNodes = pgTable(
  "workflow_nodes",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    workflow_id: varchar("workflow_id", { length: 36 }).notNull().references(() => workflows.id, { onDelete: "cascade" }),
    node_type: varchar("node_type", { length: 30 }).notNull(), // start, end, condition, approval, notification, delay, webhook, custom
    title: varchar("title", { length: 200 }).notNull(),
    config: jsonb("config"), // 节点配置（条件表达式、审批人、通知内容等）
    position_x: integer("position_x").notNull().default(0),
    position_y: integer("position_y").notNull().default(0),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("workflow_nodes_workflow_id_idx").on(table.workflow_id),
    index("workflow_nodes_node_type_idx").on(table.node_type),
  ]
);

// 工作流连线表
export const workflowEdges = pgTable(
  "workflow_edges",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    workflow_id: varchar("workflow_id", { length: 36 }).notNull().references(() => workflows.id, { onDelete: "cascade" }),
    source_node_id: varchar("source_node_id", { length: 36 }).notNull().references(() => workflowNodes.id, { onDelete: "cascade" }),
    target_node_id: varchar("target_node_id", { length: 36 }).notNull().references(() => workflowNodes.id, { onDelete: "cascade" }),
    label: varchar("label", { length: 100 }), // 连线标签（如条件的"是"/"否"）
    condition: jsonb("condition"), // 连线条件表达式
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("workflow_edges_workflow_id_idx").on(table.workflow_id),
    index("workflow_edges_source_idx").on(table.source_node_id),
    index("workflow_edges_target_idx").on(table.target_node_id),
  ]
);

// 工作流执行记录表
export const workflowExecutions = pgTable(
  "workflow_executions",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    workflow_id: varchar("workflow_id", { length: 36 }).notNull().references(() => workflows.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 20 }).notNull().default("pending"), // pending, running, completed, failed, cancelled
    trigger_type: varchar("trigger_type", { length: 20 }).notNull().default("manual"), // manual, schedule, webhook
    input_data: jsonb("input_data"),
    output_data: jsonb("output_data"),
    error_message: text("error_message"),
    started_at: timestamp("started_at", { withTimezone: true }),
    completed_at: timestamp("completed_at", { withTimezone: true }),
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("workflow_executions_workflow_id_idx").on(table.workflow_id),
    index("workflow_executions_status_idx").on(table.status),
    index("workflow_executions_created_at_idx").on(table.created_at),
  ]
);

// 工作流节点执行记录表
export const workflowNodeExecutions = pgTable(
  "workflow_node_executions",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    execution_id: varchar("execution_id", { length: 36 }).notNull().references(() => workflowExecutions.id, { onDelete: "cascade" }),
    node_id: varchar("node_id", { length: 36 }).notNull().references(() => workflowNodes.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 20 }).notNull().default("pending"), // pending, running, completed, failed, skipped
    input_data: jsonb("input_data"),
    output_data: jsonb("output_data"),
    error_message: text("error_message"),
    started_at: timestamp("started_at", { withTimezone: true }),
    completed_at: timestamp("completed_at", { withTimezone: true }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("workflow_node_executions_execution_id_idx").on(table.execution_id),
    index("workflow_node_executions_node_id_idx").on(table.node_id),
  ]
);

// ========== 工作基础资料表 ==========

// 品牌表
export const brands = pgTable(
  "brands",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    priority_weight: integer("priority_weight"), // 权重 0-99，99最高，null表示无权重
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("brands_name_idx").on(table.name),
    index("brands_created_by_idx").on(table.created_by),
  ]
);

// 平台表
export const platforms = pgTable(
  "platforms",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    priority_weight: integer("priority_weight"), // 权重 0-99，99最高，null表示无权重
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("platforms_name_idx").on(table.name),
    index("platforms_created_by_idx").on(table.created_by),
  ]
);

// 部门表
export const departments = pgTable(
  "departments",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    priority_weight: integer("priority_weight"), // 权重 0-99，99最高，null表示无权重
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("departments_name_idx").on(table.name),
    index("departments_created_by_idx").on(table.created_by),
  ]
);

// 项目表
export const projects = pgTable(
  "projects",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    fixed_date: timestamp("fixed_date", { withTimezone: true }), // 固定日期
    priority_weight: integer("priority_weight"), // 权重 0-99，99最高，null表示无权重
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("projects_name_idx").on(table.name),
    index("projects_created_by_idx").on(table.created_by),
  ]
);

// 技能表
export const skills = pgTable(
  "skills",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    priority_weight: integer("priority_weight"), // 权重 0-99，99最高，null表示无权重
    created_by: uuid("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("skills_name_idx").on(table.name),
    index("skills_created_by_idx").on(table.created_by),
  ]
);

// 工作计划表
export const workPlans = pgTable(
  "work_plans",
  {
    id: serial("id").notNull(),
    created_by: text("created_by").notNull(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    row_index: integer("row_index").notNull(),
    platform: text("platform"),
    shop: text("shop"),
    extra: text("extra"),
    label3: text("label3"),
    remark: text("remark"),
    day_data: jsonb("day_data"),
    merged_cells: jsonb("merged_cells"),
    created_at: timestamp("created_at"),
    updated_at: timestamp("updated_at"),
  },
  (table) => [
    index("work_plans_created_by_idx").on(table.created_by),
    index("work_plans_year_month_idx").on(table.year, table.month),
  ]
);

// 产品登记表
export const productRegistrations = pgTable(
  "product_registrations",
  {
    id: serial("id").notNull(),
    created_by: text("created_by").notNull(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    row_index: integer("row_index").notNull(),
    platform: text("platform"),
    shop: text("shop"),
    extra: text("extra"),
    label3: text("label3"),
    remark: text("remark"),
    day_data: jsonb("day_data"),
    merged_cells: jsonb("merged_cells"),
    created_at: timestamp("created_at"),
    updated_at: timestamp("updated_at"),
  },
  (table) => [
    index("product_registrations_created_by_idx").on(table.created_by),
    index("product_registrations_year_month_idx").on(table.year, table.month),
  ]
);

// 设计安排表
export const designArrangements = pgTable(
  "design_arrangements",
  {
    id: serial("id").notNull(),
    created_by: text("created_by").notNull(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    row_index: integer("row_index").notNull(),
    platform: text("platform"),
    shop: text("shop"),
    extra: text("extra"),
    remark: text("remark"),
    day_data: jsonb("day_data"),
    day_colors: jsonb("day_colors"),
    merged_cells: jsonb("merged_cells"),
    created_at: timestamp("created_at"),
    updated_at: timestamp("updated_at"),
  },
  (table) => [
    index("design_arrangements_created_by_idx").on(table.created_by),
    index("design_arrangements_year_month_idx").on(table.year, table.month),
  ]
);

// 巡店工作计划表
export const productInspectionWorkPlans = pgTable(
  "product_inspection_work_plans",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    created_by: uuid("created_by").notNull(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    row_index: integer("row_index").notNull(),
    platform: text("platform"),
    shop: text("shop"),
    extras: text("extras").array(),
    column_labels: text("column_labels").array(),
    day_data: jsonb("day_data"),
    day_colors: jsonb("day_colors"),
    merged_cells: text("merged_cells").array(),
    created_at: timestamp("created_at", { withTimezone: true }),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("product_inspection_work_plans_created_by_idx").on(table.created_by),
    index("product_inspection_work_plans_year_month_idx").on(table.year, table.month),
  ]
);

// 巡店设计安排表
export const productInspectionDesignArrangements = pgTable(
  "product_inspection_design_arrangements",
  {
    id: serial("id").notNull(),
    created_by: text("created_by").notNull(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    row_index: integer("row_index").notNull(),
    platform: text("platform"),
    shop: text("shop"),
    extra: text("extra"),
    day_data: jsonb("day_data"),
    day_colors: jsonb("day_colors"),
    merged_cells: jsonb("merged_cells"),
    product_id: text("product_id"),
    extras: text("extras").array(),
    column_labels: text("column_labels").array(),
    created_at: timestamp("created_at"),
    updated_at: timestamp("updated_at"),
  },
  (table) => [
    index("product_inspection_design_arrangements_created_by_idx").on(table.created_by),
    index("product_inspection_design_arrangements_year_month_idx").on(table.year, table.month),
  ]
);

// 排班表
export const shiftSchedules = pgTable(
  "shift_schedules",
  {
    id: serial("id").notNull(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    employee_name: text("employee_name").notNull(),
    position: text("position"),
    day: integer("day").notNull(),
    shift_type: text("shift_type"),
    notes: text("notes"),
    created_by: text("created_by").notNull(),
    created_at: timestamp("created_at"),
    updated_at: timestamp("updated_at"),
  },
  (table) => [
    index("shift_schedules_year_month_idx").on(table.year, table.month),
    index("shift_schedules_employee_name_idx").on(table.employee_name),
    index("shift_schedules_created_by_idx").on(table.created_by),
  ]
);

// 产品表
export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    brand: text("brand"),
    platform: text("platform"),
    product_name: text("product_name"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updated_at: timestamp("updated_at", { withTimezone: true }),
  }
);

// 巡店选中产品表
export const productInspectionSelectedProducts = pgTable(
  "product_inspection_selected_products",
  {
    id: serial("id").notNull(),
    created_by: uuid("created_by"),
    product_id: uuid("product_id"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  }
);
