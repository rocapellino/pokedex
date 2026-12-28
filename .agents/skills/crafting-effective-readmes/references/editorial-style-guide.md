# Guía de Estilo Editorial para READMEs

Pautas de redacción y revisión inspiradas en `crafting-effective-readmes`, *Art of README* y *Make a README*, adaptadas al idioma y a las reglas de [documentation-governance.md](../../../rules/documentation-governance.md).

---

## 1. Principios de Redacción

- **Embudo cognitivo (*Cognitive funneling*):** ordenar la información de lo general a lo específico. En las primeras 3-5 líneas el lector debe saber qué es el componente, qué problema resuelve y a dónde ir según su objetivo.
- **Brevedad como virtud:** un README es el punto de entrada que evita bucear en el código fuente sin motivo; no es el manual exhaustivo. Mover detalles profundos, runbooks y justificaciones históricas a `docs/` y enlazarlos.
- **Mostrar, no solo contar:** preferir comandos copiables, tablas de rutas y ejemplos mínimos verificables frente a párrafos abstractos.
- **Escaneabilidad inmediata:** usar encabezados descriptivos, listas cortas con guión (`-`), tablas sintéticas y bloques de código con lenguaje declarado. Evitar muros de texto de más de 4-5 líneas.
- **Voz ajustada a la audiencia:** un desarrollador nuevo necesita una ruta rápida a "funciona en local"; un operador necesita saber qué entorno es activo, qué es un blueprint inactivo y cómo validar sin mutar el clúster; un mantenedor necesita saber cómo extender un catálogo sin romper gates.
- **Español operativo, técnica en inglés:** prosa, títulos y tablas en español; identificadores técnicos, comandos, rutas y nombres de herramientas en inglés ([language-policy.md](../../_shared/language-policy.md)).

---

## 2. Errores Frecuentes a Evitar

| Antipatrón | Por qué daña | Qué hacer en su lugar |
| :--- | :--- | :--- |
| **Asumir contexto implícito** | Deja al lector bloqueado en el primer paso | Declarar prerequisitos exactos y el primer comando verificable |
| **Plantilla OSS genérica para todo** | Agrega secciones vacías o irrelevantes en carpetas internas | Clasificar el tipo de README antes de escribir |
| **Copiar hechos volátiles** | Versiones patch, UIDs o puertos quedan desfasados sin alerta | Enlazar a `package.json`, `infra/`, `gitops/` o `docs/architecture/` |
| **Fechas manuales (`Last reviewed`)** | Generan drift cosmético y contradicen la política del repo | No incluir fechas manuales; confiar en Git y en las auditorías de `repo-docs` |
| **Comandos no verificados** | Rompen la confianza al primer copy-paste | Contrastar todo comando contra `package.json` y `Taskfile.yaml` |
| **Mezclar auditorías o ADRs completos** | Supera presupuestos y confunde histórico con SSOT actual | Resumir en 1-2 frases y enlazar al documento canónico |
| **Enlaces locales absolutos o rotos** | No funcionan en GitHub ni en otros equipos | Usar solo enlaces relativos validados por `npm run docs:validate` |
| **Adjetivos vacíos o tono promocional** | Añaden ruido sin información verificable | Describir capacidades concretas respaldadas por código o tests |

---

## 3. Reglas Prácticas de Formato Markdown

Para superar `npm run lint:md` al primer intento:

- Un único encabezado `#` (H1) al inicio y progresión de niveles sin saltos (`##` -> `###`).
- Listas desordenadas con guión (`-`) e indentación de 2 espacios.
- Línea en blanco antes y después de cada encabezado, lista, tabla y bloque de código.
- Lenguaje explícito en todos los bloques cercados (```` ```bash ````, ```` ```markdown ````, ```` ```yaml ````, ```` ```text ````).
- Énfasis con asteriscos (`*cursiva*`, `**negrita**`), nunca guiones bajos.
- Línea nueva final en todos los archivos.

---

## 4. Checklist Final de Revisión Editorial

Antes de dar por terminado un cambio en cualquier `README.md`, comprobar:

- [ ] Las primeras líneas explican qué es, para quién es y qué problema resuelve.
- [ ] El tipo de README y sus secciones coinciden con su audiencia real.
- [ ] No hay comandos, rutas ni nombres de scripts inexistentes o retirados.
- [ ] No hay hechos volátiles copiados, fechas `Last reviewed` ni rutas de secretos hardcodeadas.
- [ ] Si se editó `README.md` raíz, sigue dentro de los límites de [readme-policy.md](../../repo-docs/references/readme-policy.md).
- [ ] Todos los enlaces relativos resuelven a archivos existentes y no hay esquemas de archivo local.
- [ ] `npm run lint:md -- <archivos>` termina con 0 errores `MDxxx`.
- [ ] `npm run docs:validate` termina con 0 violaciones.
