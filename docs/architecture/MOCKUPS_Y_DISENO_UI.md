# 🎨 Maquetación y Sistema de Diseño de la Interfaz (UI/UX)

Este documento describe la arquitectura visual, estructura de componentes, esquemas de distribución (wireframes) y lineamientos de diseño de usuario para la aplicación **Pokédex**, abarcando tanto el catálogo público como el panel administrativo (Backoffice) y los modales de detalle implementados en [`apps/frontend/src/styles/`](../../apps/frontend/src/styles), sincronizados con la Fuente Única de Verdad [`docs/design/tokens.json`](../design/tokens.json).

---

## 📑 Tabla de Contenidos

1. [Estructura y Maquetación de Vistas](#1-estructura-y-maquetación-de-vistas)
   - [1.1. Catálogo Principal Pokédex](#11-catálogo-principal-pokédex)
   - [1.2. Ficha de Detalle y Línea Evolutiva](#12-ficha-de-detalle-y-línea-evolutiva)
   - [1.3. Panel Administrativo CRUD (Backoffice)](#13-panel-administrativo-crud-backoffice)
2. [Sistema de Tokens de Diseño](#2-sistema-de-tokens-de-diseño)
3. [Patrones de UX y Accesibilidad](#3-patrones-de-ux-y-accesibilidad)
4. [Estrategia Responsiva](#4-estrategia-responsiva)

---

## 1. Estructura y Maquetación de Vistas

### 1.1. Catálogo Principal Pokédex

El catálogo público ofrece exploración fluida, búsqueda en tiempo real, orden configurable, un panel de filtros (tipos, generación, megaevolución, clasificación, habilidad y estadística mínima) y métricas agregadas del universo Pokémon.

```text
┌────────────────────────────────────────────────────────────────────────┐
│ 🔴 Pokédex Platform                                                    │
├────────────────────────────────────────────────────────────────────────┤
│ [ 🔍 Buscar... ] Ordenar por [ Número ▾ ] [ ↑ Ascendente ] [ + Filtros ]│
│ 12 resultados de 1025 Pokémon · Fuego ✕ · Volador ✕ · Limpiar filtros   │
├────────────────────────────────────────────────────────────────────────┤
│ ┌───────────────┐ ┌───────────────┐ ┌───────────────┐ ┌──────────────┐ │
│ │ #001 Bulbasaur│ │ #004 Charmande│ │ #007 Squirtle │ │ #025 Pikachu │ │
│ │ 🌿 Planta/Ven │ │ 🔥 Fuego      │ │ 💧 Agua       │ │ ⚡ Eléctrico │ │
│ │ BST: 318      │ │ BST: 309      │ │ BST: 314      │ │ BST: 320     │ │
│ └───────────────┘ └───────────────┘ └───────────────┘ └──────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
```

- **Barra de Navegación Unificada:** Identidad visual con Pokébola estilizada, selector de modo de tema (Claro / Oscuro / Sistema) y acceso directo al panel administrativo.
- **Barra de Búsqueda y Orden:** Entrada debounce de texto para filtrado instantáneo por nombre, tipo, habilidad o hábitat, selector de criterio de orden (número, nombre o estadísticas) y botón para invertir su sentido. El botón "+ Filtros" comparte línea con el buscador; en pantallas estrechas pasa junto al buscador y el orden baja a una segunda línea.
- **Zona Fija Superior:** La cabecera (marca y selector de tema), la búsqueda con el orden y el botón "+ Filtros" quedan pegados arriba al desplazarse por el catálogo (`position: sticky` en `#stickyTop`), para cambiar el tema o un filtro sin volver al inicio. El panel de filtros va dentro de esa zona; con el panel abierto se limita al 60 % de la altura de la ventana y se desplaza por dentro. La altura real de la zona se publica en `--sticky-top-height` (`shared/sticky-header.ts`) y reserva espacio en `scroll-padding-top` y en el margen de desplazamiento del catálogo, de modo que el foco con teclado, las anclas y el cambio de página no queden tapados. El resumen de resultados y los chips de filtros activos no son fijos. En móvil (≤ 600 px) la zona se compacta y, además, se oculta al bajar por el catálogo y reaparece al subir (`shared/sticky-autohide.ts`): ocupa unos 196 px de 812, así que no se deja a la vista mientras se lee. Siempre se ve cerca del inicio, con el panel de filtros o el desplegable de tipos abiertos y con foco visible dentro de ella (teclado o campo de texto); el foco que deja un toque en un botón no la ancla. Recibir foco la muestra. Con movimiento reducido el cambio es instantáneo, y fuera de móvil la zona nunca se oculta.
- **Panel de Filtros:** Se despliega con el botón "+ Filtros", que muestra cuántos filtros hay activos. Agrupa generación, megaevolución, clasificación (legendarios y míticos), habilidad (con autocompletado), estadística mínima y tipos. Si la URL trae algún filtro del panel, este se abre solo.
- **Desplegable de Tipos con Código Cromático:** Lista de casillas con un punto de color por cada uno de los 18 tipos elementales; permite elegir varios y exige tener todos los elegidos. Se cierra con Escape, al salir del foco o al pulsar fuera.
- **Filtros Activos Visibles:** Bajo la barra se muestran siempre el recuento de resultados y un chip por cada filtro activo, con su ✕ y el botón "Limpiar filtros", aunque el panel esté cerrado. El orden no es un filtro: "Limpiar filtros" lo conserva, y cuando difiere del natural (número ascendente) aparece como un chip más ("Orden: Velocidad ↓") cuya ✕ lo restablece.
- **Historial del Navegador:** Los filtros viven en la URL (`?q=&tipo=&gen=&mega=&clase=&hab=&stat=&min=&orden=&dir=&pagina=`). Cada cambio discreto (tipo, generación, megaevolución, clasificación, habilidad, estadística, orden, sentido o "Limpiar filtros") crea una entrada de historial, así que "atrás" y "adelante" lo deshacen y rehacen. Escribir en el buscador o en el mínimo de estadística reescribe la entrada actual en vez de crear una por letra, por lo que "atrás" deshace la escritura junto con el último cambio discreto. La página del catálogo (`pagina`, omitida en la primera) también viaja en la URL: cambiar de página crea una entrada, recargar o abrir el enlace conserva la página (ajustada al total que dejan los filtros) y cualquier cambio de filtros vuelve a la primera.
- **Tarjetas de Pokémon:** Jerarquía limpia con número de Pokédex oficial (#001), arte oficial en alta definición, badges de tipos, barras proporcionales de estadísticas y botón de interacción.

---

### 1.2. Ficha de Detalle y Línea Evolutiva

El modal emergente desglosa la información biológica, las estadísticas base y la cadena genealógica y evolutiva del Pokémon seleccionado.

```text
┌────────────────────────────────────────────────────────┐
│ #006 Charizard — Pokémon Llama                 [ ✕ ]   │
├────────────────────────────┬───────────────────────────┤
│                            │ HP      ████████░░░ (78)  │
│       [ Sprite Arte ]      │ Attack  ████████░░░ (84)  │
│                            │ Defense ███████░░░░ (78)  │
│ 🔥 Fuego   🦅 Volador      │ Sp. Atk ███████████ (109) │
│ Peso: 90.5 kg | Alt: 1.7 m │ Speed   ██████████░ (100) │
├────────────────────────────┴───────────────────────────┤
│ Línea Evolutiva:                                       │
│ Charmander (Nv. 16) ──▶ Charmeleon (Nv. 36) ──▶ Charizard│
└────────────────────────────────────────────────────────┘
```

- **Cabecera Contextual:** Identificador oficial, nombre y categoría del Pokémon con botón de cierre accesible (`ESC` o click de fondo).
- **Arte y Reseña Biológica:** Ilustración a escala con resplandor ambiental según el tipo elemental primario y cita descriptiva de la Pokédex.
- **Matriz de Estadísticas Base:** Barras visuales con gradientes semánticos para PS (HP), Ataque, Defensa, Ataque Especial, Defensa Especial y Velocidad, con cómputo del Total Base Stat (BST).
- **Cadena Evolutiva Interactiva:** Diagrama lineal que representa cada fase (Base, Fase 1, Fase 2), destacando la etapa actual y especificando el método de evolución (nivel, objeto, amistad o intercambio).

---

### 1.3. Panel Administrativo CRUD (Backoffice)

El panel Backoffice proporciona control operativo completo para la gestión del catálogo Pokémon, con monitoreo de salud del servicio y latencias.

```text
┌────────────────────────────────────────────────────────────────────────┐
│ ⚙️ Backoffice CRUD                         [ + Registrar Pokémon ]     │
├────────────────────────────────────────────────────────────────────────┤
│ [ KPIs: 1025 Especímenes | 99.9% Uptime | Redis: OK | DB: Connected ]  │
├────┬────────────┬──────────────┬────────────┬──────────────────────────┤
│ ID │ Nombre     │ Tipos        │ BST        │ Acciones                 │
├────┼────────────┼──────────────┼────────────┼──────────────────────────┤
│ 001│ Bulbasaur  │ Planta, Ven  │ 318        │ [ ✏️ Editar ] [ 🗑️ Borrar]│
│ 004│ Charmander │ Fuego        │ 309        │ [ ✏️ Editar ] [ 🗑️ Borrar]│
└────┴────────────┴──────────────┴────────────┴──────────────────────────┘
```

- **Indicadores Operativos (KPIs):** Monitoreo en vivo de especímenes registrados, total de transacciones CRUD ejecutadas en las últimas 24 horas, latencia promedio de la API REST y estado del healthcheck de Kubernetes.
- **Acciones Rápidas:** Botón de registro de nuevo Pokémon con modal de validación de campos obligatorios y tipos.
- **Tabla de Gestión con Acciones:** Listado tabular con paginación, vista previa de sprites, badges tipados, características métricas y botones rápidos de edición (`PUT`) y eliminación protegida con confirmación (`DELETE`).

---

## 2. Sistema de Tokens de Diseño

Fuente única de verdad: [`docs/design/tokens.json`](../design/tokens.json) (verificada contra `apps/frontend/src/styles/02-tokens.css`, `12-types.css` y `apps/mobile/lib/ui/core/theme/pokedex_tokens.g.dart` mediante `npm run design:tokens:check`).

| Token | Propósito | Valor Modo Oscuro | Valor Modo Claro |
| :--- | :--- | :--- | :--- |
| `bgPrimary` (`--bg-primary`) | Fondo base de la aplicación | `#0b0f19` | `#f3f4f8` |
| `bgSecondary` (`--bg-secondary`) | Superficies secundarias y paneles | `#111827` | `#ffffff` |
| `textPrimary` (`--text-primary`) | Texto principal y encabezados | `#f9fafb` | `#0f172a` |
| `textSecondary` (`--text-secondary`) | Subtítulos y etiquetas | `#9ca3af` | `#475569` |
| `accentRed` (`--accent-red`) | Acentos y acción primaria | `#ef4444` | `#ef4444` |
| `accentGreen` (`--accent-green`) | Éxito / Estado saludable | `#10b981` | `#10b981` |
| `accentYellow` (`--accent-yellow`) | Advertencia / Atención | `#f59e0b` | `#f59e0b` |

---

## 3. Patrones de UX y Accesibilidad

1. **Cumplimiento WCAG 2.1 AA:**
   - Relación de contraste mínima de 4.5:1 en todos los textos sobre fondos claros y oscuros.
     - **Insignias de tipo:** cada tipo declara en `style.css` el color de fondo y el de texto (`--type-color` con `--type-fg`, `--type-official` con `--official-fg`). El texto es blanco u oscuro (`#111827`), el de mayor contraste con ese fondo, y `tests/frontend/type_badge_contrast.test.ts` exige 4.5:1 en los 36 pares. Un tipo nuevo debe declarar ambos colores.
   - Navegación completa mediante teclado (`Tab`, `Shift+Tab`, `Enter`, `Espacio`, `Escape` para modales):
     - **Tarjetas del catálogo:** el nombre es un `<button class="card-open">` dentro del `<h2>`, y su pseudo-elemento `::after` cubre toda la tarjeta, de modo que el `<article>` conserva su semántica y el clic sigue funcionando en cualquier punto. El foco visible es un contorno interior (`:has(.card-open:focus-visible)`) porque la tarjeta recorta con `overflow: hidden`.
     - **Nodos de evolución:** `role="button"` y `tabindex="0"` con `Enter` y `Espacio`; el nodo actual se marca con `aria-current="true"` y no es navegable. Al abrir otra ficha con el modal ya abierto, el foco pasa al título de la nueva ficha.
   - Los modales son `<dialog>` nativos abiertos con `showModal()`, que aportan `role="dialog"`, `aria-modal`, foco atrapado y retorno del foco; cada uno lleva `aria-labelledby`.
2. **Prevención de Errores en Operaciones Destructivas:**
   - Diálogos de confirmación modales antes de eliminar cualquier registro en el Backoffice.
   - Notificaciones tipo *Toast* con temporizador de auto-cierre para confirmar operaciones exitosas o reportar errores.
3. **Optimización Perceptual de Carga:**
   - Animaciones suaves con aceleración de hardware (`transform`, `opacity`).
   - Skeletons de carga simulados para evitar saltos de diseño (*Cumulative Layout Shift - CLS*).

---

## 4. Estrategia Responsiva

- **Mobile (< 640px):** Diseño en columna única (`1 col`), menú colapsable, botones táctiles con área mínima de 44x44px y tablas con scroll horizontal asistido o formato tarjeta.
- **Tablet (640px - 1024px):** Rejilla de 2 columnas para el catálogo y Bento de 2x2 para métricas.
- **Desktop (1024px+):** Rejilla de 4 columnas auto-ajustables con contenedor centralizado (`max-w-7xl mx-auto`).
