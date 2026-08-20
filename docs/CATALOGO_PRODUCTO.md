# Catálogo de producto — la familia RootCause

Una misma idea, tres superficies. **Cualquier distorsión anómala de los recursos
o de la superficie de un sistema puede ser el primer indicio de que algo está
ocurriendo.** Lo que cambia en cada edición es *dónde* se mira.

---

## Las tres ediciones

| | 🖥 **Windows Inspector** | 📱 **Mobile Inspector** | 🌐 **Web Inspector** |
|---|---|---|---|
| **Superficie** | El sistema operativo | El dispositivo móvil | El navegador |
| **Stack** | Rust | Flutter (Dart + Kotlin/Swift) | JavaScript + Node, cero deps |
| **Interfaz** | GUI nativa + CLI | App Android/iOS | Panel local en `127.0.0.1` |
| **Qué observa** | CPU, disco, memoria, red, procesos, autoarranque, servicios, ETW/WPR | Memoria, almacenamiento, batería, permisos de apps, root/jailbreak | Cookies, sesiones de correo, extensiones, descargas, permisos de sitio, almacenamiento y páginas que simulan una ventana del navegador |
| **Persistencia** | SQLite | JSON Lines en el sandbox | JSON Lines en `~/.rootcause-web` |
| **Telemetría** | Cero | Cero (sin permiso `INTERNET`) | Cero (solo loopback) |
| **Repositorio** | [rootcause-windows-inspector](https://github.com/vladimiracunadev-create/rootcause-windows-inspector) | [rootcause-mobile-inspector](https://github.com/vladimiracunadev-create/rootcause-mobile-inspector) | [rootcause-web-inspector](https://github.com/vladimiracunadev-create/rootcause-web-inspector) |

---

## Qué edición responde a tu pregunta

| Tu pregunta | Edición |
|---|---|
| ¿Qué proceso está cargando el disco ahora mismo? | 🖥 Windows |
| ¿Hay algo persistiendo en el autoarranque o en los servicios? | 🖥 Windows |
| ¿Qué equipos desconocidos hay en mi red local? | 🖥 Windows |
| ¿Qué app de mi teléfono tiene una superficie de permisos peligrosa? | 📱 Mobile |
| ¿Hay indicios de stalkerware en mi móvil? | 📱 Mobile |
| ¿Qué extensión de mi navegador puede leer mis cookies? | 🌐 Web |
| ¿Tengo el correo abierto con cookies inseguras? | 🌐 Web |
| ¿Qué ejecutables entraron a mi equipo por el navegador? | 🌐 Web |
| ¿Esta "ventana de Google" que me pide la contraseña es de verdad? | 🌐 Web |
| ¿Este dominio se parece sospechosamente al de mi banco o mi proveedor? | 🌐 Web |
| ¿Qué hizo ese ejecutable **después** de abrirse? | 🖥 Windows |

Esa última fila es la costura importante: **el navegador ve qué entró; el
inspector de Windows ve qué pasó después.** Ninguna edición finge cubrir a la
otra, y por eso se complementan de verdad.

---

## Lo que comparten las tres

- **Diagnóstico primero. Intervención después.** Ninguna borra, bloquea ni
  desinstala por su cuenta.
- **Motor de reglas local** con umbrales editables por el usuario.
- **Veredicto de semáforo** 🟢🟡🔴 con hallazgos que llevan severidad, evidencia
  concreta y recomendación.
- **Ids de hallazgo neutrales al idioma**, comparables entre ediciones y entre
  idiomas.
- **Export forense** en JSON con integridad verificable.
- **Cero telemetría**, y el claim comprobado en CI, no prometido en el README.
- **Apache 2.0** y documentación en español.
- **Un documento de límites honestos** que publica lo que NO detecta.

## Lo que ninguna es

Ninguna edición es un antivirus ni un EDR. No eliminan malware, no bloquean por
firma y no reemplazan a tu solución de seguridad. Son **sensores forenses y de
apoyo a la decisión**: el indicio temprano que te dice dónde mirar.

---

## Cobertura combinada

```mermaid
flowchart LR
    W["🌐 Web Inspector<br/>lo que entra por el navegador"] --> D["💻 Equipo"]
    S["🖥 Windows Inspector<br/>lo que pasa dentro del sistema"] --> D
    M["📱 Mobile Inspector<br/>lo que pasa en el teléfono"] --> T["📱 Teléfono"]
    D -.->|"misma persona,<br/>misma superficie de riesgo"| T
```

Usar las tres da una cadena completa: **qué llegó** (Web) → **qué se ejecutó**
(Windows) → **qué pasa en el otro dispositivo de la misma persona** (Mobile).

Cada una funciona sola. Ninguna necesita a las otras.
