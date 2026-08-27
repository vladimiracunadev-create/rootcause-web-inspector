# Índice de documentación

## Para usuarios

| Documento | Contenido |
|---|---|
| [`MANUAL_USUARIO.md`](MANUAL_USUARIO.md) | Qué hace cada pestaña del panel, en claro |
| [`INSTALACION_EXTENSION.md`](INSTALACION_EXTENSION.md) | Instalar el panel y la extensión colectora, paso a paso |
| [`OPERACION.md`](OPERACION.md) | Operación día a día: qué hacer ante un rojo, y qué NO hacer |
| [`TROUBLESHOOTING.md`](TROUBLESHOOTING.md) | Problemas comunes: el panel no arranca, la extensión no conecta |
| [`POLITICA_DE_PRIVACIDAD_LOCAL.md`](POLITICA_DE_PRIVACIDAD_LOCAL.md) | Qué datos toca el producto y las garantías verificables en el código |

## Para desarrolladores

| Documento | Contenido |
|---|---|
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Las tres piezas (extensión · núcleo · panel) y por qué están separadas |
| [`JAVASCRIPT_PARA_ROOTCAUSE.md`](JAVASCRIPT_PARA_ROOTCAUSE.md) | Por qué JavaScript sin dependencias (y no TypeScript, React o Electron) |
| [`ALCANCE_BROWSER_GUARD.md`](ALCANCE_BROWSER_GUARD.md) | **Qué detecta y qué NO** Browser Guard, en una página con su árbol de decisión |
| [`HEURISTICAS.md`](HEURISTICAS.md) | Especificación exacta de las 16 reglas: umbral, severidad y evidencia |
| [`TESTING.md`](TESTING.md) | Estrategia de tests, los 18 casos de Browser Guard, fixtures manuales y puertas de calidad |
| [`REQUIREMENTS.md`](REQUIREMENTS.md) | Requisitos para usar el producto y para desarrollarlo |
| [`COMMANDS.md`](COMMANDS.md) | Referencia de comandos: CLI, scripts del repo, API HTTP y gh |
| [`CI_GITHUB.md`](CI_GITHUB.md) | Workflows de CI/CD, pinneo a SHA y réplica local |
| [`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md) | Checklist de release: cada paso con su comando de verificación |

## Seguridad y producto

| Documento | Contenido |
|---|---|
| [`DETECCION_AMENAZAS.md`](DETECCION_AMENAZAS.md) | Mapa honesto: qué detecta hoy y qué queda fuera del alcance de un navegador |
| [`LIMITACIONES.md`](LIMITACIONES.md) | Límites reales por navegador y por API, sin adornos |
| [`ROADMAP.md`](ROADMAP.md) | Estado actual y evolución prevista |
| [`CATALOGO_PRODUCTO.md`](CATALOGO_PRODUCTO.md) | La familia RootCause: qué cubre cada edición y a quién sirve |
| [`LICENCIA_Y_DECISION.md`](LICENCIA_Y_DECISION.md) | Por qué Apache 2.0 y qué implica para forks y redistribución |
| [`RECLUTADORES.md`](RECLUTADORES.md) | Para reclutadores: qué capacidades demuestra este repositorio |

## Análisis del sistema

Capa de análisis del repositorio, en 20 documentos, dentro de
[`system-documentation/`](system-documentation/README.md). No duplica los
documentos de arriba: donde uno de ellos ya es la fuente canónica de un tema, lo
enlaza.

| Documento | Contenido |
|---|---|
| [`system-documentation/README.md`](system-documentation/README.md) | Portada, índice, convenciones y pendientes de validar |
| [`04-code-map.md`](system-documentation/04-code-map.md) | Inventario de cada archivo, símbolo y su estado aparente |
| [`05-technical-reference.md`](system-documentation/05-technical-reference.md) | Catálogo de funciones, constantes, endpoints y códigos de error |
| [`06-deep-code-explanation.md`](system-documentation/06-deep-code-explanation.md) | Cómo funciona el código por dentro, bloque a bloque |
| [`07-database.md`](system-documentation/07-database.md) | Persistencia real y diccionario de datos |
| [`15-risks-and-technical-debt.md`](system-documentation/15-risks-and-technical-debt.md) | 20 hallazgos clasificados por severidad y prioridad |
| [`19-traceability-matrix.md`](system-documentation/19-traceability-matrix.md) | De la funcionalidad a la prueba, y de la promesa a lo que la sostiene |
| [`pdf/`](system-documentation/pdf/) | Los 20 documentos en PDF |

Documentos raíz:

- [`../README.md`](../README.md) — visión general del producto
- [`../SECURITY.md`](../SECURITY.md) — política de seguridad y superficie del producto
- [`../CHANGELOG.md`](../CHANGELOG.md) — historial de versiones
- [`../LICENSE`](../LICENSE) — Apache 2.0

Proyectos hermanos:
[rootcause-windows-inspector](https://github.com/vladimiracunadev-create/rootcause-windows-inspector) ·
[rootcause-mobile-inspector](https://github.com/vladimiracunadev-create/rootcause-mobile-inspector)
