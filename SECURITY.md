# Security and responsible disclosure

AURA is open source under the [MIT License](LICENSE). This page says what the
hosted service protects, what the license lets anyone do, and how to report a
problem.

## Reporting

Email **aashoksingh577@gmail.com** with the URL, the steps, and what you saw.
Please do not open a public issue for a live vulnerability. You get an answer
within 72 hours.

## What the hosted service protects

| Area | How |
|---|---|
| Backend access | Origin gate: only the author's properties, Anna, localhost and sandboxed frames are served by the hosted backend; everything else gets `403`. Self-hosted copies use their own backend and keys. |
| API keys | Only in the hosting environment. Never in the repo, the HTML, the Anna bundle or any response. Key slots are reported by number and last four characters only. |
| Integration tokens | Encrypted at rest (AES-256-GCM), never returned to the browser, scoped to the verified account or the browser's device key. |
| Personal data | `no-store` on every personal path, account-scoped privacy report, `POST /v1/privacy/purge` deletes the account document, its documents and its connections. |
| Media | Camera and microphone frames are processed and not stored; the permissions policy limits capture to this origin. |
| Admin | Server-verified owner session, own lock, `no-store`, `X-Frame-Options: DENY`. |

## What is public

The source code, front-end files and documentation are public under the MIT
License. Anyone may use, copy, modify, merge, publish, distribute, sublicense
or sell copies, as long as the copyright and permission notice stay in the
copies. See [LICENSE](LICENSE).

The author's hosted backend and API keys are not part of the license. A copy
can run its own backend with its own credentials; it cannot use the author's
hosted keys or quota.

## Clones and misuse

If you find a site that uses the author's hosted backend without permission,
or exposes the author's keys or personal data, send the URL and hostname. The
hostname can be blocked on the hosted backend and the report kept. Ordinary
use of the MIT-licensed code is allowed and is not a problem.

## Repository

The repository is public by design. Secrets, `.env` files, service account
JSON, private keys and personal documents must stay out of commits. Rotate a
credential immediately if it is ever committed.
