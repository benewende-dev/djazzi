import { describe, expect, it } from "vitest";
import {
    FORMER_TEMPLATE_IDS, TEMPLATE_PLAYBOOKS, TEMPLATES, idForNew, isUnnamed, personaInstructions, templateOf, templateToBaarasseur,
    type Baarasseur,
} from "./baarasseur.js";

// DJAZZI(28/11/2026): the templates are jobs, with a first name since 23/12/2026,
// and each one reads the playbooks of its job in the skill library.
describe("the bot templates", () => {
    it("come with a first name of their own, their job as title", () => {
        const b = templateToBaarasseur(TEMPLATES.find((t) => t.id === "community-manager")!, [], "fr");
        expect(b).toMatchObject({ id: "community-manager", name: "Sarah", role: "Community manager" });
        expect(isUnnamed(b)).toBe(false);
        const prompt = personaInstructions(b);
        expect(prompt).toContain("# You are Sarah, Community manager");
        expect(prompt).toContain("If the user wants to call you differently");
        expect(new Set(TEMPLATES.map((t) => t.name)).size).toBe(TEMPLATES.length);
        for (const t of TEMPLATES) expect(t.name, t.id).toMatch(/^[A-Z][a-z]+$/);
    });

    it("a bot recruited without one still asks for its name", () => {
        const old = { ...templateToBaarasseur(TEMPLATES[0], [], "fr"), name: "Commerciale" };
        expect(isUnnamed(old)).toBe(true);
        expect(personaInstructions(old)).toContain("You have no name yet");
    });

    it("stay found by a bot saved under any name, in both languages", () => {
        for (const lang of ["fr", "en"] as const) for (const t of TEMPLATES) {
            const draft = templateToBaarasseur(t, [], lang);
            for (const name of [draft.name, "Fatou"]) expect(templateOf({ id: idForNew({ ...draft, name }, []) })?.id, `${t.id} ${lang}`).toBe(t.id);
        }
        expect(idForNew({ id: "sales", name: "Fatou" }, ["sales"])).toBe("sales-2");
        // Its own bot, prepared or made by hand, is called by its name.
        expect(idForNew({ id: "baarasseur", name: "Fatou" }, [])).toBe("fatou");
    });

    it("give every bot the playbooks of its job, former names and copies included", () => {
        expect(templateOf({ id: "sales-2" })?.id).toBe("sales");
        expect(templateOf({ id: "awa" })?.id).toBe("community-manager");
        expect(templateOf({ id: "my-own-bot" })).toBeUndefined();
        for (const old of Object.keys(FORMER_TEMPLATE_IDS)) expect(templateOf({ id: old }), old).toBeDefined();
        const awa: Baarasseur = { id: "awa", name: "Awa", role: "Community manager", mission: "", color: "rose", tools: [], memory: [], createdAt: "x" };
        const prompt = personaInstructions(awa);
        expect(prompt).toContain("## Your playbooks");
        expect(prompt).toContain("- marketing/social\n");
        expect(personaInstructions({ ...awa, id: "my-own-bot" })).not.toContain("## Your playbooks");
    });

    it("every template has playbooks, as <category>/<id>", () => {
        for (const t of TEMPLATES) {
            expect(TEMPLATE_PLAYBOOKS[t.id], t.id).toBeDefined();
            for (const p of TEMPLATE_PLAYBOOKS[t.id]) expect(p).toMatch(/^[a-z]+\/[a-z0-9-]+$/);
        }
    });
});
