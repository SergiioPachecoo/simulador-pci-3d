// ============================================================================
// CONECTOR CLOUD GRATUITO GITHUB PAGES + GITHUB API / FIRESTORE (0,00 € SIEMPRE)
// Guarda exclusivamente documentos JSON ligeros (~35 KB con topología, parámetros
// y dictamen; NUNCA sube vídeos ni imágenes) directamente en tu repositorio de
// GitHub (carpeta projects/) o en Firestore Spark, sin tarjeta bancaria.
// ============================================================================

const DEFAULT_FIREBASE_CFG_KEY = 'pci3d_firebase_cfg_v2';

/**
 * Detecta automáticamente "usuario/repositorio" cuando la web corre en GitHub Pages
 * (ej. https://usuario.github.io/simulador-pci-3d/ -> "usuario/simulador-pci-3d")
 */
export function detectCurrentGithubRepo() {
  try {
    const saved = (localStorage.getItem('pci3d_gh_fds_repo') || '').trim();
    if (saved && saved.includes('/')) return saved;
  } catch (_) {}

  try {
    const host = (window.location.hostname || '').toLowerCase();
    if (host.endsWith('.github.io')) {
      const owner = host.replace(/\.github\.io$/, '');
      const parts = (window.location.pathname || '/').split('/').filter(Boolean);
      const repo = parts[0] && !parts[0].endsWith('.html') ? parts[0] : `${owner}.github.io`;
      if (owner && repo) return `${owner}/${repo}`;
    }
  } catch (_) {}
  return 'SergiioPachecoo/simulador-pci-3d';
}

export function getSavedFirebaseConfig() {
  try {
    const raw = localStorage.getItem(DEFAULT_FIREBASE_CFG_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export function saveFirebaseConfig(projectId, apiKey = '') {
  const cfg = { projectId: (projectId || '').trim(), apiKey: (apiKey || '').trim() };
  try {
    localStorage.setItem(DEFAULT_FIREBASE_CFG_KEY, JSON.stringify(cfg));
  } catch (_) {}
  return cfg;
}

/**
 * Construye el enlace web directo para que el cliente abra y vea la simulación en automático
 */
export function buildClientSimulationUrl(project, cloudDocId = null, ghOpts = null) {
  let base = window.location.origin && window.location.origin !== 'null'
    ? `${window.location.origin}${window.location.pathname}`
    : window.location.href.split('?')[0].split('#')[0];

  // Si estamos en local pero ya hay repo GitHub configurado, generar la URL pública real de GitHub Pages
  const ghRepo = (ghOpts?.repo || detectCurrentGithubRepo() || '').trim();
  if ((base.startsWith('file:') || base.includes('localhost') || base.includes('127.0.0.1')) && ghRepo.includes('/')) {
    const [owner, repo] = ghRepo.split('/');
    base = repo.toLowerCase() === `${owner.toLowerCase()}.github.io`
      ? `https://${owner}.github.io/`
      : `https://${owner}.github.io/${repo}/`;
  }

  const params = new URLSearchParams();
  params.set('vista-cliente', '1');
  params.set('autoplay', '1');
  if (ghOpts?.ghDoc) {
    params.set('ghDoc', ghOpts.ghDoc);
    if (ghRepo) params.set('ghRepo', ghRepo);
  } else if (cloudDocId) {
    params.set('cloudId', cloudDocId);
  } else {
    params.set('proyecto', project.id);
  }
  return `${base}?${params.toString()}`;
}

/**
 * Guarda un proyecto JSON ligero (< 90 KB, cero vídeos/fotos) gratis en el propio
 * repositorio de GitHub (projects/<docId>.json) para compartir enlace directo con clientes
 */
export async function saveProjectToGithubZeroCost(project, repo, token) {
  const cleanRepo = (repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, '');
  if (!cleanRepo.includes('/')) {
    throw new Error('Indica tu repositorio de GitHub en formato "usuario/repositorio".');
  }
  const cleanToken = (token || '').trim();
  if (cleanToken.length < 10) {
    throw new Error('Indica tu GitHub Token personal para guardar el proyecto en tu nube gratuita.');
  }

  const slimCopy = JSON.parse(JSON.stringify(project));
  delete slimCopy.importedPlanImages;

  const docId = `${(project.id || 'pci').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24)}_${Date.now().toString(36)}`;
  const jsonStr = JSON.stringify(slimCopy, null, 2);
  const contentB64 = btoa(unescape(encodeURIComponent(jsonStr)));

  const apiUrl = `https://api.github.com/repos/${cleanRepo}/contents/projects/${encodeURIComponent(docId)}.json`;
  const resp = await fetch(apiUrl, {
    method: 'PUT',
    headers: {
      'Accept': 'application/vnd.github+json',
      'Authorization': `Bearer ${cleanToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      message: `Guardar proyecto PCI cliente: ${slimCopy.name || docId}`,
      content: contentB64,
      branch: 'main'
    })
  });

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`GitHub API (${resp.status}): ${txt.slice(0, 150)}`);
  }

  try {
    localStorage.setItem('pci3d_gh_fds_repo', cleanRepo);
    localStorage.setItem('pci3d_gh_fds_pat', cleanToken);
  } catch (_) {}

  return {
    docId,
    repo: cleanRepo,
    shareUrl: buildClientSimulationUrl(project, null, { ghDoc: docId, repo: cleanRepo })
  };
}

/**
 * Carga un proyecto compartido desde GitHub sin requerir login del cliente (?ghDoc=...)
 */
export async function loadProjectFromGithubZeroCost(docId, repo = '') {
  if (!docId) return null;
  const safeId = encodeURIComponent(docId.replace(/[^a-zA-Z0-9_-]/g, ''));
  const cleanRepo = (repo || detectCurrentGithubRepo() || '').trim();

  const urls = [];
  if (cleanRepo.includes('/')) {
    urls.push(`https://raw.githubusercontent.com/${cleanRepo}/main/projects/${safeId}.json?t=${Date.now()}`);
  }
  urls.push(`./projects/${safeId}.json`);

  for (const u of urls) {
    try {
      const resp = await fetch(u, { cache: 'no-store' });
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.network) return data;
      }
    } catch (_) {}
  }
  return null;
}

/**
 * Guarda un proyecto JSON ligero (< 90 KB, sin vídeos ni fotos) en Cloud Firestore (Plan Spark 0,00 €)
 */
export async function saveProjectToFirestoreZeroCost(project, firebaseProjectId) {
  const pid = (firebaseProjectId || '').trim();
  if (!pid) {
    throw new Error('Indica primero el Project ID de tu proyecto gratuito de Firebase (Plan Spark 0 €).');
  }

  const slimCopy = JSON.parse(JSON.stringify(project));
  delete slimCopy.importedPlanImages;

  const docId = `${(project.id || 'pci').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24)}_${Date.now().toString(36)}`;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(pid)}/databases/(default)/documents/proyectos_pci?documentId=${encodeURIComponent(docId)}`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        name: { stringValue: String(slimCopy.name || 'Proyecto PCI') },
        createdAt: { stringValue: new Date().toISOString() },
        payloadJson: { stringValue: JSON.stringify(slimCopy) }
      }
    })
  });

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`Firestore (${resp.status}): ${txt.slice(0, 140)}`);
  }

  return {
    docId,
    shareUrl: buildClientSimulationUrl(project, docId)
  };
}

/**
 * Carga un proyecto compartido desde Cloud Firestore cuando el cliente abre ?cloudId=...
 */
export async function loadProjectFromFirestoreZeroCost(docId, firebaseProjectId) {
  const pid = (firebaseProjectId || '').trim();
  if (!pid || !docId) return null;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(pid)}/databases/(default)/documents/proyectos_pci/${encodeURIComponent(docId)}`;
  const resp = await fetch(url);
  if (!resp.ok) return null;
  const data = await resp.json();
  const raw = data?.fields?.payloadJson?.stringValue;
  return raw ? JSON.parse(raw) : null;
}
