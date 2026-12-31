#!/usr/bin/env node
import { startStdioServer } from '../src/server.js';
import { SERVER_NAME, SERVER_VERSION, WEB_TOOL_URL } from '../src/tools.js';

function printHelp() {
    process.stdout.write(
        `${SERVER_NAME} v${SERVER_VERSION}\n\n`
        + 'Zero-dependency local MCP server (stdio JSON-RPC 2.0) for Shopify & WooCommerce CSV preflight auditing:\n'
        + '  1. audit_shopify_csv_text  — Catch 1.23E+11 Excel barcodes, stripped leading zeros, European 19,99 100x prices, UTF-8 BOM & missing Handles\n\n'
        + 'Usage:\n'
        + '  npx -y github:ww1049282751/shopify-csv-preflight-mcp\n\n'
        + 'Options:\n'
        + '  -v, --version   Print server version and exit\n'
        + '  -h, --help      Print this help message and exit\n\n'
        + `Free Web Preflight & Pro Batch Sync (RowLatch, browser-local): ${WEB_TOOL_URL}\n`,
    );
}

const args = process.argv.slice(2);
if (args.includes('-h') || args.includes('--help')) { printHelp(); process.exit(0); }
if (args.includes('-v') || args.includes('--version')) { process.stdout.write(`${SERVER_VERSION}\n`); process.exit(0); }

startStdioServer();
