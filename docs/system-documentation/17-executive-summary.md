# 17 · Resumen ejecutivo

← [Índice](README.md)

Lectura de cinco minutos. Sin detalle técnico más allá del necesario para
decidir.

---

## En una frase

**RootCause Web Inspector responde una pregunta que hoy nadie puede responder de
un vistazo: qué superficie de riesgo tiene abierta ahora mismo el navegador de
un equipo** — y lo hace sin enviar un solo dato fuera de ese equipo.

## Qué es

Una herramienta de diagnóstico que revisa siete aspectos del navegador —cookies,
sesiones de correo abiertas, extensiones instaladas, descargas, permisos
concedidos a sitios web, almacenamiento local y páginas que fingen ser una
ventana del navegador—, los evalúa con reglas locales y devuelve un **semáforo
con evidencia** y recomendaciones en lenguaje llano.

Se compone de dos piezas que el usuario instala en su propio equipo: una
**extensión de navegador** que lee, y un **panel local** que evalúa y muestra. No
hay servidores, ni cuentas, ni nube.

## Qué necesidad cubre

El navegador es hoy el sistema operativo real de la mayoría de la gente: ahí está
el correo, el banco, el trabajo y la identidad. Y sin embargo, la información
sobre su estado de seguridad está **repartida en seis pantallas de configuración
distintas**, cada una con su propio lenguaje y ninguna con una lectura de
conjunto.

Nadie sabe responder, sin investigar durante media hora:

- ¿Qué extensiones pueden leer todas las páginas que visito, incluida la del
  banco?
- ¿Tengo una sesión de correo viva que alguien podría usar sin contraseña?
- ¿Qué ejecutables entraron a mi disco por el navegador este mes, y desde dónde?
- ¿A qué sitios les concedí la cámara y ya no recuerdo?

Y una necesidad de fondo: **cuando algo ya salió mal, no existe una foto anterior
con la que comparar.** RootCause guarda un historial local de veredictos
precisamente para que esa comparación sea posible.

## Quién lo utiliza

| Perfil | Para qué |
|---|---|
| Persona técnica que cuida su propio equipo | Revisión periódica y limpieza informada |
| Analista o soporte | Diagnóstico rápido de un equipo, con evidencia exportable para el ticket |
| Periodista, activista o perfil de riesgo | Comprobar que no hay extensiones con capacidad amplia ni sesiones abiertas |
| Equipo pequeño sin gestión centralizada | Foto reproducible de un puesto, sin agentes ni servidores |

**No** está pensado para despliegue corporativo masivo —no hay consola central, y
es una decisión de diseño, no una carencia— ni para sustituir un antivirus
corporativo.

## Capacidades principales

| Capacidad | Qué aporta |
|---|---|
| **Diagnóstico de 7 superficies** | Un inventario que hoy no existe en ninguna pantalla del navegador |
| **Semáforo con evidencia** | Verde / amarillo / rojo, y debajo el porqué concreto de cada hallazgo, con recomendación |
| **16 familias de regla** | Desde cookies inseguras en el correo hasta ejecutables descargados por HTTP |
| **Detección de ventanas falsas del navegador** | La capacidad diferencial: detecta páginas que dibujan una ventana del navegador falsa para robar credenciales |
| **Evidencia exportable y verificable** | Un documento JSON con huella criptográfica que detecta cualquier edición posterior |
| **Historial local** | Comparar el estado de hoy con el de la semana pasada |
| **Umbrales editables** | El usuario ve —y puede cambiar— el número exacto contra el que se le juzga |

## Lo que deliberadamente NO hace

Esta lista es tan importante como la anterior, porque define el producto:

- **No lee el contenido de nada.** Ni el correo, ni el valor de las cookies, ni
  lo que el usuario escribe, ni el texto de las páginas.
- **No bloquea ni modifica nada.** Avisa; la decisión es del usuario.
- **No envía nada a ningún sitio.** No hay telemetría, ni analítica, ni
  servidores.
- **No promete detección universal de phishing.** Detecta variantes concretas y
  declara exactamente cuáles, incluidas las que se le escapan.

## Tecnologías

| Aspecto | Elección |
|---|---|
| Lenguaje | JavaScript sobre Node.js ≥ 20.11 |
| Dependencias externas | **Ninguna.** Cero, verificado automáticamente en cada cambio |
| Extensión | Chrome Manifest V3 |
| Interfaz | HTML y CSS sin framework ni compilación |
| Persistencia | Archivos de texto locales; sin base de datos |
| Licencia | Apache-2.0 |

**Por qué importa lo de las cero dependencias.** Buena parte de los incidentes de
seguridad de los últimos años han entrado por bibliotecas de terceros. Una
herramienta de seguridad que arrastrara 300 paquetes se contradiría sola. Aquí
todo el código que se ejecuta está en el repositorio y se puede leer.

## Arquitectura resumida

Tres piezas con niveles de privilegio distintos, comunicadas por un único canal
que no sale del equipo:

1. **La extensión** lee las superficies del navegador. Es la pieza con más
   privilegio, y todo su acceso al navegador está concentrado en un solo archivo
   auditable.
2. **El núcleo** convierte lo leído en un veredicto. No toca red, ni disco, ni el
   navegador: por eso puede probarse entero de forma automática, y **160 pruebas
   lo hacen**.
3. **El panel** muestra la evidencia en `127.0.0.1`, una dirección que solo
   existe dentro del propio equipo.

## Estado actual

| Indicador | Valor |
|---|---|
| Versión | 0.2.0 |
| Pruebas automáticas | **160, todas en verde** |
| Comprobaciones de seguridad automáticas | 3 puertas propias, todas en verde |
| Documentación previa | 21 documentos |
| Deuda técnica de severidad alta | **Ninguna** |
| Vulnerabilidades de dependencias | **No aplica** — no hay dependencias |
| Madurez | Producto funcional y completo en su alcance declarado |

Verificado durante este análisis ejecutando la suite y las tres puertas de
calidad, no leído de un informe previo.

## Fortalezas

**1. La honestidad está construida en el código, no prometida en el README.**
Cuando el navegador no deja mirar algo, el informe dice *«no pude mirar aquí, y
este es el motivo»* en vez de un cero que parecería tranquilizador. Un
diagnóstico parcial se marca explícitamente como parcial. Es poco común y es lo
que hace confiable la herramienta.

**2. Las promesas se comprueban automáticamente.** «Cero telemetría» no es una
frase: es un programa que **impide publicar** una versión si alguien introduce
una conexión saliente. Lo mismo con la frontera de privacidad del detector de
páginas falsas. Tres puertas de calidad convierten afirmaciones de marketing en
hechos verificables.

**3. La herramienta se audita a sí misma.** La extensión aparece en su propio
informe, con su puntaje real. Una herramienta que se borra de su propio informe
pierde el derecho a auditar a las demás.

**4. Consentimiento informado real.** La única capacidad que analiza las páginas
visitadas **viene desactivada** y explica qué mira y qué nunca leerá **antes** de
que el usuario pueda encenderla.

**5. Cobertura de pruebas centrada en lo que importa.** La mitad de las pruebas
del detector verifican lo que **no** debe detectar. Un detector de phishing sin
pruebas de falso positivo es un generador de ruido.

**6. Riesgo de cadena de suministro nulo.** Cero dependencias.

## Riesgos

Ninguno de severidad alta. Los tres que merecen atención de dirección:

| Riesgo | Impacto | Estado |
|---|---|---|
| **El módulo con más privilegio no tiene pruebas automáticas** | Medio. La garantía de que nunca se recoge el valor de una cookie la sostiene hoy la revisión humana | Corregible con esfuerzo bajo-medio |
| **Cualquier programa local puede hablarle al panel** | Bajo. Un programa con esos permisos ya puede leer los mismos archivos directamente | **Conocido, declarado públicamente por el proyecto y en su hoja de ruta** |
| **La traducción al inglés existe pero no está conectada** | Medio para la internacionalización. 195 líneas que se quedarán desactualizadas | Decisión pendiente: conectarla o retirarla |

El inventario completo, con 20 hallazgos clasificados, está en
[15 · Riesgos y deuda técnica](15-risks-and-technical-debt.md).

## Lo que este análisis no pudo verificar

Por transparencia, y porque afecta a qué se puede afirmar:

- Comportamiento en Firefox y Safari — solo se ha verificado el diseño para
  Chromium.
- Tasa real de falsos positivos del detector en la web abierta — requiere
  navegación prolongada.
- Estado de las comprobaciones automáticas en el servidor de integración y
  existencia de versiones publicadas — se auditaron los archivos, no el servicio.

## Oportunidades de mejora

**A corto plazo, bajo esfuerzo:**

1. Pruebas automáticas del módulo lector — blinda la garantía central del
   producto.
2. Decidir el futuro de la traducción inglesa.
3. Cerrar el tercer marcador de versión en el proceso de publicación.

**A medio plazo, mayor valor:**

4. Un identificador compartido entre la extensión y el panel, que cierra la
   limitación conocida.
5. Soporte verificado para Firefox — ampliaría el público sin rehacer el
   producto: el código ya contempla otros motores de extensión.

**Estratégicas:**

6. Automatizar la prueba de los casos manuales del detector con un navegador
   real. La infraestructura para hacerlo **ya existe** en el repositorio: se usa
   para generar las capturas de la documentación.
7. Revisión periódica de las cuatro listas que envejecen (rastreadores,
   proveedores de correo, dominios protegidos y excepciones).

## Próximos pasos recomendados

| Orden | Acción | Esfuerzo | Por qué |
|---|---|---|---|
| 1 | Pruebas del módulo lector | Medio | Convierte la promesa central en garantía verificada |
| 2 | Resolver la traducción inglesa | Bajo | Elimina deuda silenciosa antes de que crezca |
| 3 | Coherencia del tercer marcador de versión | Muy bajo | Cierra un hueco en un proceso por lo demás riguroso |
| 4 | Identificador compartido extensión ↔ panel | Medio-alto | Cierra la única limitación de seguridad declarada |
| 5 | Verificar Firefox | Medio | Amplía el público |

## Conclusión

**Es un producto maduro en su alcance declarado, con una postura de ingeniería
poco habitual: cada afirmación importante que hace sobre sí mismo está respaldada
por una comprobación automática que impide publicar si deja de ser cierta.**

Su mayor virtud no es técnica sino de criterio — distingue de forma consistente
entre *«miré y no había nada»* y *«no pude mirar»*, y nunca presenta lo segundo
como lo primero. Esa distinción es lo que separa una herramienta de diagnóstico
útil de una que da falsa tranquilidad.

La deuda técnica es baja y de acabado. Los siguientes pasos son incrementales y
están bien identificados: ninguno exige rehacer nada.

---

← [16 · Glosario](16-glossary.md) · [Índice](README.md) · Siguiente → [18 · Guía para un nuevo desarrollador](18-new-developer-guide.md)
