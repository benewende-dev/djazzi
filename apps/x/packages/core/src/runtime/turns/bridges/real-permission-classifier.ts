import { ToolPermissionMetadata } from "@x/shared/dist/runs.js";
import { convertFromMessages } from "../../assembly/message-encoding.js";
import type { UseCase } from "../../../analytics/use_case.js";
import { classifyToolPermissions } from "../../../security/auto-permission-classifier.js";
import type {
    IPermissionClassifier,
    PermissionClassification,
    PermissionClassificationBatch,
} from "../permission.js";

export interface RealPermissionClassifierDeps {
    classifier?: typeof classifyToolPermissions;
    useCase?: UseCase;
}

// DJAZZI(24/12/2026): the yes that belongs to the person, whatever the mode.
// browser-confirm exists only to do what the fast browser mode held back
// because it publishes, sends, pays or deletes: a model saying yes in the
// person's place would undo the hold ("the founder approves it", 06/10/2026).
const PERSON_ONLY = new Set(["browser-confirm"]);

// Bridges the existing LLM auto-permission classifier. The underlying
// classifier only ever answers allow/deny; omitted decisions surface as
// missing entries, which the turn loop records as classification failures
// and treats as defer. A parse/LLM failure throws, which the loop likewise
// normalizes to defer for the whole batch.
export class RealPermissionClassifier implements IPermissionClassifier {
    private readonly classifier: typeof classifyToolPermissions;
    private readonly useCase: UseCase;

    constructor(deps: RealPermissionClassifierDeps = {}) {
        this.classifier = deps.classifier ?? classifyToolPermissions;
        this.useCase = deps.useCase ?? "copilot_chat";
    }

    async classify(
        batch: PermissionClassificationBatch,
    ): Promise<PermissionClassification[]> {
        const deferred: PermissionClassification[] = batch.requests
            .filter((request) => PERSON_ONLY.has(request.toolName))
            .map((request) => ({ toolCallId: request.toolCallId, decision: "defer", reason: "Only the person can approve this." }));
        const requests = batch.requests.filter((request) => !PERSON_ONLY.has(request.toolName));
        if (requests.length === 0) {
            return deferred;
        }
        const decisions = await this.classifier({
            runId: batch.turnId,
            agentName: null,
            messages: convertFromMessages(batch.messages),
            candidates: requests.map((request) => ({
                toolCall: {
                    type: "tool-call",
                    toolCallId: request.toolCallId,
                    toolName: request.toolName,
                    arguments: request.input,
                },
                permission: ToolPermissionMetadata.parse(request.request),
            })),
            useCase: this.useCase,
        });
        // An answer about a call that was not put to the model counts for nothing.
        const asked = new Set(requests.map((request) => request.toolCallId));
        return [...deferred, ...decisions.filter((decision) => asked.has(decision.toolCallId)).map((decision) => ({
            toolCallId: decision.toolCallId,
            decision: decision.decision,
            reason: decision.reason,
        }))];
    }
}
