# shopify-csv-preflight-mcp (`@crisplo/shopify-csv-preflight-mcp`)

[![MCP stdio](https://img.shields.io/badge/MCP-stdio%20JSON--RPC%202.0-111827)](https://modelcontextprotocol.io)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0%20Runtime-059669)](#security-and-privacy)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-339933)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-ww1049282751-shopify-csv-preflight-mcp-ddbbf3df/badge.svg)](https://www.tensorblock.co/mcp/servers/github-ww1049282751-shopify-csv-preflight-mcp-ddbbf3df)


Zero-dependency local **Model Context Protocol (MCP)** server (`stdio` JSON-RPC 2.0) for **Shopify & WooCommerce product CSV preflight auditing**—catching Excel scientific-notation barcodes (`1.23E+11`), stripped leading zeros, European comma-decimal 100x price inflation (`19,99` → `$1,999`), UTF-8 BOM header corruption, European semicolon delimiters, mojibake encoding glitches, and missing `Handle` / `Title` / `Option1` fields before they wreck your live catalog.

Runs **100% locally** on Node.js 20+ with zero uploads, zero third-party packages, and zero API keys.

---

## 10-Second Quick Start

Verify the server in one line (zero global install, zero API key):

```bash
npx -y github:ww1049282751/shopify-csv-preflight-mcp --version
```

### Claude Desktop (`claude_desktop_config.json`) & Antigravity (`mcp_config.json`)

```json
{
  "mcpServers": {
    "shopify-csv-preflight-mcp": {
      "command": "npx",
      "args": ["-y", "github:ww1049282751/shopify-csv-preflight-mcp"]
    }
  }
}
```

### Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "shopify-csv-preflight-mcp": {
      "command": "npx",
      "args": ["-y", "github:ww1049282751/shopify-csv-preflight-mcp"]
    }
  }
}
```

### VS Code (`.vscode/mcp.json`)

```json
{
  "servers": {
    "shopify-csv-preflight-mcp": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "github:ww1049282751/shopify-csv-preflight-mcp"]
    }
  }
}
```

---

## Tool & What It Catches

### `audit_shopify_csv_text`

Read-only (`readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`) RFC 4180 CSV preflight auditor with automatic Shopify / WooCommerce header detection:

- **Excel Scientific-Notation Barcodes & SKUs (`1.23457E+11`)**: Catches irreversible Excel rounding corruption on UPC/EAN/GTIN barcodes and numeric SKUs.
- **Stripped Leading Zeros + GTIN Mod-10 Checksum**: Detects 11-digit UPCs or 12-digit EANs whose leading `0` was eaten by Excel and validates standard Mod-10 check digits.
- **European Comma-Decimal 100x Price Bug**: Flags `"19,99"` or `"1.299,50"` before Shopify strips commas and imports `$19.99` as `$1,999.00`.
- **UTF-8 BOM (`\uFEFF`) & Semicolon (`;`) Exports**: Catches BOM corruption (`\uFEFFHandle` rejection) and European Excel semicolon delimiters.
- **Mojibake & Structural Import Traps**: Flags UTF-8/Windows-1252 garbled text (`CafÃ©`), unclosed quotes, shifted column counts, missing `Handle` / `Title` / `Option1 Value`, duplicate variant combinations, duplicate SKUs, currency symbols in prices, `Compare At Price < Price`, non-HTTPS image URLs, and localized `Published` flags.

**Input**

```json
{
  "csvText": "Handle,Title,Option1 Name,Option1 Value,Variant SKU,Variant Price,Variant Barcode\nclassic-tee,Classic Tee,Size,M,TEE-01,\"19,99\",1.23457E+11",
  "platform": "auto"
}
```

> **Excel Safety Tip**: Never open and re-save supplier CSV/XLSX sheets directly in Microsoft Excel before importing into Shopify or WooCommerce—Excel silently turns 12–13 digit barcodes into scientific notation and strips leading zeros.

---

## Security and Privacy

- **Zero Runtime Dependencies**: Pure Node.js 20+ ESM (`dependencies: {}`).
- **Zero Outbound Network Calls**: Your supplier pricing, SKUs, and catalog CSVs never leave your local machine.
- **Hardened Stdio Protocol**: 6 MiB bounded JSON-RPC frame cap, stdin backpressure queue, UTF-8 multibyte safe buffering, and non-root Alpine `Dockerfile`.

---

## Free Browser CSV Preflight Tool

Prefer dragging and dropping supplier CSVs visually in the browser with instant one-click repair previews (zero upload)?

- **RowLatch Free Shopify & WooCommerce CSV Check**: https://rowlatch.crisplo.com/free-csv-check

---

## Development & Verification

```bash
npm run check:syntax
npm test
```

## Disclaimer

This server provides deterministic local preflight checks for Shopify and WooCommerce CSV imports. Always back up your live store catalog and test on a small product batch before executing a full catalog import.
