# 项目上下文

### 项目名称

二奢C2P私域顾问聊天记录分析系统

### 版本技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI 组件**: shadcn/ui (基于 Radix UI)
- **Styling**: Tailwind CSS 4
- **数据库**: Supabase (PostgreSQL)
- **对象存储**: S3Storage (coze-coding-dev-sdk)
- **LLM**: LLMClient (coze-coding-dev-sdk, doubao-seed-2-0-pro-260215)
- **Excel解析**: xlsx

## 目录结构

```
├── public/                 # 静态资源
├── scripts/                # 构建与启动脚本
├── src/
│   ├── app/
│   │   ├── page.tsx        # 主页面（上传、提示词、报告列表）
│   │   ├── layout.tsx      # 根布局
│   │   ├── globals.css     # 全局样式
│   │   ├── report/[id]/page.tsx  # 报告详情页
│   │   └── api/
│   │       ├── generate-report/route.ts  # 生成报告API
│   │       └── reports/
│   │           ├── route.ts       # 报告列表API
│   │           └── [id]/route.ts  # 报告详情API
│   ├── components/ui/      # Shadcn UI 组件库
│   ├── hooks/              # 自定义 Hooks
│   ├── lib/utils.ts        # 通用工具函数
│   ├── storage/database/
│   │   ├── supabase-client.ts  # Supabase客户端
│   │   └── shared/schema.ts    # 数据库表定义
│   └── server.ts           # 自定义服务端入口
├── next.config.ts
├── package.json
└── tsconfig.json
```

## 数据库表

### reports 表
| 字段 | 类型 | 说明 |
|------|------|------|
| id | varchar(36) | 主键, UUID |
| name | varchar(255) | 报告名称 (YMDH_excel名) |
| excel_name | varchar(255) | 源Excel文件名 |
| prompt | text | 分析提示词 |
| report_key | varchar(500) | S3存储key |
| status | varchar(20) | 状态: pending/generating/completed/failed |
| created_at | timestamptz | 创建时间 |

## API 接口

| 接口 | 方法 | 说明 |
|------|------|------|
| /api/reports | GET | 获取报告列表（支持date参数过滤） |
| /api/reports/[id] | GET | 获取报告详情（含HTML内容） |
| /api/generate-report | POST | 生成分析报告（FormData: file, prompt） |

## 包管理规范

**仅允许使用 pnpm** 作为包管理器，**严禁使用 npm 或 yarn**。

## 开发规范

### 编码规范

- 默认按 TypeScript `strict` 心智写代码
- 禁止隐式 `any` 和 `as any`
- 字段名使用 snake_case（Supabase规范）
- 数据库操作使用 Supabase SDK (`client.from()`)，不用 Drizzle ORM 语法
- 对象存储使用 S3Storage，上传后必须使用返回的 key，不要自行拼接 URL

### next.config 配置规范

- 配置的路径不要写死绝对路径，必须使用 path.resolve(__dirname, ...) 或 process.cwd() 动态拼接

### Hydration 问题防范

1. 严禁在 JSX 渲染逻辑中直接使用 typeof window、Date.now()、Math.random() 等动态数据
2. 禁止使用 head 标签，优先使用 metadata
3. 三方 CSS、字体等资源可在 globals.css 中顶部通过 @import 引入
