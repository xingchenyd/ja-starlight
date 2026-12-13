import { env } from "cloudflare:workers";
import { ensureCoreSchema } from "../../../db/runtime";
import { resolveCoverImage, resolveEnterpriseLogo } from "../../../lib/avatars";
import { isPublicNow, sortPublicRecords } from "../../../lib/catalog/public-catalog";

function inScope(payload: Record<string, unknown>) {
  if (!isPublicNow(payload)) return false;
  const scope = String(payload.region || payload.city || payload.place || "湖南");
  return ["湖南", "长沙", "株洲", "湘潭", "岳阳", "常德", "衡阳"].some((place) => scope.includes(place));
}

function parse(row: Record<string, unknown>): (Record<string, unknown> & { payload: Record<string, unknown> }) | null {
  try {
    const payload = JSON.parse(String(row.payload)) as Record<string, unknown>;
    const kind = String(row.kind || "");
    const ownerLogo = String(row.ownerLogo || "").trim();
    if (kind === "job") {
      const company = String(payload.company || row.orgName || "合作企业");
      const rawLogo = String(payload.logoUrl || ownerLogo || "").trim();
      payload.logoUrl = resolveEnterpriseLogo(rawLogo, company);
      if (!payload.companySlogan && row.ownerSlogan) {
        payload.companySlogan = String(row.ownerSlogan);
      }
      if (!payload.applyQrCode && !payload.contactEmail && !payload.applyUrl && row.ownerRecruitQr) {
        payload.applyQrCode = String(row.ownerRecruitQr);
      }
    } else if (kind === "content" || kind === "activity") {
      payload.cover = resolveCoverImage(String(payload.cover || ""), String(payload.title || row.id || ""));
    }
    return { ...row, payload };
  } catch {
    return null;
  }
}

const ENRICHED_SELECT = `
  SELECT
    w.id,
    w.kind,
    w.payload,
    w.version,
    w.updated_at AS updatedAt,
    o.name AS orgName,
    COALESCE(
      NULLIF(o.avatar_url, ''),
      NULLIF(u.avatar_url, ''),
      (
        SELECT COALESCE(NULLIF(json_extract(ep.payload,'$.logo'),''), NULLIF(json_extract(ep.payload,'$.logoUrl'),''))
        FROM workspace_records ep
        WHERE ep.owner_id = w.owner_id AND ep.kind = 'enterprise-profile' AND ep.archived_at IS NULL
        ORDER BY ep.updated_at DESC
        LIMIT 1
      ),
      ''
    ) AS ownerLogo,
    COALESCE(
      (
        SELECT json_extract(ep.payload,'$.slogan')
        FROM workspace_records ep
        WHERE ep.owner_id = w.owner_id AND ep.kind = 'enterprise-profile' AND ep.archived_at IS NULL
        ORDER BY ep.updated_at DESC
        LIMIT 1
      ),
      ''
    ) AS ownerSlogan,
    COALESCE(
      (
        SELECT json_extract(ep.payload,'$.recruitQrCode')
        FROM workspace_records ep
        WHERE ep.owner_id = w.owner_id AND ep.kind = 'enterprise-profile' AND ep.archived_at IS NULL
        ORDER BY ep.updated_at DESC
        LIMIT 1
      ),
      ''
    ) AS ownerRecruitQr
  FROM workspace_records w
  LEFT JOIN users u ON u.id = w.owner_id
  LEFT JOIN organizations o ON o.owner_id = w.owner_id
`;

function splitTags(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((x) => String(x || "").trim()).filter(Boolean);
  return String(value || "")
    .split(/[\n,，、；;]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export async function GET(request: Request) {
  await ensureCoreSchema();
  const url = new URL(request.url),
    id = String(url.searchParams.get("id") || ""),
    companyQuery = String(url.searchParams.get("company") || "").trim();

  if (companyQuery) {
    const epRows = await env.DB.prepare(
      `SELECT w.payload, COALESCE(o.name,'') AS orgName, COALESCE(o.avatar_url, u.avatar_url, '') AS orgLogo, COALESCE(o.verification_status,'pending') AS verificationStatus
       FROM workspace_records w
       LEFT JOIN organizations o ON o.owner_id = w.owner_id
       LEFT JOIN users u ON u.id = w.owner_id
       WHERE w.kind='enterprise-profile' AND w.archived_at IS NULL
       ORDER BY w.updated_at DESC`,
    ).all<{ payload: string; orgName: string; orgLogo: string; verificationStatus: string }>();

    const targetLower = companyQuery.toLowerCase();
    for (const r of epRows.results) {
      try {
        const p = JSON.parse(r.payload) as Record<string, unknown>;
        const pName = String(p.name || r.orgName || "").trim();
        if (
          pName.toLowerCase() === targetLower ||
          r.orgName.trim().toLowerCase() === targetLower ||
          (pName && (pName.toLowerCase().includes(targetLower) || targetLower.includes(pName.toLowerCase())))
        ) {
          const rawLogo = String(p.logo || p.logoUrl || r.orgLogo || "").trim();
          return Response.json(
            {
              company: {
                name: pName || companyQuery,
                logoUrl: resolveEnterpriseLogo(rawLogo, pName || companyQuery),
                industry: String(p.industry || ""),
                city: String(p.city || "长沙"),
                slogan: String(p.slogan || ""),
                foundedYear: String(p.foundedYear || ""),
                companySize: String(p.companySize || ""),
                intro: String(p.intro || ""),
                honors: splitTags(p.honors),
                businessSegments: splitTags(p.businessSegments),
                address: String(p.address || ""),
                website: String(p.website || ""),
                recruitQrCode: String(p.recruitQrCode || ""),
                verified: r.verificationStatus === "verified",
              },
            },
            { headers: { "cache-control": "no-store" } },
          );
        }
      } catch {
        /* ignore malformed row */
      }
    }
    return Response.json({ company: null }, { headers: { "cache-control": "no-store" } });
  }
  if (id) {
    const row = await env.DB.prepare(
      `${ENRICHED_SELECT} WHERE w.id=? AND w.kind IN ('job','activity','content') AND w.archived_at IS NULL LIMIT 1`,
    )
      .bind(id)
      .first();
    const record = row ? parse(row as Record<string, unknown>) : null;
    return record && inScope(record.payload)
      ? Response.json({ record }, { headers: { "cache-control": "no-store" } })
      : Response.json({ error: "内容不存在或尚未公开" }, { status: 404 });
  }
  const page = Math.max(1, Number(url.searchParams.get("page") || 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("pageSize") || 50) || 50));
  const offset = (page - 1) * pageSize;
  const rows = await env.DB.prepare(
    `${ENRICHED_SELECT} WHERE w.kind IN ('job','activity','content') AND w.archived_at IS NULL AND json_extract(w.payload,'$.reviewStatus')='approved'`,
  ).all<Record<string, unknown>>();
  const all = sortPublicRecords(
    rows.results
      .map(parse)
      .filter((row): row is NonNullable<typeof row> => Boolean(row && inScope(row.payload))) as {
      id: string;
      kind: string;
      payload: Record<string, unknown>;
    }[],
  );
  const total = all.length;
  return Response.json(
    { records: all.slice(offset, offset + pageSize), page, pageSize, total, hasMore: offset + pageSize < total },
    { headers: { "cache-control": "no-store" } },
  );
}
