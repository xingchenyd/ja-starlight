export type PublishKind = "job" | "activity" | "content";
export type ReadinessItem = { label: string; complete: boolean; detail: string };

const text = (value: unknown) => String(value || "").trim();
const lines = (value: unknown) => text(value).split("\n").map((item) => item.trim()).filter(Boolean);
const blockHasContent = (block: Record<string, unknown>) => Boolean(text(block.title) || text(block.text) || text(block.url));

export function buildPublishReadiness(kind: PublishKind, form: Record<string, unknown>, blocks: Record<string, unknown>[]): ReadinessItem[] {
  const basics = text(form.title).length >= 3 && text(form.company).length > 0 && text(form.summary).length >= 10;
  const hasJobApplyChannel =
    /^\S+@\S+\.\S+$/.test(text(form.email || form.contactEmail)) ||
    Boolean(text(form.applyQrCode)) ||
    /^https?:\/\//i.test(text(form.applyUrl));
  const material = kind === "job" ? hasJobApplyChannel : Boolean(text(form.cover));
  let details = false;
  if (kind === "job") {
    const min = Number(form.salaryMin || 0), max = Number(form.salaryMax || 0);
    const bulletCount = lines(form.responsibilities).length + lines(form.requirements).length;
    details = bulletCount >= 2 && min >= 0 && max <= 500 && (max === 0 || min <= max);
  } else if (kind === "activity") {
    details = Boolean(text(form.date)) && lines(form.agenda).length >= 2 && Number(form.registrationFieldCount || 0) >= 1 && blocks.length >= 2 && blocks.every(blockHasContent);
  } else {
    details = blocks.length >= 2 && blocks.every(blockHasContent);
  }
  return [
    { label: "标题、发布方与摘要", complete: basics, detail: basics ? "基础信息完整" : "仍需补全标题、发布方或摘要" },
    { label: kind === "job" ? "投递通道（邮箱/二维码/网申）" : "展示素材", complete: material, detail: material ? "展示与投递通道可用" : kind === "job" ? "请配置投递邮箱、报名二维码或网申链接（三选一）" : "仍需上传真实封面" },
    { label: "详细内容与规则", complete: details, detail: details ? "详细内容达到发布要求" : "仍需完善岗位职责要求或正文模块" },
  ];
}
