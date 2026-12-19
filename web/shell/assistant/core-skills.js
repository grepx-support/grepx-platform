/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */

// Skills every product gets: greetings and thanks, "what can you do", and opening any page by its name.
import { api } from "../api.js";
import { waitForJob } from "../../modules/business/lib/ai.js";
import { state } from "../state.js";
import { rank } from "../finder/score.js";
import { words } from "./intent.js";

export const greet = {
  id: "greet", hidden: true, words: ["hi", "hello", "hey", "morning", "afternoon", "evening", "thank", "thanks", "cheers"],
  test: (t) => (words(t).length <= 3 && /\b(hi|hello|hey|good (morning|afternoon|evening)|thanks?|thank you|cheers)\b/i.test(t) ? 0.9 : 0),
  answer: (t, ctx, me) => {
    if (/thank|cheers/i.test(t)) return { text: "Any time! Anything else?" };
    const chips = me.suggestions(4);
    const name = (ctx.me().name || "").split(" ")[0];
    return { text: chips.length ? `Hello ${name}! Ask me about your business, or pick one:` : `Hello ${name}! Ask me about your business.`, chips };
  },
};

export const help = {
  id: "help", hidden: true, words: ["help", "can", "able", "skill", "question", "ask"],
  examples: ["what can you do", "help"],
  answer: (t, ctx, me) => ({ text: "I answer from your live data, and open pages for you. Try one of these, or type in your own words:",
    items: me.usable().filter((s) => !s.hidden && s.examples?.length).map((s) => ({ title: s.title || s.examples[0], sub: `"${s.examples[0]}"`, ask: s.examples[0] })) }),
};

export const open = {
  id: "open", hidden: true, words: ["open", "go", "show", "take", "page", "screen"],
  test: (t, ctx) => (/^(open|go to|goto|take me to|show me the)\b/i.test(t.trim()) && rank(target(t), pages(ctx)).length ? 0.95 : 0),
  answer: (t, ctx) => {
    const [page] = rank(target(t), pages(ctx));
    return page ? { text: `Opening ${page.title}.`, go: page.href, links: [{ label: page.title, href: page.href }] } : { text: "I can't find that page." };
  },
};

const target = (t) => t.trim().replace(/^(open|go to|goto|take me to|show me the)\s+/i, "").replace(/\s+page$/i, "");
const pages = (ctx) => ctx.pages().map((r) => ({ title: r.nav, href: `#${r.path}`, keywords: `${r.group || ""} ${r.keywords || ""}` }));

const QUESTION = /^(what|who|whom|whose|which|when|where|why|how|is|are|was|were|do|does|did|can|could|should|would|will|any|list|show|summari[sz]e|explain|tell me)\b/i;
/** An instruction rather than a question ("give the 9am DA job to Azman", "load my bookings"): worth letting the AI pick a skill. */
export const instruction = (t) => !/\?\s*$/.test(t) && !QUESTION.test(t.trim()) && t.trim().split(/\s+/).length >= 2;

/** The AI as the agent's brain: when no skill fits the words, it reads the skills this person may use (titles and
 * examples) and picks one, with the message said as that skill's command - which then answers as if typed. The AI only
 * chooses: a skill still shows what it will do and waits for "Do it" before anything changes. null: none fits. */
export async function aiPick(t, me) {
  const path = state.product?.ai?.route;
  const tools = me.usable().filter((s) => s.examples?.length && !s.hidden).map((s) => ({ id: s.id, title: s.title || s.examples[0], examples: s.examples.slice(0, 3) }));
  if (!path || !tools.length) return null;
  const r = await api(path, { method: "POST", body: { message: t, tools } }).catch(() => null);
  const j = r && r.job_id ? await waitForJob(r.job_id, { max: 90 }) : null;
  const said = j && j.state === "done" ? String(j.answer || "").match(/\{[\s\S]*\}/) : null;
  let pick = null;
  try { pick = said ? JSON.parse(said[0]) : null; } catch (e) { pick = null; }
  const skill = pick && me.usable().find((s) => s.id === pick.tool);
  return skill ? { skill, text: String(pick.say || t).trim() || t } : null;
}

/** When nothing fits: an instruction goes to the skill the AI picks; a question to the AI; else the pages that match. */
export const fallback = {
  id: "fallback",
  answer: async (t, ctx, me) => {
    const found = rank(t, pages(ctx)).slice(0, 4);
    const picked = instruction(t) ? await aiPick(t, me) : null;
    if (picked) {
      const reply = await picked.skill.answer(picked.text, ctx, me);
      return { ...reply, picked: picked.skill.title || picked.skill.id, fresh: false };
    }
    if (state.product?.ai?.ask && t.trim().split(/\s+/).length >= 2) {      // a real question: the AI answers from this business's data
      const r = await api(state.product.ai.ask, { method: "POST", body: { question: t } }).catch(() => null);
      const j = r && r.job_id ? await waitForJob(r.job_id, { max: 120 }) : null;          // the AI answers as a job
      if (j && j.state === "done") return { text: j.answer, links: [{ label: "Continue in AI chat", href: `#/chat?ask=${encodeURIComponent(t)}` }], ai: true, fresh: false };
      if (j && j.why) return { text: j.why, links: found.map((p) => ({ label: p.title, href: p.href })), fresh: false };
      if (r && r.why) return { text: `${r.why} Here is what I can answer without it:`, links: found.map((p) => ({ label: p.title, href: p.href })), chips: me.suggestions(5), fresh: false };
    }
    return { text: found.length ? "I'm not sure what you mean - is it one of these pages? Or try a question below." : "I don't know that one yet. Here is what I can answer:",
      links: found.map((p) => ({ label: p.title, href: p.href })), chips: me.suggestions(5), fresh: false };
  },
};

export const CORE = [greet, help, open];
