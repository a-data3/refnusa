# Official MCP registry: listing steps

Registry: registry.modelcontextprotocol.io (preview). Draft file: `server.json` at the repo root.
Schema used: `https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json` (the
version the registry docs state on 2026-10-11). `description` is capped at 100 characters; ours is 99.

Remote-only server: no `packages` entry, so there is no npm or PyPI ownership check. The registry
verifies the namespace in `name` only, not the remote URL.

Before publishing: bump `version` in `server.json` to match `package.json` if it moved, and confirm
`https://refnusa.dev/mcp` is publicly reachable. Do not add `repository` until the repo is public
(then add `"repository": {"url": "https://github.com/<owner>/refnusa", "source": "github"}`).

## 1. Install mcp-publisher

Windows (PowerShell):

    Invoke-WebRequest -Uri "https://github.com/modelcontextprotocol/registry/releases/latest/download/mcp-publisher_windows_amd64.tar.gz" -OutFile mcp-publisher.tar.gz
    tar xf mcp-publisher.tar.gz mcp-publisher.exe

Put `mcp-publisher.exe` on PATH. Or `brew install mcp-publisher` on macOS/Linux.

## 2. Prove the domain (DNS namespace `dev.refnusa/refnusa`)

OpenSSL 3 or later is needed for Ed25519 (Git Bash on Windows ships it; macOS system openssl does not).

    MY_DOMAIN="refnusa.dev"
    openssl genpkey -algorithm Ed25519 -out key.pem
    PUBLIC_KEY="$(openssl pkey -in key.pem -pubout -outform DER | tail -c 32 | base64)"
    echo "${MY_DOMAIN}. IN TXT \"v=MCPv1; k=ed25519; p=${PUBLIC_KEY}\""

Add the printed value as a TXT record on the apex of `refnusa.dev` (host `@`, not a subdomain such as
`_mcp-auth`), content exactly:

    v=MCPv1; k=ed25519; p=<base64 public key>

Remove any older MCP TXT record from the apex (a stale one is tried first and breaks login). Wait for
it to propagate (minutes), then keep `key.pem` private and out of git. Alternative to DNS, same
namespace: host the same string at `https://refnusa.dev/.well-known/mcp-registry-auth` and use
`mcp-publisher login http` instead.

## 3. Log in and publish

    PRIVATE_KEY="$(openssl pkey -in key.pem -noout -text | grep -A3 "priv:" | tail -n +2 | tr -d ' :\n')"
    mcp-publisher login dns --domain "refnusa.dev" --private-key "${PRIVATE_KEY}"
    mcp-publisher validate
    mcp-publisher publish

Run these in the repo root (where `server.json` is). Verify:

    curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=dev.refnusa/refnusa"

## DNS versus GitHub namespace

A DNS namespace (`dev.refnusa/refnusa`) proves you control the domain through a TXT record, so the
name matches the product's own brand and is not tied to any GitHub account; it needs a DNS edit and a
local keypair. A GitHub namespace (`io.github.a-data3/refnusa`) proves you control the GitHub account
through an OAuth device-code login, needs no DNS, but ties the listing to that account name (an
organization namespace needs Owner role) and the name reads as a GitHub project rather than the
refnusa.dev brand. To use it instead: change `name` to `io.github.a-data3/refnusa`, run
`mcp-publisher login github`, then `mcp-publisher publish`.

Sources: modelcontextprotocol/registry docs `authentication.mdx`, `quickstart.mdx`,
`official-registry-requirements.md`.

## Published 2026-10-18 (HTTP method) and how to re-publish

Live as `dev.refnusa/refnusa` 0.2.0 via the HTTP proof, not DNS. The public key is served from
`site/.well-known/mcp-registry-auth` (`v=MCPv1; k=ed25519; p=...`). The private key lives outside the
repo at `_local_state/mcp-registry-key.pem`; never commit or print it. mcp-publisher v1.8.1 (Windows)
came from the GitHub releases of modelcontextprotocol/registry.

To re-publish: bump `version` in `server.json` (and `package.json`), deploy so the well-known file
stays live, then in Git Bash:

    HEX="$(openssl pkey -in ../_local_state/mcp-registry-key.pem -outform DER | tail -c 32 | od -An -v -tx1 | tr -d ' \n')"
    mcp-publisher login http --domain refnusa.dev --private-key "$HEX"
    mcp-publisher publish

The publisher caches no token in the home folder on Windows (checked 2026-10-18).
