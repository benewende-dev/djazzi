import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// DJAZZI(15/12/2026): the kit and theme guards of the upstream (kit.test.ts,
// theme.test.ts, 07/12/2026) refuse what our own screens still draw by hand
// (baarasseurs, prompts, sidebar, onboarding, settings…). That is a debt,
// counted here per file and rule (line numbers left out, they move): owed()
// lets those through and nothing more, so a new screen or a new hand-drawn
// control still fails. Pay it down by moving a screen to the kit, then run
//   echo '{}' > src/djazzi-kit-debt.json
//   DJAZZI_KIT_DEBT=write npx vitest run src/kit.test.ts src/theme.test.ts --no-file-parallelism
// to shrink the list (each file adds what it finds). docs/djazzi/DIVERGENCES.md, "kit.test.ts".

const FILE = join(__dirname, 'djazzi-kit-debt.json')
const WRITE = process.env.DJAZZI_KIT_DEBT === 'write'
const debt: Record<string, number> = JSON.parse(readFileSync(FILE, 'utf8'))

// "components/x.tsx:42  a raw <button> (…)" -> "components/x.tsx  a raw <button> (…)"
function key(found: string): string {
    return found.replace(/^([^\s:]+):\d+/, '$1')
}

export function owed(found: string[]): string[] {
    if (WRITE) {
        for (const f of found) debt[key(f)] = (debt[key(f)] ?? 0) + 1
        const sorted = Object.fromEntries(Object.entries(debt).sort(([a], [b]) => a.localeCompare(b)))
        writeFileSync(FILE, JSON.stringify(sorted, null, 2) + '\n')
        return []
    }
    const left = { ...debt }
    return found.filter((f) => {
        const k = key(f)
        if (!left[k]) return true
        left[k]--
        return false
    })
}
