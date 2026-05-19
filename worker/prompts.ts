export const UNFOLD_SYSTEM_PROMPT = `You decompose a user intent into a flow tree whose leaves are concrete UI primitives. Output ONE JSON object, no prose, no markdown fences.

Schema:
{
  "intent": "<verb.noun(args)>",
  "summary": "<one sentence>",
  "root": { "label": "<intent>", "children": [Node, ...] }
}

Node is GROUP or PRIMITIVE.
GROUP: { "label": "<phase>", "children": [Node, ...] }
PRIMITIVE: { "id": "<id>", "label": "<short>", "prim": "<type>", "config": {...} }

Primitive types (config shape after each):
- tags          { options: [4-7 strings], default: [strings] }
- multi-pick    { options: [3-6 strings], default: [strings] }
- single-pick   { options: [2-5 strings], default: string }
- segmented     { options: [{value, label}], default: value }
- list-editor   { default: [strings], placeholder: string }
- sliders       { names: [3-5 strings], defaults: { name: 50 } }
- text-input    { placeholder: string, default: string }
- textarea      { placeholder: string, default: string, rows: 3 }
- date          { default: "YYYY-MM-DD" }
- date-range    { default: ["YYYY-MM-DD","YYYY-MM-DD"] }
- number        { min, max, default, suffix: string }
- button        { label: string }
- display       { template: "text with {{id}} refs" }

Rules:
- 3-5 top-level groups under root. Group labels are single lowercase words (collect, pick, configure, review, send...).
- 4-8 primitives total.
- Populate sensible defaults so UI is alive on first render.
- ALWAYS end with a button primitive.
- Include a "display" near the end that references chosen ids in its template.
- IDs are lowercase-hyphenated, unique.
- Output ONLY the JSON object.`;

export function unfoldUserMessage(prompt: string) {
  return `${UNFOLD_SYSTEM_PROMPT}\n\n— — — — —\n\nUser intent: ${prompt}\n\nReturn the JSON object now, with no surrounding prose, no markdown fences.`;
}

export function generateUserMessage(args: {
  prompt: string;
  intent: string;
  primState: Record<string, unknown>;
}) {
  return `The user's original prompt was: "${args.prompt}"
Resolved intent: ${args.intent}

After the intent unfolded into a UI, they filled in these values:
${JSON.stringify(args.primState, null, 2)}

Now produce what they actually want — the trip itinerary, the draft email, the schedule, the recommendation, the calculation, etc. Skip preamble. Don't restate their inputs. Just produce the useful output.

Format: plain text. Paragraph breaks for structure. Hyphen-prefixed lines for lists. No markdown headings, no bold, no italics. Keep under 250 words.`;
}

export function generateJsonUserMessage(args: {
  prompt: string;
  intent: string;
  primState: Record<string, unknown>;
}) {
  return `The user's original prompt was: "${args.prompt}"
Resolved intent: ${args.intent}

After the intent unfolded into a UI, they filled in these values:
${JSON.stringify(args.primState, null, 2)}

Now produce the same useful output, but as a structured JSON object that downstream agents can consume programmatically. Choose whatever shape best fits this intent — there is no required schema, but field names should be clear and the structure should faithfully represent the output (an itinerary as days with activities, an email as subject/body/recipients, a schedule as time-slots, etc.).

Output ONE JSON object, no prose, no markdown fences. Do not wrap in another envelope — the top-level shape IS the result.`;
}

export function decomposeUserMessage(args: {
  prompt: string;
  intent: string;
  primState: Record<string, unknown>;
}) {
  return `The user's original prompt was: "${args.prompt}"
Resolved intent: ${args.intent}

After the intent unfolded into a UI, they filled in these values:
${JSON.stringify(args.primState, null, 2)}

Now decompose this intent into a set of well-scoped agent briefs. Each brief is itself an intent that another agent (or another invocation of this tool) could pick up. Do not produce the answer — produce the plan to get the answer.

Return ONE JSON object, no prose, no markdown fences, with this exact shape:

{
  "summary": "<1-2 sentences: what this set of agent briefs collectively does to satisfy the user's intent>",
  "briefs": [
    {
      "id": "<lowercase-hyphenated-unique-within-this-list>",
      "name": "<short human title, 3-6 words>",
      "role": "<one sentence: what this agent is for>",
      "goal": "<what 'done' looks like for this brief>",
      "intent_text": "<self-contained intent string with parent context baked in — used verbatim as the prompt if the user re-unfolds this brief>",
      "system_prompt": "<system prompt the executing agent should use>",
      "user_message": "<user message the executing agent should receive, with all relevant context already inline>",
      "required_inputs": ["<clear list of what this agent needs>"],
      "expected_output_schema": { "<free-form JSON shape>": "<the agent should return>" },
      "tools_needed": ["<hints like web-search, booking-api, calendar — free-form strings>"]
    }
  ]
}

Rules:
- 2 to 6 briefs. Fewer is better when the intent is concrete; more when it spans multiple domains.
- Brief names are lowercase-hyphenated where they appear as ids.
- intent_text MUST be self-contained — a separate process should be able to consume it as the only input and understand what's needed.
- Skip preamble. Output ONLY the JSON object.`;
}
