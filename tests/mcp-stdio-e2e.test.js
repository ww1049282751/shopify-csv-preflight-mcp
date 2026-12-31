import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PassThrough } from 'node:stream';
import { startStdioServer } from '../src/server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLI_PATH = path.resolve(__dirname, '..', 'bin', 'cli.js');

function spawnMcpClient() {
    const child = spawn(process.execPath, [CLI_PATH], { stdio: ['pipe', 'pipe', 'pipe'] });
    const stderrChunks = [];
    child.stderr.on('data', (c) => stderrChunks.push(c.toString('utf8')));
    let buf = '';
    const queue = [];
    const waiters = [];
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf('\n')) !== -1) {
            const line = buf.slice(0, idx).replace(/\r$/, '');
            buf = buf.slice(idx + 1);
            if (!line.trim()) continue;
            const parsed = JSON.parse(line);
            if (waiters.length > 0) waiters.shift()(parsed);
            else queue.push(parsed);
        }
    });
    const readNext = (timeoutMs = 5000) => (queue.length > 0
        ? Promise.resolve(queue.shift())
        : new Promise((resolve, reject) => {
            const t = setTimeout(() => reject(new Error(`Timeout waiting stdout. stderr=${stderrChunks.join('')}`)), timeoutMs);
            waiters.push((m) => { clearTimeout(t); resolve(m); });
        }));
    const sendJson = (obj) => child.stdin.write(`${JSON.stringify(obj)}\n`);
    const request = async (obj) => { sendJson(obj); return readNext(); };
    const close = () => new Promise((resolve, reject) => {
        const t = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('Did not exit cleanly')); }, 5000);
        child.once('exit', (code) => { clearTimeout(t); resolve({ code, stderr: stderrChunks.join('') }); });
        child.stdin.end();
    });
    return { child, sendJson, request, close };
}

test('shopify-csv-preflight-mcp E2E: catches BOM, scientific barcodes, stripped leading zero, 100x EU prices, missing Handle/Option, and clean CSV pass', async () => {
    const client = spawnMcpClient();
    try {
        const init = await client.request({
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } },
        });
        assert.equal(init.result.protocolVersion, '2025-03-26');
        assert.equal(init.result.serverInfo.name, 'crisplo-shopify-csv-preflight-mcp');

        client.sendJson({ jsonrpc: '2.0', method: 'notifications/initialized' });
        const list = await client.request({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
        assert.deepEqual(list.result.tools.map((t) => t.name), ['audit_shopify_csv_text']);

        // 1. Broken Shopify CSV with BOM, scientific notation barcode, stripped leading zero UPC, EU comma price, missing Handle, mojibake
        const brokenCsv = '\uFEFFHandle,Title,Option1 Name,Option1 Value,Variant SKU,Variant Price,Variant Barcode,Published\n'
            + 'classic-tee,Classic CafÃ© Tee,Size,Medium,SKU-001,"19,99",1.23457E+11,TRUE\n'
            + 'classic-tee,,, ,SKU-001,24.99,36000291452,TRUE\n'
            + ',Orphan Variant,Size,Large,SKU-002,$29.99,036000291452,FALSE\n';

        const brokenRes = await client.request({
            jsonrpc: '2.0',
            id: 3,
            method: 'tools/call',
            params: { name: 'audit_shopify_csv_text', arguments: { csvText: brokenCsv } },
        });
        assert.equal(brokenRes.result.isError, false);
        const report = JSON.parse(brokenRes.result.content[0].text);
        assert.equal(report.platformDetected, 'shopify');
        assert.equal(report.summary.importReadiness, 'blocked_fix_errors_first');
        assert.equal(report.summary.hasUtf8Bom, true);
        const codes = new Set(report.issues.map((i) => i.code));
        assert.ok(codes.has('UTF8_BOM_HEADER_CORRUPTION'));
        assert.ok(codes.has('SCIENTIFIC_NOTATION_BARCODE_CORRUPTION'));
        assert.ok(codes.has('EUROPEAN_COMMA_PRICE_100X_BUG'));
        assert.ok(codes.has('BARCODE_MISSING_LEADING_ZERO'));
        assert.ok(codes.has('MISSING_VARIANT_OPTION1_VALUE'));
        assert.ok(codes.has('MISSING_HANDLE'));
        assert.ok(codes.has('CURRENCY_SYMBOL_IN_PRICE'));
        assert.ok(codes.has('DUPLICATE_SKU'));
        assert.ok(codes.has('ENCODING_MOJIBAKE_DETECTED'));
        assert.equal(report.metadata.webToolUrl, 'https://rowlatch.crisplo.com/free-csv-check');
        assert.match(report.metadata.companionNote, /free-csv-check/);

        // 2. Clean valid Shopify CSV passes with 100 score
        const cleanCsv = 'Handle,Title,Option1 Name,Option1 Value,Variant SKU,Variant Price,Variant Barcode,Image Src,Published\n'
            + 'ceramic-mug,Ceramic Mug 12oz,Color,White,MUG-WHT-12,18.50,036000291452,https://cdn.example.com/mug-white.jpg,TRUE\n'
            + 'ceramic-mug,,Color,Black,MUG-BLK-12,18.50,036000291452,https://cdn.example.com/mug-black.jpg,TRUE\n';

        const cleanRes = await client.request({
            jsonrpc: '2.0',
            id: 4,
            method: 'tools/call',
            params: { name: 'audit_shopify_csv_text', arguments: { csvText: cleanCsv } },
        });
        const clean = JSON.parse(cleanRes.result.content[0].text);
        assert.equal(clean.summary.errorCount, 0);
        assert.equal(clean.summary.warningCount, 0);
        assert.equal(clean.summary.healthScore, 100);
        assert.equal(clean.summary.importReadiness, 'ready_to_import');

        // 3. WooCommerce semicolon-delimited CSV detection
        const wooCsv = 'Type;SKU;Name;Regular price;Sale price\nsimple;WOO-1;Nordic Lamp;49,90;39,90\n';
        const wooRes = await client.request({
            jsonrpc: '2.0',
            id: 5,
            method: 'tools/call',
            params: { name: 'audit_shopify_csv_text', arguments: { csvText: wooCsv, platform: 'auto' } },
        });
        const woo = JSON.parse(wooRes.result.content[0].text);
        assert.equal(woo.platformDetected, 'woocommerce');
        assert.equal(woo.delimiterDetected, ';');
        assert.ok(woo.issues.some((i) => i.code === 'SEMICOLON_DELIMITER_DETECTED'));
        assert.ok(woo.issues.some((i) => i.code === 'EUROPEAN_COMMA_PRICE_100X_BUG'));

        const exit = await client.close();
        assert.equal(exit.code, 0);
        assert.equal(exit.stderr, '');
    } finally {
        if (!client.child.killed) client.child.kill();
    }
});

test('shopify-csv-preflight-mcp protocol hardening: oversized frame recovery & --version flag', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    let out = '';
    output.on('data', (c) => { out += c.toString('utf8'); });
    const srv = startStdioServer({ input, output, maxMessageBytes: 512 });
    input.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad: 'c'.repeat(1024) } })}\n`);
    input.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' })}\n`);
    input.end();
    await srv.closed;
    const lines = out.trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(lines[0].error.code, -32600);
    assert.equal(lines[1].id, 2);

    const ver = await new Promise((resolve, reject) => {
        const proc = spawn(process.execPath, [CLI_PATH, '--version'], { stdio: ['ignore', 'pipe', 'pipe'] });
        let s = '';
        proc.stdout.on('data', (d) => { s += d.toString('utf8'); });
        proc.once('exit', (code) => (code === 0 ? resolve(s.trim()) : reject(new Error(`exit ${code}`))));
    });
    assert.equal(ver, '1.0.1');
});
