// ============================================================================
// BIBLIOTECA PERSISTENTE DE PROYECTOS + VERSIONADO PAREJO AUTOMÁTICO (v.1, v.2...)
// - Guarda todos los proyectos en IndexedDB local (instantáneo, nunca se pierden al
//   cerrar el navegador) + sincronización con GitHub Cloud (projects/index_manifest.json
//   y projects/<id>.json) para que aparezcan siempre en cualquier ordenador.
// - Si subes desde CYPE o modificas un proyecto ya existente (ej. Nave 12), detecta
//   automáticamente que pertenece a la misma familia, NO sobrescribe v.1 y crea
//   "Nave 12 [v.2]", manteniéndolos parejos y permitiendo compararlos lado a lado.
// ============================================================================

import { detectCurrentGithubRepo } from './firebase-zero-cost.js';
import { solveHydraulicNetwork } from './hydraulic-engine.js';
import { auditProjectCompliance } from './normativa/auditor-pci-engine.js';

const IDB_NAME = 'pci3d_projects_db_v2';
const IDB_STORE = 'projects';

function openProjectsIDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectToLocalIDB(project) {
  try {
    const db = await openProjectsIDB();
    if (!db) return false;
    const copy = JSON.parse(JSON.stringify(project));
    await new Promise((res, rej) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(copy);
      tx.oncomplete = () => res(true);
      tx.onerror = () => rej(tx.error);
    });
    return true;
  } catch (e) {
    console.warn('IDB save warning:', e);
    return false;
  }
}

export async function deleteProjectFromLocalIDB(projectId) {
  try {
    const db = await openProjectsIDB();
    if (!db) return false;
    await new Promise((res, rej) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(projectId);
      tx.oncomplete = () => res(true);
      tx.onerror = () => rej(tx.error);
    });
    return true;
  } catch (_) {
    return false;
  }
}

export async function loadAllProjectsFromLocalIDB() {
  try {
    const db = await openProjectsIDB();
    if (!db) return [];
    return await new Promise((res, rej) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => rej(req.error);
    });
  } catch (_) {
    return [];
  }
}

/**
 * Normaliza un título quitando sufijos de versión ("[v.2]", "v2", "BIM 3D —", fechas, etc.)
 */
export function cleanBaseProjectTitle(rawName = '') {
  return String(rawName || '')
    .replace(/^BIM\s*3D\s*[—\-:]\s*/i, '')
    .replace(/^CYPE\s*PDF\s*[—\-:]\s*/i, '')
    .replace(/\s*\[?\bv\.?\s*\d+(\.\d+)?[^\]]*\]?\s*$/i, '')
    .replace(/\s*\(\s*v\.?\s*\d+[^)]*\)\s*$/i, '')
    .trim();
}

function tokenizeSignature(str = '') {
  return cleanBaseProjectTitle(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !['de', 'la', 'el', 'en', 'los', 'las', 'del', 'con', 'por', 'para', 'pci', 'cype', 'bim', 'anexo', 'calculo', 'calculos', 'informe', 'proyecto'].includes(w));
}

/**
 * Asegura metadatos de familia y versión en los proyectos base precargados
 */
export function ensureProjectVersionMetadata(proj, idx = 0) {
  if (!proj.familyId) {
    if (proj.id === 'nave_12' || /nave\s*12|zona\s*12/i.test(proj.name || '')) {
      proj.familyId = 'fam_nave_12';
      proj.familyTitle = 'Nave 12 — Almacén Estanterías ST4 y Bajo Altillo';
    } else if (proj.id === 'parking_camiones' || /camiones\s*cisterna|isla.*apq/i.test(proj.name || '')) {
      proj.familyId = 'fam_parking_camiones';
      proj.familyTitle = 'Parking / Isla de Descarga de Camiones Cisterna APQ-1';
    } else if (proj.id === 'planta_4_oficinas' || proj.id === 'planta_4_oficinas_malla' || /planta\s*4|planta\s*quarta|sala\s*oficina/i.test(proj.name || '')) {
      proj.familyId = 'fam_planta_4_oficinas';
      proj.familyTitle = 'Planta 4 — Sala de Oficinas y Reuniones';
    } else {
      const slug = tokenizeSignature(proj.name || `proj_${idx}`).slice(0, 4).join('_') || `proj_${idx}`;
      proj.familyId = `fam_${slug}`;
      proj.familyTitle = cleanBaseProjectTitle(proj.name || 'Proyecto PCI');
    }
  }
  if (!proj.versionNumber || !isFinite(proj.versionNumber)) {
    const m = String(proj.name || '').match(/\bv\.?\s*(\d+)\b/i);
    proj.versionNumber = m ? parseInt(m[1], 10) : 1;
  }
  if (!proj.createdAtIso) {
    proj.createdAtIso = '2026-11-28T10:00:00.000Z';
  }
  return proj;
}

/**
 * Detecta si un proyecto recién importado (ej. actualización en CYPE de Nave 12)
 * corresponde a la misma obra/instalación que alguno de los proyectos existentes.
 */
export function detectMatchingProjectFamily(incomingProj, existingProjects = [], forcedFamilyId = '') {
  if (forcedFamilyId) {
    const famMembers = existingProjects.filter(p => p.familyId === forcedFamilyId);
    if (famMembers.length > 0) {
      const maxVer = Math.max(...famMembers.map(p => Number(p.versionNumber) || 1));
      return {
        matched: true,
        familyId: forcedFamilyId,
        familyTitle: famMembers[0].familyTitle || cleanBaseProjectTitle(famMembers[0].name),
        nextVersion: maxVer + 1,
        referenceProject: famMembers[famMembers.length - 1]
      };
    }
  }

  const hay = `${incomingProj.name || ''} ${incomingProj.client || ''} ${incomingProj.location || ''} ${incomingProj.memoriaSummary?.docTitle || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Reglas directas de alta precisión para obras conocidas + similitud léxica y geométrica
  let bestFamId = null;
  let bestScore = 0;

  const families = new Map();
  for (const p of existingProjects) {
    ensureProjectVersionMetadata(p);
    if (!families.has(p.familyId)) families.set(p.familyId, []);
    families.get(p.familyId).push(p);
  }

  const incTokens = new Set(tokenizeSignature(`${incomingProj.name || ''} ${incomingProj.memoriaSummary?.docTitle || ''}`));
  const incDim = incomingProj.dimensions || {};

  for (const [famId, members] of families.entries()) {
    const ref = members[0];
    let score = 0;

    // Coincidencia explícita Nave 12 / Zona 12
    if (famId === 'fam_nave_12' && (/nave\s*12|zona\s*12|materias\s*primas/.test(hay))) {
      score += 0.85;
    }
    // Coincidencia explícita Camiones Cisterna
    if (famId === 'fam_parking_camiones' && (/camiones|cisterna|cargadero|trasiego/.test(hay))) {
      score += 0.85;
    }
    // Coincidencia explícita Planta 4 Sala de Oficinas
    if (famId === 'fam_planta_4_oficinas' && (/planta\s*4|planta\s*quarta|sala\s*oficina/.test(hay))) {
      score += 0.85;
    }

    const refTokens = tokenizeSignature(`${ref.familyTitle || ref.name} ${ref.client || ''}`);
    if (refTokens.length > 0 && incTokens.size > 0) {
      let common = 0;
      for (const t of refTokens) {
        if (incTokens.has(t)) common++;
      }
      const overlap = common / Math.max(1, Math.min(refTokens.length, incTokens.size));
      score += overlap * 0.65;
    }

    // Similitud geométrica de planta (mismo edificio recalculado en CYPE con otros diámetros/rociadores)
    if (ref.dimensions && incDim.lengthX && incDim.widthY) {
      const dx = Math.abs(ref.dimensions.lengthX - incDim.lengthX) / Math.max(1, ref.dimensions.lengthX);
      const dy = Math.abs(ref.dimensions.widthY - incDim.widthY) / Math.max(1, ref.dimensions.widthY);
      if (dx <= 0.08 && dy <= 0.08 && ref.systemType === incomingProj.systemType) {
        score += 0.35;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestFamId = famId;
    }
  }

  if (bestFamId && bestScore >= 0.55) {
    const members = families.get(bestFamId);
    const maxVer = Math.max(...members.map(p => Number(p.versionNumber) || 1));
    const ref = members.reduce((a, b) => ((a.versionNumber || 1) >= (b.versionNumber || 1) ? a : b), members[0]);
    return {
      matched: true,
      familyId: bestFamId,
      familyTitle: ref.familyTitle || cleanBaseProjectTitle(ref.name),
      nextVersion: maxVer + 1,
      referenceProject: ref
    };
  }

  const baseTitle = cleanBaseProjectTitle(incomingProj.name || 'Nuevo Proyecto PCI');
  const slug = tokenizeSignature(baseTitle).slice(0, 5).join('_') || ('obra_' + Date.now().toString(36));
  return {
    matched: false,
    familyId: `fam_${slug}_${Date.now().toString(36).slice(-4)}`,
    familyTitle: baseTitle,
    nextVersion: 1,
    referenceProject: null
  };
}

/**
 * Registra un proyecto nuevo o actualizado SIN sobrescribir jamás la versión previa:
 * Si coincide con un proyecto existente (ej. Nave 12), lo guarda como v.2 / v.3 parejo
 * heredando su plantilla 3D (si aplica) pero usando la nueva red hidráulica de CYPE.
 */
export async function registerVersionedProjectInApp(app, incomingProj, opts = {}) {
  const match = detectMatchingProjectFamily(incomingProj, app.projects, opts.forcedFamilyId || '');
  const ver = match.nextVersion;
  const nowIso = new Date().toISOString();

  incomingProj.familyId = match.familyId;
  incomingProj.familyTitle = match.familyTitle;
  incomingProj.versionNumber = ver;
  incomingProj.versionNote = opts.versionNote || (ver > 1 ? 'Diseño actualizado' : 'Diseño base');
  incomingProj.createdAtIso = nowIso;
  incomingProj.isUserSaved = true;

  // Si es una nueva versión de Nave 12 o Camiones importada de CYPE, conservar la arquitectura 3D rica!
  if (match.matched && match.referenceProject) {
    const ref = match.referenceProject;
    if (!incomingProj.sceneTemplate || incomingProj.sceneTemplate === 'auto_warehouse') {
      if (ref.sceneTemplate === 'nave12' || ref.sceneTemplate === 'camiones' || ref.sceneTemplate === 'oficinas_pl4') {
        incomingProj.sceneTemplate = ref.sceneTemplate;
      }
    }
    if (!incomingProj.bies && ref.bies) {
      incomingProj.bies = JSON.parse(JSON.stringify(ref.bies));
    }
    if (!incomingProj.hydrants && ref.hydrants) {
      incomingProj.hydrants = JSON.parse(JSON.stringify(ref.hydrants));
    }
    if (!incomingProj.cadVectorPlan && ref.cadVectorPlan) {
      incomingProj.cadVectorPlan = ref.cadVectorPlan;
    }
  }

  // ID único inmutable por versión para no pisar jamás v.1
  const cleanFamSlug = match.familyId.replace(/[^a-zA-Z0-9_-]/g, '_');
  incomingProj.id = `${cleanFamSlug}_v${ver}_${Date.now().toString(36).slice(-4)}`;

  const suffix = `[v.${ver}${opts.versionNote ? ' · ' + opts.versionNote : ''}]`;
  incomingProj.name = `${match.familyTitle} ${suffix}`;

  // Insertar justo después de la última versión de su misma familia para tenerlos parejos!
  let insertIdx = app.projects.length;
  for (let i = app.projects.length - 1; i >= 0; i--) {
    if (app.projects[i].familyId === match.familyId) {
      insertIdx = i + 1;
      break;
    }
  }
  app.projects.splice(insertIdx, 0, incomingProj);

  // Guardar inmediatamente en IndexedDB local del navegador
  await saveProjectToLocalIDB(incomingProj);

  // Si el usuario ya configuró su GitHub Token en el navegador, sincronizar también en la nube gratis!
  let cloudSynced = false;
  try {
    const tok = (localStorage.getItem('pci3d_gh_fds_pat') || '').trim();
    const repo = detectCurrentGithubRepo();
    /* Privacidad: los proyectos reales se guardan solo en IndexedDB local del navegador y nunca se suben automáticamente al repo público */
  } catch (e) {
    console.warn('Auto-sync GitHub opcional pendiente:', e.message);
  }

  rebuildGroupedProjectSelectorDOM(app, insertIdx);
  app.selectProject(insertIdx);

  return {
    project: incomingProj,
    matchedExistingFamily: match.matched,
    versionNumber: ver,
    familyTitle: match.familyTitle,
    cloudSynced
  };
}

/**
 * Reconstruye el <select id="projectSelect"> agrupando por Familia de Proyecto (<optgroup>)
 * para que v.1, v.2, v.3 aparezcan siempre parejos y ordenados.
 */
export function rebuildGroupedProjectSelectorDOM(app, selectedIndex = null) {
  const projSel = document.getElementById('projectSelect');
  if (!projSel) return;

  const activeIdx = selectedIndex !== null ? selectedIndex : Math.max(0, app.projects.indexOf(app.activeProject));
  projSel.innerHTML = '';

  const famOrder = [];
  const famMap = new Map();

  app.projects.forEach((p, idx) => {
    ensureProjectVersionMetadata(p, idx);
    if (!famMap.has(p.familyId)) {
      famMap.set(p.familyId, []);
      famOrder.push(p.familyId);
    }
    famMap.get(p.familyId).push({ proj: p, idx });
  });

  for (const famId of famOrder) {
    const items = famMap.get(famId);
    if (items.length > 1) {
      const grp = document.createElement('optgroup');
      grp.label = `📁 ${items[0].proj.familyTitle} (${items.length} versiones parejas)`;
      for (const { proj, idx } of items) {
        const opt = document.createElement('option');
        opt.value = String(idx);
        const vTag = `v.${proj.versionNumber || 1}`;
        opt.textContent = `   ↳ ${vTag} — ${proj.name}`;
        grp.appendChild(opt);
      }
      projSel.appendChild(grp);
    } else {
      const { proj, idx } = items[0];
      const opt = document.createElement('option');
      opt.value = String(idx);
      const hasV = /\bv\.\d+/i.test(proj.name);
      opt.textContent = hasV ? proj.name : `${proj.name} [v.${proj.versionNumber || 1}]`;
      projSel.appendChild(opt);
    }
  }

  projSel.value = String(Math.min(activeIdx, app.projects.length - 1));
  updatePairedVersionsBadgeUI(app);
}

/**
 * Actualiza el botón de salto rápido y comparación entre versiones parejas (v.1 <-> v.2)
 */
export function updatePairedVersionsBadgeUI(app) {
  const btnVer = document.getElementById('btnPairedVersions');
  if (!btnVer || !app.activeProject) return;

  ensureProjectVersionMetadata(app.activeProject);
  const siblings = app.projects.filter(p => p.familyId === app.activeProject.familyId);
  if (siblings.length > 1) {
    btnVer.style.display = 'inline-flex';
    btnVer.textContent = `🔀 v.${app.activeProject.versionNumber} (${siblings.length} vers.)`;
    btnVer.classList.add('has-siblings');
  } else {
    btnVer.style.display = 'inline-flex';
    btnVer.textContent = `🗂 Proyectos (${app.projects.length})`;
    btnVer.classList.remove('has-siblings');
  }
}

/**
 * Sincroniza un proyecto y el índice maestro (projects/index_manifest.json) en GitHub a 0 €
 */
export async function syncProjectToGithubLibrary(project, allProjects, repo, token) {
  const cleanRepo = (repo || detectCurrentGithubRepo() || '').trim();
  const cleanToken = (token || '').trim();
  if (!cleanRepo.includes('/') || cleanToken.length < 10) {
    throw new Error('Configura tu repositorio (usuario/repo) y tu GitHub Token para sincronizar en la nube.');
  }

  const headers = {
    'Accept': 'application/vnd.github+json',
    'Authorization': `Bearer ${cleanToken}`,
    'Content-Type': 'application/json'
  };

  // 1. Subir archivo ligero JSON del proyecto (sin imágenes pesadas rasterizadas, conservando vector CAD ligero)
  const slim = JSON.parse(JSON.stringify(project));
  delete slim.importedPlanImages;
  delete slim.cadFloorDataUrl;

  const projPath = `projects/${encodeURIComponent(slim.id)}.json`;
  let existingSha = null;
  try {
    const chk = await fetch(`https://api.github.com/repos/${cleanRepo}/contents/${projPath}`, { headers });
    if (chk.ok) {
      const j = await chk.json();
      existingSha = j.sha;
    }
  } catch (_) {}

  const putBody = {
    message: ` Biblioteca PCI: ${slim.name}`,
    content: btoa(unescape(encodeURIComponent(JSON.stringify(slim, null, 2)))),
    branch: 'main'
  };
  if (existingSha) putBody.sha = existingSha;

  const putResp = await fetch(`https://api.github.com/repos/${cleanRepo}/contents/${projPath}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(putBody)
  });
  if (!putResp.ok) {
    const t = await putResp.text();
    throw new Error(`GitHub (${putResp.status}): ${t.slice(0, 120)}`);
  }

  // 2. Actualizar projects/index_manifest.json con todos los proyectos guardados por el usuario
  await updateGithubManifestList(allProjects, cleanRepo, headers);

  try {
    localStorage.setItem('pci3d_gh_fds_repo', cleanRepo);
    localStorage.setItem('pci3d_gh_fds_pat', cleanToken);
  } catch (_) {}

  return true;
}

async function updateGithubManifestList(allProjects, cleanRepo, headers) {
  const customList = allProjects
    .filter(p => p.isUserSaved || (p.id !== 'nave_12' && p.id !== 'parking_camiones'))
    .map(p => ({
      id: p.id,
      name: p.name,
      familyId: p.familyId,
      familyTitle: p.familyTitle,
      versionNumber: p.versionNumber || 1,
      versionNote: p.versionNote || '',
      systemType: p.systemType,
      createdAtIso: p.createdAtIso || new Date().toISOString()
    }));

  const manifestPath = 'projects/index_manifest.json';
  let manSha = null;
  try {
    const chk = await fetch(`https://api.github.com/repos/${cleanRepo}/contents/${manifestPath}`, { headers });
    if (chk.ok) {
      const j = await chk.json();
      manSha = j.sha;
    }
  } catch (_) {}

  const body = {
    message: `Actualizar indice de proyectos PCI (${customList.length} proyectos)`,
    content: btoa(unescape(encodeURIComponent(JSON.stringify({ updatedAt: new Date().toISOString(), projects: customList }, null, 2)))),
    branch: 'main'
  };
  if (manSha) body.sha = manSha;

  await fetch(`https://api.github.com/repos/${cleanRepo}/contents/${manifestPath}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(body)
  });
}

function sanitizeLoadedProjectSchema(proj) {
  if (!proj || typeof proj !== 'object') return null;
  if (!proj.network || !Array.isArray(proj.network.nodes) || !Array.isArray(proj.network.pipes) || proj.network.nodes.length === 0) {
    return null;
  }
  if (!proj.dimensions) proj.dimensions = { lengthX: 40, widthY: 20, eaveZ: 8, ridgeZ: 9.2 };
  if (!proj.pumpDefault) {
    proj.pumpDefault = { modelName: 'Grupo PCI UNE 23500', shutoffBar: 8.5, ratedFlowLpm: 2400, ratedPressureBar: 6.0, tankVolumeM3: 300 };
  }
  if (!Array.isArray(proj.fireZones) || proj.fireZones.length === 0) {
    const em = proj.network.nodes.find(n => n.isEmitter) || proj.network.nodes[0];
    proj.fireZones = [{ id: 'fz_auto', name: 'Foco Principal', x: em?.x || 5, y: em?.y || 5, z: 0, sector: 'main', alphaKwS2: 0.085 }];
  }
  if (Array.isArray(proj.detectors)) {
    for (const d of proj.detectors) {
      if (!Number.isFinite(d.tempC)) d.tempC = 20;
      if (!Number.isFinite(d.tripTempC)) d.tripTempC = Number.isFinite(d.tempTripC) ? d.tempTripC : 78;
      if (typeof d.tripped !== 'boolean') d.tripped = false;
    }
  }
  return proj;
}

async function fetchJsonWithTimeout(url, timeoutMs = 2500) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const tid = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const resp = await fetch(url, { cache: 'no-store', signal: ctrl?.signal });
    if (!resp.ok) return null;
    return await resp.json();
  } catch (_) {
    return null;
  } finally {
    if (tid) clearTimeout(tid);
  }
}

/**
 * Al abrir la web en cualquier ordenador, restaura automáticamente todos los proyectos
 * guardados tanto en GitHub Cloud (projects/index_manifest.json) como en IndexedDB local.
 */
export async function hydrateSavedProjectsOnBoot(app) {
  app.projects.forEach((p, i) => ensureProjectVersionMetadata(p, i));

  const seenIds = new Set(app.projects.map(p => p.id));
  const toInsert = [];

  // 1. Cargar primero desde IndexedDB local (instantáneo y seguro)
  const localProjs = await loadAllProjectsFromLocalIDB();
  for (const rawProj of localProjs) {
    const lp = sanitizeLoadedProjectSchema(rawProj);
    if (lp && lp.id && !seenIds.has(lp.id)) {
      seenIds.add(lp.id);
      toInsert.push(lp);
    }
  }

  // 2. Cargar desde el manifiesto local/GitHub Pages con timeout estricto de 2.5 s (nunca bloquea el arranque!)
  const proto = (window.location.protocol || '').toLowerCase();
  const repo = detectCurrentGithubRepo();
  const isHttp = proto === 'http:' || proto === 'https:';
  if (isHttp) {
    try {
      let man = await fetchJsonWithTimeout(`./projects/index_manifest.json?t=${Date.now()}`, 2200);
      let baseProjectsPrefix = './projects/';
      if (!man && repo && repo.includes('/') && !window.location.hostname.endsWith('.github.io')) {
        man = await fetchJsonWithTimeout(`https://raw.githubusercontent.com/${repo}/main/projects/index_manifest.json?t=${Date.now()}`, 2200);
        baseProjectsPrefix = `https://raw.githubusercontent.com/${repo}/main/projects/`;
      }
      for (const item of (man?.projects || [])) {
        if (item.id && !seenIds.has(item.id)) {
          const fullProj = sanitizeLoadedProjectSchema(
            await fetchJsonWithTimeout(`${baseProjectsPrefix}${encodeURIComponent(item.id)}.json?t=${Date.now()}`, 2500)
          );
          if (fullProj) {
            seenIds.add(fullProj.id);
            toInsert.push(fullProj);
            await saveProjectToLocalIDB(fullProj);
          }
        }
      }
    } catch (_) {}
  }

  // Insertar ordenados junto a sus familias parejas
  toInsert.sort((a, b) => (a.versionNumber || 1) - (b.versionNumber || 1));
  for (const proj of toInsert) {
    ensureProjectVersionMetadata(proj);
    let insertIdx = app.projects.length;
    for (let i = app.projects.length - 1; i >= 0; i--) {
      if (app.projects[i].familyId === proj.familyId) {
        insertIdx = i + 1;
        break;
      }
    }
    app.projects.splice(insertIdx, 0, proj);
  }

  rebuildGroupedProjectSelectorDOM(app);
}

/**
 * Calcula un resumen comparativo exacto entre dos versiones parejas (ej. Nave 12 v.1 vs Nave 12 v.2)
 */
export function comparePairedProjectVersions(projA, projB) {
  const evalSnap = (proj) => {
    const emitters = (proj.network?.nodes || []).filter(n => n.isEmitter);
    const benchIds = proj.cypeBenchmarks?.[0]?.openIds || emitters.slice(0, Math.min(20, emitters.length)).map(e => e.id);
    const openSet = new Set(benchIds.map(String));
    const hyd = solveHydraulicNetwork(proj.network, openSet, {
      pumpCfg: {
        ratedFlowLpm: proj.pumpDefault?.ratedFlowLpm || 3000,
        ratedPressureBar: proj.pumpDefault?.ratedPressureBar || 6.0,
        shutoffBar: proj.pumpDefault?.shutoffBar || 8.5,
        electricSpeedPct: 100,
        strainerClogPct: 0,
        valveClosedPct: 0,
        activePumpMode: 'electric',
        tankEmpty: false
      }
    });
    const audit = auditProjectCompliance(proj, hyd, { tankRemainingM3: proj.pumpDefault?.tankVolumeM3 || 500 });
    const dns = Array.from(new Set((proj.network?.pipes || []).map(p => p.dn))).sort((a, b) => a - b);
    const totalPipeM = (proj.network?.pipes || []).reduce((acc, p) => acc + (Number(p.lengthM) || 0), 0);
    const kSet = Array.from(new Set(emitters.map(e => e.kFactor))).join(' / ');
    const realDens = hyd.worstHead ? hyd.worstHead.densityMmMin : (proj.designDensityMmMin || 0);

    return {
      name: proj.name,
      ver: `v.${proj.versionNumber || 1}`,
      emittersCount: emitters.length,
      kFactors: kSet || '--',
      pipeMeters: totalPipeM.toFixed(1) + ' m',
      dnRange: dns.length ? `DN ${dns[0]} – DN ${dns[dns.length - 1]}` : '--',
      benchFlow: (hyd.totalFlowLpm || 0).toFixed(1) + ' L/min',
      headerBar: (hyd.supplyPressureBar || 0).toFixed(2) + ' bar',
      worstBar: hyd.worstHead ? `${hyd.worstHead.pressureBar.toFixed(2)} bar (#${hyd.worstHead.label})` : '--',
      density: `${realDens.toFixed(1)} / ${(proj.designDensityMmMin || 0).toFixed(1)} mm/min`,
      pumpSpec: `${proj.pumpDefault?.ratedFlowLpm || 0} L/min @ ${proj.pumpDefault?.ratedPressureBar || 0} bar`,
      ocaScore: `${audit.scorePct}% (${audit.overallVerdict || 'OK'})`
    };
  };

  return {
    a: evalSnap(projA),
    b: evalSnap(projB)
  };
}
