# Better-Nest Future Roadmap & TODO

This document outlines upcoming capabilities and community contribution opportunities for **Better-Nest**.

---

## 🚀 Upcoming Addons & Extensions

### 1. CI/CD Workflows Addon (`--ci` / GitHub Actions)

- Scaffold production-ready `.github/workflows/ci.yml` and `.github/workflows/release.yml`.
- Pipelines:
  - Parallel Linting & Formatting verification (`oxlint` + `oxfmt`).
  - TypeScript typechecking across standalone and monorepo workspaces (`tsc --noEmit`).
  - Vitest unit, e2e, and coverage test runners.
  - Multi-stage Docker build cache verification.

### 2. Observability & OpenTelemetry Addon (`--otel` / Prometheus + Grafana)

- Production telemetry module with Prometheus metrics (`@willsoto/nestjs-prometheus` / OpenTelemetry SDK).
- Expose `/metrics` endpoint with HTTP latency histograms, memory profiles, event loop lag, and request counters.
- Docker Compose wiring with Prometheus and Grafana dashboards.

### 3. Transactional Email Addon (`--mail` / Resend)

- Global `MailModule` and `MailService` using [Resend](https://resend.com) with nodemailer fallback.
- Standard email templates with React Email / HTML templates.
- Native integration hooks with Better-Auth email verification and password reset flows.

### 4. Real-Time & WebSockets Gateway (`--ws` / Socket.io)

- Real-time gateway using `@nestjs/websockets` and `@nestjs/platform-socket.io`.
- Strongly typed bidirectional message contracts shared in `@repo/contracts`.
- Heartbeats, room management, and Better-Auth session authentication guard.

---

## 🤝 Contributing

Contributions are welcome! If you'd like to implement any of the items above, please open an issue or pull request discussing your proposal.
