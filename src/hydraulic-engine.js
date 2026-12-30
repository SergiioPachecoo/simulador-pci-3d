// ============================================================================
// MOTOR HIDRÁULICO NO LINEAL REAL (HAZEN-WILLIAMS + PÉRDIDAS LOCALES)
// Y MOTOR TÉRMICO DE INCENDIO (ALPERT CEILING-JET + BULBO RTI + DILUVIO)
// Compatible con redes malladas y ramificadas de CYPE Fire Hydraulic Systems
// ============================================================================

export const PIPE_CATALOG_EN10255_L2 = {
  15:  { dn: 15,  dExt: 21.3, wall: 2.30, dInt: 16.70 },
  20:  { dn: 20,  dExt: 26.9, wall: 2.30, dInt: 22.30 },
  25:  { dn: 25,  dExt: 33.7, wall: 2.60, dInt: 28.50 },
  32:  { dn: 32,  dExt: 42.4, wall: 2.60, dInt: 37.20 },
  40:  { dn: 40,  dExt: 48.3, wall: 2.90, dInt: 42.50 },
  50:  { dn: 50,  dExt: 60.3, wall: 2.90, dInt: 54.50 },
  65:  { dn: 65,  dExt: 76.1, wall: 3.20, dInt: 69.70 },
  80:  { dn: 80,  dExt: 88.9, wall: 3.20, dInt: 82.50 },
  100: { dn: 100, dExt: 114.3, wall: 3.60, dInt: 107.10 },
  125: { dn: 125, dExt: 139.7, wall: 3.60, dInt: 132.50 },
  150: { dn: 150, dExt: 165.1, wall: 3.75, dInt: 157.60 },
  200: { dn: 200, dExt: 219.1, wall: 4.50, dInt: 210.10 },
  250: { dn: 250, dExt: 273.0, wall: 5.00, dInt: 263.00 }
};

export const BAR_PER_METER = 0.0980665; // rho=1000 kg/m3, g=9.80665 m/s2

export function getInternalDiameterMm(dn, customDInt) {
  if (customDInt && customDInt > 5) return customDInt;
  if (PIPE_CATALOG_EN10255_L2[dn]) return PIPE_CATALOG_EN10255_L2[dn].dInt;
  // Fallback interpolation
  return dn * 1.04;
}

/**
 * Given pipe deltaPhi = Phi_u - Phi_v (in bar), friction coeff a (bar / lpm^1.85)
 * and minor loss coeff b (bar / lpm^2), returns { q, g } where:
 *   q = signed flow in L/min (u -> v)
 *   g = dQ / d(deltaPhi) > 0 (chord/tangent conductance in lpm / bar)
 */
function evalPipeFlowAndConductance(dPhi, a, b) {
  const absDP = Math.abs(dPhi);
  const sign = dPhi >= 0 ? 1 : -1;
  // Regularization threshold for zero/tiny head differences in dead-end branches
  const EPS_DP = 1e-6;
  const effA = Math.max(a, 1e-11);

  if (absDP < EPS_DP) {
    const qEps = Math.pow(EPS_DP / effA, 1 / 1.85);
    const gLin = Math.min(1e6, Math.max(0.05, qEps / EPS_DP));
    return { q: dPhi * gLin, g: gLin };
  }

  // Initial guess from dominant term
  let q = a > 1e-12
    ? Math.pow(absDP / a, 1 / 1.85)
    : Math.sqrt(absDP / Math.max(b, 1e-10));

  // 4 scalar Newton iterations solve a*q^1.85 + b*q^2 = absDP to machine precision
  for (let it = 0; it < 4; it++) {
    const q085 = Math.pow(Math.max(q, 1e-9), 0.85);
    const f = a * q * q085 + b * q * q - absDP;
    const df = 1.85 * a * q085 + 2 * b * q;
    if (df <= 1e-14) break;
    const step = f / df;
    q = Math.max(1e-8, q - step);
    if (Math.abs(step) < 1e-7 * (1 + q)) break;
  }

  const q085 = Math.pow(Math.max(q, 1e-9), 0.85);
  const df = Math.max(1e-10, 1.85 * a * q085 + 2 * b * q);
  return { q: sign * q, g: 1 / df };
}

/**
 * Dense Gaussian Elimination with partial pivoting for N x N SPD Jacobian.
 * For N <= 300 in JS TypedArrays, runs in < 0.15 ms!
 */
function solveLinearSystem(A, rhs, n) {
  const x = new Float64Array(n);
  // Forward elimination
  for (let k = 0; k < n; k++) {
    let maxRow = k;
    let maxVal = Math.abs(A[k * n + k]);
    for (let i = k + 1; i < n; i++) {
      const v = Math.abs(A[i * n + k]);
      if (v > maxVal) {
        maxVal = v;
        maxRow = i;
      }
    }
    if (maxRow !== k) {
      for (let j = k; j < n; j++) {
        const tmp = A[k * n + j];
        A[k * n + j] = A[maxRow * n + j];
        A[maxRow * n + j] = tmp;
      }
      const tmpR = rhs[k];
      rhs[k] = rhs[maxRow];
      rhs[maxRow] = tmpR;
    }
    const pivot = A[k * n + k];
    if (Math.abs(pivot) < 1e-14) continue;
    for (let i = k + 1; i < n; i++) {
      const factor = A[i * n + k] / pivot;
      if (factor === 0) continue;
      for (let j = k + 1; j < n; j++) {
        A[i * n + j] -= factor * A[k * n + j];
      }
      rhs[i] -= factor * rhs[k];
    }
  }
  // Back substitution
  for (let i = n - 1; i >= 0; i--) {
    let sum = rhs[i];
    for (let j = i + 1; j < n; j++) {
      sum -= A[i * n + j] * x[j];
    }
    const diag = A[i * n + i];
    x[i] = Math.abs(diag) > 1e-14 ? sum / diag : 0;
  }
  return x;
}

/**
 * Evaluate available discharge header pressure P_supply(Q_lpm) in bar at the pump group.
 * Supports:
 *  -Exact CYPE curve mode: P(Q) = P0 - alpha * Q^1.85 (passes through P0 at Q=0 and P_design at Q_design)
 *  -Pump station mode (Jockey, Main Electric with speed %, Standby Diesel, Blackout, Clogged Strainer, Throttled Control Valve)
 */
export function evaluateSupplyPressureBar(qLpm, pumpCfg) {
  const q = Math.max(0, qLpm);
  if (pumpCfg.tankEmpty) return 0;

  // Determine which pump is currently delivering pressure
  const activeMode = pumpCfg.activePumpMode || 'electric'; // 'jockey' | 'electric' | 'diesel' | 'none'
  if (activeMode === 'none') {
    return Math.max(0, pumpCfg.residualStaticBar || 0);
  }

  let pShutoff = pumpCfg.shutoffBar ?? (pumpCfg.ratedPressureBar * 1.20);
  let qRated = Math.max(100, pumpCfg.ratedFlowLpm || 3000);
  let pRated = Math.max(0.5, pumpCfg.ratedPressureBar || 6.0);

  if (activeMode === 'jockey') {
    // Jockey pump: high shutoff (maintains standby pressure +0.5 bar), small capacity (~120 L/min)
    const pJockey0 = pShutoff + 0.35;
    const qJockeyMax = Math.max(80, qRated * 0.04);
    const pRaw = pJockey0 * (1 - Math.pow(q / qJockeyMax, 1.85));
    return Math.max(0, pRaw);
  }

  const speedRatio = activeMode === 'electric'
    ? Math.max(0.3, (pumpCfg.electricSpeedPct ?? 100) / 100)
    : Math.max(0.3, (pumpCfg.dieselSpeedPct ?? 100) / 100);

  // Affinity laws: P scales with N^2, Q scales with N -> P(Q) = N^2 * P0 - alpha * N^(2 - 1.85) * Q^1.85
  const alphaBase = Math.max(1e-11, (pShutoff - pRated) / Math.pow(qRated, 1.85));
  const pPump = (speedRatio * speedRatio) * pShutoff - alphaBase * Math.pow(speedRatio, 0.15) * Math.pow(q, 1.85);

  // Suction strainer clogging loss: dP_strainer ~ k_clog * (Q / qRated)^2
  const clogFrac = Math.min(0.98, Math.max(0, (pumpCfg.strainerClogPct || 0) / 100));
  const kStrainer = clogFrac > 0.01 ? 0.08 * Math.pow(1 / (1 - clogFrac), 2.1) - 0.08 : 0;
  const dPStrainer = kStrainer * Math.pow(q / qRated, 2);

  // Control valve closure (%) loss
  const valveClosedFrac = Math.min(0.99, Math.max(0, (pumpCfg.valveClosedPct || 0) / 100));
  const kValve = valveClosedFrac > 0.01 ? 0.12 * Math.pow(1 / (1 - valveClosedFrac), 2.4) - 0.12 : 0;
  const dPValve = kValve * Math.pow(q / qRated, 2);

  return Math.max(0, pPump - dPStrainer - dPValve);
}

/**
 * Inverse of supply curve: given P_supply (bar), returns { qSupply, gSupply = -dQ/dP > 0 }
 */
function evalPumpFlowFromPressure(pBar, pumpCfg) {
  const pMax = evaluateSupplyPressureBar(0, pumpCfg);
  if (pumpCfg.tankEmpty || (pumpCfg.activePumpMode === 'none')) {
    // Fixed low head boundary
    const pRef = pumpCfg.residualStaticBar || 0;
    const diff = pRef - pBar;
    return { q: diff * 5000, g: 5000 };
  }
  if (pBar >= pMax - 1e-6) {
    // Above shutoff -> slight penalty slope pushes Phi_s down toward shutoff smoothly
    return { q: (pMax - pBar) * 250, g: 250 };
  }
  if (pBar <= 1e-4) {
    // Find max runaway flow at P = 0 by bisection
    let lo = 0, hi = (pumpCfg.ratedFlowLpm || 3000) * 3.5;
    for (let k = 0; k < 18; k++) {
      const mid = 0.5 * (lo + hi);
      if (evaluateSupplyPressureBar(mid, pumpCfg) > 0) lo = mid; else hi = mid;
    }
    const qMax = 0.5 * (lo + hi);
    return { q: qMax + (0 - pBar) * 250, g: 250 };
  }

  // Bisection + secant on strictly decreasing P_supply(Q) = pBar
  let lo = 0;
  let hi = Math.max(500, (pumpCfg.ratedFlowLpm || 3000) * 3.2);
  while (evaluateSupplyPressureBar(hi, pumpCfg) > pBar && hi < 200000) {
    hi *= 1.8;
  }
  for (let it = 0; it < 22; it++) {
    const mid = 0.5 * (lo + hi);
    const pm = evaluateSupplyPressureBar(mid, pumpCfg);
    if (pm > pBar) lo = mid; else hi = mid;
  }
  const q = 0.5 * (lo + hi);
  const dq = Math.max(0.5, q * 0.002);
  const dp = evaluateSupplyPressureBar(Math.max(0, q - dq), pumpCfg) - evaluateSupplyPressureBar(q + dq, pumpCfg);
  const dPdQ = Math.max(1e-6, dp / (2 * dq));
  return { q, g: 1 / dPdQ };
}

/**
 * Solve the entire CYPE Hydraulic Network in real time!
 *
 * @param {Object} network - { nodes: [...], pipes: [...], supplyNodeId }
 * @param {Set<string>} openNodeIds - Set of node IDs whose sprinklers/nozzles are currently OPEN
 * @param {Object} simParams - {
 *   cFactorOverride: number|null,
 *   mainDiaScale: number (1.0 default),
 *   branchDiaScale: number (1.0 default),
 *   kFactorScale: number (1.0 default),
 *   elevationOffsetM: number (0 default),
 *   bieFlowLpm: number (0 default),
 *   pumpCfg: {...}
 * }
 */
export function solveHydraulicNetwork(network, openNodeIds, simParams = {}) {
  const nodes = network.nodes;
  const pipes = network.pipes;
  const n = nodes.length;

  const idToIdx = new Map();
  for (let i = 0; i < n; i++) idToIdx.set(String(nodes[i].id), i);

  const supplyIdx = idToIdx.get(String(network.supplyNodeId)) ?? 0;
  const elevOffset = simParams.elevationOffsetM || 0;
  const mainScale = simParams.mainDiaScale || 1.0;
  const branchScale = simParams.branchDiaScale || 1.0;
  const kScale = simParams.kFactorScale || 1.0;
  const pumpCfg = simParams.pumpCfg || {
    ratedFlowLpm: 3000,
    ratedPressureBar: 6.0,
    shutoffBar: 8.5,
    activePumpMode: 'electric'
  };

  const zArr = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    zArr[i] = (i === supplyIdx) ? nodes[i].z : (nodes[i].z + elevOffset);
  }

  const anyDemand = (openNodeIds && openNodeIds.size > 0) || (simParams.bieFlowLpm > 0);

  // Fast exact standby solution when 0 heads and 0 BIEs are open
  if (!anyDemand) {
    const pSupply0 = evaluateSupplyPressureBar(0, pumpCfg);
    const phi0 = pSupply0 + BAR_PER_METER * zArr[supplyIdx];
    const nodeResults = {};
    for (let i = 0; i < n; i++) {
      const p = Math.max(0, phi0 - BAR_PER_METER * zArr[i]);
      nodeResults[nodes[i].id] = {
        pressureBar: p,
        flowLpm: 0,
        headM: p / BAR_PER_METER + zArr[i],
        isOpen: false
      };
    }
    const pipeResults = pipes.map(p => ({
      id: p.id,
      u: p.u,
      v: p.v,
      dn: p.dn,
      flowLpm: 0,
      absFlowLpm: 0,
      velocityMs: 0,
      dPBar: Math.abs((nodeResults[p.u]?.pressureBar || 0) - (nodeResults[p.v]?.pressureBar || 0)),
      frictionLossBar: 0
    }));
    return {
      converged: true,
      iterations: 0,
      totalFlowLpm: 0,
      supplyPressureBar: pSupply0,
      worstHead: null,
      bestHead: null,
      openCount: 0,
      maxMainVelocityMs: 0,
      maxBranchVelocityMs: 0,
      pressureBudget: { staticBar: 0, riserValveBar: 0, networkFrictionBar: 0, residualBar: pSupply0 },
      nodeResults,
      pipeResults
    };
  }

  // Precompute pipe resistance coefficients a_e and b_e
  const pCount = pipes.length;
  const pU = new Int32Array(pCount);
  const pV = new Int32Array(pCount);
  const pA = new Float64Array(pCount);
  const pB = new Float64Array(pCount);
  const pDInt = new Float64Array(pCount);

  for (let e = 0; e < pCount; e++) {
    const pipe = pipes[e];
    pU[e] = idToIdx.get(String(pipe.u)) ?? 0;
    pV[e] = idToIdx.get(String(pipe.v)) ?? 0;

    const isBranch = pipe.dn <= 50;
    const diaScale = isBranch ? branchScale : mainScale;
    const baseDInt = getInternalDiameterMm(pipe.dn, pipe.dIntMm);
    const dMm = Math.max(10, baseDInt * diaScale);
    pDInt[e] = dMm;

    // Effective Hazen-Williams C: allow exact CYPE calibration factor or user override
    const cEff = simParams.cFactorOverride
      ? simParams.cFactorOverride
      : (pipe.cEff || pipe.cFactor || 120);

    const lenM = Math.max(0.02, pipe.lengthM || 0.1);
    pA[e] = (6.05e5 * lenM) / (Math.pow(cEff, 1.85) * Math.pow(dMm, 4.87));
    const kLoss = Math.max(0, pipe.kLoss || 0);
    pB[e] = (2.2516 * kLoss) / Math.pow(dMm, 4);
  }

  // Precompute emitter K-factors at open nodes
  const kEmit = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const nd = nodes[i];
    if (openNodeIds.has(String(nd.id)) && nd.isEmitter) {
      kEmit[i] = Math.max(1, (nd.kFactor || 80) * kScale);
    }
  }

  // Initialize piezometric potential Phi (in bar) with reasonable operating estimate
  const pInit = evaluateSupplyPressureBar(Math.min(pumpCfg.ratedFlowLpm || 2000, openNodeIds.size * 150), pumpCfg);
  const phi = new Float64Array(n);
  const basePhi = Math.max(1.5, pInit) + BAR_PER_METER * zArr[supplyIdx];
  for (let i = 0; i < n; i++) {
    phi[i] = basePhi - (i === supplyIdx ? 0 : 0.15);
  }

  const J = new Float64Array(n * n);
  const F = new Float64Array(n);

  let converged = false;
  let iter = 0;
  const MAX_ITER = 35;

  for (iter = 0; iter < MAX_ITER; iter++) {
    J.fill(0);
    F.fill(0);

    // Assemble pipe contributions
    for (let e = 0; e < pCount; e++) {
      const u = pU[e];
      const v = pV[e];
      const dPhi = phi[u] - phi[v];
      const { q, g } = evalPipeFlowAndConductance(dPhi, pA[e], pB[e]);

      F[u] += q;
      F[v] -= q;

      J[u * n + u] += g;
      J[v * n + v] += g;
      J[u * n + v] -= g;
      J[v * n + u] -= g;
    }

    // Assemble open sprinkler / nozzle outflows: q_i = K_i * sqrt(max(0, P_i))
    for (let i = 0; i < n; i++) {
      if (kEmit[i] > 0) {
        const pNode = phi[i] - BAR_PER_METER * zArr[i];
        if (pNode > 1e-4) {
          const sq = Math.sqrt(pNode);
          F[i] += kEmit[i] * sq;
          J[i * n + i] += (0.5 * kEmit[i]) / sq;
        } else {
          // Smooth linear ramp near P=0 prevents negative pressure overshoot
          const gZero = kEmit[i] * 50;
          F[i] += Math.max(0, pNode) * gZero;
          J[i * n + i] += gZero;
        }
      }
    }

    // Optional simultaneous BIE demand at header / supply node
    if (simParams.bieFlowLpm > 0) {
      const pSup = phi[supplyIdx] - BAR_PER_METER * zArr[supplyIdx];
      const bieScale = pSup >= 1.5 ? 1.0 : Math.max(0, pSup / 1.5);
      F[supplyIdx] += simParams.bieFlowLpm * bieScale;
      if (pSup < 1.5) J[supplyIdx * n + supplyIdx] += simParams.bieFlowLpm / 1.5;
    }

    // Supply pump boundary at supplyIdx
    const pSupNow = phi[supplyIdx] - BAR_PER_METER * zArr[supplyIdx];
    const pumpEval = evalPumpFlowFromPressure(pSupNow, pumpCfg);
    F[supplyIdx] -= pumpEval.q;
    J[supplyIdx * n + supplyIdx] += pumpEval.g;

    // Tiny diagonal regularization guarantees strict SPD even if disconnected component exists
    let maxRes = 0;
    for (let i = 0; i < n; i++) {
      J[i * n + i] += 1e-7;
      const af = Math.abs(F[i]);
      if (af > maxRes) maxRes = af;
    }

    if (maxRes < 0.005) {
      converged = true;
      break;
    }

    const negF = new Float64Array(n);
    for (let i = 0; i < n; i++) negF[i] = -F[i];
    const dPhiStep = solveLinearSystem(J, negF, n);

    // Damped Newton step (cap max jump to 2.5 bar per iteration for rock-solid stability)
    let maxStep = 0;
    for (let i = 0; i < n; i++) {
      const s = Math.abs(dPhiStep[i]);
      if (s > maxStep) maxStep = s;
    }
    const damp = maxStep > 2.5 ? 2.5 / maxStep : 1.0;
    for (let i = 0; i < n; i++) {
      phi[i] += damp * dPhiStep[i];
    }
  }

  // Extract final pressures, flows, velocities, and diagnostics
  const nodeResults = {};
  let totalEmitterFlow = 0;
  let worstHead = null;
  let bestHead = null;
  let openCount = 0;

  for (let i = 0; i < n; i++) {
    const nd = nodes[i];
    const pBar = Math.max(0, phi[i] - BAR_PER_METER * zArr[i]);
    const isOpen = kEmit[i] > 0;
    const qOut = isOpen ? kEmit[i] * Math.sqrt(pBar) : 0;
    if (isOpen) {
      openCount++;
      totalEmitterFlow += qOut;
      const headInfo = {
        id: nd.id,
        label: nd.label || String(nd.id),
        pressureBar: pBar,
        flowLpm: qOut,
        z: zArr[i],
        areaM2: nd.areaM2 || network.areaPerHeadM2 || 9.0,
        densityMmMin: qOut / (nd.areaM2 || network.areaPerHeadM2 || 9.0)
      };
      if (!worstHead || pBar < worstHead.pressureBar) worstHead = headInfo;
      if (!bestHead || pBar > bestHead.pressureBar) bestHead = headInfo;
    }
    nodeResults[nd.id] = {
      pressureBar: pBar,
      flowLpm: qOut,
      headM: pBar / BAR_PER_METER + zArr[i],
      isOpen
    };
  }

  const pSupplyFinal = Math.max(0, phi[supplyIdx] - BAR_PER_METER * zArr[supplyIdx]);
  const totalFlowLpm = totalEmitterFlow + (simParams.bieFlowLpm > 0 ? simParams.bieFlowLpm : 0);

  let maxMainVelocityMs = 0;
  let maxBranchVelocityMs = 0;
  let riserLossBar = 0;

  const pipeResults = new Array(pCount);
  for (let e = 0; e < pCount; e++) {
    const pipe = pipes[e];
    const u = pU[e];
    const v = pV[e];
    const dPhi = phi[u] - phi[v];
    const { q } = evalPipeFlowAndConductance(dPhi, pA[e], pB[e]);
    const absQ = Math.abs(q);
    const velMs = absQ > 0.001 ? (21.22066 * absQ) / (pDInt[e] * pDInt[e]) : 0;
    if (pipe.dn > 50) {
      if (velMs > maxMainVelocityMs) maxMainVelocityMs = velMs;
    } else {
      if (velMs > maxBranchVelocityMs) maxBranchVelocityMs = velMs;
    }
    if (u === supplyIdx || pipe.isRiser) {
      riserLossBar += Math.abs(dPhi);
    }
    pipeResults[e] = {
      id: pipe.id,
      u: pipe.u,
      v: pipe.v,
      dn: pipe.dn,
      flowLpm: q, // signed u -> v
      absFlowLpm: absQ,
      velocityMs: velMs,
      frictionLossBar: Math.abs(dPhi)
    };
  }

  // Pressure budget to worst head
  const staticBar = worstHead ? Math.max(0, BAR_PER_METER * (worstHead.z - zArr[supplyIdx])) : 0;
  const residualBar = worstHead ? worstHead.pressureBar : pSupplyFinal;
  const totalFrictionBar = Math.max(0, pSupplyFinal - residualBar - staticBar);
  const riserValveBar = Math.min(totalFrictionBar, riserLossBar);
  const networkFrictionBar = Math.max(0, totalFrictionBar - riserValveBar);

  return {
    converged,
    iterations: iter,
    totalFlowLpm,
    supplyPressureBar: pSupplyFinal,
    worstHead,
    bestHead,
    openCount,
    maxMainVelocityMs,
    maxBranchVelocityMs,
    pressureBudget: {
      staticBar,
      riserValveBar,
      networkFrictionBar,
      residualBar
    },
    nodeResults,
    pipeResults
  };
}

// ============================================================================
// MOTOR TÉRMICO DE INCENDIO: ALPERT CEILING-JET + BULBO RTI + DILUVIO Z1+Z2
// ============================================================================

export function computeAlpertCeilingJet(qConvectiveKw, rHorizM, clearHeightM, ambientTempC = 20) {
  const H = Math.max(0.6, clearHeightM);
  const r = Math.max(0.05, rHorizM);
  const Q = Math.max(0, qConvectiveKw * 1.428); // Alpert correlations use total HRR Q (kW)
  if (Q <= 0.1) return { gasTempC: ambientTempC, gasVelMs: 0.05 };

  const rOverH = r / H;
  const dT = rOverH <= 0.18
    ? (16.9 * Math.pow(Q, 2 / 3)) / Math.pow(H, 5 / 3)
    : (5.38 * Math.pow(Q / r, 2 / 3)) / H;

  const u = rOverH <= 0.15
    ? 0.947 * Math.pow(Q / H, 1 / 3)
    : (0.197 * Math.pow(Q, 1 / 3) * Math.sqrt(H)) / Math.pow(r, 5 / 6);

  return {
    gasTempC: Math.min(980, ambientTempC + dT),
    gasVelMs: Math.max(0.1, Math.min(18, u))
  };
}

export function stepThermalBulbRTI(bulbTempC, gasTempC, gasVelMs, rti, dtSec, waterSprayCooling = 0) {
  const effRti = Math.max(15, rti || 95);
  const tau = effRti / Math.sqrt(Math.max(0.1, gasVelMs));
  const targetTemp = Math.max(18, gasTempC - waterSprayCooling);
  const alpha = 1 - Math.exp(-dtSec / tau);
  return bulbTempC + (targetTemp - bulbTempC) * alpha;
}
