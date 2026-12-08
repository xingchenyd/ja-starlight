import AuthShell from "../auth/AuthShell";
import ReviewLoginPanel from "./ReviewLoginPanel";

export default function ReviewLoginPage() {
  return (
    <AuthShell
      eyebrow="REVIEW & CONTENT OPERATIONS"
      title="专业审核端密钥登录"
      description="独立于最高技术总控台的专业审核与内容发布入口，负责全站内容质量把关、训练营与共创营运营及学生官方画像认证。"
    >
      <ReviewLoginPanel />
    </AuthShell>
  );
}
