# Security and copying

AURA is a proprietary project. This page says exactly what is protected, what is
not, and how to report a problem.

## Reporting

Email **aashoksingh577@gmail.com** with the URL, the steps, and what you saw.
Please do not open a public issue for a live vulnerability. You get an answer
within 72 hours.

## What is protected

| Area | How |
|---|---|
| Backend access | Origin gate: only the author's properties, Anna, localhost and sandboxed frames are served; everything else gets `403`. A copied front-end has no working brain. |
| API keys | Only in the hosting environment. Never in the repo, the HTML, the Anna bundle or any response. Key slots are reported by number and last four characters only. |
| Integration tokens | Encrypted at rest (AES-256-GCM), never returned to the browser, scoped to the verified account or the browser's device key. |
| Personal data | `no-store` on every personal path, account-scoped privacy report, `POST /v1/privacy/purge` deletes the account document, its documents and its connections. |
| Media | Camera and microphone frames are processed and not stored; the permissions policy limits capture to this origin. |
| Admin | Server-verified owner session, own lock, `no-store`, `X-Frame-Options: DENY`. |

## What is NOT protected

The front-end is a public static file — anyone can download it. That is true of
every web app. Copied pages are inert:

- they cannot call the backend (foreign origin is refused);
- they carry no key, because none is ever shipped to a browser;
- the authentic build proves itself with `window.__AURA_PROVENANCE__.verified()`.

Whoever is running a copy still shows up: every rejected request is counted by
hostname and listed in the control room under **sites**.

## Copying policy

Copying, re-hosting or rebranding this project, or presenting it as your own
work, is not permitted. See [LICENSE](LICENSE). If you find a clone, send the
URL and the hostname will be blocked and the report kept.

## Repository

Keep this repository **private**. If it is public, every clone is a copy that no
code change can take back — visibility is the strongest control there is.
