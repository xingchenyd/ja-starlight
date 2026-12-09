export type PresetAvatar = {
  id: string;
  label: string;
  tag: string;
  url: string;
};

export const STUDENT_PRESET_AVATARS: PresetAvatar[] = [
  { id: "stu-01", label: "星航探索者", tag: "前沿探索", url: "/media/avatars/stu-01.svg" },
  { id: "stu-02", label: "AI 架构师", tag: "智能工程", url: "/media/avatars/stu-02.svg" },
  { id: "stu-03", label: "创想产品官", tag: "产品设计", url: "/media/avatars/stu-03.svg" },
  { id: "stu-04", label: "数据洞察者", tag: "量化分析", url: "/media/avatars/stu-04.svg" },
  { id: "stu-05", label: "商业共创官", tag: "战略增长", url: "/media/avatars/stu-05.svg" },
  { id: "stu-06", label: "极客开发者", tag: "全栈研发", url: "/media/avatars/stu-06.svg" },
  { id: "stu-07", label: "青年研究员", tag: "学术科研", url: "/media/avatars/stu-07.svg" },
  { id: "stu-08", label: "开源先锋", tag: "技术社区", url: "/media/avatars/stu-08.svg" },
];

export const ENTERPRISE_PRESET_AVATARS: PresetAvatar[] = [
  { id: "ent-01", label: "量子星核", tag: "人工智能", url: "/media/avatars/ent-01.svg" },
  { id: "ent-02", label: "极光立方", tag: "智能硬件", url: "/media/avatars/ent-02.svg" },
  { id: "ent-03", label: "云脉数科", tag: "数据智能", url: "/media/avatars/ent-03.svg" },
  { id: "ent-04", label: "星曜领航", tag: "商业创新", url: "/media/avatars/ent-04.svg" },
  { id: "ent-05", label: "灵境矩阵", tag: "数字交互", url: "/media/avatars/ent-05.svg" },
  { id: "ent-06", label: "绿能光翼", tag: "绿色科技", url: "/media/avatars/ent-06.svg" },
  { id: "ent-07", label: "芯算互联", tag: "芯片通信", url: "/media/avatars/ent-07.svg" },
  { id: "ent-08", label: "远航生态", tag: "全球出海", url: "/media/avatars/ent-08.svg" },
];

export const JA_OFFICIAL_COVERS: { id: string; label: string; url: string }[] = [
  { id: "ja-roundtable", label: "校企人才圆桌峰会", url: "/media/ja-roundtable.jpg" },
  { id: "ja-competition", label: "学生公司路演大赛", url: "/media/ja-competition.jpg" },
  { id: "ja-coy-awards", label: "青年成就年度颁奖", url: "/media/ja-official-coy-awards.jpg" },
  { id: "ja-career-market", label: "未来职业探索市集", url: "/media/ja-official-career-market.jpg" },
  { id: "ja-planning", label: "创业家商业成果展", url: "/media/ja-official-planning.jpg" },
  { id: "ja-student-company", label: "长沙青年学生公司", url: "/media/ja-official-student-company.jpg" },
  { id: "ja-manufacturing", label: "智造未来企业快闪营", url: "/media/ja-official-manufacturing.jpg" },
  { id: "ja-career-fair", label: "青年职业市集全景", url: "/media/ja-career-fair.jpg" },
];

function hashSeed(seed?: string | null): number {
  const s = String(seed || "starlight").trim() || "starlight";
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function isValidImageUrl(url?: string | null): boolean {
  const v = String(url || "").trim();
  if (!v) return false;
  return v.startsWith("/") || v.startsWith("http://") || v.startsWith("https://") || v.startsWith("data:image/");
}

export function resolveStudentAvatar(avatarUrl?: string | null, seed?: string | null): string {
  if (isValidImageUrl(avatarUrl)) return String(avatarUrl).trim();
  return STUDENT_PRESET_AVATARS[hashSeed(seed) % STUDENT_PRESET_AVATARS.length].url;
}

export function resolveEnterpriseLogo(logoUrl?: string | null, seed?: string | null): string {
  if (isValidImageUrl(logoUrl)) return String(logoUrl).trim();
  return ENTERPRISE_PRESET_AVATARS[hashSeed(seed) % ENTERPRISE_PRESET_AVATARS.length].url;
}

export function resolveCoverImage(coverUrl?: string | null, seed?: string | null): string {
  if (isValidImageUrl(coverUrl)) return String(coverUrl).trim();
  return JA_OFFICIAL_COVERS[hashSeed(seed) % JA_OFFICIAL_COVERS.length].url;
}
