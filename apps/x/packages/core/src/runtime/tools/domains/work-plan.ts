// DJAZZI(30/11/2026): Djazzi works by steps (mockup « Djazzi par étapes »
// validated by the founder, claude.ai/artifact/VYDYQb5VaxsTEFAMYFYAmw): on a
// request of several steps it writes its plan first, ticks each step as it
// goes, and opens a section for each phase of the work. Both tools only
// declare: the plan and the sections live in the turn's own tool calls, which
// the desktop (components/work-steps.tsx) and the phone (turn-view.tsx) draw
// in place of an action row. Nothing is written anywhere, hence no approval.

import { z } from "zod";
import { BuiltinToolsSchema } from "../types.js";

export const WORK_PLAN_TOOL = "work-plan";
export const WORK_SECTION_TOOL = "work-section";

export const WorkPlanStep = z.object({
    text: z.string().min(1).max(120).describe("The step, short, in the user's language, starting with a verb (e.g. 'Lire le modèle de devis')."),
    status: z.enum(["pending", "in_progress", "done"]).describe("pending, in_progress (exactly one while you work) or done."),
    approval: z.boolean().optional().describe("true when this step sends, pays, publishes or deletes something: the user will be asked first."),
});

export const workPlanTools: z.infer<typeof BuiltinToolsSchema> = {
    [WORK_PLAN_TOOL]: {
        permission: "none",
        description:
            "Show the user your plan for this request, as a checklist they watch while you work. Use it when the request takes two or more distinct steps (read, search, write, send…); never for a simple question or a one-step task. Call it once before you start, with every step and the first one in_progress; call it again, with the whole list, each time a step is done (mark it done and the next one in_progress) or when you discover a step to add, and say in one line why. Keep exactly one step in_progress until the end; tick the last step (every step done) before you write your final answer, not after it. Steps that send, pay, publish or delete carry approval: true. When you finish, end your answer with what is done, what is left or could not be checked, and one question if a decision is the user's.",
        inputSchema: z.object({
            steps: z.array(WorkPlanStep).min(2).max(12).describe("The whole plan, in order."),
        }),
        execute: async ({ steps }: { steps: z.infer<typeof WorkPlanStep>[] }) => {
            const done = steps.filter((s) => s.status === "done").length;
            return { shown: true, done, total: steps.length };
        },
    },
    [WORK_SECTION_TOOL]: {
        permission: "none",
        description:
            "Open a new section of your work, so the user sees it in parts (e.g. 'Lecture', 'Recherche', 'Rédaction', 'Vérification'). Use it only on requests that have a plan (work-plan), when you move to a different phase of the work: one or two words, in the user's language. The actions that follow are grouped under it until the next section.",
        inputSchema: z.object({
            title: z.string().min(1).max(40).describe("The section's name, one or two words."),
        }),
        execute: async ({ title }: { title: string }) => ({ opened: title }),
    },
};
