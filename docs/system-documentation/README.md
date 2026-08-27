# Documentación del sistema — RootCause Web Inspector

Portada e índice navegable del análisis completo del repositorio.

| Dato | Valor |
|---|---|
| **Sistema** | RootCause Web Inspector |
| **Versión analizada** | `0.2.0` (`package.json` y `extension/manifest.json`) |
| **Commit analizado** | `681cbba` — *docs: sincronizar los marcadores de estado que se quedaron atras en la v0.2.0* |
| **Rama** | `main` |
| **Fecha del análisis** | 2026-08-27 |
| **Repositorio** | <https://github.com/vladimiracunadev-create/rootcause-web-inspector> |
| **Licencia** | Apache-2.0 |
| **Lenguaje** | JavaScript (ESM) sobre Node.js ≥ 20.11 — **cero dependencias** |
| **Estado de la suite** | 160 tests / 48 suites, `pass 160 · fail 0` (ejecutado durante este análisis) |

## Qué es este sistema, en una frase

Un **sensor forense local de la superficie del navegador**: lee lo que el
navegador guarda (cookies, sesiones de correo, extensiones, descargas, permisos
de sitio, almacenamiento) y las páginas que simulan una ventana real del
navegador, lo evalúa con un motor de reglas determinista y lo muestra en un
panel que escucha **solo en `127.0.0.1`**, sin una sola petición saliente.

## Propósito de esta documentación

Servir simultáneamente a cinco lectores:

| Lector | Por dónde empezar |
|---|---|
| **Persona ajena al sistema** | [01 · Descripción general](01-system-overview.md) → sección *«El sistema explicado para una persona no técnica»* |
| **Desarrollador que se incorpora** | [18 · Guía para un nuevo desarrollador](18-new-developer-guide.md) |
| **Desarrollador experimentado** | [05 · Referencia técnica](05-technical-reference.md) y [06 · Explicación profunda del código](06-deep-code-explanation.md) |
| **Auditor** | [11 · Seguridad](11-security.md), [15 · Riesgos y deuda técnica](15-risks-and-technical-debt.md), [19 · Matriz de trazabilidad](19-traceability-matrix.md) |
| **Agente de IA** | [04 · Mapa del código](04-code-map.md) y [05 · Referencia técnica](05-technical-reference.md) — inventario completo con rutas reales |
| **Dirección / cliente** | [17 · Resumen ejecutivo](17-executive-summary.md) |

## Tabla de contenidos

| # | Documento | Contenido | Estado |
|---|---|---|---|
| 00 | [README.md](README.md) | Esta portada e índice | ✅ Completo |
| 01 | [01-system-overview.md](01-system-overview.md) | Qué es, qué problema resuelve, para quién, flujo general | ✅ Completo |
| 02 | [02-installation-and-execution.md](02-installation-and-execution.md) | Requisitos, instalación, ejecución, pruebas, errores frecuentes | ✅ Completo |
| 03 | [03-architecture.md](03-architecture.md) | Estilo arquitectónico, capas, patrones y diagramas Mermaid | ✅ Completo |
| 04 | [04-code-map.md](04-code-map.md) | Inventario jerárquico de directorios, archivos, módulos y símbolos | ✅ Completo |
| 05 | [05-technical-reference.md](05-technical-reference.md) | Catálogo de funciones, constantes, variables de entorno, endpoints y errores | ✅ Completo |
| 06 | [06-deep-code-explanation.md](06-deep-code-explanation.md) | Explicación profunda, módulo a módulo y flujo a flujo | ✅ Completo |
| 07 | [07-database.md](07-database.md) | Persistencia real: JSON Lines, `chrome.storage.local` y diccionario de datos | ✅ Completo — no hay SGBD |
| 08 | [08-data-flow.md](08-data-flow.md) | Origen, validación, transformación, almacenamiento y consumo de los datos | ✅ Completo |
| 09 | [09-apis-and-integrations.md](09-apis-and-integrations.md) | API HTTP local, mensajería de la extensión, APIs `chrome.*` | ✅ Completo |
| 10 | [10-configuration.md](10-configuration.md) | Archivos de configuración, variables de entorno, umbrales y consecuencias | ✅ Completo |
| 11 | [11-security.md](11-security.md) | Superficie de ataque, controles implementados y controles ausentes | ✅ Completo |
| 12 | [12-testing-and-quality.md](12-testing-and-quality.md) | Tipos de prueba, cobertura observable, puertas de calidad, huecos | ✅ Completo |
| 13 | [13-deployment-and-operations.md](13-deployment-and-operations.md) | Empaquetado, CI/CD, release, logs, respaldo y rollback | ✅ Completo |
| 14 | [14-troubleshooting.md](14-troubleshooting.md) | Síntoma → causa → diagnóstico → solución → riesgo | ✅ Completo |
| 15 | [15-risks-and-technical-debt.md](15-risks-and-technical-debt.md) | Hallazgos clasificados por severidad, impacto, probabilidad y evidencia | ✅ Completo |
| 16 | [16-glossary.md](16-glossary.md) | Términos técnicos y de dominio, en lenguaje comprensible | ✅ Completo |
| 17 | [17-executive-summary.md](17-executive-summary.md) | Presentación para decisión, sin detalle técnico innecesario | ✅ Completo |
| 18 | [18-new-developer-guide.md](18-new-developer-guide.md) | Itinerario de incorporación y primeras tareas apropiadas | ✅ Completo |
| 19 | [19-traceability-matrix.md](19-traceability-matrix.md) | Funcionalidad → regla → interfaz → módulo → función → persistencia → prueba | ✅ Completo |

Carpetas auxiliares:

- [`assets/`](assets/) — recursos propios de esta documentación. Las capturas
  del producto viven en [`../img/`](../img/) y se **generan desde código** con
  `node scripts/make-screenshots.mjs`.
- [`pdf/`](pdf/) — versión PDF de cada documento, generada con
  `node scripts/docs-to-pdf.mjs`. Ver
  [13 · Despliegue y operación](13-deployment-and-operations.md#generación-de-los-pdf-de-la-documentación).

## Relación con la documentación ya existente

El repositorio **ya tenía** un conjunto documental maduro en
[`../INDEX.md`](../INDEX.md) (21 documentos), orientado a producto, usuario y
operación. Esta carpeta **no lo duplica ni lo sustituye**: es una capa de
análisis de sistema (mapa de código, referencia de símbolos, explicación
profunda, trazabilidad, deuda técnica) que antes no existía.

Cuando un documento previo ya es la fuente canónica de un tema, aquí se enlaza
en vez de copiarse. Correspondencias principales:

| Tema | Fuente canónica previa | Documentos de esta carpeta que la referencian |
|---|---|---|
| Especificación de las 16 reglas | [`../HEURISTICAS.md`](../HEURISTICAS.md) | [05](05-technical-reference.md), [19](19-traceability-matrix.md) |
| Alcance exacto de Browser Guard | [`../ALCANCE_BROWSER_GUARD.md`](../ALCANCE_BROWSER_GUARD.md) | [06](06-deep-code-explanation.md), [11](11-security.md) |
| Límites por navegador y por API | [`../LIMITACIONES.md`](../LIMITACIONES.md) | [01](01-system-overview.md), [15](15-risks-and-technical-debt.md) |
| Política de privacidad | [`../POLITICA_DE_PRIVACIDAD_LOCAL.md`](../POLITICA_DE_PRIVACIDAD_LOCAL.md) | [08](08-data-flow.md), [11](11-security.md) |
| Política de seguridad y reporte | [`../../SECURITY.md`](../../SECURITY.md) | [11](11-security.md) |
| Manual de usuario del panel | [`../MANUAL_USUARIO.md`](../MANUAL_USUARIO.md) | [01](01-system-overview.md) |
| Historial de versiones | [`../../CHANGELOG.md`](../../CHANGELOG.md) | [13](13-deployment-and-operations.md) |

## Convenciones usadas

**Marcas de certeza.** Toda afirmación de esta documentación es una de estas
cinco cosas, y se distingue explícitamente:

| Marca | Significado |
|---|---|
| *(sin marca)* | **Hecho comprobado** — leído en el código, o verificado ejecutando un comando cuya salida se transcribe |
| `Inferencia basada en el código` | Conclusión razonada a partir del código, no afirmada por él |
| `No documentado en el repositorio` | El repositorio no dice nada al respecto |
| `No identificado` | No se pudo determinar con la información disponible |
| `Requiere validación` | Necesita confirmación de una persona con contexto o acceso que este análisis no tiene |

Otras convenciones:

- Los nombres de archivo, función, constante y ruta son **reales y literales**,
  para que sean rastreables con `grep`.
- Las rutas son relativas a la raíz del repositorio salvo indicación contraria.
- Los bloques `bash` son comandos ejecutables tal cual desde la raíz.
- No aparece **ningún secreto, credencial ni dato personal**. Los valores de
  ejemplo son ficticios y están marcados como tales.
- Los diagramas Mermaid **siempre** van acompañados de su explicación en texto:
  ningún diagrama es la única fuente de una idea.

## Pendiente de validar

Lista viva de lo que este análisis **no pudo comprobar** por sí mismo. Cada
entrada está desarrollada en el documento que se indica.

| # | Elemento | Por qué no se pudo verificar | Detalle en |
|---|---|---|---|
| 1 | Comportamiento real en Firefox y Safari | El manifiesto declara `minimum_chrome_version: 114`; no se ejecutó en otros motores durante este análisis | [15](15-risks-and-technical-debt.md) |
| 2 | Tasa de falsos positivos de Browser Guard en la web real | Requiere navegación real y prolongada; los tests cubren casos construidos y hay fixtures manuales | [12](12-testing-and-quality.md) |
| 3 | Estado de los workflows en GitHub Actions | No se consultó la API de GitHub; los workflows se auditaron como archivos | [13](13-deployment-and-operations.md) |
| 4 | Existencia de releases publicados | `git tag -l` no devuelve ningún tag en el clon local | [13](13-deployment-and-operations.md) |
| 5 | Publicación efectiva de la landing en GitHub Pages | El workflow existe y es correcto; la publicación no se comprobó | [13](13-deployment-and-operations.md) |
| 6 | Cobertura de línea de la suite de tests | No hay herramienta de cobertura configurada; la cobertura se describe por módulo, no por porcentaje | [12](12-testing-and-quality.md) |

---

*Documentación generada mediante análisis directo del repositorio en el commit
`681cbba`. Ninguna afirmación proviene de conocimiento externo al código.*
