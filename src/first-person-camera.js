// ============================================================================
// CONTROLADOR DE CÁMARA EN PRIMERA PERSONA (1ª PERSONA LIBRE + POV DE OPERARIOS)
// Modos soportados:
//  - 'off'  : Cámara orbital ingenieril estándar (OrbitControls)
//  - 'free' : Paseo libre a pie (ojos a 1,70 m) con WASD / Flechas + Ratón + Subir/Bajar cotas
//  - 'op_0', 'op_1', 'op_2' : Vista subjetiva en vivo desde los ojos de cada Operario EPI
//    (permite mirar alrededor con el ratón mientras el operario patrulla o evacúa ante fuego!)
// ============================================================================

import * as THREE from 'three';

export class FirstPersonCameraController {
  constructor(camera, domElement, orbitControls) {
    this.camera = camera;
    this.domElement = domElement;
    this.orbitControls = orbitControls;

    this.mode = 'off'; // 'off' | 'free' | 'op_0' | 'op_1' | 'op_2'
    this.eyeHeight = 1.70;
    this.walkSpeed = 4.6;
    this.sprintMultiplier = 1.85;

    this.freePos = new THREE.Vector3(6.0, 1.70, 9.8);
    this.yaw = -Math.PI * 0.5; // Mirando hacia +X por defecto
    this.pitch = -0.04;
    this.povHeadYawOffset = 0.0;

    this._keys = new Set();
    this._draggingLook = false;
    this._lastMouseX = 0;
    this._lastMouseY = 0;
    this._savedOrbitPos = new THREE.Vector3();
    this._savedOrbitTarget = new THREE.Vector3();
    this._hasSavedOrbit = false;
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (this.mode === 'off') return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        this._escapedThisEvent = true;
        setTimeout(() => { this._escapedThisEvent = false; }, 0);
        this.setMode('off');
        if (typeof this.onModeChange === 'function') this.onModeChange('off');
        return;
      }
      if (this.mode === 'free') {
        if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
        this._keys.add(e.code);
      }
    });

    window.addEventListener('keyup', (e) => {
      this._keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this._keys.clear();
      this._draggingLook = false;
    });

    this.domElement.addEventListener('pointerdown', (e) => {
      if (this.mode === 'off' || e.button !== 0) return;
      this._draggingLook = true;
      this._lastMouseX = e.clientX;
      this._lastMouseY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      if (this.mode === 'off') return;
      let dx = 0, dy = 0;
      if (document.pointerLockElement === this.domElement) {
        dx = e.movementX || 0;
        dy = e.movementY || 0;
      } else if (this._draggingLook) {
        dx = e.clientX - this._lastMouseX;
        dy = e.clientY - this._lastMouseY;
        this._lastMouseX = e.clientX;
        this._lastMouseY = e.clientY;
      } else {
        return;
      }

      const sens = 0.0032;
      if (this.mode === 'free') {
        this.yaw -= dx * sens;
      } else {
        this.povHeadYawOffset = Math.max(-1.45, Math.min(1.45, this.povHeadYawOffset - dx * sens));
      }
      this.pitch = Math.max(-1.32, Math.min(1.28, this.pitch - dy * sens));
    });

    window.addEventListener('pointerup', () => {
      this._draggingLook = false;
    });
  }

  setMode(newMode, project = null, actorsManager = null) {
    if (newMode === this.mode) return;

    // Restaurar visibilidad de cabezas de todos los operarios antes de cambiar
    if (actorsManager?.operators) {
      for (const op of actorsManager.operators) {
        if (op.rig?.headGroup) op.rig.headGroup.visible = true;
      }
    }

    if (newMode === 'off') {
      this.mode = 'off';
      this._keys.clear();
      if (document.pointerLockElement === this.domElement) {
        document.exitPointerLock?.();
      }
      this.orbitControls.enabled = true;
      if (this._hasSavedOrbit) {
        this.camera.position.copy(this._savedOrbitPos);
        this.orbitControls.target.copy(this._savedOrbitTarget);
        this.orbitControls.update();
      }
      return;
    }

    if (this.mode === 'off') {
      this._savedOrbitPos.copy(this.camera.position);
      this._savedOrbitTarget.copy(this.orbitControls.target);
      this._hasSavedOrbit = true;
    }

    this.mode = newMode;
    this.orbitControls.enabled = false;
    this.povHeadYawOffset = 0.0;
    this.pitch = -0.04;

    if (newMode === 'free' && project) {
      if (project.sceneTemplate === 'nave12') {
        this.freePos.set(6.2, this.eyeHeight, 9.95);
        this.yaw = -Math.PI * 0.5; // Mirando a lo largo del pasillo central hacia altillo (+X)
      } else if (project.sceneTemplate === 'camiones') {
        this.freePos.set(9.2, this.eyeHeight, 5.2);
        this.yaw = 0.72; // Mirando desde zona segura hacia cisterna y pasarela
      } else if (project.sceneTemplate === 'oficinas_pl4') {
        this.freePos.set(7.2, 1.65, 1.15);
        this.pitch = 0.10; // Ligera inclinación arriba para ver malla espacial tubular blanca + luminarias + puestos
        this.yaw = -1.18;  // Mirando en diagonal hacia puestos de oficina, ventanales norte y fondo sofá/TV
      } else {
        const wy = project.dimensions?.widthY || 18;
        this.freePos.set(3.0, this.eyeHeight, wy * 0.5);
        this.yaw = -Math.PI * 0.5;
      }
    }
  }

  update(dt, actorsManager, project) {
    if (this.mode === 'off') return false;

    // Asegurar que las cabezas de otros operarios estén visibles y ocultar solo la del operario activo en POV
    if (actorsManager?.operators) {
      actorsManager.operators.forEach((op, i) => {
        if (op.rig?.headGroup) {
          op.rig.headGroup.visible = (this.mode !== `op_${i}`);
        }
      });
    }

    if (this.mode.startsWith('op_') && actorsManager?.operators) {
      const idx = parseInt(this.mode.slice(3), 10);
      const op = actorsManager.operators[idx];
      if (op && op.cfg?.isForkliftDriver && op.cfg.linkedForklift && !op.cfg.linkedForklift.driverDismounted) {
        const fk = op.cfg.linkedForklift;
        const fp = fk.rig.group.position;
        const fry = fk.rig.group.rotation.y;
        // Sentado en la cabina del toro mirando hacia las horquillas y la estantería!
        this.camera.position.set(fp.x - Math.cos(fry) * 0.12, 1.62, fp.z + Math.sin(fry) * 0.12);
        const camYaw = fry + Math.PI * 0.5 + this.povHeadYawOffset;
        this._euler.set(this.pitch, camYaw, 0, 'YXZ');
        this.camera.quaternion.setFromEuler(this._euler);
        return true;
      }
      if (op && op.rig?.group) {
        const p = op.rig.group.position;
        const bob = Math.sin(op.gaitPhase * 2.0) * 0.018;
        this.camera.position.set(p.x, p.y + 1.63 + bob, p.z);

        // En Three.js el operario mira hacia +Z local rotado por group.rotation.y -> vector (sin(ry), 0, cos(ry))
        // Una cámara con Euler YXZ mira hacia -Z local -> yawCam = ry + Math.PI
        const camYaw = op.rig.group.rotation.y + Math.PI + this.povHeadYawOffset;
        this._euler.set(this.pitch, camYaw, 0, 'YXZ');
        this.camera.quaternion.setFromEuler(this._euler);
        return true;
      }
    }

    // Modo 'free' (Paseo libre 1ª persona con WASD / Flechas)
    const fast = (this._keys.has('ShiftLeft') || this._keys.has('ShiftRight')) ? this.sprintMultiplier : 1.0;
    const speed = this.walkSpeed * fast * Math.min(0.1, dt || 0.016);

    let fwd = 0;
    let right = 0;
    if (this._keys.has('KeyW') || this._keys.has('ArrowUp')) fwd += 1;
    if (this._keys.has('KeyS') || this._keys.has('ArrowDown')) fwd -= 1;
    if (this._keys.has('KeyD') || this._keys.has('ArrowRight')) right += 1;
    if (this._keys.has('KeyA') || this._keys.has('ArrowLeft')) right -= 1;

    if (fwd !== 0 || right !== 0) {
      const len = Math.hypot(fwd, right);
      fwd /= len;
      right /= len;
      // Forward de cámara con yaw (Euler YXZ): (-sin(yaw), 0, -cos(yaw)); Right: (cos(yaw), 0, -sin(yaw))
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw);
      const rz = -Math.sin(this.yaw);

      this.freePos.x += (fx * fwd + rx * right) * speed;
      this.freePos.z += (fz * fwd + rz * right) * speed;
    }

    // Subir / bajar cota para subir a pasarela +2,44 m o altillo +4,30 m con E / Q
    if (this._keys.has('KeyE') || this._keys.has('Space')) {
      this.freePos.y = Math.min(9.5, this.freePos.y + speed * 0.7);
    }
    if (this._keys.has('KeyQ') || this._keys.has('ControlLeft')) {
      this.freePos.y = Math.max(1.10, this.freePos.y - speed * 0.7);
    }

    // Ajuste automático suave a pasarela de camiones si camina por encima del hueco de escalera
    this.camera.position.copy(this.freePos);
    this._euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(this._euler);
    return true;
  }
}
