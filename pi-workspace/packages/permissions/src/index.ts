import { z } from "zod";
import {
	PermissionDecisionSchema,
	permissionScopes,
	type PermissionDecision,
	type PermissionScope,
} from "@pi-workspace/core";
export const PermissionRulesSchema = z.object(
	Object.fromEntries(
		permissionScopes.map((scope) => [scope, PermissionDecisionSchema]),
	) as Record<PermissionScope, typeof PermissionDecisionSchema>,
);
export type PermissionRules = Record<PermissionScope, PermissionDecision>;
export interface PermissionRequest {
	scope: PermissionScope;
	resource: string;
	cwd: string;
	risk: string;
}
export interface PermissionResult {
	decision: PermissionDecision;
	requiresApproval: boolean;
	reason: string;
}
export function evaluatePermission(input: {
	rules: PermissionRules;
	request: PermissionRequest;
	taskApprovals?: PermissionScope[];
}): PermissionResult {
	if (input.taskApprovals?.includes(input.request.scope))
		return {
			decision: "allow",
			requiresApproval: false,
			reason: "Approved for this task",
		};
	const decision = input.rules[input.request.scope];
	if (decision === "allow")
		return {
			decision,
			requiresApproval: false,
			reason: "Allowed by permission profile",
		};
	if (decision === "deny")
		return {
			decision,
			requiresApproval: false,
			reason: "Denied by permission profile",
		};
	return {
		decision,
		requiresApproval: true,
		reason: "Explicit approval required",
	};
}
