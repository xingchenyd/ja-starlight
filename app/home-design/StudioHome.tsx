/* eslint-disable @next/next/no-img-element, @next/next/no-html-link-for-pages */
"use client";

import { CSSProperties, FormEvent, useEffect, useRef, useState } from "react";
import PublicHeader from "../components/PublicHeader";
import AnalyticsBeacon from "../components/AnalyticsBeacon";
import { SafeCoverImg } from "../components/SafeImage";
import HomeSections from "../HomeSections";

const MATRIX_PILLARS = [
  {
    id: "content",
    badge: "01 · INSIGHT & METHODOLOGY",
    title: "官方与认证企业深度内容",
    headline: "在投递之前，先读懂真实行业如何运转",
    desc: "汇聚星光计划官方与合作企业导师的一线实战复盘、职业认知指南与方法论图文视频，帮助青年建立清晰的行业坐标，也为企业沉淀长期雇主专业声量。",
    metrics: ["公众号级精排阅读体验", "企业一线导师真实复盘", "直连对应实习与共创营"],
    image: "/media/ja-roundtable.jpg",
    floatingTag: "✦ 校企同频 · 行业深度洞察",
    ctaLabel: "浏览精选成长内容",
    ctaHref: "#content-section",
  },
  {
    id: "jobs",
    badge: "02 · VERIFIED INTERNSHIPS",
    title: "审核认证企业实习直通车",
    headline: "告别海投石沉大海，带五要素画像一键直达 HR",
    desc: "所有在招实习岗位均经过平台企业资质核验与内容审核。学生点击投递即可自动整合在线简历摘要与 30 天限时公开画像链接，一键唤起 QQ、网易、Gmail 或 Outlook 完成高水准申请。",
    metrics: ["100% 认证企业真实岗位", "多邮箱智能带画像直投", "期满获官方实习认证背书"],
    image: "/media/ja-official-career-market.jpg",
    floatingTag: "✦ 审核认证 · 智能邮件直投",
    ctaLabel: "探索认证实习岗位",
    ctaHref: "#jobs-section",
  },
  {
    id: "camps",
    badge: "03 · CO-CREATION CAMPS",
    title: "实战训练营与企业真题共创营",
    headline: "把单向校园宣讲，升级为双向真实项目共创",
    desc: "企业与星光计划联合发布真实业务挑战，青年跨学科组队在伴随式辅导中完成调研、原型与路演。结营后由主办方一键批量点亮「✦ 星光计划官方认证」项目画像。",
    metrics: ["定制化报名问卷与筛选", "企业导师伴随式实战带教", "结营批量颁发官方画像"],
    image: "/media/ja-competition.jpg",
    floatingTag: "✦ 真题共创 · 路演实战考察",
    ctaLabel: "查看训练营与共创营",
    ctaHref: "#activities-section",
  },
  {
    id: "portrait",
    badge: "04 · FIVE-ELEMENT PORTRAIT",
    title: "五要素成长画像与企业人才库",
    headline: "用可核验的项目产出，连接高潜力青年与企业",
    desc: "围绕「项目名称、项目简介、担任角色、最终量化效果、核验链接」构建结构化人才档案。认证企业可在专属人才库按高校、年级、技能与星光伙伴身份精准检索并直接获取联系邮箱。",
    metrics: ["五要素结构化成果沉淀", "7/30/90 天限时脱敏分享", "认证企业人才库直连建联"],
    image: "/media/ja-official-coy-awards.jpg",
    floatingTag: "✦ 星光伙伴 · 官方履历认证",
    ctaLabel: "了解企业寻才工作台",
    ctaHref: "/auth/enterprise",
  },
];

const SLIDER_STORIES = [
  {
    tag: "长沙本地实践",
    title: "青年学生公司长沙地区赛：从 0 到 1 打造真实产品",
    desc: "跨专业组队完成用户调研、产品定价、展位路演与复盘迭代，让商业思维在真实市场反馈中成型。",
    image: "/media/ja-official-student-company.jpg",
    href: "/activities",
  },
  {
    tag: "校企圆桌峰会",
    title: "校企同频人才引擎：企业高管与高校导师深度对话",
    desc: "打通校园培养与产业前沿需求，拆解 AI 时代企业最看重的青年问题定义与快速原型验证能力。",
    image: "/media/ja-roundtable.jpg",
    href: "/content",
  },
  {
    tag: "未来职业市集",
    title: "沉浸式职业探索市集：面对面拆解真实岗位日常",
    desc: "走出传统宣讲会，在与一线业务专家的小组互动中看清不同行业岗位的核心工作流与成长路径。",
    image: "/media/ja-official-career-market.jpg",
    href: "/opportunities",
  },
  {
    tag: "商业课题成果展",
    title: "青年创新商业规划展：用可量化的调研与模型说话",
    desc: "围绕经济可行性、行业痛点与社会责任输出完整商业方案，沉淀经得起追问的五要素项目画像。",
    image: "/media/ja-official-planning.jpg",
    href: "/activities",
  },
  {
    tag: "名企参访快闪营",
    title: "智造未来企业一日快闪营：走进前沿研发与生产一线",
    desc: "带着问题深入标杆科技与制造企业现场，将课堂理论转化为看得见的产业认知与行业笔记。",
    image: "/media/ja-official-manufacturing.jpg",
    href: "/activities",
  },
  {
    tag: "年度路演盛典",
    title: "青年成就年度大赛舞台：让每一份投入获得权威见证",
    desc: "接受企业评审团专业质询与打分，优秀实践者获授「✦ 星光伙伴」荣誉身份与官方认证履历。",
    image: "/media/ja-official-coy-awards.jpg",
    href: "/auth/student",
  },
];

const JOURNEY_STEPS = [
  {
    no: "01",
    code: "DISCOVER",
    title: "探索行业认知与认证岗位",
    desc: "浏览官方与合作企业共建的深度图文、训练营与审核认证实习机会，通过横向即时筛选快速锁定方向。",
    image: "/media/ja-career-fair.jpg",
    linkLabel: "浏览在招实习 →",
    linkHref: "/opportunities",
  },
  {
    no: "02",
    code: "PRACTICE",
    title: "参与企业真题与实习历练",
    desc: "在线填写定制报名问卷加入共创营，或使用多邮箱智能投递器附上在线简历与限时画像直达企业 HR。",
    image: "/media/ja-official-planning.jpg",
    linkLabel: "报名训练营 / 共创营 →",
    linkHref: "/activities",
  },
  {
    no: "03",
    code: "CERTIFY",
    title: "点亮官方五要素项目画像",
    desc: "活动结营或实习期满经主办方确认后，自动写入带「✦ 星光计划官方认证」标识的五要素项目画像。",
    image: "/media/ja-official-coy-awards.jpg",
    linkLabel: "进入学生个人主页 →",
    linkHref: "/auth/student",
  },
  {
    no: "04",
    code: "CONNECT",
    title: "限时链接分享与人才库直连",
    desc: "一键导出 7/30/90 天脱敏公开档案链接；开启企业可见后，认证企业可在人才库主动检索并发起邀约。",
    image: "/media/ja-official-student-company.jpg",
    linkLabel: "企业入驻主动寻才 →",
    linkHref: "/auth/enterprise",
  },
];

const ECOSYSTEM_TRACKS = [
  {
    code: "01 · AI & AGENT",
    title: "生成式 AI 与智能体产品共创",
    meta: "企业真题评测 · 核心产品实习直通",
    emblem: "/media/avatars/ent-01.svg",
    href: "#jobs-section",
  },
  {
    code: "02 · SMART HARDWARE",
    title: "消费级智能硬件与全球化出海",
    meta: "场景体验内测 · 硬件交互共创营",
    emblem: "/media/avatars/ent-02.svg",
    href: "#activities-section",
  },
  {
    code: "03 · DATA & GROWTH",
    title: "商业数据分析与数字化增长实战",
    meta: "真实漏斗建模 · 一线导师复盘专栏",
    emblem: "/media/avatars/ent-03.svg",
    href: "#content-section",
  },
  {
    code: "04 · JA STUDENT CO.",
    title: "青年成就学生公司 0 到 1 创业路演",
    meta: "跨校组队实战 · 年度商业成果盛典",
    emblem: "/media/avatars/ent-04.svg",
    href: "#activities-section",
  },
  {
    code: "05 · PRODUCT & UX",
    title: "数字产品交互设计与青年用户深访",
    meta: "高保真原型打磨 · 限时作品集直投",
    emblem: "/media/avatars/ent-05.svg",
    href: "#jobs-section",
  },
  {
    code: "06 · GREEN TECH",
    title: "新能源储能与绿色智造一线研学",
    meta: "走进标杆研发产线 · 名企开放日",
    emblem: "/media/avatars/ent-06.svg",
    href: "#activities-section",
  },
  {
    code: "07 · CLOUD & FULLSTACK",
    title: "全栈软件工程与前沿技术架构历练",
    meta: "真实工程交付 · 认证企业人才库建联",
    emblem: "/media/avatars/ent-07.svg",
    href: "#jobs-section",
  },
  {
    code: "08 · ESG & LEADERSHIP",
    title: "可持续商业创新与青年领导力对话",
    meta: "校企圆桌峰会 · 星光伙伴荣誉遴选",
    emblem: "/media/avatars/ent-08.svg",
    href: "#content-section",
  },
];

export default function StudioHome() {
  const [contactMsg, setContactMsg] = useState("");
  const [ramVideoReady, setRamVideoReady] = useState(false);
  const [activePillar, setActivePillar] = useState(0);
  const [activeJourney, setActiveJourney] = useState(0);
  const [sliderProgress, setSliderProgress] = useState(0);

  const streamVideoRef = useRef<HTMLVideoElement>(null);
  const ramVideoRef = useRef<HTMLVideoElement>(null);
  const scrollBarRef = useRef<HTMLDivElement>(null);
  const heroBgRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const journeyRefs = useRef<(HTMLElement | null)[]>([]);
  const dragState = useRef<{ down: boolean; startX: number; scrollLeft: number }>({
    down: false,
    startX: 0,
    scrollLeft: 0,
  });

  // GPU-composited scroll progress & subtle full-screen background parallax via rAF (zero React re-renders during scroll)
  useEffect(() => {
    let ticking = false;
    const update = () => {
      ticking = false;
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / max));
      if (scrollBarRef.current) {
        scrollBarRef.current.style.transform = `scaleX(${progress})`;
      }
      if (heroBgRef.current && window.scrollY <= window.innerHeight * 1.2) {
        const ratio = Math.min(1, Math.max(0, window.scrollY / Math.max(1, window.innerHeight)));
        heroBgRef.current.style.transform = `translate3d(0, ${(ratio * 56).toFixed(1)}px, 0) scale(${(1 + ratio * 0.045).toFixed(4)})`;
      }
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Mobile-safe autoplay unlock + in-memory Blob URL promotion for zero-stutter looping across iOS Safari, WeChat & Android
  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";
    let handoffTimer: ReturnType<typeof setTimeout> | null = null;
    let ramPromoted = false;

    const enforceMobileInlineAttrs = (v: HTMLVideoElement | null) => {
      if (!v) return;
      v.defaultMuted = true;
      v.muted = true;
      v.playsInline = true;
      v.setAttribute("muted", "");
      v.setAttribute("playsinline", "");
      v.setAttribute("webkit-playsinline", "true");
      v.setAttribute("x5-playsinline", "true");
      v.setAttribute("x5-video-player-type", "h5-page");
    };

    enforceMobileInlineAttrs(streamVideoRef.current);
    enforceMobileInlineAttrs(ramVideoRef.current);
    streamVideoRef.current?.play().catch(() => {});

    const unlockPlayback = () => {
      const target = ramPromoted ? ramVideoRef.current : streamVideoRef.current;
      if (target && target.paused) {
        enforceMobileInlineAttrs(target);
        target.play().catch(() => {});
      }
    };
    const onVis = () => {
      if (document.visibilityState === "visible") unlockPlayback();
    };

    window.addEventListener("touchstart", unlockPlayback, { passive: true, once: true });
    window.addEventListener("pointerdown", unlockPlayback, { passive: true, once: true });
    window.addEventListener("scroll", unlockPlayback, { passive: true, once: true });
    document.addEventListener("visibilitychange", onVis);

    fetch("/media/hero-bg.mp4", { cache: "force-cache" })
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error("skip blob"))))
      .then((blob) => {
        if (cancelled || !ramVideoRef.current) return;
        objectUrl = URL.createObjectURL(blob);
        const ramVid = ramVideoRef.current;
        enforceMobileInlineAttrs(ramVid);
        const onLoadedData = () => {
          ramVid.removeEventListener("loadeddata", onLoadedData);
          if (cancelled) return;
          const streamVid = streamVideoRef.current;
          if (streamVid && Number.isFinite(streamVid.currentTime) && streamVid.currentTime > 0) {
            try {
              ramVid.currentTime = streamVid.currentTime;
            } catch {
              // Ignore initial seek error
            }
          }
          ramVid
            .play()
            .then(() => {
              window.requestAnimationFrame(() =>
                window.requestAnimationFrame(() => {
                  if (cancelled) return;
                  ramPromoted = true;
                  setRamVideoReady(true);
                  handoffTimer = setTimeout(() => {
                    if (!cancelled && streamVideoRef.current) {
                      streamVideoRef.current.pause();
                    }
                  }, 360);
                }),
              );
            })
            .catch(() => {});
        };
        ramVid.addEventListener("loadeddata", onLoadedData);
        ramVid.src = objectUrl;
        ramVid.load();
      })
      .catch(() => {
        // Fallback stays on 206 byte-range progressive streamVideoRef seamlessly
      });

    return () => {
      cancelled = true;
      window.removeEventListener("touchstart", unlockPlayback);
      window.removeEventListener("pointerdown", unlockPlayback);
      window.removeEventListener("scroll", unlockPlayback);
      document.removeEventListener("visibilitychange", onVis);
      if (handoffTimer) clearTimeout(handoffTimer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);

  // Moonshot-inspired subtle interactive luminous particle/aurora canvas in Hero
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let width = 0;
    let height = 0;
    const pointer = { x: 0.5, y: 0.35 };

    const nodes = Array.from({ length: 34 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41) % 100) / 100,
      vx: (((i % 7) - 3) || 1) * 0.00018,
      vy: (((i % 5) - 2) || -1) * 0.00016,
      r: 1.6 + (i % 3) * 0.9,
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointer.x = (e.clientX - rect.left) / rect.width;
        pointer.y = (e.clientY - rect.top) / rect.height;
      }
    };

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      const grad = ctx.createRadialGradient(
        width * pointer.x,
        height * pointer.y,
        8,
        width * pointer.x,
        height * pointer.y,
        Math.max(width, height) * 0.36,
      );
      grad.addColorStop(0, "rgba(255, 244, 188, 0.11)");
      grad.addColorStop(0.45, "rgba(116, 226, 245, 0.06)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      const now = performance.now() * 0.0022;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < 0.02 || n.x > 0.98) n.vx *= -1;
        if (n.y < 0.04 || n.y > 0.96) n.vy *= -1;

        const px = n.x * width;
        const py = n.y * height;
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now + i * 1.7));

        ctx.fillStyle =
          i % 3 === 0
            ? `rgba(255, 243, 182, ${(0.62 * twinkle).toFixed(3)})`
            : i % 4 === 0
              ? `rgba(176, 240, 255, ${(0.52 * twinkle).toFixed(3)})`
              : `rgba(255, 255, 255, ${(0.44 * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, n.r * (0.72 + twinkle * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      raf = window.requestAnimationFrame(draw);
    };
    raf = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  // Scroll-triggered reveal animation (short-viewport & landscape-safe) + Journey scrollytelling active step observer
  useEffect(() => {
    const revealEls = Array.from(document.querySelectorAll<HTMLElement>("[data-v3-reveal]"));
    const sweepVisible = () => {
      const vh = window.innerHeight || 800;
      revealEls.forEach((el) => {
        if (!el.classList.contains("is-visible")) {
          const rect = el.getBoundingClientRect();
          if (rect.top < vh * 0.98 && rect.bottom > 0) {
            el.classList.add("is-visible");
          }
        }
      });
    };

    const revealObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
          }
        });
      },
      { threshold: 0.01, rootMargin: "0px 0px 48px 0px" },
    );
    revealEls.forEach((el) => revealObs.observe(el));
    sweepVisible();
    window.addEventListener("scroll", sweepVisible, { passive: true });
    window.addEventListener("resize", sweepVisible, { passive: true });

    const stepObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.stepIndex || 0);
            setActiveJourney(idx);
          }
        });
      },
      { threshold: 0.32 },
    );
    journeyRefs.current.forEach((el) => el && stepObs.observe(el));

    return () => {
      revealObs.disconnect();
      stepObs.disconnect();
      window.removeEventListener("scroll", sweepVisible);
      window.removeEventListener("resize", sweepVisible);
    };
  }, []);

  // Mouse drag-to-scroll on horizontal slider via DOM listeners (clean JSX a11y)
  useEffect(() => {
    const el = sliderRef.current;
    if (!el) return;
    const onDown = (e: MouseEvent) => {
      dragState.current = {
        down: true,
        startX: e.pageX - el.offsetLeft,
        scrollLeft: el.scrollLeft,
      };
    };
    const onUpOrLeave = () => {
      dragState.current.down = false;
    };
    const onMove = (e: MouseEvent) => {
      if (!dragState.current.down) return;
      e.preventDefault();
      const x = e.pageX - el.offsetLeft;
      el.scrollLeft = dragState.current.scrollLeft - (x - dragState.current.startX) * 1.25;
    };
    el.addEventListener("mousedown", onDown);
    el.addEventListener("mouseleave", onUpOrLeave);
    el.addEventListener("mouseup", onUpOrLeave);
    el.addEventListener("mousemove", onMove);
    return () => {
      el.removeEventListener("mousedown", onDown);
      el.removeEventListener("mouseleave", onUpOrLeave);
      el.removeEventListener("mouseup", onUpOrLeave);
      el.removeEventListener("mousemove", onMove);
    };
  }, []);

  const slideBy = (dir: -1 | 1) => {
    const el = sliderRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 390, behavior: "smooth" });
  };

  const onSliderScroll = () => {
    const el = sliderRef.current;
    if (!el) return;
    const max = Math.max(1, el.scrollWidth - el.clientWidth);
    setSliderProgress(Math.min(1, Math.max(0, el.scrollLeft / max)));
  };

  const handleContactSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const fd = new FormData(formEl);
    const name = String(fd.get("name") || "").trim();
    const role = String(fd.get("role") || "合作企业 / HR");
    const email = String(fd.get("email") || "").trim();
    const message = String(fd.get("message") || "").trim();
    const subject = `【星光计划官网咨询】${role} - ${name || email}`;
    const body = `称呼/机构：${name || "未填写"}\n身份：${role}\n联系邮箱：${email}\n\n咨询与合作说明：\n${message || "希望进一步了解星光计划合作与参与方式。"}`;
    navigator.clipboard?.writeText(`收件人：ruthyanghao@hotmail.com\n主题：${subject}\n\n${body}`).catch(() => {});
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, role, email, message }),
      });
      if (res.ok) {
        formEl.reset();
        setContactMsg("✓ 你的合作与咨询信息已提交至星光计划管理后台，项目组将尽快与你联系（同时已复制邮件内容至剪贴板）。");
        return;
      }
    } catch {
      /* fallback to mailto */
    }
    window.location.href = `mailto:ruthyanghao@hotmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setContactMsg("已为你唤起邮件客户端（同时已将咨询内容复制至剪贴板，亦可直接发送至 ruthyanghao@hotmail.com）。");
  };

  const currentPillar = MATRIX_PILLARS[activePillar] || MATRIX_PILLARS[0];
  const currentJourney = JOURNEY_STEPS[activeJourney] || JOURNEY_STEPS[0];

  return (
    <main className="v3-home v3-home-luminous" id="top">
      <AnalyticsBeacon eventType="page_view" targetType="home" />

      {/* Top Reading & Scroll Progress Indicator */}
      <div className="v3-scroll-progress-track" aria-hidden="true">
        <div ref={scrollBarRef} className="v3-scroll-progress-bar" style={{ transform: "scaleX(0)" }} />
      </div>

      <PublicHeader active="home" dark={true} />

      {/* ===== 1. ANKER-STYLE EDGE-TO-EDGE FULLSCREEN BACKGROUND VIDEO HERO + POINT-PROJECTED「星光计划」 ===== */}
      <section className="v3-hero v3-hero-cosmos-fullscreen" aria-label="星光计划首屏">
        {/* Pure Ambient Full-Viewport Background Video (No Player Chrome, No Pause Button) */}
        <div ref={heroBgRef} className="v3-hero-bg-media" aria-hidden="true">
          <video
            ref={streamVideoRef}
            className="v3-hero-video"
            src="/media/hero-bg.mp4"
            poster="/media/hero-poster.jpg"
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
          />
          <video
            ref={ramVideoRef}
            className={`v3-hero-video v3-hero-video-ram ${ramVideoReady ? "is-ready" : ""}`}
            muted
            loop
            playsInline
            preload="auto"
          />
          <div className="v3-hero-scrim v3-hero-cosmos-scrim" />
        </div>

        <canvas ref={canvasRef} className="v3-hero-canvas" aria-hidden="true" />

        <div className="v3-shell v3-hero-cosmos-inner">
          <div className="v3-hero-cosmos-center">
            <div className="v3-starlight-crest" aria-hidden="true">
              <span className="v3-crest-line" />
              <span className="v3-crest-text">✦ STAR PLAN · 青年成长与企业人才共创平台 ✦</span>
              <span className="v3-crest-line" />
            </div>

            {/* Single-Point Optical Starlight Projection Stage for「星光计划」 */}
            <div className="v3-starlight-projection-stage">
              <div className="v3-singularity-point" aria-hidden="true">
                <span className="v3-singularity-core" />
                <span className="v3-singularity-flare-h" />
                <span className="v3-singularity-flare-v" />
                <span className="v3-singularity-ring" />
              </div>
              <div className="v3-projection-cone" aria-hidden="true" />

              <h1 className="v3-starlight-brand-title" aria-label="星光计划">
                {[
                  { char: "星", originX: "1.74em", delay: "0.18s", glint: "left" },
                  { char: "光", originX: "0.58em", delay: "0.11s", glint: "top" },
                  { char: "计", originX: "-0.58em", delay: "0.11s", glint: null },
                  { char: "划", originX: "-1.74em", delay: "0.18s", glint: "right" },
                ].map((item) => (
                  <span
                    key={item.char}
                    className="v3-star-char"
                    style={
                      {
                        "--origin-x": item.originX,
                        "--proj-delay": item.delay,
                      } as CSSProperties
                    }
                  >
                    <span className="v3-star-char-glow" aria-hidden="true">
                      {item.char}
                    </span>
                    <span className="v3-star-char-face">{item.char}</span>
                    {item.glint && (
                      <svg
                        className={`v3-star-glint is-${item.glint}`}
                        viewBox="0 0 32 32"
                        aria-hidden="true"
                      >
                        <path
                          d="M16 0 C17.1 11.4 20.6 14.9 32 16 C20.6 17.1 17.1 20.6 16 32 C14.9 20.6 11.4 17.1 0 16 C11.4 14.9 14.9 11.4 16 0 Z"
                          fill={`url(#starGlintGrad-${item.glint})`}
                        />
                        <defs>
                          <radialGradient id={`starGlintGrad-${item.glint}`} cx="50%" cy="50%" r="50%">
                            <stop offset="0%" stopColor="#ffffff" />
                            <stop offset="45%" stopColor="#fff2b2" />
                            <stop offset="100%" stopColor="#f5c84c" stopOpacity="0" />
                          </radialGradient>
                        </defs>
                      </svg>
                    )}
                  </span>
                ))}
              </h1>
            </div>

            <p className="v3-hero-cosmos-slogan">让每一次真实探索，都闪耀可被验证的成长星光</p>

            <p className="v3-hero-cosmos-lead">
              连接高校青年与前沿企业——汇聚一线行业洞察、100% 审核认证的企业实习、导师伴随式商业共创营与五要素官方认证作品集
            </p>

            <div className="v3-hero-actions v3-hero-cosmos-actions">
              <a className="v3-btn v3-btn-starlight-gold v3-btn-lg" href="#jobs-section">
                探索认证实习机会 →
              </a>
              <a className="v3-btn v3-btn-cosmos-glass v3-btn-lg" href="#activities-section">
                训练营 / 共创营报名
              </a>
              <a className="v3-btn v3-btn-cosmos-outline v3-btn-lg" href="/auth/enterprise">
                企业合作入驻
              </a>
            </div>
          </div>

          <div className="v3-hero-cosmos-footer">
            <div className="v3-hero-cosmos-kpis" aria-label="平台核心价值指标">
              <div>
                <strong>100%</strong>
                <span>企业资质与岗位双重审核</span>
              </div>
              <div>
                <strong>5 要素</strong>
                <span>项目角色与量化产出画像</span>
              </div>
              <div>
                <strong>5 大邮箱</strong>
                <span>一键带限时画像智能直投</span>
              </div>
              <div>
                <strong>双向建联</strong>
                <span>认证企业专属高校人才库</span>
              </div>
            </div>

            <a className="v3-hero-scroll-cue" href="#matrix-section" aria-label="向下探索平台能力">
              <span>向下探索</span>
              <i aria-hidden="true">↓</i>
            </a>
          </div>
        </div>
      </section>

      {/* ===== 2. ARCHITECTURAL KINETIC CO-CREATION TRACKS SHOWCASE BAND ===== */}
      <section className="v3-kinetic-band" id="matrix-section" aria-label="八大前沿校企共创与实习赛道">
        <div className="v3-shell v3-kinetic-head">
          <div className="v3-kinetic-head-left">
            <span className="v3-kinetic-live-dot" aria-hidden="true" />
            <span className="v3-kinetic-eyebrow">FRONTIER CO-CREATION TRACKS</span>
            <strong>连接高校青年与前沿产业的八大实战赛道</strong>
          </div>
          <span className="v3-kinetic-hint">点击任一赛道直达在招机会与共创课题 ↗</span>
        </div>

        <div className="v3-kinetic-viewport">
          <div className="v3-kinetic-track">
            {[...ECOSYSTEM_TRACKS, ...ECOSYSTEM_TRACKS].map((track, idx) => (
              <a
                key={`${track.code}-${idx}`}
                href={track.href}
                className="v3-kinetic-card"
                aria-hidden={idx >= ECOSYSTEM_TRACKS.length ? true : undefined}
                tabIndex={idx >= ECOSYSTEM_TRACKS.length ? -1 : undefined}
              >
                <div className="v3-kinetic-emblem">
                  <img src={track.emblem} alt="" loading="lazy" />
                </div>
                <div className="v3-kinetic-body">
                  <div className="v3-kinetic-top">
                    <small>{track.code}</small>
                    <i aria-hidden="true">↗</i>
                  </div>
                  <strong>{track.title}</strong>
                  <span>{track.meta}</span>
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* ===== 3. ANKER-STYLE INTERACTIVE 4-PILLAR ECOSYSTEM MATRIX ===== */}
      <section className="v3-luminous-section is-white" aria-label="平台四大核心能力矩阵">
        <div className="v3-shell">
          <div className="v3-luminous-head" data-v3-reveal="">
            <div>
              <span className="v3-eyebrow-light">ECOSYSTEM ARCHITECTURE</span>
              <h2>不止于招聘信息流，更是可验证的青年成长与寻才生态</h2>
            </div>
            <p>点击或悬停下方四大核心板块，探索星光计划如何把内容种草、实战历练与双向人才匹配融为一体。</p>
          </div>

          <div className="v3-matrix-stage" data-v3-reveal="">
            <div className="v3-matrix-tabs" role="tablist" aria-label="核心引擎切换">
              {MATRIX_PILLARS.map((pillar, idx) => {
                const active = activePillar === idx;
                return (
                  <button
                    key={pillar.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`v3-matrix-tab ${active ? "is-active" : ""}`}
                    onClick={() => setActivePillar(idx)}
                    onMouseEnter={() => setActivePillar(idx)}
                  >
                    <small>{pillar.badge}</small>
                    <strong>{pillar.title}</strong>
                    <p>{pillar.headline}</p>
                  </button>
                );
              })}
            </div>

            <div className="v3-matrix-showcase" role="tabpanel">
              <div className="v3-matrix-visual">
                <SafeCoverImg src={currentPillar.image} seed={currentPillar.id} alt={currentPillar.title} />
                <span className="v3-matrix-float-pill">{currentPillar.floatingTag}</span>
              </div>
              <div className="v3-matrix-detail">
                <span className="v3-eyebrow-light">{currentPillar.badge}</span>
                <h3>{currentPillar.headline}</h3>
                <p>{currentPillar.desc}</p>
                <div className="v3-matrix-points">
                  {currentPillar.metrics.map((m) => (
                    <span key={m}>✓ {m}</span>
                  ))}
                </div>
                <div>
                  <a className="v3-btn v3-btn-primary" href={currentPillar.ctaHref}>
                    {currentPillar.ctaLabel} →
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===== 4. HORIZONTAL DRAGGABLE & SLIDING JA PRACTICE SHOWCASE ===== */}
      <section className="v3-luminous-section is-ice" aria-label="青年成就实践现场滑动视窗">
        <div className="v3-shell">
          <div className="v3-luminous-head" data-v3-reveal="">
            <div>
              <span className="v3-eyebrow-light">YOUTH ACHIEVEMENT IN ACTION</span>
              <h2>走进真实的实践现场 · 左右滑动探索</h2>
            </div>
            <div className="v3-slider-controls">
              <button type="button" className="v3-slider-arrow" onClick={() => slideBy(-1)} aria-label="向左滑动">
                ←
              </button>
              <button type="button" className="v3-slider-arrow" onClick={() => slideBy(1)} aria-label="向右滑动">
                →
              </button>
            </div>
          </div>

          <div
            ref={sliderRef}
            className="v3-horizontal-slider"
            onScroll={onSliderScroll}
          >
            {SLIDER_STORIES.map((story) => (
              <a key={story.title} href={story.href} className="v3-slide-card">
                <div className="v3-slide-media">
                  <SafeCoverImg src={story.image} seed={story.title} alt={story.title} />
                  <span className="v3-slide-badge">{story.tag}</span>
                </div>
                <div className="v3-slide-body">
                  <h3>{story.title}</h3>
                  <p>{story.desc}</p>
                  <span className="v3-slide-more">探索相关机会与内容 ↗</span>
                </div>
              </a>
            ))}
          </div>

          <div className="v3-slider-progress-rail" aria-hidden="true">
            <div
              className="v3-slider-progress-thumb"
              style={{ transform: `translateX(${sliderProgress * 220}%)` }}
            />
          </div>
        </div>
      </section>

      {/* ===== 5. LIVE FILTERABLE CATALOG SECTIONS: CONTENT -> INTERNSHIPS -> ACTIVITIES ===== */}
      <HomeSections />

      {/* ===== 6. STICKY SCROLLYTELLING 4-STEP FLYWHEEL ===== */}
      <section className="v3-luminous-section is-white" id="journey" aria-label="四步成长与认证闭环">
        <div className="v3-shell">
          <div className="v3-luminous-head" data-v3-reveal="">
            <div>
              <span className="v3-eyebrow-light">GROWTH & CERTIFICATION FLYWHEEL</span>
              <h2>每一步投入，都转化为可携带的认证资产</h2>
            </div>
            <p>向下滚动或点击步骤卡片，查看从机会探索、项目实战到官方画像认证的完整联动链路。</p>
          </div>

          <div className="v3-journey-grid">
            <div className="v3-journey-sticky">
              <div className="v3-journey-frame">
                <SafeCoverImg src={currentJourney.image} seed={currentJourney.code} alt={currentJourney.title} />
                <div className="v3-journey-overlay">
                  <div className="v3-journey-step-pill">
                    <b>{currentJourney.no}</b>
                    <span>{currentJourney.code}</span>
                  </div>
                  <h3>{currentJourney.title}</h3>
                </div>
                <div className="v3-journey-progress">
                  <i style={{ width: `${((activeJourney + 1) / JOURNEY_STEPS.length) * 100}%` }} />
                </div>
              </div>
            </div>

            <div className="v3-journey-steps">
              {JOURNEY_STEPS.map((st, idx) => (
                <article
                  key={st.code}
                  ref={(el) => {
                    journeyRefs.current[idx] = el;
                  }}
                  data-step-index={idx}
                  className={`v3-journey-card ${activeJourney === idx ? "is-active" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveJourney(idx)}
                    style={{ background: "none", border: 0, padding: 0, textAlign: "left", cursor: "pointer", display: "grid", gap: "8px", font: "inherit", color: "inherit" }}
                  >
                    <span className="v3-journey-card-head">
                      <span className="v3-journey-num">{st.no}</span>
                      <small>{st.code}</small>
                    </span>
                    <h3>{st.title}</h3>
                    <p>{st.desc}</p>
                  </button>
                  <a href={st.linkHref}>
                    {st.linkLabel}
                  </a>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ===== 7. DUAL ECOSYSTEM PORTAL CARDS (STUDENTS × ENTERPRISES) ===== */}
      <section className="v3-luminous-section is-ice" aria-label="学生与企业双端赋能">
        <div className="v3-shell">
          <div className="v3-dual-portal-grid" data-v3-reveal="">
            <article className="v3-portal-spotlight-card">
              <div className="v3-portal-spotlight-media">
                <SafeCoverImg src="/media/ja-career-fair.jpg" seed="for-students" alt="青年学生成长空间" />
                <span>FOR STUDENTS · 学生空间</span>
              </div>
              <div className="v3-portal-spotlight-body">
                <h3>为高校青年打造「在线简历 + 五要素认证画像」</h3>
                <ul>
                  <li>内置多款科技感个人头像即选即用，支持私有 PDF 简历与结构化在线履历双轨管理</li>
                  <li>参与官方及企业训练营、共创营与认证实习，点亮「✦ 星光计划官方认证」与「✦ 星光伙伴」徽章</li>
                  <li>一键导出 7 / 30 / 90 天限时脱敏画像链接，通过多邮箱智能投递器直达心仪企业 HR</li>
                </ul>
                <a className="v3-btn v3-btn-primary" href="/auth/student">
                  进入学生成长空间 →
                </a>
              </div>
            </article>

            <article className="v3-portal-spotlight-card is-enterprise">
              <div className="v3-portal-spotlight-media">
                <SafeCoverImg src="/media/ja-roundtable.jpg" seed="for-enterprises" alt="合作企业共创工作台" />
                <span>FOR ENTERPRISES · 企业工作台</span>
              </div>
              <div className="v3-portal-spotlight-body">
                <h3>为合作企业连接「雇主品牌种草 + 高信噪比人才库」</h3>
                <ul>
                  <li>内置科技感企业品牌徽标库与官方实景封面库，公众号级双栏实时预览编辑器轻松输出雇主洞察</li>
                  <li>一站式发布实习岗位与商业真题共创营，在线筛选报名问卷并在期满后一键颁发官方实践认证</li>
                  <li>认证企业独享高校青年人才库，按学校、年级、技能与认证项目精准检索，直获学生邮箱主动邀约</li>
                </ul>
                <a className="v3-btn v3-btn-teal-outline" href="/auth/enterprise">
                  企业入驻与工作台登录 →
                </a>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* ===== 8. CONTACT TEAM SECTION ===== */}
      <section className="v3-luminous-section is-white" id="contact">
        <div className="v3-shell">
          <div className="v3-contact-grid v3-contact-luminous" data-v3-reveal="">
            <div>
              <span className="v3-eyebrow-light">CONTACT TEAM</span>
              <h2 style={{ fontSize: "28px", fontWeight: 700, color: "#122c38", margin: "10px 0 12px" }}>
                联系星光计划项目团队
              </h2>
              <p style={{ color: "#4b6671", fontSize: "14px", lineHeight: 1.78, marginBottom: "22px" }}>
                无论你是希望入驻发布实习与商业共创课题的合作企业、寻求实战历练的高校青年，还是生态合作伙伴，欢迎随时与项目组取得联系。
              </p>
              <div style={{ padding: "16px 18px", borderRadius: "12px", background: "#f2f9fa", border: "1px solid #cbe4e8", fontSize: "13px" }}>
                <div style={{ color: "#007a8c", fontWeight: 600, marginBottom: "4px" }}>项目组官方联系邮箱</div>
                <strong style={{ color: "#122c38", fontSize: "16px" }}>ruthyanghao@hotmail.com</strong>
              </div>
            </div>

            <form className="v3-contact-form v3-contact-form-light" onSubmit={handleContactSubmit}>
              <div className="v3-row-2">
                <label>
                  <span>姓名或机构名称 *</span>
                  <input name="name" required placeholder="请输入您的称呼或企业名称" />
                </label>
                <label>
                  <span>您的身份</span>
                  <select name="role">
                    <option>合作企业 / HR</option>
                    <option>高校学生</option>
                    <option>机构与生态合作</option>
                    <option>其他咨询</option>
                  </select>
                </label>
              </div>
              <label>
                <span>联系邮箱 *</span>
                <input name="email" type="email" required placeholder="name@company.com" />
              </label>
              <label>
                <span>合作或咨询简述</span>
                <textarea name="message" rows={3} placeholder="请简述企业合作意向、实习招募需求或活动咨询内容…" />
              </label>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "#4b6671" }}>
                  <input type="checkbox" required style={{ width: "15px", height: "15px" }} />
                  <span>
                    已阅读并同意 <a href="/privacy" style={{ color: "#008b9c", textDecoration: "underline" }}>《隐私政策》</a> 与{" "}
                    <a href="/terms" style={{ color: "#008b9c", textDecoration: "underline" }}>《平台使用规则》</a>
                  </span>
                </label>
                <button type="submit" className="v3-btn v3-btn-primary">
                  发送合作与咨询邮件 →
                </button>
              </div>
              {contactMsg && <p role="status" style={{ margin: 0, fontSize: "13px", color: "#007a8c", fontWeight: 500 }}>{contactMsg}</p>}
            </form>
          </div>
        </div>
      </section>

      {/* ===== 9. COMPLIANCE FOOTER ===== */}
      <footer className="v3-footer">
        <div className="v3-shell">
          <div className="v3-footer-top">
            <div className="v3-footer-col">
              <img src="/media/home-design/star-plan-logo.webp" alt="星光计划" style={{ height: "34px", width: "auto", marginBottom: "8px" }} />
              <p style={{ margin: 0, lineHeight: 1.7, maxWidth: "340px" }}>
                星光计划：连接青年、企业与真实成长机会，沉淀可验证的五要素项目画像与实践履历。
              </p>
            </div>
            <div className="v3-footer-col">
              <h4>平台板块</h4>
              <a href="/content">成长内容</a>
              <a href="/opportunities">企业实习</a>
              <a href="/activities">训练营 / 共创营</a>
            </div>
            <div className="v3-footer-col">
              <h4>工作台入口</h4>
              <a href="/auth/student">学生端登录 / 注册</a>
              <a href="/auth/enterprise">企业端登录 / 入驻</a>
              <a href="/review-login">专业审核端入口</a>
            </div>
            <div className="v3-footer-col">
              <h4>规则与支持</h4>
              <a href="/privacy">隐私政策</a>
              <a href="/terms">平台使用规则</a>
              <a href="mailto:ruthyanghao@hotmail.com">ruthyanghao@hotmail.com</a>
            </div>
          </div>

          <div className="v3-footer-bottom">
            <span>© 2026 星光计划 · 主办者：杨浩</span>
            <div className="v3-filing-links">
              <a href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer">
                湘ICP备2026038303号-1
              </a>
              <a href="https://beian.mps.gov.cn/#/query/webSearch?code=43012102001418" target="_blank" rel="noreferrer">
                <img src="/media/home-design/beian-icon.png" alt="" />
                湘公网安备43012102001418号
              </a>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
