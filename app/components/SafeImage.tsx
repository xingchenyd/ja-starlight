/* eslint-disable @next/next/no-img-element */
"use client";

import { CSSProperties, useState } from "react";
import { resolveCoverImage, resolveEnterpriseLogo, resolveStudentAvatar } from "../../lib/avatars";

export function SafeCoverImg({
  src,
  seed,
  alt,
  className,
  style,
}: {
  src?: string | null;
  seed?: string | null;
  alt: string;
  className?: string;
  style?: CSSProperties;
}) {
  const fallback = resolveCoverImage(null, seed || alt);
  const initial = resolveCoverImage(src, seed || alt);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const current = failedSrc === initial ? fallback : initial;

  return (
    <img
      src={current}
      alt={alt}
      className={className}
      style={style}
      loading="lazy"
      onError={() => {
        if (current !== fallback) setFailedSrc(initial);
      }}
    />
  );
}

export function SafeAvatarImg({
  kind,
  src,
  seed,
  alt,
  className,
  style,
}: {
  kind: "student" | "enterprise";
  src?: string | null;
  seed?: string | null;
  alt: string;
  className?: string;
  style?: CSSProperties;
}) {
  const fallback = kind === "enterprise" ? resolveEnterpriseLogo(null, seed || alt) : resolveStudentAvatar(null, seed || alt);
  const initial = kind === "enterprise" ? resolveEnterpriseLogo(src, seed || alt) : resolveStudentAvatar(src, seed || alt);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const current = failedSrc === initial ? fallback : initial;

  return (
    <img
      src={current}
      alt={alt}
      className={className}
      style={style}
      loading="lazy"
      onError={() => {
        if (current !== fallback) setFailedSrc(initial);
      }}
    />
  );
}
