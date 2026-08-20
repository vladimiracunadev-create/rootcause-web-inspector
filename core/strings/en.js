// ─────────────────────────────────────────────────────────────────────────────
// English strings — RootCause Web Inspector
//
// Finding ids are language-neutral; this table only translates them.
// Changing text here NEVER changes a forensic export.
// ─────────────────────────────────────────────────────────────────────────────

export const LOCALE = 'en';

export const UI = {
  appName: 'RootCause Web Inspector',
  tagline: 'Diagnosis first. Intervention later.',
  verdict: {
    normal: 'Normal',
    warning: 'Warning',
    critical: 'Critical',
  },
  severity: {
    info: 'Info',
    warning: 'Warning',
    critical: 'Critical',
  },
  surfaces: {
    browser: 'Browser',
    cookies: 'Cookies',
    mailSessions: 'Mail',
    extensions: 'Extensions',
    downloads: 'Downloads',
    sitePermissions: 'Site permissions',
    storage: 'Storage',
    pageThreats: 'Suspicious pages',
  },
};

/**
 * Browser Guard strings that are NOT findings: signal names, family names and
 * the warning shown outside the attacking page.
 */
export const PAGE_GUARD = {
  title: 'Possible fake browser window',
  lookalikeTitle: 'Domain that looks like a known provider',
  heuristicNotice:
    'Heuristic detection: RootCause compares the page structure against known fake-window patterns. It can be wrong in both directions.',
  actualHost: 'Real domain of the tab',
  claimedHost: 'Domain the window claims to show',
  recommendation:
    'Do not type your password, one-time code or payment details into this window. If you need that service, open it yourself in a new tab and type the address by hand.',
  levels: {
    none: 'No warning',
    warning: 'Warning',
    critical: 'Critical',
  },
  confidence: {
    low: 'Low',
    medium: 'Medium',
    high: 'High',
  },
  families: {
    'chrome-mimicry': 'Mimics a browser window',
    'identity-mismatch': 'Claims to be another domain',
    'credential-capture': 'Asks for a credential',
    'deceptive-hostname': 'The real domain is deceptive',
    'window-correlation': 'Window correlation (weak signal)',
  },
  signals: {
    'fake-address-bar': 'Address bar drawn inside the page',
    'claimed-host-mismatch': 'The displayed domain is not the real one',
    'sensitive-field-in-overlay': 'Password, OTP or payment inside that window',
    'window-chrome-controls': 'Buttons mimicking close / minimise / maximise',
    'centered-high-zindex-overlay': 'Centred floating window above everything',
    'no-native-popup-observed': 'No real browser window was observed',
    'punycode-lookalike': 'Punycode or homograph of a protected domain',
    'typosquat-lookalike': 'Typographically close to a protected domain',
  },
};

export const FINDINGS = {
  'cookie-insecure': {
    title: 'Cookies that travel without requiring HTTPS',
    description:
      'Cookies without the Secure attribute. The browser will also send them over plain HTTP, where anyone on the same network can read or tamper with them.',
    recommendation:
      'Avoid signing in to those sites from networks you do not control. If the site is yours, mark the cookies Secure and HttpOnly.',
  },
  'cookie-tracker': {
    title: 'Persistent tracking surface',
    description:
      'Cookies from known advertising and analytics domains. Each one is an identifier that survives across sites and across sessions.',
    recommendation:
      'Block third-party cookies in your browser settings and clear the tracking ones. None of them is required for a site to work.',
  },
  'cookie-longlived': {
    title: 'Cookies that recognise you for over a year',
    description:
      'Cookies with a very distant expiry date. They survive restarts, network changes and you no longer using the site.',
    recommendation:
      'Clear cookies for sites you no longer use. Consider signing out explicitly instead of just closing the tab.',
  },
  'mail-session-open': {
    title: 'Active mail sessions in this browser',
    description:
      'Live session cookies for one or more mail providers. Anyone with physical access to this machine gets into the mailbox with no password.',
    recommendation:
      'If the machine is shared, lent or travels with you, sign out when done and enable screen lock. RootCause does not read your mail: it only sees that the session exists.',
  },
  'mail-session-insecure': {
    title: 'Mail session with insecure cookies',
    description:
      'A mail session has cookies without the Secure attribute. Mail is where every other service sends its password-reset links: compromising it compromises the rest.',
    recommendation:
      'Sign out, clear that domain’s cookies and always sign back in over HTTPS. Enable the provider’s two-step verification.',
  },
  'extension-risky': {
    title: 'Extensions with broad capability over what you do',
    description:
      'Installed extensions that can read every page, its cookies, or intercept requests. This measures granted capability, not observed behaviour: they could, which is not the same as they do.',
    recommendation:
      'Review them one by one and remove any you do not recognise or no longer use. A compromised extension inherits every permission you granted it.',
  },
  'extension-sideloaded': {
    title: 'Extensions installed outside the store',
    description:
      'Extensions loaded in developer mode or installed by an external program. They never passed store review and do not update through that channel.',
    recommendation:
      'If you did not load it yourself, remove it. This is the classic vector for installing a spying extension unnoticed.',
  },
  'download-executable': {
    title: 'Executables downloaded through the browser',
    description:
      'Files that run code when opened and entered this machine through the browser. This does not claim they are malicious: it says they are there and where they came from.',
    recommendation:
      'Verify the origin of each one and delete what you no longer need. If you do not recognise one, scan it before running it.',
  },
  'download-insecure-origin': {
    title: 'Downloads over unencrypted HTTP',
    description:
      'Files downloaded over an unencrypted connection. Anyone on the network path could have altered them in transit without leaving a visible trace.',
    recommendation:
      'Do not run the executables in this list. Re-download them from an HTTPS URL and compare the hash if the vendor publishes one.',
  },
  'site-permission-dangerous': {
    title: 'Sites with camera, microphone or location access',
    description:
      'Sensor permissions granted permanently to web pages. The site can use them while open, without asking again.',
    recommendation:
      'Revoke the ones you no longer use from the browser site settings. Grant these per session, not permanently.',
  },
  'site-permission-notifications': {
    title: 'Sites allowed to send you notifications',
    description:
      'Web pages that can raise system notifications. A legitimate channel — and also a common advertising and phishing route.',
    recommendation:
      'Revoke the ones you do not recognise. A system notification looks like the operating system even when any web page raised it.',
  },
  'storage-heavy-origin': {
    title: 'Origins storing a lot on your machine',
    description:
      'Sites with a high local storage footprint. It may be a legitimate web app, or leftover data from a site you no longer use.',
    recommendation:
      'Clear data for origins you do not recognise. Note: clearing also signs you out of those sites.',
  },
  'browser-surface-exposed': {
    title: 'Browser settings that widen your exposure',
    description:
      'Browser-level variables leaving more surface open than necessary — typically third-party cookies being allowed.',
    recommendation:
      'Block third-party cookies. It is the single setting that removes the most tracking with the least site breakage.',
  },
  'browser-in-browser-suspected': {
    title: 'Possible fake browser window (Browser-in-the-Browser)',
    description:
      'A page drew something that looks like a browser window inside itself — with its own address bar and buttons — claiming a domain different from the tab. That is the Browser-in-the-Browser pattern: the fake bar cannot be dragged outside the page, and the padlock it shows means nothing. This is a heuristic detection based on page structure, not on a list of malicious sites.',
    recommendation:
      'Do not type a password, one-time code or payment details into that window. If you really need to sign in, open a new tab and type the provider address yourself. Check that the REAL address bar — the one at the very top — shows the right domain.',
  },
  'phishing-lookalike-domain': {
    title: 'Domain imitating a known identity provider',
    description:
      'The real domain of the tab resembles one on the local list of protected providers: it uses Punycode, mixes alphabets, reuses someone else brand, or is one character away. It does not claim the site is malicious: it claims the name is built to be confused with another one.',
    recommendation:
      'Read the full address in the browser bar before typing anything. If you expected the provider site, close it and reach it through your bookmark or by typing the address. If the domain is yours or you know it, mark it as trusted in the RootCause popup.',
  },
  'surface-unavailable': {
    title: 'Partial diagnosis: some surfaces could not be read',
    description:
      'One or more surfaces did not arrive in this capture. A green with missing surfaces is a PARTIAL green, and this finding exists so it is never mistaken for a complete one.',
    recommendation:
      'Install or re-enable the collector extension and capture again. See docs/LIMITACIONES.md for what a browser can and cannot observe.',
  },
};

/** Returns a finding’s text, degrading safely when the id is new. */
export function findingText(id) {
  return FINDINGS[id] ?? { title: id, description: '', recommendation: '' };
}
