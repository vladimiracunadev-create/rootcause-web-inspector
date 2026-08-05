# Licencia: por qué Apache 2.0

Igual que las ediciones Windows y Mobile, este repositorio se publica bajo
**Apache License 2.0** ([`LICENSE`](../LICENSE)).

---

## Qué permite

| Puedes | Sin pedir permiso |
|---|---|
| Usar el producto, personal o comercialmente | ✅ |
| Leer, estudiar y auditar todo el código | ✅ |
| Modificarlo y adaptarlo a tu organización | ✅ |
| Redistribuirlo, incluso dentro de un producto de pago | ✅ |
| Hacer un fork y llevarlo en otra dirección | ✅ |

## Qué exige

1. **Conservar el aviso de copyright y la licencia** en las copias.
2. **Indicar los cambios significativos** que hayas hecho respecto del original.
3. Incluir el `NOTICE` si lo hubiera.

No exige publicar tus modificaciones. Un fork privado dentro de una empresa es
perfectamente legítimo.

---

## Por qué Apache 2.0 y no otra

### Frente a MIT

MIT es más corta, pero **no concede derechos de patente de forma explícita**.
Apache 2.0 sí: quien contribuye código concede una licencia de patente sobre
él, y esa licencia se revoca automáticamente si alguien demanda por patentes al
proyecto.

Para software de seguridad —donde las técnicas de detección son terreno de
patentes— esa cláusula es la diferencia entre un fork tranquilo y una
incertidumbre legal.

### Frente a GPL / AGPL

La GPL obligaría a que cualquier producto que integre RootCause se publicara
también bajo GPL. Eso cerraría la puerta a que una empresa lo integre en su
herramienta interna, que es precisamente uno de los usos deseables.

**El objetivo de estos repositorios es que el código sea útil y auditable, no
capturar a quien lo use.**

### Frente a "código visible pero no libre"

Descartado por incoherente. Una herramienta que pide permiso para leer tus
cookies y te dice «confía en mí, el código está ahí pero no puedes usarlo» está
pidiendo fe. Apache 2.0 permite auditar **y** actuar sobre lo auditado.

---

## Implicaciones para forks

Si haces un fork:

- Puedes cambiarle el nombre. **Deberías**, si tu versión se aparta del
  comportamiento del original — sobre todo del claim «cero telemetría».
- Conserva `LICENSE` y el aviso de copyright.
- Indica qué cambiaste.

Si tu fork **añade cualquier envío de datos fuera de `127.0.0.1`**, cambia el
nombre. El claim central de este producto está verificado en CI
(`scripts/check-local-only.mjs`); un fork que lo rompa manteniendo el nombre
estaría engañando a los usuarios que confiaron en esa verificación.

No es una obligación legal de la licencia. Es la petición explícita del autor.

---

## Sobre las dependencias

No hay. Ninguna. Así que **no hay ninguna licencia de terceros que revisar** en
este repositorio: todo el código es propio y está bajo Apache 2.0.

Es una consecuencia práctica bonita de la regla de cero dependencias: la
auditoría de licencias de este producto se hace leyendo un solo archivo.

---

## Sobre las listas de datos

`core/config.js` incluye una lista corta de dominios de rastreo conocidos y de
proveedores de correo. Son **hechos públicos y verificables** (dominios
observables por cualquiera), redactados desde cero para este repositorio, no
copiados de ninguna lista de bloqueo con licencia propia.

Esa distinción importa: las listas de bloqueo grandes (EasyList y similares)
tienen sus propias licencias, y adoptarlas obligaría a respetarlas. Ese análisis
tendrá que hacerse si algún día la lista crece — está anotado en
[`ROADMAP.md`](ROADMAP.md).
