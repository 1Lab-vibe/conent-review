import OpenAI from "openai";

export type JsonCompletionInput = {
  model_name: string;
  system_prompt: string;
  user_prompt: string;
  temperature: number;
};

export async function run_json_completion(input: JsonCompletionInput): Promise<string> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not configured");
  const client = new OpenAI({ apiKey: key });
  const res = await client.chat.completions.create({
    model: input.model_name,
    temperature: input.temperature,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: input.system_prompt },
      { role: "user", content: input.user_prompt },
    ],
  });
  const text = res.choices[0]?.message?.content;
  if (!text) throw new Error("Empty model response");
  return text;
}
