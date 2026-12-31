import { auditShopifyCsvText } from './csv-auditor.js';

export const SERVER_NAME = 'crisplo-shopify-csv-preflight-mcp';
export const SERVER_VERSION = '1.0.1';
export const WEB_TOOL_URL = 'https://rowlatch.crisplo.com/free-csv-check';

export const DISCLAIMER =
    'Deterministic local preflight inspection aid for Shopify and WooCommerce product CSVs. '
    + 'Checks cover implemented CSV syntax, encoding, barcode, pricing, and core schema rules only—store-specific metafields or app columns are not validated. '
    + 'Always back up your live catalog and test on a small product batch before running a full store import.';

const COMMON_METADATA = Object.freeze({
    server: SERVER_NAME,
    version: SERVER_VERSION,
    executionMode: 'local_zero_cost_deterministic',
    externalNetworkCalls: 0,
    webToolUrl: WEB_TOOL_URL,
    companionNote: `Free browser-local CSV preflight & Pro full-catalog cleanup (RowLatch, zero upload): ${WEB_TOOL_URL}`,
    disclaimer: DISCLAIMER,
});

export const TOOL_DEFINITIONS = Object.freeze([
    {
        name: 'audit_shopify_csv_text',
        title: 'Audit Shopify & WooCommerce Product Import CSV',
        description:
            'Audits raw Shopify or WooCommerce product CSV text locally (zero uploads) to catch fatal import bugs before store upload: '
            + 'Excel scientific-notation barcode/SKU corruption (1.23E+11), stripped leading zeros with GTIN Mod-10 checksum verification, '
            + 'European comma-decimal 100x price inflation (19,99 -> $1,999), UTF-8 BOM header corruption, European semicolon delimiters, '
            + 'mojibake encoding issues, missing Handle/Title/Option1 fields, duplicate variants/SKUs, and column shifts—with line-by-line fixes.',
        inputSchema: {
            type: 'object',
            additionalProperties: false,
            required: ['csvText'],
            properties: {
                csvText: {
                    type: 'string',
                    minLength: 1,
                    maxLength: 5242880,
                    description: 'Raw CSV file contents (header + data rows, up to 5 MiB).',
                },
                platform: {
                    type: 'string',
                    enum: ['auto', 'shopify', 'woocommerce'],
                    description: 'Target e-commerce platform schema ("auto" detects from headers; default: "auto").',
                },
                maxIssueDetails: {
                    type: 'integer',
                    minimum: 1,
                    maximum: 500,
                    description: 'Maximum number of detailed issue objects returned in the response array (default: 100).',
                },
            },
        },
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
        },
    },
]);

function makeToolResult(payload, isError = false) {
    return {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        isError,
    };
}

function rejectInvalid(message) {
    return makeToolResult({ status: 'invalid_input', errorCode: 'INVALID_INPUT', message, metadata: COMMON_METADATA }, true);
}

function isPlainObject(v) {
    return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

const AUDIT_KEYS = new Set(['csvText', 'platform', 'maxIssueDetails']);

export async function executeToolCall(toolName, rawArgs = {}) {
    if (rawArgs !== undefined && !isPlainObject(rawArgs)) {
        return rejectInvalid('Tool arguments must be a JSON object.');
    }
    const args = rawArgs ?? {};

    if (toolName === 'audit_shopify_csv_text') {
        for (const k of Object.keys(args)) {
            if (!AUDIT_KEYS.has(k)) {
                return rejectInvalid(`Unknown argument "${k}" for audit_shopify_csv_text.`);
            }
        }
        try {
            return makeToolResult({ ...auditShopifyCsvText(args), metadata: COMMON_METADATA }, false);
        } catch (err) {
            return rejectInvalid(err?.message || 'Invalid CSV preflight input.');
        }
    }

    throw new Error(`UNKNOWN_TOOL:${toolName}`);
}
