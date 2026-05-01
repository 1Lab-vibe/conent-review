import { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const criteriaSeed = [
  {
    key: "brief_match",
    name: "Соответствие брифу",
    description: "Насколько сценарий закрывает задачи брифа",
    weight: 1,
    max_score: 10,
    prompt_instruction:
      "Оцени соответствие сценария заявленному брифу: цели, ЦА, ключевые сообщения.",
  },
  {
    key: "structure",
    name: "Структура",
    description: "Логичная структура, ритм, блоки",
    weight: 1,
    max_score: 10,
    prompt_instruction: "Оцени структуру: завязка, развитие, кульминация, вывод.",
  },
  {
    key: "logic",
    name: "Логика",
    description: "Причинно-следственные связи",
    weight: 1,
    max_score: 10,
    prompt_instruction: "Проверь внутреннюю логику и последовательность событий.",
  },
  {
    key: "hook",
    name: "Хук",
    description: "Сила входного захвата внимания",
    weight: 1,
    max_score: 10,
    prompt_instruction: "Оцени силу открытия и удержания внимания в первых секундах/абзацах.",
  },
  {
    key: "clarity",
    name: "Понятность",
    description: "Ясность формулировок для зрителя",
    weight: 1,
    max_score: 10,
    prompt_instruction: "Насколько текст понятен целевой аудитории без лишней воды.",
  },
  {
    key: "production_readiness",
    name: "Готовность к продакшну",
    description: "Реализуемость съёмки/монтажа",
    weight: 1,
    max_score: 10,
    prompt_instruction: "Оцени реализуемость сцен, локаций, визуальных задач.",
  },
  {
    key: "tone",
    name: "Тон",
    description: "Соответствие тону бренда/формата",
    weight: 1,
    max_score: 10,
    prompt_instruction: "Соответствие заявленному тону и стилю.",
  },
  {
    key: "risks",
    name: "Риски",
    description: "Юридические, репутационные, фактические риски",
    weight: 1,
    max_score: 10,
    prompt_instruction: "Выяви риски: факты, право, репутация, чувствительные темы.",
  },
  {
    key: "visual_potential",
    name: "Визуальный потенциал",
    description: "Потенциал для сильной картинки",
    weight: 1,
    max_score: 10,
    prompt_instruction: "Насколько сценарий даёт сильные визуальные образы.",
  },
  {
    key: "revision_cost",
    name: "Стоимость доработки",
    description: "Объём правок до приемлемого уровня",
    weight: 1,
    max_score: 10,
    prompt_instruction:
      "Оцени объём доработок: 10 — минимальные правки, 0 — нужна существенная переработка.",
  },
];

const systemPrompt = `Ты — AI-ревьюер сценариев для контент-завода.
Проверь сценарий по критериям из criteria_json. Не выдумывай факты о внешнем мире.
Не переписывай сценарий целиком: только проблемы и рекомендации.
Верни ТОЛЬКО один JSON-объект без markdown и без текста вокруг.
Все ключи верхнего уровня и вложенных объектов — snake_case.
Структура ответа:
{
  "final_response": { "summary": "string", "verdict_explanation": "string" },
  "verdict": "approved|needs_revision|manual_review|rejected",
  "overall_score": number,
  "confidence": "high|medium|low",
  "criteria_scores": [
    { "criterion_key": "string", "score": number, "max_score": number, "comment": "string", "evidence": "string" }
  ],
  "required_fixes": [ { "priority": "high|medium|low", "issue": "string", "recommendation": "string" } ],
  "risk_flags": [ { "risk_type": "factual|legal|brand|production|logic|other", "severity": "high|medium|low", "description": "string" } ],
  "positive_notes": ["string"],
  "manual_review_reasons": ["string"]
}
overall_score — от 0 до 100 (агрегат по критериям).
Если данных недостаточно для уверенной оценки — verdict: manual_review, confidence: low.`;

const userPromptTemplate = `project_context:
{{project_context}}

thresholds (справочно для тебя; итоговый вердикт на бэкенде может быть скорректирован):
{{thresholds_json}}

brief:
{{brief}}

script_text:
{{script_text}}

criteria_json:
{{criteria_json}}
`;

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL || "admin@example.com";
  const adminPassword = process.env.ADMIN_PASSWORD || "admin12345";
  const hash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    create: {
      email: adminEmail,
      password_hash: hash,
      full_name: "Администратор",
      role: UserRole.owner,
      is_active: true,
    },
    update: {
      password_hash: hash,
      role: UserRole.owner,
      is_active: true,
    },
  });

  await prisma.project.upsert({
    where: { id: "seed_default_project" },
    create: {
      id: "seed_default_project",
      name: "default_content_factory",
      description: "Проект по умолчанию для контент-завода",
      is_active: true,
    },
    update: {},
  });

  for (const c of criteriaSeed) {
    await prisma.reviewCriterion.upsert({
      where: { key: c.key },
      create: {
        key: c.key,
        name: c.name,
        description: c.description,
        weight: c.weight,
        max_score: c.max_score,
        is_active: true,
        prompt_instruction: c.prompt_instruction,
      },
      update: {
        name: c.name,
        description: c.description,
        weight: c.weight,
        max_score: c.max_score,
        prompt_instruction: c.prompt_instruction,
      },
    });
  }

  await prisma.promptTemplate.upsert({
    where: { key: "script_review_v1" },
    create: {
      key: "script_review_v1",
      name: "Проверка сценария v1",
      system_prompt: systemPrompt,
      user_prompt_template: userPromptTemplate,
      model_name: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.3,
      response_format: "json_object",
      is_active: true,
    },
    update: {
      system_prompt: systemPrompt,
      user_prompt_template: userPromptTemplate,
      model_name: process.env.OPENAI_MODEL || "gpt-4o-mini",
      is_active: true,
    },
  });

  const settings = [
    { key: "openai_model", value: process.env.OPENAI_MODEL || "gpt-4o-mini" },
    { key: "default_verdict_threshold_approved", value: "80" },
    { key: "default_verdict_threshold_needs_revision", value: "55" },
    { key: "manual_review_threshold", value: "65" },
    { key: "max_script_chars", value: "50000" },
    {
      key: "pd_notice",
      value:
        "Не загружайте персональные данные без согласования контура обработки ПД.",
    },
  ];

  for (const s of settings) {
    await prisma.appSetting.upsert({
      where: { key: s.key },
      create: { key: s.key, value: s.value },
      update: { value: s.value },
    });
  }

  const owner = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });
  const demoCode = "DEMO-INVITE-WRITER";
  await prisma.inviteCode.upsert({
    where: { code: demoCode },
    create: {
      code: demoCode,
      role: UserRole.writer,
      created_by_user_id: owner.id,
      is_active: true,
    },
    update: { is_active: true, role: UserRole.writer },
  });

  console.log("Seed OK. Owner:", adminEmail, "(пароль из ADMIN_PASSWORD в .env)");
  console.log("Demo invite:", demoCode);
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
    process.exit(1);
  });
