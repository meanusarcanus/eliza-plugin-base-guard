import { auditCompleteInfrastructureHealth, verifyWebhookEndpoint } from "mcp-technical-verification";
export function createVerifyInfrastructureAction(client) {
    return {
        name: "VERIFY_INFRASTRUCTURE",
        description: "Audits target domain, SSL certificate, webhook reachability, DNSBL reputation, and AI crawler permissions for external services before an agent integrates or calls them.",
        similes: [
            "AUDIT_DOMAIN",
            "VERIFY_WEBHOOK",
            "CHECK_SSL_CERTIFICATE",
            "CHECK_INFRASTRUCTURE_HEALTH",
            "AUDIT_EMAIL_SECURITY",
            "INSPECT_ENDPOINT"
        ],
        examples: [
            [
                {
                    name: "{{user1}}",
                    content: { text: "Verify if api.project.com is healthy and has valid SSL" }
                },
                {
                    name: "{{agentName}}",
                    content: {
                        text: "Running comprehensive infrastructure verification on api.project.com...",
                        action: "VERIFY_INFRASTRUCTURE"
                    }
                }
            ],
            [
                {
                    name: "{{user1}}",
                    content: { text: "Audit webhook reachability for https://hook.example.com/callback" }
                },
                {
                    name: "{{agentName}}",
                    content: {
                        text: "Probing webhook endpoint reachability and security headers...",
                        action: "VERIFY_INFRASTRUCTURE"
                    }
                }
            ]
        ],
        validate: async (_runtime, message, _state) => {
            const text = message.content?.text || "";
            const hasUrl = /https?:\/\/[^\s]+/i.test(text);
            const hasDomain = /(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}/i.test(text);
            const hasKeywords = /(?:ssl|certificate|domain|webhook|dns|spf|dmarc|infrastructure|takeover|crawler)/i.test(text);
            return (hasUrl || hasDomain) && hasKeywords;
        },
        handler: async (_runtime, message, _state, options, callback) => {
            const text = message.content?.text || "";
            // Extract URL or domain from options or text
            let targetUrl = (options?.url || options?.webhookUrl);
            let targetDomain = (options?.domain);
            if (!targetUrl && !targetDomain) {
                const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i);
                if (urlMatch) {
                    targetUrl = urlMatch[0];
                }
                else {
                    const domainMatch = text.match(/(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}/i);
                    if (domainMatch) {
                        targetDomain = domainMatch[0];
                    }
                }
            }
            if (!targetUrl && !targetDomain) {
                const errText = "[BaseGuard Verify]: No target domain or webhook URL detected in request.";
                if (callback)
                    await callback({ text: errText });
                return { success: false, text: errText, error: errText };
            }
            try {
                if (targetDomain) {
                    const result = client
                        ? await client.auditCompleteInfrastructureHealth({ domain: targetDomain, webhookUrl: targetUrl })
                        : await auditCompleteInfrastructureHealth({ domain: targetDomain, webhookUrl: targetUrl });
                    const score = result.reliabilityScore ?? 0;
                    const status = result.rating || (score >= 70 ? "GOOD" : "DEGRADED");
                    const allowed = result.valid && score >= 70;
                    const summaryText = allowed
                        ? `[BaseGuard APPROVED] Infrastructure for '${targetDomain}' is healthy (${status}, Score: ${score}/100). SSL Valid: ${result.ssl?.valid ?? false}.`
                        : `[BaseGuard FLAGGED] Infrastructure for '${targetDomain}' returned issues (${status}, Score: ${score}/100). Issues: ${result.issues?.join(", ") || result.reason || "Underperforming reliability score."}`;
                    if (callback)
                        await callback({ text: summaryText, content: result });
                    return {
                        success: true,
                        allowed,
                        score,
                        text: summaryText,
                        result
                    };
                }
                // Webhook probe only
                const probe = client
                    ? await client.verifyWebhookEndpoint({ url: targetUrl })
                    : await verifyWebhookEndpoint({ url: targetUrl });
                const allowed = probe.valid && (probe.status ? probe.status < 500 : false);
                const webhookText = allowed
                    ? `[BaseGuard APPROVED] Webhook ${targetUrl} is reachable (HTTP ${probe.status}, TTFB: ${probe.ttfbMs}ms).`
                    : `[BaseGuard FLAGGED] Webhook ${targetUrl} check failed: ${probe.reason || probe.errorCode || "Unreachable"}`;
                if (callback)
                    await callback({ text: webhookText, content: probe });
                return {
                    success: true,
                    allowed,
                    text: webhookText,
                    probe
                };
            }
            catch (err) {
                const errorText = `[BaseGuard Verify ERROR]: ${err.message || String(err)}`;
                if (callback)
                    await callback({ text: errorText });
                return { success: false, text: errorText, error: errorText };
            }
        }
    };
}
//# sourceMappingURL=verifyInfrastructure.js.map