// The language helpers and the small recovery catalog are prepended by i18n:sync.
// Resolve outside the installed-app branch: browser tabs and Electron need the
// same preference when the main application bundle cannot boot.
var cactuscodeStoredLanguage;
try {
  cactuscodeStoredLanguage = localStorage.getItem(UI_LANGUAGE_STORAGE_KEY);
} catch (error) {}
var cactuscodeUiLanguage = selectUiLanguage(
  cactuscodeStoredLanguage,
  navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]
);
document.documentElement.lang = cactuscodeUiLanguage;
function bootT(key) {
  return (BOOT_UI_CATALOGS[cactuscodeUiLanguage] || {})[key] || key;
}

var cactuscodeSurface = null;
if (!/Electron/i.test(navigator.userAgent)) {
  cactuscodeSurface = readSurfaceProbe(navigator, window);
  const cactuscodeViewport = document.querySelector('meta[name="viewport"]');
  if (cactuscodeViewport) {
    cactuscodeViewport.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content'
    );
  }
  const cactuscodeLayoutWidth = Number(window.innerWidth) || Number(document.documentElement.clientWidth) || 0;
  if (usesPhoneLayout(cactuscodeSurface, cactuscodeLayoutWidth)) {
    document.documentElement.dataset.cactuscodeMobileTabs = '';
    if (isIosDevice(cactuscodeSurface)) document.documentElement.dataset.cactuscodeIosWeb = '';
  }
}

// First-paint theme: resolve the stored preference before any CSS evaluates.
// Pin the dark default before reading storage: the document also accepts light,
// so Android can otherwise show light system chrome until the app mounts.
document.documentElement.style.colorScheme = 'dark';
var cactuscodeLight = false;
try {
  const cactuscodeThemePref = localStorage.getItem('cactuscode.desktop-theme-preference');
  cactuscodeLight =
    cactuscodeThemePref === 'white' ||
    (cactuscodeThemePref === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
  // Match App's default: only an explicit System choice follows the OS.
  // Fresh profiles and the retired Gray preference both start dark.
  if (cactuscodeLight) {
    document.documentElement.dataset.cactuscodeTheme = 'light';
    document.documentElement.style.colorScheme = 'light';
  }
} catch (error) {
  /* default dark */
}

var cactuscodeBootSig = '';
try {
  const cactuscodeSigHost = document.getElementById('cactuscode-first-screen');
  const cactuscodeSigLinks =
    cactuscodeSigHost && cactuscodeSigHost.content ? cactuscodeSigHost.content.querySelectorAll('link[rel="modulepreload"]') : [];
  let cactuscodeSigHash = 0;
  for (let cactuscodeSigIndex = 0; cactuscodeSigIndex < cactuscodeSigLinks.length; cactuscodeSigIndex += 1) {
    const cactuscodeSigHref = cactuscodeSigLinks[cactuscodeSigIndex].getAttribute('href') || '';
    for (let cactuscodeSigChar = 0; cactuscodeSigChar < cactuscodeSigHref.length; cactuscodeSigChar += 1) {
      cactuscodeSigHash = (cactuscodeSigHash * 31 + cactuscodeSigHref.charCodeAt(cactuscodeSigChar)) | 0;
    }
  }
  if (cactuscodeSigLinks.length) cactuscodeBootSig = String(cactuscodeSigHash);
} catch (error) {
  /* an unreadable hint list is a build nothing is recorded for */
}
window.cactuscodeBootSig = cactuscodeBootSig;
window.cactuscodeThemeInputs = () => {
  var preference = '';
  var userTheme = '';
  var systemLight = false;
  try {
    preference = localStorage.getItem('cactuscode.desktop-theme-preference') || '';
    userTheme = localStorage.getItem('cactuscode.desktop.user-theme.v1') || '';
    systemLight = Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
  } catch (error) {
    /* unreadable storage resolves like a fresh profile */
  }
  return preference + '|' + (systemLight ? '1' : '0') + '|' + userTheme;
};
var cactuscodeSkinned = false;
var cactuscodeUserThemed = false;
try {
  const cactuscodeBootRaw = localStorage.getItem('cactuscode.desktop.skin-boot.v1');
  const cactuscodeBoot = cactuscodeBootRaw ? JSON.parse(cactuscodeBootRaw) : null;
  const cactuscodeBootSkin = cactuscodeBoot && cactuscodeBoot.skin;
  const cactuscodeBootTheme = cactuscodeBoot && cactuscodeBoot.userTheme;
  let cactuscodeBootPicture = '';
  let cactuscodeBootAttributes = null;
  let cactuscodeBootVars = null;
  let cactuscodeBootImage = null;
  let cactuscodeBootValid =
    Boolean(cactuscodeBoot) &&
    cactuscodeBoot.v === 1 &&
    cactuscodeBoot.sig === cactuscodeBootSig &&
    cactuscodeBoot.inputs === window.cactuscodeThemeInputs() &&
    Boolean(cactuscodeBootSkin || cactuscodeBootTheme);
  if (cactuscodeBootValid && cactuscodeBootSkin) {
    cactuscodeBootAttributes = cactuscodeBootSkin.attributes;
    cactuscodeBootVars = cactuscodeBootSkin.vars;
    cactuscodeBootImage = cactuscodeBootSkin.image;
    cactuscodeBootValid =
      Boolean(cactuscodeBootAttributes) &&
      typeof cactuscodeBootAttributes['data-cactuscode-skin'] === 'string' &&
      Boolean(cactuscodeBootVars) &&
      Object.keys(cactuscodeBootAttributes).every(
        (name) => /^data-cactuscode-skin(-plate|-photo)?$/.test(name) && typeof cactuscodeBootAttributes[name] === 'string'
      ) &&
      Object.keys(cactuscodeBootVars).every(
        (name) => /^--mx-skin-[a-z0-9-]+$/.test(name) && typeof cactuscodeBootVars[name] === 'string'
      );
    if (cactuscodeBootValid && cactuscodeBootImage) {
      if (typeof cactuscodeBootImage.url === 'string') {
        cactuscodeBootValid = /^url\("[^"\\]*"\)$/.test(cactuscodeBootImage.url);
        cactuscodeBootPicture = cactuscodeBootImage.url;
      } else {
        // A custom picture stays under its own key (a data URL too large to copy).
        const cactuscodeBootCustom =
          cactuscodeBootImage.custom === 'cactuscode.desktop.skin-custom-image.v1'
            ? localStorage.getItem(cactuscodeBootImage.custom)
            : null;
        cactuscodeBootValid = Boolean(cactuscodeBootCustom);
        cactuscodeBootPicture = 'url("' + cactuscodeBootCustom + '")';
      }
    }
  }
  if (cactuscodeBootValid && cactuscodeBootTheme) {
    cactuscodeBootValid =
      typeof cactuscodeBootTheme.id === 'string' && typeof cactuscodeBootTheme.css === 'string' && cactuscodeBootTheme.id !== '';
  }
  if (cactuscodeBootValid) {
    const cactuscodeBootRoot = document.documentElement;
    // The appearance the recorded values were computed for (a single-appearance
    // user theme can differ from the stored preference).
    if (cactuscodeBoot.themeId === 'basic' || cactuscodeBoot.themeId === 'light') {
      cactuscodeLight = cactuscodeBoot.themeId === 'light';
      cactuscodeBootRoot.dataset.cactuscodeTheme = cactuscodeBoot.themeId;
      cactuscodeBootRoot.style.colorScheme = cactuscodeLight ? 'light' : 'dark';
    }
    if (cactuscodeBootSkin) {
      for (var cactuscodeBootName in cactuscodeBootAttributes) {
        cactuscodeBootRoot.setAttribute(cactuscodeBootName, cactuscodeBootAttributes[cactuscodeBootName]);
      }
      for (var cactuscodeBootVar in cactuscodeBootVars) {
        cactuscodeBootRoot.style.setProperty(cactuscodeBootVar, cactuscodeBootVars[cactuscodeBootVar]);
      }
      if (cactuscodeBootPicture) {
        cactuscodeBootRoot.style.setProperty('--mx-skin-image', cactuscodeBootPicture);
        // Fetch and decode the picture now, not when the bundle's CSS first asks for it.
        const cactuscodePictureImage = new Image();
        cactuscodePictureImage.src = cactuscodeBootPicture.slice(5, -2);
        if (cactuscodePictureImage.decode) cactuscodePictureImage.decode().catch(() => {});
        window.cactuscodeBootPictureImage = cactuscodePictureImage;
      }
      // The picture needs its plates in the SAME frame: until the app mounts
      // (#root is empty) the frame and veil plates are drawn over it here. The
      // boot cover (19-studio.css) wears the identical wash once it exists.
      const cactuscodeWashSheet = document.createElement('style');
      cactuscodeWashSheet.id = 'cactuscode-boot-skin';
      cactuscodeWashSheet.textContent =
        'html[data-cactuscode-skin] body::after{content:"";position:fixed;z-index:-1;inset:0;pointer-events:none;opacity:0;' +
        'background:linear-gradient(var(--mx-skin-veil),var(--mx-skin-veil)),var(--mx-skin-frame)}' +
        'html[data-cactuscode-skin] body:has(> #root:empty)::after{opacity:1}';
      document.head.appendChild(cactuscodeWashSheet);
      cactuscodeSkinned = true;
    }
    if (cactuscodeBootTheme) {
      cactuscodeBootRoot.dataset.cactuscodeUserTheme = cactuscodeBootTheme.id;
      const cactuscodeThemeSheet = document.createElement('style');
      cactuscodeThemeSheet.id = 'cactuscode-user-theme';
      cactuscodeThemeSheet.textContent = cactuscodeBootTheme.css;
      document.head.appendChild(cactuscodeThemeSheet);
      cactuscodeUserThemed = true;
    }
  }
} catch (error) {
  /* a corrupt record paints nothing here; the bundle paints the skin later */
}

// Desktop-only hints (required desktop bootstrap chunks, chosen locale,
// first-screen stylesheets and critical fonts) stay inert in the template so a
// phone never fetches them ahead of its relay transport; Electron promotes
// them here, overlapping their reads with the entry script and i18n setup.
if (/Electron/i.test(navigator.userAgent)) {
  let cactuscodeCustomUiFont = false;
  try {
    const cactuscodeFontsRaw = localStorage.getItem('cactuscode.desktop.fonts.v1');
    const cactuscodeFonts = cactuscodeFontsRaw ? JSON.parse(cactuscodeFontsRaw) : null;
    cactuscodeCustomUiFont = Boolean(cactuscodeFonts && typeof cactuscodeFonts.ui === 'string' && cactuscodeFonts.ui.trim());
  } catch (error) {
    /* unreadable font settings resolve like the built-in stack */
  }
  const cactuscodeDesktopHintHost = document.getElementById('cactuscode-first-screen');
  const cactuscodeDesktopHints =
    cactuscodeDesktopHintHost && cactuscodeDesktopHintHost.content
      ? cactuscodeDesktopHintHost.content.querySelectorAll('link[data-cactuscode-surface="desktop"]')
      : [];
  for (let cactuscodeDesktopIndex = 0; cactuscodeDesktopIndex < cactuscodeDesktopHints.length; cactuscodeDesktopIndex += 1) {
    const cactuscodeDesktopHint = cactuscodeDesktopHints[cactuscodeDesktopIndex];
    const cactuscodeDesktopLocale = cactuscodeDesktopHint.getAttribute('data-cactuscode-locale');
    if (cactuscodeDesktopLocale && cactuscodeDesktopLocale !== cactuscodeUiLanguage) continue;
    if (cactuscodeCustomUiFont && cactuscodeDesktopHint.getAttribute('data-cactuscode-font-role') === 'ui') continue;
    const cactuscodeDesktopLink = document.importNode(cactuscodeDesktopHint, true);
    const cactuscodeDesktopHref = cactuscodeDesktopHint.getAttribute('href');
    if (cactuscodeDesktopHref) cactuscodeDesktopLink.href = new URL(cactuscodeDesktopHref, document.baseURI).href;
    document.head.appendChild(cactuscodeDesktopLink);
  }
}

var cactuscodeInstalledApp = false;
try {
  cactuscodeInstalledApp =
    cactuscodeSurface !== null &&
    isTouchDevice(cactuscodeSurface) &&
    Boolean(
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true
    );
} catch (error) {
  /* an unreadable display mode is treated as a browser tab */
}
try {
  if (!cactuscodeInstalledApp) cactuscodeInstalledApp = localStorage.getItem('cactuscode.directBrowser') === '1';
} catch (error) {
  /* storage this origin cannot read holds no direct-connect mark */
}
if (cactuscodeInstalledApp) {
  const cactuscodeHintHost = document.getElementById('cactuscode-first-screen');
  const cactuscodeHints = cactuscodeHintHost && cactuscodeHintHost.content ? cactuscodeHintHost.content.querySelectorAll('link') : [];
  // Locale chunks stay inert in the template; only this device's catalog
  // joins the first network fan-out.
  for (let cactuscodeHintIndex = 0; cactuscodeHintIndex < cactuscodeHints.length; cactuscodeHintIndex += 1) {
    const cactuscodeHint = cactuscodeHints[cactuscodeHintIndex];
    const cactuscodeHintLocale = cactuscodeHint.getAttribute('data-cactuscode-locale');
    if (cactuscodeHintLocale && cactuscodeHintLocale !== cactuscodeUiLanguage) continue;
    if (cactuscodeHint.hasAttribute('data-cactuscode-surface')) continue;
    const cactuscodeLink = document.createElement('link');
    cactuscodeLink.rel = cactuscodeHint.getAttribute('rel');
    if (cactuscodeHint.hasAttribute('crossorigin')) cactuscodeLink.crossOrigin = 'anonymous';
    if (cactuscodeHint.hasAttribute('fetchpriority')) {
      cactuscodeLink.setAttribute('fetchpriority', cactuscodeHint.getAttribute('fetchpriority'));
    }
    // The bundle's module-preload helper skips a dependency only when a link's href attribute equals the absolute URL.
    cactuscodeLink.href = new URL(cactuscodeHint.getAttribute('href'), document.baseURI).href;
    document.head.appendChild(cactuscodeLink);
  }
  const cactuscodeGate = document.createElement('style');
  cactuscodeGate.id = 'cactuscode-boot-gate';
  // Colours: --mx-window-band of each theme in desktop/01-tokens.css.
  const cactuscodeGateBand = cactuscodeLight ? '#f7f7f7' : '#181818';
  cactuscodeGate.textContent =
    'html[data-cactuscode-booting]{background:' +
    (cactuscodeSkinned
      ? 'var(--mx-skin-tint,' + cactuscodeGateBand + ')'
      : cactuscodeUserThemed
        ? 'var(--mx-window-band,' + cactuscodeGateBand + ')'
        : cactuscodeGateBand) +
    '}' +
    (cactuscodeSkinned
      ? // The boot wash (above) stays through the gate and fades out with the
        // reveal, in step with #root fading in.
        'html[data-cactuscode-skin] body::after{transition:opacity 160ms ease-out}' +
        'html[data-cactuscode-booting][data-cactuscode-skin] body::after{opacity:1}'
      : '') +
    'html[data-cactuscode-booting] #root{opacity:0}' +
    '#root{transition:opacity 160ms ease-out}';
  document.documentElement.dataset.cactuscodeBooting = '';
  document.head.appendChild(cactuscodeGate);
  let cactuscodeGateTimer = 0;
  window.cactuscodeRevealApp = () => {
    if (cactuscodeGateTimer) {
      clearTimeout(cactuscodeGateTimer);
      cactuscodeGateTimer = 0;
    }
    if (!document.documentElement.hasAttribute('data-cactuscode-booting')) return;
    document.documentElement.removeAttribute('data-cactuscode-booting');
    // Drop the gate once the fade has run: nothing below it needs a permanent
    // transition on #root.
    setTimeout(() => {
      if (cactuscodeGate.parentNode) cactuscodeGate.parentNode.removeChild(cactuscodeGate);
    }, 400);
  };
  // A bundle that never boots must not leave a blank band on screen.
  cactuscodeGateTimer = setTimeout(() => {
    window.cactuscodeRevealApp();
  }, 30000);
}

// Surface bundle failures on remote browsers where devtools may be unavailable.
(() => {
  var errors = [];
  var settled = false;
  var deadlineReached = false;
  var previousFocus = null;
  function clearOverlay() {
    var layer = document.getElementById('cactuscode-boot-error');
    if (layer) {
      const restoreFocus = layer.contains(document.activeElement);
      layer.remove();
      if (restoreFocus && previousFocus && previousFocus.isConnected) previousFocus.focus();
    }
  }
  function hasStarted() {
    var root = document.getElementById('root');
    return Boolean(root && root.childElementCount > 0);
  }
  // Only the start-up dialog shows these: once the app has started, none is kept.
  function keep(text) {
    if (settled) return false;
    errors.push(text);
    return true;
  }
  var observer = new MutationObserver(() => {
    if (hasStarted()) {
      settled = true;
      clearOverlay();
      observer.disconnect();
    } else if (document.getElementById('cactuscode-remote-pairing')) {
      clearOverlay();
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  function overlay() {
    if (!deadlineReached || !document.body || settled || hasStarted()) return;
    if (document.getElementById('cactuscode-remote-pairing')) {
      clearOverlay();
      return;
    }
    // The boot gate hides #root, so a failure message must not sit behind a
    // reveal that will never arrive.
    if (window.cactuscodeRevealApp) window.cactuscodeRevealApp();
    var div = document.getElementById('cactuscode-boot-error');
    if (!div) {
      div = document.createElement('div');
      div.id = 'cactuscode-boot-error';
      div.style.cssText =
        'position:fixed;inset:0;z-index:99999;padding:24px;overflow:auto;' +
        'display:grid;place-items:center;background:rgba(0,0,0,.45);' +
        'color:#e9e9e9;font:400 14px/22px system-ui,sans-serif;';
      const card = document.createElement('div');
      card.setAttribute('role', 'alertdialog');
      card.setAttribute('aria-modal', 'true');
      card.setAttribute('aria-labelledby', 'cactuscode-boot-title');
      card.setAttribute('aria-describedby', 'cactuscode-boot-description');
      card.style.cssText =
        'box-sizing:border-box;width:100%;max-width:400px;' +
        'padding:24px;border:1px solid #444;border-radius:16px;background:#202024;';
      const title = document.createElement('h2');
      title.id = 'cactuscode-boot-title';
      title.style.cssText = 'margin:0 0 12px;font-size:18px;';
      title.textContent = bootT('Connection is taking longer than expected');
      const description = document.createElement('p');
      description.id = 'cactuscode-boot-description';
      description.textContent = bootT('The app could not start within 30 seconds. You can keep waiting or try again.');
      const details = document.createElement('details');
      details.hidden = true;
      const summary = document.createElement('summary');
      summary.textContent = bootT('Error details');
      const errorText = document.createElement('pre');
      errorText.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto;';
      details.appendChild(summary);
      details.appendChild(errorText);
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = bootT('Try again');
      retry.style.cssText =
        'width:100%;margin-top:16px;padding:12px;border:0;border-radius:8px;' +
        'background:#e9e9e9;color:#171719;font:inherit;cursor:pointer;';
      retry.addEventListener('click', () => {
        window.location.reload();
      });
      card.appendChild(title);
      card.appendChild(description);
      card.appendChild(details);
      card.appendChild(retry);
      // Keep keyboard focus inside the modal while recovery remains pending.
      card.addEventListener('keydown', (event) => {
        if (event.key !== 'Tab') return;
        if (details.hidden) {
          event.preventDefault();
          retry.focus();
        } else if (event.shiftKey && document.activeElement === summary) {
          event.preventDefault();
          retry.focus();
        } else if (!event.shiftKey && document.activeElement === retry) {
          event.preventDefault();
          summary.focus();
        }
      });
      div.appendChild(card);
      previousFocus = document.activeElement;
      document.body.appendChild(div);
      retry.focus();
    }
    var detailPanel = div.querySelector('details');
    detailPanel.hidden = errors.length === 0;
    div.querySelector('pre').textContent = errors.join('\n\n');
  }
  window.addEventListener(
    'error',
    (event) => {
      var target = event.target;
      if (target && target !== window && target.tagName !== 'SCRIPT' && target.tagName !== 'LINK') return;
      if (target && target !== window && (target.src || target.href)) {
        const kept = keep('failed to load: ' + (target.src || target.href));
        // Safari keeps sessionStorage for weeks, so the recovery record is keyed by the failed URL, not the tab.
        try {
          const failedUrl = String(target.src || target.href);
          if (sessionStorage.getItem('cactuscode.shell-recovered') !== failedUrl && window.caches) {
            sessionStorage.setItem('cactuscode.shell-recovered', failedUrl);
            caches.delete('cactuscode-shell-v1').then(() => {
              location.reload();
            });
            return;
          }
        } catch (recoveryError) {
          /* fall through to the overlay */
        }
        if (!kept) return;
      } else if (
        !keep(
          String(event.message || event.type) + ' @ ' + String(event.filename || '') + ':' + String(event.lineno || 0)
        )
      ) {
        return;
      }
      setTimeout(overlay, 400);
    },
    true
  );
  window.addEventListener('unhandledrejection', (event) => {
    var reason = event.reason;
    if (!keep('unhandledrejection: ' + String((reason && (reason.stack || reason.message)) || reason))) return;
    setTimeout(overlay, 400);
  });
  setTimeout(() => {
    deadlineReached = true;
    overlay();
  }, 30000);
})();
