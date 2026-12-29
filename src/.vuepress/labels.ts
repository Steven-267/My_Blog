import { columns } from "./languages.js";

const labels: Record<string, string> = {
  ...Object.fromEntries(columns.zh.map((name, i) => [name, columns.en[i]])),
  "AI应用": "AI applications", "Java基础": "Java basics", "Prompt工程": "Prompt engineering",
  "上下文管理": "Context management", "上下文缓存": "Context caching", "任务调度": "Scheduling",
  "信息检索": "Information retrieval", "内存管理": "Memory management", "分块策略": "Chunking",
  "分页": "Pagination", "前端": "Frontend", "前缀和": "Prefix sums", "单调队列": "Monotonic deque",
  "双指针": "Two pointers", "向量检索": "Vector search", "哈希": "Hashing", "场景": "Case studies",
  "多智能体": "Multi-agent systems", "多模态检索": "Multimodal retrieval", "子串": "Substrings",
  "工作与生活": "Work and life", "并发编程": "Concurrency", "幻觉": "Hallucinations",
  "开发环境": "Development tools", "开源贡献": "Open source", "快慢指针": "Fast and slow pointers",
  "思考": "Reflections", "成本分析": "Cost analysis", "技术人生": "Life in tech",
  "接口设计": "API design", "推理优化": "Inference optimization", "搜索": "Search",
  "数据统计": "Statistics", "数组": "Arrays", "时区": "Time zones", "月度手记": "AI Monthly",
  "检索评测": "Retrieval evaluation", "检索重排": "Reranking", "模型推理": "Inference",
  "模型评测": "Model evaluation", "模型路由": "Model routing", "流式输出": "Streaming",
  "测试": "Testing", "深度学习": "Deep learning", "滑动窗口": "Sliding window",
  "环境配置": "Environment setup", "监控": "Monitoring", "知识库": "Knowledge bases",
  "矩阵": "Matrices", "稀疏注意力": "Sparse attention", "程序打包": "Packaging",
  "约束求解": "Constraint solving", "编程实验": "Coding labs", "职场感悟": "Career",
  "舍入": "Rounding", "计算几何": "Computational geometry", "计算机视觉": "Computer vision",
  "部署": "Deployment", "链表": "Linked lists", "长上下文": "Long context", "集合": "Collections",
  "面向对象": "Object-oriented design", "面试": "Interviews", "后端": "Backend",
  "技术教程": "Tutorials", "算法": "Algorithms", "教程": "Tutorials", "实践": "Field notes",
  "AI月刊": "AI Monthly", "leetcode": "LeetCode", "tech": "Engineering",
};

export function english(label: string) {
  if (/\p{Script=Han}/u.test(label) && !labels[label]) throw new Error("缺少英文标签 " + label);
  return labels[label] || label;
}
