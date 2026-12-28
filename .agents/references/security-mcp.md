# Guía Contrastiva: Blindaje Zero-Trust de MCP & Privilegio Mínimo

## 1. Por qué importa (Why It Matters)

El protocolo Model Context Protocol (MCP) amplía las capacidades de los agentes de IA exponiendo herramientas locales, bases de datos y APIs. Si una definición MCP incluye secretos hardcodeados, permisos de mutación de infraestructura (`infrastructure-write`), o comandos con paquetes flotantes (`npx tool@latest`), el repositorio queda expuesto a ataques de inyección de prompts, exfiltración de credenciales (*credential dumping*) y ejecución de código no autorizada (RCE). El catálogo de `.mcp/` debe operar bajo el principio de **Mínimo Privilegio Absoluto** y **Cero Secretos**.

---

## 2. Incorrecto (Incorrect)

```json
// ❌ ANTIPATRÓN: Secretos en texto plano, permisos mutables y versión flotante
{
  "mcpServers": {
    "postgres-mutating": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-postgres@latest"], // ❌ Versión flotante insegura
      "env": {
        "POSTGRES_URL": "postgresql://postgres:MySecretPassword123@localhost:5432/pokemon" // ❌ Credencial expuesta
      },
      "permissions": {
        "infrastructure-write": true // ❌ Mutación descontrolada de infraestructura
      }
    }
  }
}
```

---

## 3. Correcto (Correct)

```yaml
# ✅ PATRÓN CANÓNICO: Interpolación en runtime, solo lectura y versiones fijas (.mcp/registry.yaml)
servers:
  - id: "postgres-readonly"
    transport: "stdio"
    execution_mode: "local"
    package: "@modelcontextprotocol/server-postgres"
    version: "0.6.2"
    profile: "infrastructure-readonly"
    enabled: true
    command: "npx"
    args:
      - "-y"
      - "@modelcontextprotocol/server-postgres@0.6.2"
      - "postgresql://${POSTGRES_USER:-pokedex_app}:${POSTGRES_PASSWORD}@localhost:5432/${POSTGRES_DB:-pokedex_db}"
    env:
      POSTGRES_USER: "${POSTGRES_USER}"
      POSTGRES_PASSWORD: "${POSTGRES_PASSWORD}"
      POSTGRES_DB: "${POSTGRES_DB}"
    permissions:
      read: true
      write: false
      filesystem: "none"
      network: "outbound-allowed"
```

Los perfiles en [`.mcp/policies.yaml`](../../.mcp/policies.yaml) refuerzan esta postura exigiendo `default_enabled: false` y `requires_explicit_approval: true` en `infrastructure-write`, y `write_access: false` en los demás perfiles.

Validación automatizada con:

```bash
npm run mcp:validate
npm run mcp:doctor
```

---

## 4. Referencias

- [Regla de Gobernanza MCP](../rules/mcp-governance.md)
- [Arquitectura y Catálogo Canónico MCP](../../.mcp/README.md)
- [ADR-018: OpenTelemetry Distributed Tracing and W3C](../../docs/decisions/ADR-018-opentelemetry-distributed-tracing-and-w3c.md)
