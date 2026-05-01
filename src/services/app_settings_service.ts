import { prisma } from "@/lib/prisma";

const defaults: Record<string, string> = {
  openai_model: "gpt-4o-mini",
  default_verdict_threshold_approved: "80",
  default_verdict_threshold_needs_revision: "55",
  manual_review_threshold: "65",
  max_script_chars: "50000",
};

export async function getAppSettingsMap(): Promise<Record<string, string>> {
  const rows = await prisma.appSetting.findMany();
  const m: Record<string, string> = { ...defaults };
  for (const r of rows) m[r.key] = r.value;
  return m;
}

export async function getNumericSetting(key: string, fallback: number): Promise<number> {
  const m = await getAppSettingsMap();
  const v = m[key];
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
}
