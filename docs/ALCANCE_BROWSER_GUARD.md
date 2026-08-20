# Alcance de RootCause Browser Guard

Una sola página para responder la única pregunta que importa antes de confiar en
esta función: **¿qué detecta, qué solo insinúa y qué no ve en absoluto?**

El detalle por regla está en [`HEURISTICAS.md`](HEURISTICAS.md), el mapa
completo de amenazas en [`DETECCION_AMENAZAS.md`](DETECCION_AMENAZAS.md) y los
límites del enfoque en [`LIMITACIONES.md`](LIMITACIONES.md). Este documento es
el resumen honesto de todos ellos.

---

## La frase de alcance

> **Browser Guard detecta que una página está dibujando dentro de sí misma algo
> con forma de ventana del navegador que dice pertenecer a otro dominio, y
> detecta nombres de dominio construidos para confundirse con un proveedor de
> identidad conocido.**
>
> **No detecta phishing.** Detecta esas dos cosas.

La diferencia no es retórica. Un sitio de phishing convincente, alojado en su
propio dominio, con su propia página de inicio de sesión y sin ninguna ventana
simulada, **no dispara nada en RootCause**. Si esperabas otra cosa, mejor
saberlo ahora que después de confiar en un verde.

---

## El árbol de decisión completo

Todo lo que Browser Guard hace cabe en este diagrama. No hay más.

```mermaid
flowchart TD
    A["Página cargada<br/>(http / https)"] --> B{"¿El usuario activó<br/>Browser Guard?"}
    B -->|"No"| Z["🚫 No se instala nada.<br/>No se mira el DOM"]
    B -->|"Sí"| C{"¿Hay un elemento flotante,<br/>por encima de todo y<br/>con tamaño de ventana?"}

    C -->|"No"| N1["— Sin evento —"]
    C -->|"Sí"| D{"¿Imita el marco de una ventana?<br/>(barra + hostname visible,<br/>botones, centrado)"}

    D -->|"No"| N2["— Sin evento —<br/>un banner de cookies<br/>llega hasta aquí"]
    D -->|"Sí"| E{"¿El dominio que la ventana<br/>AFIRMA mostrar es distinto<br/>del dominio real de la pestaña?"}

    E -->|"No"| N3["— Sin evento —<br/>un modal legítimo del<br/>mismo origen llega hasta aquí"]
    E -->|"Sí"| F{"¿Cuántas familias de evidencia<br/>independientes hay?"}

    F -->|"1"| N4["— Sin evento —"]
    F -->|"2"| W["🟡 browser-in-browser-suspected<br/>advertencia"]
    F -->|"3 o más"| CR["🔴 browser-in-browser-suspected<br/>crítico"]

    A --> G{"¿El dominio REAL imita<br/>a un proveedor protegido?"}
    G -->|"Homógrafo / Punycode"| W2["🟡 phishing-lookalike-domain<br/>advertencia · 50 pts"]
    G -->|"Solo parecido tipográfico"| N5["— Sin evento —<br/>35 pts: por debajo del umbral"]
    G -->|"No"| N6["— Sin evento —"]
```

Fíjate en cuántas ramas terminan en **«sin evento»**. Eso no es un defecto: es
lo que impide que la función se convierta en ruido.

---

## La prueba de fuego

Ocho situaciones concretas y qué hace RootCause en cada una. Las ocho tienen
test automático en `test/page_guard_engine.test.js`.

| Situación | Qué hace | Por qué |
|---|---|---|
| Una web ajena dibuja una «ventana de Google» con barra falsa y pide contraseña | 🔴 **Crítico** | Tres familias independientes: imita ventana + dice ser otro dominio + pide credencial |
| Lo mismo, pero sin campo de contraseña | 🟡 **Advertencia** | Solo dos familias. No alcanza para un crítico |
| Un modal de login del propio sitio, muy elaborado | ⚪ **Nada** | No afirma ser otro dominio. Sin esa afirmación no es Browser-in-the-Browser, por definición |
| Un banner de cookies con `z-index: 2147483647` | ⚪ **Nada** | Un `z-index` alto vale 10 puntos de 100 |
| Un formulario de contraseña normal | ⚪ **Nada** | La señal de campo sensible **no existe** fuera de una ventana simulada |
| `xn--ggle-55da.com` (homógrafo de `google.com`) | 🟡 **Advertencia** | Se decodifica el Punycode y se pliegan los confusables |
| `goggle.com` (parecido tipográfico) | ⚪ **Nada por sí solo** | 35 puntos: por debajo del umbral. Suma si aparece con otra señal |
| `accounts.google.com` (el sitio de verdad) | ⚪ **Nada** | Es el dominio protegido, no una imitación |

---

## Lo que queda fuera, y por qué

Cada exclusión es una decisión, no un olvido.

| Fuera de alcance | Motivo |
|---|---|
| **Phishing sin ventana simulada** | No hay nada estructural que observar. Es el límite del enfoque, no un fallo de implementación |
| **Ventana falsa pintada en `canvas` o imagen** | Sin nodos del DOM no hay evidencia. Leerlo exigiría rasterizar y aplicar OCR a tus páginas — **esa línea no se cruza**. Hay un fixture que lo demuestra: `test/fixtures/page-guard/canvas-no-detectable.html` |
| **Reputación del dominio, antigüedad, campañas conocidas** | Todo eso exige preguntar a un tercero qué estás visitando. Browser Guard **decide en local o no decide** |
| **Proveedores fuera de la lista protegida** | Son siete grupos: Google, Microsoft, Apple, GitHub, Meta/Facebook, Amazon y PayPal. Corta y revisable a propósito |
| **Páginas internas del navegador** | `chrome://`, la Web Store, `view-source:` — el navegador no permite inyectar ahí, y hace bien |
| **El propio panel local** | `127.0.0.1` y `localhost` están excluidos en el manifiesto. RootCause no se analiza a sí mismo |
| **Bloquear el envío de un formulario** | *Diagnóstico primero, intervención después.* Una heurística que se equivoca y además bloquea es peor que no tenerla |

---

## Qué se ve en el panel

La superficie nueva vive en su propia pestaña, con el dominio real, el que la
ventana afirmaba, las señales que se observaron y el puntaje.

![Pestaña Páginas sospechosas del panel local, con un evento crítico de Browser-in-the-Browser y otro de dominio parecido](img/panel-paginas-sospechosas.png)

El puntaje que ves ahí **lo recalcula el panel** desde las señales: no se acepta
el que envía la extensión. Un snapshot editado a mano no puede inflar ni apagar
un hallazgo.

Y así es como se ve el ataque que detecta — este es el fixture de simulación
incluido en el repositorio, con su aviso permanente de que no es una página real:

![Fixture de simulación: una ventana falsa con barra de direcciones que dice accounts.google.com, dibujada dentro de una página cualquiera](img/fixture-bitb.png)

La barra de direcciones de arriba **está dibujada dentro de la página**. No se
puede arrastrar fuera, y el candado que muestra no significa nada. Ese es el
truco para reconocerla a ojo: intenta mover la ventana hacia el escritorio; si
no sale, no es una ventana.

---

## Qué se puede ajustar

Los umbrales están en la pestaña Configuración, no escondidos en el código:

![Pestaña Configuración del panel, con los seis umbrales de Browser Guard editables](img/panel-configuracion.png)

| Umbral | Por defecto | Efecto de bajarlo |
|---|---|---|
| `pageGuardWarningScore` | 50 | Más eventos, más falsos positivos |
| `pageGuardCriticalScore` | 80 | Más críticos |
| `pageGuardMinFamiliesWarning` | 2 | **Cuidado**: a 1, una sola observación bastaría para advertir |
| `pageGuardMinFamiliesCritical` | 3 | A 2, un overlay sin campos sensibles ya sería crítico |
| `pageGuardRetentionHours` | 24 | Menos historial conservado |
| `pageGuardMaxEvents` | 100 | Menos eventos guardados |

Los **pesos** de cada señal no son configurables desde el panel: viven en
`core/page_guard_engine.js` en una sola tabla auditable. Cambiarlos es cambiar
el producto, no ajustarlo.

---

## Si la cobertura no te basta

Es una respuesta legítima. Browser Guard cubre un vector concreto y bien
delimitado; no sustituye a un filtro de phishing con listas actualizadas, y no
pretende hacerlo. Lo que ofrece a cambio es que **todo ocurre en tu equipo**: no
hay una lista remota que consultar, y por tanto no hay nadie recibiendo la
lista de lo que visitas.

Ese intercambio está declarado, no escondido. Si tu escenario necesita cobertura
global de phishing, necesitas además otra herramienta — y RootCause prefiere
decírtelo a fingir que llega donde no llega.

---

Ver también:
[`DETECCION_AMENAZAS.md`](DETECCION_AMENAZAS.md) ·
[`HEURISTICAS.md`](HEURISTICAS.md) ·
[`LIMITACIONES.md`](LIMITACIONES.md) ·
[`POLITICA_DE_PRIVACIDAD_LOCAL.md`](POLITICA_DE_PRIVACIDAD_LOCAL.md)
