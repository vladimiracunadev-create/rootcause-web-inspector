// ─────────────────────────────────────────────────────────────────────────────
// Textos en español — RootCause Web Inspector
//
// Los ids de hallazgo son neutrales al idioma; esta tabla solo los traduce.
// Cambiar un texto de aqui NUNCA cambia un export forense.
// ─────────────────────────────────────────────────────────────────────────────

export const LOCALE = 'es';

export const UI = {
  appName: 'RootCause Web Inspector',
  tagline: 'Diagnostico primero. Intervencion despues.',
  verdict: {
    normal: 'Normal',
    warning: 'Advertencia',
    critical: 'Critico',
  },
  severity: {
    info: 'Informativo',
    warning: 'Advertencia',
    critical: 'Critico',
  },
  surfaces: {
    browser: 'Navegador',
    cookies: 'Cookies',
    mailSessions: 'Correo',
    extensions: 'Extensiones',
    downloads: 'Descargas',
    sitePermissions: 'Permisos de sitio',
    storage: 'Almacenamiento',
  },
};

export const FINDINGS = {
  'cookie-insecure': {
    title: 'Cookies que viajan sin exigir HTTPS',
    description:
      'Hay cookies sin el atributo Secure. El navegador las enviara tambien por conexiones HTTP, donde cualquiera en la misma red puede leerlas o modificarlas.',
    recommendation:
      'Evita iniciar sesion en esos sitios desde redes que no controlas. Si el sitio es tuyo, marca las cookies como Secure y HttpOnly.',
  },
  'cookie-tracker': {
    title: 'Superficie de rastreo persistente',
    description:
      'Cookies de dominios de publicidad y analitica conocidos. Cada una es un identificador que sobrevive entre sitios y entre sesiones.',
    recommendation:
      'Bloquea las cookies de terceros en la configuracion del navegador y borra las de rastreo. Ninguna es necesaria para que un sitio funcione.',
  },
  'cookie-longlived': {
    title: 'Cookies que te reconocen durante mas de un año',
    description:
      'Cookies con fecha de expiracion muy lejana. Sobreviven a reinicios, a cambios de red y a que dejes de usar el sitio.',
    recommendation:
      'Borra las cookies de los sitios que ya no usas. Considera cerrar sesion explicitamente en vez de solo cerrar la pestaña.',
  },
  'mail-session-open': {
    title: 'Sesiones de correo activas en este navegador',
    description:
      'Hay cookies de sesion vivas para uno o mas proveedores de correo. Cualquiera con acceso fisico a este equipo entra al correo sin contraseña.',
    recommendation:
      'Si el equipo se comparte, se presta o viaja contigo, cierra sesion al terminar y activa el bloqueo de pantalla. RootCause no lee tu correo: solo ve que la sesion existe.',
  },
  'mail-session-insecure': {
    title: 'Sesion de correo con cookies inseguras',
    description:
      'Una sesion de correo tiene cookies sin el atributo Secure. El correo es donde llegan los enlaces de recuperacion de contraseña de todo lo demas: comprometerlo compromete el resto.',
    recommendation:
      'Cierra sesion, borra las cookies de ese dominio y vuelve a entrar siempre por HTTPS. Activa la verificacion en dos pasos del proveedor.',
  },
  'extension-risky': {
    title: 'Extensiones con capacidad amplia sobre lo que haces',
    description:
      'Extensiones instaladas que pueden leer todas las paginas, sus cookies o interceptar peticiones. Esto mide capacidad concedida, no comportamiento observado: podrian hacerlo, no significa que lo hagan.',
    recommendation:
      'Revisa una por una y desinstala las que no reconozcas o ya no uses. Una extension comprometida hereda todos los permisos que le diste.',
  },
  'extension-sideloaded': {
    title: 'Extensiones instaladas fuera de la tienda',
    description:
      'Extensiones cargadas en modo desarrollador o instaladas por un programa externo. No pasaron por la revision de la tienda y no se actualizan por ese canal.',
    recommendation:
      'Si no fuiste tu quien la cargo, eliminala. Es el vector clasico para instalar una extension espia sin que el usuario lo note.',
  },
  'download-executable': {
    title: 'Ejecutables descargados desde el navegador',
    description:
      'Archivos que ejecutan codigo al abrirse y que entraron a este equipo por el navegador. No dice que sean maliciosos: dice que estan ahi y de donde vinieron.',
    recommendation:
      'Verifica el origen de cada uno y borra los que ya no necesites. Si no reconoces alguno, analizalo antes de ejecutarlo.',
  },
  'download-insecure-origin': {
    title: 'Descargas por HTTP sin cifrar',
    description:
      'Archivos descargados por conexion no cifrada. Cualquiera en la ruta de red pudo alterarlos en transito sin dejar rastro visible.',
    recommendation:
      'No ejecutes los archivos ejecutables de esta lista. Vuelve a descargarlos desde una URL HTTPS y compara el hash si el proveedor lo publica.',
  },
  'site-permission-dangerous': {
    title: 'Sitios con acceso a camara, microfono o ubicacion',
    description:
      'Permisos de sensor concedidos de forma permanente a paginas web. El sitio puede usarlos cuando esta abierto, sin volver a preguntar.',
    recommendation:
      'Revoca los que ya no uses desde la configuracion de sitios del navegador. Concede estos permisos por sesion, no de forma permanente.',
  },
  'site-permission-notifications': {
    title: 'Sitios autorizados a enviarte notificaciones',
    description:
      'Paginas web que pueden mostrar notificaciones del sistema. Es un canal legitimo, y tambien una via habitual de publicidad y phishing.',
    recommendation:
      'Revoca las que no reconozcas. Una notificacion del sistema parece del sistema operativo, aunque venga de una pagina cualquiera.',
  },
  'storage-heavy-origin': {
    title: 'Origenes que guardan mucho en tu equipo',
    description:
      'Sitios con un volumen de almacenamiento local alto. Puede ser una app web legitima, o datos acumulados de un sitio que ya no usas.',
    recommendation:
      'Borra los datos de los origenes que no reconozcas. Ojo: borrar tambien cierra la sesion en esos sitios.',
  },
  'browser-surface-exposed': {
    title: 'Configuracion del navegador que amplia tu exposicion',
    description:
      'Variables del propio navegador que dejan mas superficie abierta de la necesaria — tipicamente las cookies de terceros permitidas.',
    recommendation:
      'Bloquea las cookies de terceros. Es el ajuste que mas rastreo elimina con menos ruptura de sitios.',
  },
  'surface-unavailable': {
    title: 'Diagnostico parcial: hay superficies que no se pudieron leer',
    description:
      'Una o mas superficies no llegaron en esta captura. Un verde con superficies faltantes es un verde PARCIAL, y este hallazgo existe para que no se confunda con un verde completo.',
    recommendation:
      'Instala o reactiva la extension colectora y vuelve a capturar. Revisa docs/LIMITACIONES.md para saber que puede y que no puede observar un navegador.',
  },
};

/** Devuelve el texto de un hallazgo, con degradacion segura si el id es nuevo. */
export function findingText(id) {
  return FINDINGS[id] ?? { title: id, description: '', recommendation: '' };
}
